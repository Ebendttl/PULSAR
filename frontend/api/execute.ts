// POST /api/execute — submits a sponsored transaction once the user signed it.
import { EnokiClient } from "@mysten/enoki";

export async function POST(request: Request): Promise<Response> {
  const key = process.env.ENOKI_PRIVATE_KEY;
  if (!key) return Response.json({ error: "Sponsorship is not configured" }, { status: 501 });

  const body = (await request.json().catch(() => null)) as { digest?: unknown; signature?: unknown } | null;
  if (typeof body?.digest !== "string" || typeof body.signature !== "string") {
    return Response.json({ error: "Expected { digest, signature }" }, { status: 400 });
  }

  try {
    const enoki = new EnokiClient({ apiKey: key });
    return Response.json(await enoki.executeSponsoredTransaction({ digest: body.digest, signature: body.signature }));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Execution failed" }, { status: 502 });
  }
}
