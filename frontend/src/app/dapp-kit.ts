import { createDAppKit } from "@mysten/dapp-kit-react";
import { enokiWalletsInitializer } from "@mysten/enoki";
import { ENOKI, NETWORK, ZK_LOGIN_ENABLED } from "../lib/config.ts";
import { grpc } from "./clients.ts";

export const dAppKit = createDAppKit({
  networks: [NETWORK],
  defaultNetwork: NETWORK,
  createClient: () => grpc,
  slushWalletConfig: { appName: "PULSAR" },
  // In-browser throwaway wallet for local development and UI tests only.
  enableBurnerWallet: import.meta.env.DEV,
  // "Continue with Google" via zkLogin: a real Sui address from an OAuth
  // login, no extension, no seed phrase.
  walletInitializers: ZK_LOGIN_ENABLED
    ? [
        enokiWalletsInitializer({
          apiKey: ENOKI.apiKey,
          providers: { google: { clientId: ENOKI.googleClientId } },
        }),
      ]
    : [],
});

declare module "@mysten/dapp-kit-react" {
  interface Register {
    dAppKit: typeof dAppKit;
  }
}
