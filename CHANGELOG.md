# Changelog

## 2.0.0 (2026-12-02)

A ground-up rebuild: from a single-collection NFT minter to a creator drop platform.

### Contracts
- New `protocol`, `drop` and `royalty` modules replace `launchpad`.
- Any creator can launch drops with schedules, per-wallet limits, exact-payment mints, pause and withdrawals.
- Seal access policy that checks pass ownership and drop-ID identity prefixes.
- Kiosk `TransferPolicy<Pass>` royalty rule.
- Indexable events; capped protocol fee; Display V2 via `display_registry`.
- 26 Move unit tests.

### App
- New identity and design system; mobile-first layout with a bottom tab bar.
- Home, Explore, Drop, Create, Studio and Vault, all driven by live chain data.
- In-browser Seal encryption and decryption; media viewer with an audio visualiser.
- Walrus uploads with publisher failover; no API keys in the bundle.
- Migrated from JSON-RPC (no longer served by public fullnodes) to gRPC and GraphQL.
- Optional zkLogin and Enoki sponsorship through Vercel functions.
- 36 unit tests, a live end-to-end script, CI.

### Removed
- Fake "live system feed" and hardcoded demo NFTs.
- Committed `node_modules`, build output and the embedded sponsor key.

## 1.0.0 (2026-05-21)
- Single PULSAR collection (31 supply) minted with images uploaded via a Walrus sponsor API.
