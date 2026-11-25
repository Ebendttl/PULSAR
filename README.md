<div align="center">

# PULSAR

**Own the drop. Unlock the art.**

Creator drops on Sui for musicians, filmmakers and artists. Every release is encrypted with **Seal**, stored on **Walrus**, and unlocked only by fans who hold the pass on **Sui**.

[![CI](https://github.com/Ebendttl/PULSAR/actions/workflows/ci.yml/badge.svg)](https://github.com/Ebendttl/PULSAR/actions/workflows/ci.yml)
![Network](https://img.shields.io/badge/Sui-testnet-4da2ff)
![Move tests](https://img.shields.io/badge/Move%20tests-26%20passing-7cf7d4)
![License](https://img.shields.io/badge/license-MIT-f2efe8)

<img src="docs/screenshots/home.jpg" alt="PULSAR landing page with the live pulsar visual and on-chain stats" width="100%" />

</div>

---

## The problem

Lagos creators go viral every day. Getting paid is the hard part. A track blows up on social media, gets ripped and reposted within hours, and the artist sees none of it. Platforms take large cuts and pay out slowly. Fans who would gladly pay the artist directly have no simple way to do it, and most don't own crypto.

## What PULSAR does

A creator uploads cover art and the full work: a track, a short film, a photo set, a zine. PULSAR **encrypts the work in the browser with Seal**, stores the ciphertext on **Walrus**, and lists a limited run of numbered **passes** on Sui. A fan who collects a pass can unlock the work, forever, on any device. Nobody else can, including PULSAR.

| For fans | For creators |
| --- | --- |
| Collect a numbered pass in one tap | Launch a drop in about two minutes |
| Unlock and play the work instantly, decrypted on-device | Keep **97.5%** of every primary sale (fee capped on-chain at 10%) |
| Own it in your wallet; resell it on Kiosk marketplaces | Earn a royalty you choose (up to 20%) on every resale |
| Optional Google sign-in (zkLogin) and sponsored gas | Withdraw any time; pause a drop; schedule an opening |

## See it

<table>
<tr>
<td width="50%"><img src="docs/screenshots/explore.jpg" alt="Explore page listing drops discovered from on-chain events" /></td>
<td width="50%"><img src="docs/screenshots/drop.jpg" alt="Drop page with price, supply and collect button" /></td>
</tr>
<tr>
<td><img src="docs/screenshots/unlock.jpg" alt="Decrypted artwork shown after unlocking with a pass" /></td>
<td><img src="docs/screenshots/studio.jpg" alt="Creator studio with sales KPIs and withdraw controls" /></td>
</tr>
</table>

## Live on Sui testnet

| Object | ID |
| --- | --- |
| Package | [`0xbd5d…d20a`](https://suiscan.xyz/testnet/object/0xbd5d2a06da01fc3d67da8df2e9487fbe1437c1321795962d267d6925c669d20a) |
| Protocol (shared) | [`0x5aca…f82c`](https://suiscan.xyz/testnet/object/0x5aca00726431fe549740c97324d554cb24357dd943cf74b592b29a748b73f82c) |
| `TransferPolicy<Pass>` | [`0x9dd1…2a7e`](https://suiscan.xyz/testnet/object/0x9dd17d8002e7aeb9e173a2f02bdc1a6cd145b050d8237fae2834888bbd532a7e) |

Five demo drops are live, with original procedural art, a synthesised Amapiano-style track and original prose (see [`scripts/demo_assets.py`](frontend/scripts/demo_assets.py)). No mints were faked: every collect you see on the site is real.

## How it works

```mermaid
sequenceDiagram
    autonumber
    actor C as Creator
    participant App as PULSAR app
    participant W as Walrus
    participant Sui as Sui (pulsar::drop)
    participant Seal as Seal key servers
    actor F as Fan

    C->>App: cover + work + price/supply/royalty
    App->>W: upload cover (public)
    App->>Sui: create_drop → Drop (shared) + CreatorCap
    App->>App: Seal-encrypt work, identity = dropId ‖ nonce
    App->>W: upload ciphertext
    App->>Sui: publish(cap, drop, blobId) → live

    F->>Sui: mint(drop, payment) → Pass #n
    Note over Sui: 2.5% → Protocol, 97.5% → drop revenue
    F->>App: Unlock
    App->>Seal: session key + seal_approve(id, pass, drop)
    Seal->>Sui: dry-run seal_approve
    Sui-->>Seal: ok (sender owns a pass for this drop)
    Seal-->>App: key shares (2-of-2)
    App->>W: fetch ciphertext
    App-->>F: decrypt locally and play
```

## Built on the Sui stack

| Piece | How PULSAR uses it |
| --- | --- |
| **Sui Move** | `pulsar::drop` is a drop factory: editions, schedules (on-chain `Clock`), per-wallet limits, exact-payment mints, pause, withdraw, and events for indexing. `pulsar::protocol` holds a capped fee and lifetime stats. |
| **Seal** | `seal_approve` releases keys only if the caller owns a `Pass` for that drop **and** the identity is prefixed by the drop's ID, so a pass for one drop can never unlock another. Creators preview their own work via `seal_approve_creator`. |
| **Walrus** | Covers and ciphertexts live on Walrus. Uploads fail over across seven independent testnet publishers (Mysten's public one ran out of WAL), and the `Blob` object is sent to the creator's address. |
| **Kiosk** | `pulsar::royalty` adds a `TransferPolicy<Pass>` rule that charges each drop's own `royalty_bps` on resales and pays it into the drop's revenue. |
| **zkLogin (Enoki)** | Optional "Continue with Google" wallet. Enabled by setting two env vars. |
| **Sponsored transactions** | Optional `/api/sponsor` endpoint (Enoki). It only sponsors PULSAR's own Move calls, rate limits each sender, and falls back to self-paid gas if unavailable. |
| **gRPC + GraphQL** | Public fullnodes no longer serve JSON-RPC. Objects are read over gRPC and decoded from BCS; drop discovery and mint feeds come from GraphQL event queries. |

## Business model

* **Protocol fee:** 2.5% of every primary sale, enforced in Move and hard-capped at 10%, so creators know the worst case.
* **Creator-set royalties:** collected on-chain on resales, 0–20%, set per drop.
* **Room to grow:** featured placements, fiat on-ramps for fans, and label/collective tooling (see [ROADMAP.md](ROADMAP.md)).

## Security model

* **No secrets in the browser.** The v1 app shipped a sponsor API key in its JavaScript bundle. v2 uploads directly to public Walrus publishers, and the only secret (`ENOKI_PRIVATE_KEY`) lives server-side.
* **Access control is on-chain.** Seal key servers decide by dry-running `seal_approve` against the chain, not by trusting the app.
* **One `SealClient` per account.** The SDK caches derived keys, so the app never shares a client across wallet switches. The live e2e test verifies a non-holder is denied.
* **Bounded sponsorship.** An allowlist of Move call targets, recipient restriction, and per-sender rate limits.
* **Immutable content.** `publish` is one-shot: once live, a drop's content can't be swapped from under its collectors.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full design and [SECURITY.md](SECURITY.md) to report an issue.

## Quickstart

Requires Node 22+. Contract IDs default to the testnet deployment above, so no configuration is needed.

```bash
cd frontend
npm install
npm run dev        # app + API routes on http://localhost:5173
```

Optional features are switched on by environment variables (see [`frontend/.env.example`](frontend/.env.example)):

| Variable | Enables |
| --- | --- |
| `VITE_ENOKI_API_KEY`, `VITE_GOOGLE_CLIENT_ID` | Google sign-in via zkLogin |
| `ENOKI_PRIVATE_KEY` (server only) | Gas sponsorship |

## Testing

| Suite | Command | What it covers |
| --- | --- | --- |
| Move unit tests (26) | `cd move && sui move test` | fee split, editions, schedule, supply and wallet limits, payment, cap ownership, Seal policy, kiosk royalties |
| App unit tests (36) | `cd frontend && npm test` | BCS decoding, formatting, form validation vs. on-chain limits, Seal identity, Walrus failover, API guards |
| Live end-to-end | `cd frontend && node scripts/e2e.ts` | real testnet: upload → create → encrypt → publish → mint → holder decrypts → stranger denied |

CI runs the Move and app suites on every push.

## Repository

```
move/                  Sui Move package (protocol, drop, royalty) + tests
frontend/
  src/lib/             chain, storage and crypto logic (shared by app and scripts)
  src/pages/           Home, Explore, Drop, Create, Studio, Vault
  src/components/      design system, pulsar canvas, media viewer
  api/                 Vercel functions: health, sponsor, execute
  scripts/             publish, seed, e2e, demo asset generator
deployments/           published object IDs per network
```

## Deploy

Vercel, with **Root Directory** set to `frontend`. `vercel.json` handles SPA routing and the `/api` functions. Details in [DEPLOYMENT.md](DEPLOYMENT.md).

## License

[MIT](LICENSE)
