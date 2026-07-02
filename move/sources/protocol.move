/// Protocol-wide configuration and revenue for PULSAR.
///
/// Every primary sale pays a small protocol fee (basis points of the sale
/// price) into this shared object. The fee is capped on-chain so creators
/// always know the worst case, and lifetime counters give the frontend
/// cheap, verifiable platform stats without an indexer.
module pulsar::protocol;

use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};
use sui::event;
use sui::sui::SUI;

// === Constants ===

const BPS_DENOMINATOR: u64 = 10_000;
/// Hard ceiling on the protocol fee: 10%.
const MAX_FEE_BPS: u64 = 1_000;
/// Launch fee: 2.5% of each primary sale.
const DEFAULT_FEE_BPS: u64 = 250;

// === Errors ===

const EFeeTooHigh: u64 = 100;

// === Structs ===

public struct Protocol has key {
    id: UID,
    fee_bps: u64,
    fees: Balance<SUI>,
    total_drops: u64,
    total_passes: u64,
    total_volume: u64,
}

public struct AdminCap has key, store {
    id: UID,
}

// === Events ===

public struct FeeUpdated has copy, drop {
    old_bps: u64,
    new_bps: u64,
}

public struct FeesWithdrawn has copy, drop {
    amount: u64,
    recipient: address,
}

// === Init ===

fun init(ctx: &mut TxContext) {
    transfer::share_object(Protocol {
        id: object::new(ctx),
        fee_bps: DEFAULT_FEE_BPS,
        fees: balance::zero(),
        total_drops: 0,
        total_passes: 0,
        total_volume: 0,
    });
    transfer::transfer(AdminCap { id: object::new(ctx) }, ctx.sender());
}

// === Admin ===

public fun set_fee_bps(_: &AdminCap, self: &mut Protocol, new_bps: u64) {
    assert!(new_bps <= MAX_FEE_BPS, EFeeTooHigh);
    event::emit(FeeUpdated { old_bps: self.fee_bps, new_bps });
    self.fee_bps = new_bps;
}

public fun withdraw_fees(_: &AdminCap, self: &mut Protocol, ctx: &mut TxContext): Coin<SUI> {
    let amount = self.fees.value();
    event::emit(FeesWithdrawn { amount, recipient: ctx.sender() });
    coin::from_balance(self.fees.withdraw_all(), ctx)
}

// === Package API (called by `drop`) ===

/// Splits the protocol fee out of `funds` and returns the fee amount.
public(package) fun take_fee(self: &mut Protocol, funds: &mut Balance<SUI>): u64 {
    let fee = fee_for(self.fee_bps, funds.value());
    self.fees.join(funds.split(fee));
    fee
}

public(package) fun record_drop(self: &mut Protocol) {
    self.total_drops = self.total_drops + 1;
}

public(package) fun record_mint(self: &mut Protocol, gross: u64) {
    self.total_passes = self.total_passes + 1;
    self.total_volume = self.total_volume + gross;
}

// === Views ===

public fun fee_for(bps: u64, amount: u64): u64 {
    (((amount as u128) * (bps as u128) / (BPS_DENOMINATOR as u128)) as u64)
}

public fun fee_bps(self: &Protocol): u64 { self.fee_bps }

public fun fees_available(self: &Protocol): u64 { self.fees.value() }

public fun total_drops(self: &Protocol): u64 { self.total_drops }

public fun total_passes(self: &Protocol): u64 { self.total_passes }

public fun total_volume(self: &Protocol): u64 { self.total_volume }

public fun max_fee_bps(): u64 { MAX_FEE_BPS }

// === Test helpers ===

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
