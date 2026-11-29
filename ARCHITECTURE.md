# Architecture

PULSAR has three layers: Move contracts on Sui, a static React app, and three optional serverless functions. The app talks to Sui, Walrus and Seal directly. The functions exist only to hold a sponsorship secret.

```mermaid
flowchart LR
    subgraph Browser
      UI[React app]
      LIB[src/lib<br/>BCS · PTBs · Seal · Walrus]
    end
    subgraph Vercel
      API[/api/sponsor · /api/execute · /api/health/]
    end
    UI --> LIB
    LIB -- gRPC --> FN[Sui fullnode]
    LIB -- GraphQL --> IDX[Sui GraphQL indexer]
    LIB -- PUT/GET --> WAL[Walrus publishers + aggregator]
    LIB -- fetch keys --> SEAL[Seal key servers]
    SEAL -- dry-run seal_approve --> FN
    UI -. optional .-> API -- Enoki --> FN
```

## Move package (`move/`)

### `pulsar::protocol`

A shared `Protocol` object holds the fee in basis points (default 250, max 1,000), accrued fees, and lifetime counters (`total_drops`, `total_passes`, `total_volume`). `AdminCap` can change the fee within the cap and withdraw fees. The `drop` module calls `take_fee`, `record_drop` and `record_mint`, which are `public(package)`.

### `pulsar::drop`

| Object | Ownership | Purpose |
| --- | --- | --- |
| `Drop` | shared | Metadata, Walrus blob IDs, economics, schedule, revenue balance, per-wallet mint table |
| `CreatorCap` | owned by creator | Authorises `publish`, `set_paused`, `withdraw`, `seal_approve_creator` for one drop |
| `Pass` | owned by fan (`key + store`) | Edition number, drop ID, display fields; the access key |

**Lifecycle**

1. `create_drop` validates every input (lengths, category, supply 1–100,000, royalty ≤ 20%, wallet limit ≤ supply, end after start), shares a draft `Drop`, and returns a `CreatorCap`.
2. The client encrypts the work under an identity that starts with the drop's object ID. This is why creation and publishing are two transactions: the ID doesn't exist until the first one lands.
3. `publish` attaches the ciphertext blob and flips the drop live. It can only happen once.
4. `mint` checks live, not paused, inside the schedule, supply remaining, **exact** payment, and the wallet limit. It splits the fee, records the collector, and returns the `Pass` so it composes in PTBs.

**Events:** `DropCreated`, `DropPublished`, `PassMinted`, `RevenueWithdrawn`, `DropPauseToggled`. The app discovers drops and builds feeds and sales charts from these, with no database.

**Seal policy**

```move
entry fun seal_approve(id: vector<u8>, pass: &Pass, drop: &Drop) {
    assert!(pass.drop_id == object::id(drop), ENoAccess);
    assert!(is_drop_identity(&id, drop), ENoAccess);
}
```

The identity-prefix check is essential. Without it, an attacker could create their own drop, mint its pass, and present it alongside someone else's identity bytes. Pass ownership itself is enforced by Sui: an owned object can only be an input to a transaction whose sender owns it, and Seal dry-runs with the session-key address as sender.

**Display.** Display V1 (`display::new`) now aborts on-chain, so `init` only claims the `Publisher`. The deploy script registers a Display V2 object through `0x2::display_registry`.

### `pulsar::royalty`

`init` claims a second `Publisher` via its own one-time witness. That is valid because publishers are per-package, and it avoids a module dependency cycle. It creates a shared `TransferPolicy<Pass>` with a rule whose `pay` function:

* asserts the request's item is the given `Pass` and that the pass belongs to the given `Drop`
* charges `paid × drop.royalty_bps / 10,000`, which must be exact
* deposits into the drop's revenue and adds the receipt

## App (`frontend/`)

### `src/lib`: logic with no React

| Module | Responsibility |
| --- | --- |
| `config.ts` | Network, contract IDs (defaulting to `deployments/testnet.json`), Walrus publishers, Seal servers |
| `bcs.ts`, `models.ts` | BCS layouts mirroring Move structs; decoded models; `dropPhase` mirrors `mint`'s rules |
| `transactions.ts` | PTB builders. Mint payment uses `coinWithBalance`, which works whether or not gas is sponsored |
| `queries.ts` | gRPC object reads, GraphQL event queries |
| `seal.ts` | Identity construction, encryption, session keys, `seal_approve` transaction kinds for decryption |
| `walrus.ts` | Upload with publisher rotation and failover, owner-directed Blob objects |
| `launchForm.ts` | Validation that mirrors on-chain limits, including UTF-8 byte lengths |

The same modules power `scripts/e2e.ts` and `scripts/seed.ts` (Node 22 runs TypeScript directly), so the live end-to-end test exercises the exact code the UI uses.

### Hooks

* `useExecute`: sponsored path (build kind → `/api/sponsor` → wallet signs → `/api/execute`) with automatic self-pay fallback. A user rejection is never silently retried.
* `useLaunch`: cover → create → encrypt → store → publish, with per-step progress. Steps 3–5 are reusable, so the Studio can finish a draft whose launch was interrupted.
* `useUnlock`: one `SealClient` per account, cached session key, decrypts to an object URL.

### The pulsar visual

`PulsarCanvas` projects two beams swept around a tilted rotation axis (52° magnetic inclination). A beam that swings toward the viewer shortens and flares, which is the real pulsar mechanism. `useMints` dispatches a pulse event for every new on-chain `PassMinted`, and each one emits a shockwave ring. The canvas pauses offscreen and respects `prefers-reduced-motion`.

## API (`frontend/api/`)

Web-standard handlers (`GET`/`POST` exports), run by Vercel in production and by a Vite middleware in development.

| Route | Behaviour |
| --- | --- |
| `GET /api/health` | `{ ok, network, sponsorship }` |
| `POST /api/sponsor` | `{ sender, transactionKindBytes }` → Enoki sponsored `{ bytes, digest }`. Allowlisted targets, recipient restricted to sender, 20 requests per 10 minutes per sender |
| `POST /api/execute` | `{ digest, signature }` → executes the sponsored transaction |

Without `ENOKI_PRIVATE_KEY`, sponsor and execute return `501` and the app pays gas from the user's wallet.

## Known limits (testnet)

* Files up to 10 MB, a practical limit of public Walrus publishers.
* Mint feeds read the latest 50 `PassMinted` events; an indexer is on the roadmap for scale.
* The sponsor rate limiter is per serverless instance; Enoki's own quotas are the backstop.
