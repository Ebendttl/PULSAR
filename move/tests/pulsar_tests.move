#[test_only]
module pulsar::pulsar_tests;

use pulsar::drop::{Self, Drop, CreatorCap, Pass};
use pulsar::protocol::{Self, Protocol, AdminCap};
use pulsar::royalty;
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::kiosk;
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};
use sui::test_utils::destroy;
use sui::transfer_policy::TransferPolicy;

const ADMIN: address = @0xAD;
const CREATOR: address = @0xC0;
const FAN: address = @0xF1;
const FAN2: address = @0xF2;

const PRICE: u64 = 2_000_000_000; // 2 SUI
const START: u64 = 1_000;

// === Helpers ===

fun setup(): (Scenario, Clock) {
    let mut scenario = ts::begin(ADMIN);
    protocol::init_for_testing(scenario.ctx());
    drop::init_for_testing(scenario.ctx());
    royalty::init_for_testing(scenario.ctx());
    let mut clock = clock::create_for_testing(scenario.ctx());
    clock.set_for_testing(START);
    (scenario, clock)
}

fun create(
    scenario: &mut Scenario,
    clock: &Clock,
    price: u64,
    supply: u64,
    per_wallet: u64,
    starts: u64,
    ends: u64,
): ID {
    scenario.next_tx(CREATOR);
    let mut protocol = scenario.take_shared<Protocol>();
    let cap = drop::create_drop(
        &mut protocol,
        b"Lagos Nights".to_string(),
        b"Ayo".to_string(),
        b"A late-night Afrobeats EP".to_string(),
        0,
        b"cover-blob".to_string(),
        price,
        supply,
        per_wallet,
        starts,
        ends,
        1_000, // 10% royalty
        clock,
        scenario.ctx(),
    );
    let drop_id = drop::cap_drop_id(&cap);
    transfer::public_transfer(cap, CREATOR);
    ts::return_shared(protocol);
    drop_id
}

fun publish(scenario: &mut Scenario) {
    scenario.next_tx(CREATOR);
    let cap = scenario.take_from_sender<CreatorCap>();
    let mut d = scenario.take_shared<Drop>();
    drop::publish(&cap, &mut d, b"content-blob".to_string(), b"audio/mpeg".to_string(), 4_200_000);
    scenario.return_to_sender(cap);
    ts::return_shared(d);
}

fun create_live(scenario: &mut Scenario, clock: &Clock, price: u64, supply: u64, per_wallet: u64): ID {
    let id = create(scenario, clock, price, supply, per_wallet, START, 0);
    publish(scenario);
    id
}

fun mint_as(scenario: &mut Scenario, clock: &Clock, who: address, amount: u64) {
    scenario.next_tx(who);
    let mut d = scenario.take_shared<Drop>();
    let mut protocol = scenario.take_shared<Protocol>();
    let payment = coin::mint_for_testing<SUI>(amount, scenario.ctx());
    let pass = drop::mint(&mut d, &mut protocol, payment, clock, scenario.ctx());
    transfer::public_transfer(pass, who);
    ts::return_shared(d);
    ts::return_shared(protocol);
}

fun id_with_suffix(drop_id: ID, suffix: vector<u8>): vector<u8> {
    let mut id = object::id_to_bytes(&drop_id);
    id.append(suffix);
    id
}

// === Happy path ===

#[test]
fun mint_splits_fee_and_tracks_stats() {
    let (mut scenario, clock) = setup();
    let drop_id = create_live(&mut scenario, &clock, PRICE, 3, 0);
    mint_as(&mut scenario, &clock, FAN, PRICE);
    mint_as(&mut scenario, &clock, FAN, PRICE);
    mint_as(&mut scenario, &clock, FAN2, PRICE);

    scenario.next_tx(FAN);
    let pass = scenario.take_from_sender<Pass>();
    assert!(drop::pass_drop_id(&pass) == drop_id);
    scenario.return_to_sender(pass);

    let d = scenario.take_shared<Drop>();
    let protocol = scenario.take_shared<Protocol>();
    let fee = protocol::fee_for(protocol.fee_bps(), PRICE);
    assert!(fee == 50_000_000); // 2.5% of 2 SUI
    assert!(d.minted() == 3);
    assert!(d.collectors() == 2);
    assert!(d.mints_of(FAN) == 2);
    assert!(d.gross_sales() == 3 * PRICE);
    assert!(d.revenue_available() == 3 * (PRICE - fee));
    assert!(protocol.fees_available() == 3 * fee);
    assert!(protocol.total_drops() == 1);
    assert!(protocol.total_passes() == 3);
    assert!(protocol.total_volume() == 3 * PRICE);
    ts::return_shared(d);
    ts::return_shared(protocol);

    clock.destroy_for_testing();
    scenario.end();
}

#[test]
fun editions_are_sequential() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, 0, 5, 0);
    mint_as(&mut scenario, &clock, FAN, 0);
    mint_as(&mut scenario, &clock, FAN2, 0);

    scenario.next_tx(FAN2);
    let pass = scenario.take_from_sender<Pass>();
    assert!(drop::pass_edition(&pass) == 2);
    scenario.return_to_sender(pass);

    clock.destroy_for_testing();
    scenario.end();
}

#[test]
fun free_drop_takes_no_fee() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, 0, 10, 0);
    mint_as(&mut scenario, &clock, FAN, 0);

    scenario.next_tx(ADMIN);
    let protocol = scenario.take_shared<Protocol>();
    assert!(protocol.fees_available() == 0);
    assert!(protocol.total_passes() == 1);
    ts::return_shared(protocol);

    clock.destroy_for_testing();
    scenario.end();
}

#[test]
fun creator_withdraws_revenue() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, PRICE, 10, 0);
    mint_as(&mut scenario, &clock, FAN, PRICE);

    scenario.next_tx(CREATOR);
    let cap = scenario.take_from_sender<CreatorCap>();
    let mut d = scenario.take_shared<Drop>();
    let payout = drop::withdraw(&cap, &mut d, scenario.ctx());
    assert!(payout.value() == PRICE - 50_000_000);
    assert!(d.revenue_available() == 0);
    destroy(payout);
    scenario.return_to_sender(cap);
    ts::return_shared(d);

    clock.destroy_for_testing();
    scenario.end();
}

#[test]
fun admin_updates_fee_and_withdraws() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, PRICE, 10, 0);
    mint_as(&mut scenario, &clock, FAN, PRICE);

    scenario.next_tx(ADMIN);
    let cap = scenario.take_from_sender<AdminCap>();
    let mut protocol = scenario.take_shared<Protocol>();
    let fees = protocol::withdraw_fees(&cap, &mut protocol, scenario.ctx());
    assert!(fees.value() == 50_000_000);
    protocol::set_fee_bps(&cap, &mut protocol, 500);
    assert!(protocol.fee_bps() == 500);
    destroy(fees);
    scenario.return_to_sender(cap);
    ts::return_shared(protocol);

    clock.destroy_for_testing();
    scenario.end();
}

// === Mint guards ===

#[test, expected_failure(abort_code = drop::ENotLive)]
fun cannot_mint_draft() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 0, 10, 0, START, 0);
    mint_as(&mut scenario, &clock, FAN, 0);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::ENotStarted)]
fun cannot_mint_before_start() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 0, 10, 0, START + 60_000, 0);
    publish(&mut scenario);
    mint_as(&mut scenario, &clock, FAN, 0);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EEnded)]
fun cannot_mint_after_end() {
    let (mut scenario, mut clock) = setup();
    create(&mut scenario, &clock, 0, 10, 0, START, START + 10);
    publish(&mut scenario);
    clock.set_for_testing(START + 10);
    mint_as(&mut scenario, &clock, FAN, 0);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::ESoldOut)]
fun cannot_mint_past_supply() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, 0, 1, 0);
    mint_as(&mut scenario, &clock, FAN, 0);
    mint_as(&mut scenario, &clock, FAN2, 0);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EWrongPayment)]
fun rejects_underpayment() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, PRICE, 10, 0);
    mint_as(&mut scenario, &clock, FAN, PRICE - 1);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EWrongPayment)]
fun rejects_overpayment() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, PRICE, 10, 0);
    mint_as(&mut scenario, &clock, FAN, PRICE + 1);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EWalletLimitReached)]
fun enforces_wallet_limit() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, 0, 10, 1);
    mint_as(&mut scenario, &clock, FAN, 0);
    mint_as(&mut scenario, &clock, FAN, 0);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EPaused)]
fun cannot_mint_paused() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, 0, 10, 0);
    scenario.next_tx(CREATOR);
    let cap = scenario.take_from_sender<CreatorCap>();
    let mut d = scenario.take_shared<Drop>();
    drop::set_paused(&cap, &mut d, true);
    scenario.return_to_sender(cap);
    ts::return_shared(d);
    mint_as(&mut scenario, &clock, FAN, 0);
    abort 0xDEAD
}

// === Creator guards ===

#[test, expected_failure(abort_code = drop::EAlreadyPublished)]
fun cannot_republish() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, 0, 10, 0);
    publish(&mut scenario);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EWrongCap)]
fun cap_of_other_drop_is_rejected() {
    let (mut scenario, clock) = setup();
    let first = create_live(&mut scenario, &clock, PRICE, 10, 0);
    let second = create(&mut scenario, &clock, PRICE, 10, 0, START, 0);

    scenario.next_tx(CREATOR);
    let first_cap = scenario.take_from_sender<CreatorCap>();
    let second_cap = scenario.take_from_sender<CreatorCap>();
    let (wrong_cap, target) = if (drop::cap_drop_id(&first_cap) == first) {
        (first_cap, second)
    } else {
        (second_cap, second)
    };
    let mut d = scenario.take_shared_by_id<Drop>(target);
    let payout = drop::withdraw(&wrong_cap, &mut d, scenario.ctx());
    destroy(payout);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EInvalidRoyalty)]
fun rejects_excessive_royalty() {
    let (mut scenario, clock) = setup();
    scenario.next_tx(CREATOR);
    let mut protocol = scenario.take_shared<Protocol>();
    let cap = drop::create_drop(
        &mut protocol,
        b"t".to_string(), b"a".to_string(), b"".to_string(), 0, b"c".to_string(),
        0, 10, 0, 0, 0, 2_001, &clock, scenario.ctx(),
    );
    destroy(cap);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EInvalidSchedule)]
fun rejects_inverted_schedule() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 0, 10, 0, 5_000, 4_000);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EInvalidSupply)]
fun rejects_zero_supply() {
    let (mut scenario, clock) = setup();
    create(&mut scenario, &clock, 0, 0, 0, START, 0);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::EInvalidTitle)]
fun rejects_empty_title() {
    let (mut scenario, clock) = setup();
    scenario.next_tx(CREATOR);
    let mut protocol = scenario.take_shared<Protocol>();
    let cap = drop::create_drop(
        &mut protocol,
        b"".to_string(), b"a".to_string(), b"".to_string(), 0, b"c".to_string(),
        0, 10, 0, 0, 0, 0, &clock, scenario.ctx(),
    );
    destroy(cap);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = protocol::EFeeTooHigh)]
fun fee_is_capped() {
    let (mut scenario, clock) = setup();
    scenario.next_tx(ADMIN);
    let cap = scenario.take_from_sender<AdminCap>();
    let mut protocol = scenario.take_shared<Protocol>();
    protocol::set_fee_bps(&cap, &mut protocol, protocol::max_fee_bps() + 1);
    destroy(clock);
    abort 0xDEAD
}

// === Seal access policy ===

#[test]
fun pass_holder_is_approved() {
    let (mut scenario, clock) = setup();
    let drop_id = create_live(&mut scenario, &clock, 0, 10, 0);
    mint_as(&mut scenario, &clock, FAN, 0);

    scenario.next_tx(FAN);
    let pass = scenario.take_from_sender<Pass>();
    let d = scenario.take_shared<Drop>();
    drop::seal_approve_for_testing(id_with_suffix(drop_id, b"nonce"), &pass, &d);
    scenario.return_to_sender(pass);
    ts::return_shared(d);

    clock.destroy_for_testing();
    scenario.end();
}

#[test]
fun creator_is_approved() {
    let (mut scenario, clock) = setup();
    let drop_id = create(&mut scenario, &clock, 0, 10, 0, START, 0);

    scenario.next_tx(CREATOR);
    let cap = scenario.take_from_sender<CreatorCap>();
    let d = scenario.take_shared<Drop>();
    drop::seal_approve_creator_for_testing(id_with_suffix(drop_id, b""), &cap, &d);
    scenario.return_to_sender(cap);
    ts::return_shared(d);

    clock.destroy_for_testing();
    scenario.end();
}

#[test, expected_failure(abort_code = drop::ENoAccess)]
fun identity_must_be_prefixed_by_drop() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, 0, 10, 0);
    mint_as(&mut scenario, &clock, FAN, 0);

    scenario.next_tx(FAN);
    let pass = scenario.take_from_sender<Pass>();
    let d = scenario.take_shared<Drop>();
    drop::seal_approve_for_testing(b"someone-elses-identity-bytes-that-are-long", &pass, &d);
    abort 0xDEAD
}

#[test, expected_failure(abort_code = drop::ENoAccess)]
fun pass_of_other_drop_is_denied() {
    let (mut scenario, clock) = setup();
    let first = create_live(&mut scenario, &clock, 0, 10, 0);
    mint_as(&mut scenario, &clock, FAN, 0);
    let second = create(&mut scenario, &clock, 0, 10, 0, START, 0);

    // FAN holds a pass for `first` and tries to unlock `second`, using an
    // identity correctly prefixed with `second`.
    scenario.next_tx(FAN);
    let pass = scenario.take_from_sender<Pass>();
    assert!(drop::pass_drop_id(&pass) == first);
    let target = scenario.take_shared_by_id<Drop>(second);
    drop::seal_approve_for_testing(id_with_suffix(second, b"x"), &pass, &target);
    abort 0xDEAD
}

// === Royalties ===

#[test]
fun kiosk_resale_pays_creator_royalty() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, 0, 10, 0);
    mint_as(&mut scenario, &clock, FAN, 0);

    // FAN lists the pass for 10 SUI.
    scenario.next_tx(FAN);
    let pass = scenario.take_from_sender<Pass>();
    let pass_id = object::id(&pass);
    let (mut kiosk, kiosk_cap) = kiosk::new(scenario.ctx());
    kiosk.place_and_list(&kiosk_cap, pass, 10_000_000_000);

    // FAN2 buys it and settles the royalty rule.
    scenario.next_tx(FAN2);
    let policy = scenario.take_shared<TransferPolicy<Pass>>();
    let mut d = scenario.take_shared<Drop>();
    let (item, mut request) = kiosk.purchase<Pass>(
        pass_id,
        coin::mint_for_testing<SUI>(10_000_000_000, scenario.ctx()),
    );
    let due = royalty::amount_due(&d, 10_000_000_000);
    assert!(due == 1_000_000_000);
    royalty::pay(&policy, &mut request, &mut d, &item, coin::mint_for_testing(due, scenario.ctx()));
    policy.confirm_request(request);

    assert!(d.royalties_earned() == due);
    assert!(d.revenue_available() == due);

    transfer::public_transfer(item, FAN2);
    ts::return_shared(policy);
    ts::return_shared(d);
    destroy(kiosk);
    destroy(kiosk_cap);

    clock.destroy_for_testing();
    scenario.end();
}

#[test, expected_failure(abort_code = royalty::EWrongAmount)]
fun royalty_underpayment_is_rejected() {
    let (mut scenario, clock) = setup();
    create_live(&mut scenario, &clock, 0, 10, 0);
    mint_as(&mut scenario, &clock, FAN, 0);

    scenario.next_tx(FAN);
    let pass = scenario.take_from_sender<Pass>();
    let pass_id = object::id(&pass);
    let (mut kiosk, kiosk_cap) = kiosk::new(scenario.ctx());
    kiosk.place_and_list(&kiosk_cap, pass, 1_000);

    scenario.next_tx(FAN2);
    let policy = scenario.take_shared<TransferPolicy<Pass>>();
    let mut d = scenario.take_shared<Drop>();
    let (item, mut request) = kiosk.purchase<Pass>(pass_id, coin::mint_for_testing<SUI>(1_000, scenario.ctx()));
    let short: Coin<SUI> = coin::mint_for_testing(99, scenario.ctx());
    royalty::pay(&policy, &mut request, &mut d, &item, short);
    abort 0xDEAD
}
