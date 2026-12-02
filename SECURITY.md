# Security

## Reporting a vulnerability

Please **don't** open a public issue. Use GitHub's private reporting: **Security → Report a vulnerability** on this repository. Include steps to reproduce, affected objects or transactions, and the impact. You'll get an acknowledgement within 72 hours.

## Scope

| Component | Notes |
| --- | --- |
| `move/` (`pulsar::protocol`, `drop`, `royalty`) | Testnet only. Not yet audited; an audit precedes mainnet |
| `frontend/api/` | Sponsorship allowlist, validation and rate limiting |
| `frontend/src/lib/seal.ts`, `walrus.ts` | Client-side encryption and storage |

## Design guarantees

- **Access control is enforced on-chain.** Seal key servers release keys only after dry-running `seal_approve`, which requires a `Pass` for the drop and an identity prefixed by the drop's object ID.
- **No secrets in client code.** Only `ENOKI_PRIVATE_KEY` is secret and it is read server-side. Anything prefixed `VITE_` is public by design.
- **Bounded sponsorship.** Only PULSAR's Move calls (plus `0x2::coin::zero`) can be sponsored, recipients are limited to the sender, and senders are rate limited.
- **Immutable releases.** A drop's content blob can't be changed after `publish`.

## Known limitations

- Decrypted content is, by nature, available to the pass holder's device. Seal prevents unauthorised access, not copying by an authorised holder.
- Walrus testnet storage is time-limited by epochs; mainnet drops should be stored for longer and renewed.
