import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { NETWORK, RPC } from "../lib/config.ts";

/** Objects, balances and execution. Public fullnodes no longer serve JSON-RPC. */
export const grpc = new SuiGrpcClient({ network: NETWORK, baseUrl: RPC.grpc });

/** Event history: the GraphQL indexer returns complete, ordered pages. */
export const graphql = new SuiGraphQLClient({ network: NETWORK, url: RPC.graphql });
