// Loads a signing keypair for scripts: SUI_PRIVATE_KEY (suiprivkey...) if
// set, otherwise the active address from the local Sui CLI keystore.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { fromBase64 } from "@mysten/sui/utils";

export function loadSigner(): Ed25519Keypair {
  if (process.env.SUI_PRIVATE_KEY) {
    const { secretKey } = decodeSuiPrivateKey(process.env.SUI_PRIVATE_KEY);
    return Ed25519Keypair.fromSecretKey(secretKey);
  }
  const config = join(homedir(), ".sui/sui_config");
  const active = readFileSync(join(config, "client.yaml"), "utf8").match(/active_address:\s*"?(0x[0-9a-f]+)/)?.[1];
  const keys: string[] = JSON.parse(readFileSync(join(config, "sui.keystore"), "utf8"));
  for (const entry of keys) {
    const bytes = fromBase64(entry);
    if (bytes[0] !== 0) continue; // ed25519 only
    const keypair = Ed25519Keypair.fromSecretKey(bytes.slice(1));
    if (keypair.toSuiAddress() === active) return keypair;
  }
  throw new Error(`No ed25519 key for active address ${active}`);
}
