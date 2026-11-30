# Deployment

## App (Vercel)

1. Import the repository in Vercel and set **Root Directory** to `frontend`. The framework preset (Vite) is read from `vercel.json`.
2. Optional environment variables:

   | Variable | Scope | Purpose |
   | --- | --- | --- |
   | `VITE_ENOKI_API_KEY` | client | Enoki **public** key for Google sign-in |
   | `VITE_GOOGLE_CLIENT_ID` | client | Google OAuth client ID (add your Vercel domain as an authorised origin and redirect URI) |
   | `ENOKI_PRIVATE_KEY` | **server only** | Enoki **private** key for `/api/sponsor`; never prefix with `VITE_` |
   | `VITE_PACKAGE_ID`, `VITE_PROTOCOL_ID` | client + server | Only if you deploy your own contracts |

3. Deploy. `vercel.json` rewrites every non-`/api` path to `index.html` and serves hashed assets with immutable caching.

In the Enoki portal, allow the app's domain, enable sponsorship on testnet, and keep the sponsored targets aligned with `ALLOWED_TARGETS` in `api/sponsor.ts`.

> Any `VITE_*` variable is compiled into public JavaScript. Only `ENOKI_PRIVATE_KEY` is secret.

## Contracts

The package is already live on testnet (see `deployments/testnet.json`). To publish your own:

```bash
cd frontend
node scripts/publish.ts testnet     # signs with SUI_PRIVATE_KEY or the active Sui CLI key
```

The script compiles with the Sui CLI, publishes over gRPC, registers the `Pass` Display V2 object, and writes the new IDs to `deployments/testnet.json`. The app and `api/sponsor.ts` (`DEFAULT_PACKAGE_ID`; a unit test guards drift) pick them up.

## Demo content

```bash
python3 scripts/demo_assets.py ./demo-assets   # original art, audio, text
node scripts/seed.ts ./demo-assets             # launches five drops
```

## Verify a deployment

```bash
node scripts/e2e.ts    # live: upload, create, encrypt, publish, mint, decrypt, deny
```
