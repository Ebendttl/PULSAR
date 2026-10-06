import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router-dom";
import { useNow } from "../hooks/data.ts";
import { EXPLORER } from "../lib/config.ts";
import { formatSui, shortAddress, timeAgo } from "../lib/format.ts";
import type { MintEvent } from "../lib/models.ts";
import { PassArt } from "./PassArt.tsx";

interface MintFeedProps {
  mints: MintEvent[];
  titles?: Map<string, string>;
  empty?: string;
}

/** Real PassMinted events, newest first. Each row links to its transaction. */
export function MintFeed({ mints, titles, empty = "No mints yet. Be the first." }: MintFeedProps) {
  const now = useNow(15_000);
  if (mints.length === 0) return <p className="dim" style={{ padding: "18px 0" }}>{empty}</p>;
  return (
    <ul className="feed">
      <AnimatePresence initial={false}>
        {mints.map((mint) => (
          <motion.li
            key={mint.passId}
            layout
            initial={{ opacity: 0, x: -16, backgroundColor: "rgba(124,247,212,0.12)" }}
            animate={{ opacity: 1, x: 0, backgroundColor: "rgba(124,247,212,0)" }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="feed-art">
              <PassArt seed={mint.passId} />
            </span>
            <span className="feed-main">
              <span>
                <span className="mono">{shortAddress(mint.buyer)}</span> collected{" "}
                {titles?.get(mint.dropId) ? (
                  <Link to={`/drop/${mint.dropId}`} className="feed-title">
                    {titles.get(mint.dropId)}
                  </Link>
                ) : (
                  "a pass"
                )}{" "}
                <span className="dim">#{mint.edition}</span>
              </span>
              <span className="dim mono">
                {mint.price === 0n ? "free" : `${formatSui(mint.price)} SUI`} · {timeAgo(mint.timestamp, now)}
              </span>
            </span>
            <a
              className="feed-link dim"
              href={`${EXPLORER}/tx/${mint.digest}`}
              target="_blank"
              rel="noreferrer"
              aria-label="View transaction"
            >
              ↗
            </a>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
