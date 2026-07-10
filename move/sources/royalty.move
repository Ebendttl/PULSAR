/// Creator royalties on secondary sales of `Pass`.
///
/// Kiosk marketplaces resolve a `TransferRequest<Pass>` against the shared
/// `TransferPolicy<Pass>` created here. This rule requires the buyer to pay
/// the drop's own `royalty_bps` of the sale price, which lands directly in
/// the drop's revenue balance for the creator to withdraw.
module pulsar::royalty;

use pulsar::drop::{Self, Drop, Pass};
use sui::coin::Coin;
use sui::event;
use sui::package;
use sui::sui::SUI;
use sui::transfer_policy::{Self, TransferPolicy, TransferPolicyCap, TransferRequest};

const BPS_DENOMINATOR: u64 = 10_000;

const EWrongItem: u64 = 200;
const EWrongDrop: u64 = 201;
const EWrongAmount: u64 = 202;

/// One-time witness. Claims a Publisher for this package so the policy
/// can be created at publish time without a module dependency cycle.
public struct ROYALTY has drop {}

public struct Rule has drop {}

public struct Config has store, drop {}

public struct RoyaltyPaid has copy, drop {
    drop_id: ID,
    pass_id: ID,
    sale_price: u64,
    amount: u64,
}

#[allow(lint(share_owned))]
fun init(otw: ROYALTY, ctx: &mut TxContext) {
    let publisher = package::claim(otw, ctx);
    let (mut policy, cap) = transfer_policy::new<Pass>(&publisher, ctx);
    add(&mut policy, &cap);
    transfer::public_share_object(policy);
    transfer::public_transfer(cap, ctx.sender());
    transfer::public_transfer(publisher, ctx.sender());
}

public fun add(policy: &mut TransferPolicy<Pass>, cap: &TransferPolicyCap<Pass>) {
    transfer_policy::add_rule(Rule {}, policy, cap, Config {});
}

/// Pays the royalty for a kiosk purchase. `pass` is the item just bought.
public fun pay(
    _policy: &TransferPolicy<Pass>,
    request: &mut TransferRequest<Pass>,
    drop: &mut Drop,
    pass: &Pass,
    payment: Coin<SUI>,
) {
    assert!(transfer_policy::item(request) == object::id(pass), EWrongItem);
    assert!(drop::pass_drop_id(pass) == object::id(drop), EWrongDrop);

    let sale_price = transfer_policy::paid(request);
    let amount = amount_due(drop, sale_price);
    assert!(payment.value() == amount, EWrongAmount);

    drop::deposit_royalty(drop, payment.into_balance());
    event::emit(RoyaltyPaid {
        drop_id: object::id(drop),
        pass_id: object::id(pass),
        sale_price,
        amount,
    });
    transfer_policy::add_receipt(Rule {}, request);
}

public fun amount_due(drop: &Drop, sale_price: u64): u64 {
    (((sale_price as u128) * (drop::royalty_bps(drop) as u128) / (BPS_DENOMINATOR as u128)) as u64)
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ROYALTY {}, ctx);
}
