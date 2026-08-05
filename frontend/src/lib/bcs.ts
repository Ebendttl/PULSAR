// BCS layouts mirroring the Move structs field-for-field. The core client
// returns raw BCS, which (unlike JSON) is identical across gRPC and GraphQL.
import { bcs } from "@mysten/sui/bcs";

const UID = bcs.Address;
const Balance = bcs.struct("Balance", { value: bcs.u64() });
const Table = bcs.struct("Table", { id: UID, size: bcs.u64() });

export const DropBcs = bcs.struct("Drop", {
  id: UID,
  creator: bcs.Address,
  title: bcs.string(),
  artist: bcs.string(),
  description: bcs.string(),
  category: bcs.u8(),
  cover_blob_id: bcs.string(),
  content_blob_id: bcs.string(),
  content_type: bcs.string(),
  content_size: bcs.u64(),
  price: bcs.u64(),
  supply: bcs.u64(),
  minted: bcs.u64(),
  per_wallet_limit: bcs.u64(),
  starts_at_ms: bcs.u64(),
  ends_at_ms: bcs.u64(),
  royalty_bps: bcs.u64(),
  status: bcs.u8(),
  paused: bcs.bool(),
  created_at_ms: bcs.u64(),
  revenue: Balance,
  gross_sales: bcs.u64(),
  royalties_earned: bcs.u64(),
  collectors: bcs.u64(),
  mints_by: Table,
});

export const PassBcs = bcs.struct("Pass", {
  id: UID,
  drop_id: bcs.Address,
  edition: bcs.u64(),
  title: bcs.string(),
  artist: bcs.string(),
  cover_blob_id: bcs.string(),
  minted_at_ms: bcs.u64(),
});

export const CreatorCapBcs = bcs.struct("CreatorCap", {
  id: UID,
  drop_id: bcs.Address,
});

export const ProtocolBcs = bcs.struct("Protocol", {
  id: UID,
  fee_bps: bcs.u64(),
  fees: Balance,
  total_drops: bcs.u64(),
  total_passes: bcs.u64(),
  total_volume: bcs.u64(),
});

export const DropCreatedBcs = bcs.struct("DropCreated", {
  drop_id: bcs.Address,
  creator: bcs.Address,
  title: bcs.string(),
  artist: bcs.string(),
  category: bcs.u8(),
  price: bcs.u64(),
  supply: bcs.u64(),
  starts_at_ms: bcs.u64(),
});

export const PassMintedBcs = bcs.struct("PassMinted", {
  drop_id: bcs.Address,
  pass_id: bcs.Address,
  buyer: bcs.Address,
  edition: bcs.u64(),
  price: bcs.u64(),
  fee: bcs.u64(),
  timestamp_ms: bcs.u64(),
});
