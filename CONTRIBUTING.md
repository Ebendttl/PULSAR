# Contributing

Thanks for helping build PULSAR.

## Setup

```bash
git clone https://github.com/Ebendttl/PULSAR.git
cd PULSAR/frontend
npm install
npm run dev
```

For Move work, install the [Sui CLI](https://docs.sui.io/guides/developer/getting-started/sui-install).

## Before you open a PR

```bash
cd move && sui move test          # Move unit tests
cd frontend && npm run typecheck  # TypeScript
cd frontend && npm test           # app unit tests
```

If you touch the chain, storage or Seal code, also run the live check against testnet (it needs a funded key; see `scripts/signer.ts`):

```bash
cd frontend && node scripts/e2e.ts
```

## Conventions

- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(move): …`, `fix(app): …`, `test(api): …`.
- **Branches:** `feat/…`, `fix/…`, `docs/…` off `main`.
- **Move:** 2024 edition, method syntax, `public(package)` for cross-module internals, one error constant per failure mode, tests for every abort path.
- **App:** chain logic lives in `src/lib` (no React) so scripts can reuse it. Read models from BCS, not JSON.
- **Honesty:** never show fabricated data in the UI. Every number should be verifiable on-chain.

By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
