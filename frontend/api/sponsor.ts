// POST /api/sponsor — wraps a transaction kind in an Enoki-sponsored
// transaction so fans with zero SUI can still use PULSAR.
//
// Only PULSAR's own entry points (and coin::zero, used for free mints) may be
// sponsored, and each sender is rate limited, so the sponsor key can't be
// drained by arbitrary transactions.
import { EnokiClient } from "@mysten/enoki";

// Mirrors deployments/testnet.json (checked by api.test.ts).
export const DEFAULT_PACKAGE_ID = "0xbd5d2a06da01fc3d67da8df2e9487fbe1437c1321795962d267d6925c669d20a";

const packageId = process.env.VITE_PACKAGE_ID || DEFAULT_PACKAGE_ID;
const network = (process.env.VITE_SUI_NETWORK ?? "testnet") as "testnet" | "mainnet";

export const ALLOWED_TARGETS = [
  ...["create_drop", "publish", "mint", "withdraw", "set_paused"].map((fn) => `${packageId}::drop::${fn}`),
  "0x2::coin::zero",
];

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 20;
const recent = new Map<string, number[]>();

/** Best-effort per-instance limiter; Enoki enforces its own quotas too. */
export function allow(sender: string, now = Date.now()): boolean {
  const hits = (recent.get(sender) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_PER_WINDOW) return false;
  hits.push(now);
  recent.set(sender, hits);
  return true;
}

export function validate(body: unknown): { sender: string; transactionKindBytes: string } | string {
  if (!body || typeof body !== "object") return "Expected a JSON body";
  const { sender, transactionKindBytes } = body as Record<string, unknown>;
  if (typeof sender !== "string" || !/^0x[0-9a-f]{64}$/.test(sender)) return "Invalid sender";
  if (typeof transactionKindBytes !== "string" || !/^[A-Za-z0-9+/=]+$/.test(transactionKindBytes)) {
    return "Invalid transactionKindBytes";
  }
  if (transactionKindBytes.length > 64 * 1024) return "Transaction too large";
  return { sender, transactionKindBytes };
}

export async function POST(request: Request): Promise<Response> {
  const key = process.env.ENOKI_PRIVATE_KEY;
  if (!key) return Response.json({ error: "Sponsorship is not configured" }, { status: 501 });

  const input = validate(await request.json().catch(() => null));
  if (typeof input === "string") return Response.json({ error: input }, { status: 400 });
  if (!allow(input.sender)) return Response.json({ error: "Too many sponsored transactions" }, { status: 429 });

  try {
    const enoki = new EnokiClient({ apiKey: key });
    const sponsored = await enoki.createSponsoredTransaction({
      network,
      sender: input.sender,
      transactionKindBytes: input.transactionKindBytes,
      allowedMoveCallTargets: ALLOWED_TARGETS,
      allowedAddresses: [input.sender],
    });
    return Response.json(sponsored);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Sponsorship failed" }, { status: 502 });
  }
}
