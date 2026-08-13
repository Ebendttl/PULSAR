// Turns Move aborts and wallet errors into sentences a fan can act on.

const DROP_ERRORS: Record<number, string> = {
  0: "Title must be 1–80 characters.",
  1: "Artist name must be 1–60 characters.",
  2: "Description must be under 1,000 characters.",
  3: "Unknown category.",
  4: "Supply must be between 1 and 100,000.",
  5: "Royalties are capped at 20%.",
  6: "The drop must end after it starts.",
  7: "The per-wallet limit can't exceed supply.",
  8: "That creator key belongs to a different drop.",
  9: "This drop is already published.",
  10: "Missing Walrus blob.",
  11: "This drop isn't live yet.",
  12: "The creator has paused this drop.",
  13: "This drop hasn't opened yet.",
  14: "This drop has ended.",
  15: "Sold out. Every pass has been claimed.",
  16: "Payment didn't match the price. Refresh and try again.",
  17: "You've reached this drop's per-wallet limit.",
  18: "You need a pass for this drop to unlock it.",
};

const PROTOCOL_ERRORS: Record<number, string> = {
  100: "Protocol fee is capped at 10%.",
  200: "Royalty item mismatch.",
  201: "Royalty drop mismatch.",
  202: "Royalty amount mismatch.",
};

export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);

  const abort = raw.match(/abort code:?\s*(\d+)/i) ?? raw.match(/MoveAbort.*?,\s*(\d+)\)/);
  if (abort) {
    const code = Number(abort[1]);
    const message = /::drop::|module: 'drop'|drop'/.test(raw) || code < 100 ? DROP_ERRORS[code] : PROTOCOL_ERRORS[code];
    if (message) return message;
  }
  if (/rejected|denied|cancel/i.test(raw)) return "You cancelled the request in your wallet.";
  if (/insufficient|balance|No valid gas coins/i.test(raw)) return "Not enough SUI in this wallet to cover it.";
  if (/NoAccessError|ENoAccess/i.test(raw)) return DROP_ERRORS[18];
  if (/Failed to fetch|NetworkError|timeout/i.test(raw)) return "Network hiccup. Check your connection and try again.";
  return raw.length > 180 ? `${raw.slice(0, 180)}…` : raw;
}
