// Network, contract and storage configuration.
//
// Contract IDs default to the committed testnet deployment so the app runs
// with zero setup; VITE_* env vars override them for other deployments.
import deployment from "../../../deployments/testnet.json" with { type: "json" };

const env: Record<string, string | undefined> =
  (import.meta as { env?: Record<string, string | undefined> }).env ?? process.env;

export type Network = "testnet" | "mainnet";

export const NETWORK = (env.VITE_SUI_NETWORK ?? "testnet") as Network;

export const CONTRACT = {
  packageId: env.VITE_PACKAGE_ID ?? deployment.packageId,
  protocolId: env.VITE_PROTOCOL_ID ?? deployment.protocolId,
  transferPolicyId: env.VITE_TRANSFER_POLICY_ID ?? deployment.transferPolicyId,
} as const;

export const CLOCK_ID = "0x6";

export const TYPES = {
  drop: `${CONTRACT.packageId}::drop::Drop`,
  pass: `${CONTRACT.packageId}::drop::Pass`,
  creatorCap: `${CONTRACT.packageId}::drop::CreatorCap`,
  dropCreated: `${CONTRACT.packageId}::drop::DropCreated`,
  passMinted: `${CONTRACT.packageId}::drop::PassMinted`,
} as const;

export const RPC = {
  grpc: env.VITE_SUI_GRPC_URL ?? `https://fullnode.${NETWORK}.sui.io:443`,
  graphql: env.VITE_SUI_GRAPHQL_URL ?? `https://graphql.${NETWORK}.sui.io/graphql`,
} as const;

// Walrus: uploads fail over across independent community publishers, so a
// single operator running out of WAL (as Mysten's public one has) never
// blocks a creator.
export const WALRUS = {
  aggregator: env.VITE_WALRUS_AGGREGATOR ?? "https://aggregator.walrus-testnet.walrus.space",
  publishers: (
    env.VITE_WALRUS_PUBLISHERS ??
    [
      "https://walrus-testnet-publisher.stakely.io",
      "https://walrus-testnet-publisher.nodes.guru",
      "https://sui-walrus-testnet-publisher.bwarelabs.com",
      "https://walrus-testnet-publisher.redundex.com",
      "https://wal-publisher-testnet.staketab.org",
      "https://walrus-testnet-publisher.chainbase.online",
      "https://testnet-publisher.walrus.graphyte.dev",
      "https://publisher.walrus-testnet.walrus.space",
    ].join(",")
  )
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean),
  epochs: Number(env.VITE_WALRUS_EPOCHS ?? 50),
  maxBytes: 10 * 1024 * 1024,
} as const;

// Seal: Mysten's open-mode testnet key servers (verified on chain), 2-of-2.
export const SEAL = {
  servers: (
    env.VITE_SEAL_SERVERS ??
    "0x73d05d62c18d9374e3ea529e8e0ed6161da1a141a94d3f76ae3fe4e99356db75,0xf5d14a81a982144ae441cd7d64b09027f116a468bd36e7eca494f750591623c8"
  )
    .split(",")
    .map((objectId) => ({ objectId: objectId.trim(), weight: 1 })),
  threshold: Number(env.VITE_SEAL_THRESHOLD ?? 2),
  sessionTtlMin: 30,
} as const;

export const ENOKI = {
  apiKey: env.VITE_ENOKI_API_KEY ?? "",
  googleClientId: env.VITE_GOOGLE_CLIENT_ID ?? "",
} as const;

export const ZK_LOGIN_ENABLED = Boolean(ENOKI.apiKey && ENOKI.googleClientId);

export const EXPLORER = `https://suiscan.xyz/${NETWORK}`;

export const CATEGORIES = ["Music", "Film", "Art", "Photography", "Writing", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];
