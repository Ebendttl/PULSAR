// Small building blocks shared by drop cards, the drop page and the studio.
import { motion } from "motion/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useNow } from "../hooks/data.ts";
import { countdownParts, formatSui } from "../lib/format.ts";
import { dropPhase, PHASE_LABEL, type Drop, type Phase } from "../lib/models.ts";
import { blobUrl } from "../lib/walrus.ts";
import { PassArt } from "./PassArt.tsx";

/** Walrus-hosted cover with a generative fallback while loading or if missing. */
export function Cover({ drop, className }: { drop: Pick<Drop, "id" | "coverBlobId" | "title">; className?: string }) {
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  return (
    <div className={className} style={{ position: "relative", width: "100%", height: "100%" }}>
      {state !== "ok" && <PassArt seed={drop.id} label={drop.title} />}
      {state !== "error" && (
        <img
          src={blobUrl(drop.coverBlobId)}
          alt={drop.title}
          loading="lazy"
          decoding="async"
          onLoad={() => setState("ok")}
          onError={() => setState("error")}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: state === "ok" ? 1 : 0,
            transition: "opacity .6s",
          }}
        />
      )}
    </div>
  );
}

export function PhasePill({ phase }: { phase: Phase }) {
  return (
    <span className="pill" data-phase={phase}>
      {phase === "live" && <span className="live-dot" />}
      {PHASE_LABEL[phase]}
    </span>
  );
}

export function Price({ mist }: { mist: bigint }) {
  return mist === 0n ? <>Free</> : <>{formatSui(mist)} SUI</>;
}

export function Countdown({ to, compact }: { to: number; compact?: boolean }) {
  const now = useNow();
  const { d, h, m, s } = countdownParts(to - now);
  const parts: [number, string][] = [
    [d, "d"],
    [h, "h"],
    [m, "m"],
    [s, "s"],
  ];
  if (compact) {
    return (
      <span className="mono">
        {parts
          .filter(([v], i) => v > 0 || i >= 2)
          .map(([v, u]) => `${v}${u}`)
          .join(" ")}
      </span>
    );
  }
  return (
    <div className="countdown">
      {parts.map(([value, unit]) => (
        <div key={unit}>
          <strong>{String(value).padStart(2, "0")}</strong>
          <span>{unit}</span>
        </div>
      ))}
    </div>
  );
}

export function SupplyBar({ minted, supply }: { minted: number; supply: number }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={minted} aria-valuemax={supply}>
      <span style={{ width: `${Math.min(100, (minted / supply) * 100)}%` }} />
    </div>
  );
}

export function DropCard({ drop, index = 0 }: { drop: Drop; index?: number }) {
  const now = useNow(5_000);
  const phase = dropPhase(drop, now);
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.7, delay: Math.min(index, 6) * 0.06, ease: [0.16, 1, 0.3, 1] }}
    >
      <Link to={`/drop/${drop.id}`} className="drop-card">
        <div className="drop-card-media">
          <Cover drop={drop} />
        </div>
        <div className="drop-card-top">
          <PhasePill phase={phase} />
          <span className="pill">{drop.category}</span>
        </div>
        <div className="drop-card-body">
          <div className="drop-card-title">{drop.title}</div>
          <div className="drop-card-artist">{drop.artist}</div>
          <div className="drop-card-meta">
            <span>
              <strong>
                <Price mist={drop.price} />
              </strong>
            </span>
            <span>
              {phase === "upcoming" ? (
                <>
                  opens in <Countdown to={drop.startsAt} compact />
                </>
              ) : (
                <>
                  <strong>{drop.minted}</strong> / {drop.supply} collected
                </>
              )}
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

export function DropGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid-drops">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div className="skeleton" style={{ aspectRatio: "1", borderRadius: "var(--radius-lg)" }} />
          <div className="skeleton" style={{ height: 22, width: "70%", marginTop: 18 }} />
          <div className="skeleton" style={{ height: 16, width: "40%", marginTop: 10 }} />
        </div>
      ))}
    </div>
  );
}
