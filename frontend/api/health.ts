// GET /api/health — tells the app which server-side features are enabled.
export function GET(): Response {
  return Response.json(
    {
      ok: true,
      network: process.env.VITE_SUI_NETWORK ?? "testnet",
      sponsorship: Boolean(process.env.ENOKI_PRIVATE_KEY),
    },
    { headers: { "cache-control": "public, max-age=60" } },
  );
}
