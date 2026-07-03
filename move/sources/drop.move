/// Drops and collector passes.
///
/// A creator launches a `Drop`: public cover art plus a private payload
/// (a song, film, photo set...) that is encrypted client-side with Seal and
/// stored on Walrus. Fans buy a `Pass`, and holding that pass is the only
/// way to obtain the Seal decryption keys, via `seal_approve` below.
///
/// Lifecycle:
///   1. `create_drop`  shares a draft `Drop` and gives the creator a `CreatorCap`.
///   2. The client encrypts the payload under an identity prefixed with the
///      drop's object ID, then uploads the ciphertext to Walrus.
///   3. `publish` attaches the blob and makes the drop mintable. Content is
///      immutable from then on, which is a promise to collectors.
module pulsar::drop;

use pulsar::protocol::Protocol;
use std::string::String;
use sui::balance::{Self, Balance};
use sui::clock::Clock;
use sui::coin::{Self, Coin};
use sui::display;
use sui::event;
use sui::package;
use sui::sui::SUI;
use sui::table::{Self, Table};

// === Constants ===

const STATUS_DRAFT: u8 = 0;
const STATUS_LIVE: u8 = 1;

const MAX_CATEGORY: u8 = 5;
const MAX_TITLE_LEN: u64 = 80;
const MAX_ARTIST_LEN: u64 = 60;
const MAX_DESCRIPTION_LEN: u64 = 1_000;
const MAX_SUPPLY: u64 = 100_000;
/// Secondary-sale royalties are capped at 20%.
const MAX_ROYALTY_BPS: u64 = 2_000;

// === Errors ===

const EInvalidTitle: u64 = 0;
const EInvalidArtist: u64 = 1;
const EInvalidDescription: u64 = 2;
const EInvalidCategory: u64 = 3;
const EInvalidSupply: u64 = 4;
const EInvalidRoyalty: u64 = 5;
const EInvalidSchedule: u64 = 6;
const EInvalidWalletLimit: u64 = 7;
const EWrongCap: u64 = 8;
const EAlreadyPublished: u64 = 9;
const EEmptyBlob: u64 = 10;
const ENotLive: u64 = 11;
const EPaused: u64 = 12;
const ENotStarted: u64 = 13;
const EEnded: u64 = 14;
const ESoldOut: u64 = 15;
const EWrongPayment: u64 = 16;
const EWalletLimitReached: u64 = 17;
const ENoAccess: u64 = 18;

// === Structs ===

/// One-time witness, used to claim the Publisher for `Pass` Display.
public struct DROP has drop {}

public struct Drop has key {
    id: UID,
    creator: address,
    title: String,
    artist: String,
    description: String,
    category: u8,
    cover_blob_id: String,
    content_blob_id: String,
    content_type: String,
    content_size: u64,
    price: u64,
    supply: u64,
    minted: u64,
    per_wallet_limit: u64,
    starts_at_ms: u64,
    ends_at_ms: u64,
    royalty_bps: u64,
    status: u8,
    paused: bool,
    created_at_ms: u64,
    revenue: Balance<SUI>,
    gross_sales: u64,
    royalties_earned: u64,
    collectors: u64,
    mints_by: Table<address, u64>,
}

public struct CreatorCap has key, store {
    id: UID,
    drop_id: ID,
}

public struct Pass has key, store {
    id: UID,
    drop_id: ID,
    edition: u64,
    title: String,
    artist: String,
    cover_blob_id: String,
    minted_at_ms: u64,
}

// === Events ===

public struct DropCreated has copy, drop {
    drop_id: ID,
    creator: address,
    title: String,
    artist: String,
    category: u8,
    price: u64,
    supply: u64,
    starts_at_ms: u64,
}

public struct DropPublished has copy, drop {
    drop_id: ID,
    content_blob_id: String,
}

public struct PassMinted has copy, drop {
    drop_id: ID,
    pass_id: ID,
    buyer: address,
    edition: u64,
    price: u64,
    fee: u64,
    timestamp_ms: u64,
}

public struct RevenueWithdrawn has copy, drop {
    drop_id: ID,
    amount: u64,
    recipient: address,
}

public struct DropPauseToggled has copy, drop {
    drop_id: ID,
    paused: bool,
}

// === Init ===

fun init(otw: DROP, ctx: &mut TxContext) {
    let publisher = package::claim(otw, ctx);

    let mut pass_display = display::new<Pass>(&publisher, ctx);
    pass_display.add(b"name".to_string(), b"{title} · Pass #{edition}".to_string());
    pass_display.add(
        b"description".to_string(),
        b"Collector pass for \"{title}\" by {artist}. Unlocks Seal-encrypted content on PULSAR.".to_string(),
    );
    pass_display.add(
        b"image_url".to_string(),
        b"https://aggregator.walrus-testnet.walrus.space/v1/blobs/{cover_blob_id}".to_string(),
    );
    pass_display.add(b"project_url".to_string(), b"https://github.com/Ebendttl/PULSAR".to_string());
    pass_display.add(b"creator".to_string(), b"{artist}".to_string());
    pass_display.update_version();

    transfer::public_transfer(publisher, ctx.sender());
    transfer::public_transfer(pass_display, ctx.sender());
}

// === Creator API ===

/// Creates a draft drop. It cannot be minted until `publish` attaches content.
public fun create_drop(
    protocol: &mut Protocol,
    title: String,
    artist: String,
    description: String,
    category: u8,
    cover_blob_id: String,
    price: u64,
    supply: u64,
    per_wallet_limit: u64,
    starts_at_ms: u64,
    ends_at_ms: u64,
    royalty_bps: u64,
    clock: &Clock,
    ctx: &mut TxContext,
): CreatorCap {
    assert!(title.length() > 0 && title.length() <= MAX_TITLE_LEN, EInvalidTitle);
    assert!(artist.length() > 0 && artist.length() <= MAX_ARTIST_LEN, EInvalidArtist);
    assert!(description.length() <= MAX_DESCRIPTION_LEN, EInvalidDescription);
    assert!(category <= MAX_CATEGORY, EInvalidCategory);
    assert!(cover_blob_id.length() > 0, EEmptyBlob);
    assert!(supply > 0 && supply <= MAX_SUPPLY, EInvalidSupply);
    assert!(royalty_bps <= MAX_ROYALTY_BPS, EInvalidRoyalty);
    assert!(per_wallet_limit <= supply, EInvalidWalletLimit);
    assert!(ends_at_ms == 0 || ends_at_ms > starts_at_ms, EInvalidSchedule);

    let drop = Drop {
        id: object::new(ctx),
        creator: ctx.sender(),
        title,
        artist,
        description,
        category,
        cover_blob_id,
        content_blob_id: b"".to_string(),
        content_type: b"".to_string(),
        content_size: 0,
        price,
        supply,
        minted: 0,
        per_wallet_limit,
        starts_at_ms,
        ends_at_ms,
        royalty_bps,
        status: STATUS_DRAFT,
        paused: false,
        created_at_ms: clock.timestamp_ms(),
        revenue: balance::zero(),
        gross_sales: 0,
        royalties_earned: 0,
        collectors: 0,
        mints_by: table::new(ctx),
    };
    let drop_id = object::id(&drop);

    event::emit(DropCreated {
        drop_id,
        creator: drop.creator,
        title: drop.title,
        artist: drop.artist,
        category,
        price,
        supply,
        starts_at_ms,
    });

    protocol.record_drop();
    transfer::share_object(drop);
    CreatorCap { id: object::new(ctx), drop_id }
}

/// Attaches the Seal-encrypted Walrus blob and makes the drop live. One-shot.
public fun publish(
    cap: &CreatorCap,
    drop: &mut Drop,
    content_blob_id: String,
    content_type: String,
    content_size: u64,
) {
    assert!(cap.drop_id == object::id(drop), EWrongCap);
    assert!(drop.status == STATUS_DRAFT, EAlreadyPublished);
    assert!(content_blob_id.length() > 0, EEmptyBlob);

    drop.content_blob_id = content_blob_id;
    drop.content_type = content_type;
    drop.content_size = content_size;
    drop.status = STATUS_LIVE;

    event::emit(DropPublished { drop_id: object::id(drop), content_blob_id });
}

public fun set_paused(cap: &CreatorCap, drop: &mut Drop, paused: bool) {
    assert!(cap.drop_id == object::id(drop), EWrongCap);
    drop.paused = paused;
    event::emit(DropPauseToggled { drop_id: object::id(drop), paused });
}

/// Withdraws all primary-sale revenue and royalties earned so far.
public fun withdraw(cap: &CreatorCap, drop: &mut Drop, ctx: &mut TxContext): Coin<SUI> {
    assert!(cap.drop_id == object::id(drop), EWrongCap);
    let amount = drop.revenue.value();
    event::emit(RevenueWithdrawn { drop_id: object::id(drop), amount, recipient: ctx.sender() });
    coin::from_balance(drop.revenue.withdraw_all(), ctx)
}

// === Collector API ===

/// Buys the next edition. `payment` must equal the drop price exactly.
public fun mint(
    drop: &mut Drop,
    protocol: &mut Protocol,
    payment: Coin<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
): Pass {
    assert!(drop.status == STATUS_LIVE, ENotLive);
    assert!(!drop.paused, EPaused);
    let now = clock.timestamp_ms();
    assert!(now >= drop.starts_at_ms, ENotStarted);
    assert!(drop.ends_at_ms == 0 || now < drop.ends_at_ms, EEnded);
    assert!(drop.minted < drop.supply, ESoldOut);
    assert!(payment.value() == drop.price, EWrongPayment);

    let buyer = ctx.sender();
    let owned = if (drop.mints_by.contains(buyer)) *drop.mints_by.borrow(buyer) else 0;
    assert!(drop.per_wallet_limit == 0 || owned < drop.per_wallet_limit, EWalletLimitReached);
    if (owned == 0) {
        drop.mints_by.add(buyer, 1);
        drop.collectors = drop.collectors + 1;
    } else {
        *drop.mints_by.borrow_mut(buyer) = owned + 1;
    };

    let price = drop.price;
    let mut funds = payment.into_balance();
    let fee = protocol.take_fee(&mut funds);
    drop.revenue.join(funds);
    drop.minted = drop.minted + 1;
    drop.gross_sales = drop.gross_sales + price;
    protocol.record_mint(price);

    let pass = Pass {
        id: object::new(ctx),
        drop_id: object::id(drop),
        edition: drop.minted,
        title: drop.title,
        artist: drop.artist,
        cover_blob_id: drop.cover_blob_id,
        minted_at_ms: now,
    };

    event::emit(PassMinted {
        drop_id: pass.drop_id,
        pass_id: object::id(&pass),
        buyer,
        edition: pass.edition,
        price,
        fee,
        timestamp_ms: now,
    });

    pass
}

// === Seal access policy ===
//
// Seal key servers dry-run these functions before releasing key shares.
// The identity must be prefixed with the drop ID, so a key minted for one
// drop can never unlock another, even if an attacker reuses its identity.

entry fun seal_approve(id: vector<u8>, pass: &Pass, drop: &Drop) {
    assert!(pass.drop_id == object::id(drop), ENoAccess);
    assert!(is_drop_identity(&id, drop), ENoAccess);
}

entry fun seal_approve_creator(id: vector<u8>, cap: &CreatorCap, drop: &Drop) {
    assert!(cap.drop_id == object::id(drop), ENoAccess);
    assert!(is_drop_identity(&id, drop), ENoAccess);
}

fun is_drop_identity(id: &vector<u8>, drop: &Drop): bool {
    let prefix = object::id_to_bytes(&object::id(drop));
    let len = prefix.length();
    if (id.length() < len) return false;
    let mut i = 0;
    while (i < len) {
        if (id[i] != prefix[i]) return false;
        i = i + 1;
    };
    true
}

// === Package API (called by `royalty`) ===

public(package) fun deposit_royalty(drop: &mut Drop, royalty: Balance<SUI>) {
    drop.royalties_earned = drop.royalties_earned + royalty.value();
    drop.revenue.join(royalty);
}

// === Views ===

public fun creator(drop: &Drop): address { drop.creator }

public fun price(drop: &Drop): u64 { drop.price }

public fun supply(drop: &Drop): u64 { drop.supply }

public fun minted(drop: &Drop): u64 { drop.minted }

public fun collectors(drop: &Drop): u64 { drop.collectors }

public fun royalty_bps(drop: &Drop): u64 { drop.royalty_bps }

public fun royalties_earned(drop: &Drop): u64 { drop.royalties_earned }

public fun revenue_available(drop: &Drop): u64 { drop.revenue.value() }

public fun gross_sales(drop: &Drop): u64 { drop.gross_sales }

public fun is_live(drop: &Drop): bool { drop.status == STATUS_LIVE }

public fun is_paused(drop: &Drop): bool { drop.paused }

public fun content_blob_id(drop: &Drop): String { drop.content_blob_id }

public fun mints_of(drop: &Drop, owner: address): u64 {
    if (drop.mints_by.contains(owner)) *drop.mints_by.borrow(owner) else 0
}

public fun cap_drop_id(cap: &CreatorCap): ID { cap.drop_id }

public fun pass_drop_id(pass: &Pass): ID { pass.drop_id }

public fun pass_edition(pass: &Pass): u64 { pass.edition }

// === Test helpers ===

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(DROP {}, ctx);
}

#[test_only]
public fun seal_approve_for_testing(id: vector<u8>, pass: &Pass, drop: &Drop) {
    seal_approve(id, pass, drop);
}

#[test_only]
public fun seal_approve_creator_for_testing(id: vector<u8>, cap: &CreatorCap, drop: &Drop) {
    seal_approve_creator(id, cap, drop);
}
