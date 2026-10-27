import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DropCard, DropGridSkeleton } from "../components/DropBits.tsx";
import { useDrops, useNow } from "../hooks/data.ts";
import { CATEGORIES } from "../lib/config.ts";
import { dropPhase, isTestDrop, type Phase } from "../lib/models.ts";

const STATUS: { label: string; phases: Phase[] | null }[] = [
  { label: "All", phases: null },
  { label: "Live", phases: ["live"] },
  { label: "Upcoming", phases: ["upcoming"] },
  { label: "Sold out", phases: ["soldout", "ended"] },
];

export function Explore() {
  const drops = useDrops();
  const now = useNow(10_000);
  const [category, setCategory] = useState<string | null>(null);
  const [status, setStatus] = useState(0);
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const phases = STATUS[status].phases;
    return (drops.data ?? []).filter(
      (d) =>
        d.isLive &&
        !isTestDrop(d) &&
        (!category || d.category === category) &&
        (!phases || phases.includes(dropPhase(d, now))) &&
        (!q || d.title.toLowerCase().includes(q) || d.artist.toLowerCase().includes(q)),
    );
  }, [drops.data, category, status, query, now]);

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">Explore</span>
        <h1 className="page-title">
          Every drop, <span className="serif">straight from the chain</span>
        </h1>
        <p className="muted page-lead">
          Discovered from on-chain <code className="mono">DropCreated</code> events. No database, no curation backdoor.
        </p>
      </header>

      <div className="filters">
        <input
          className="input"
          type="search"
          placeholder="Search titles or artists"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search drops"
        />
        <div className="chips" role="group" aria-label="Status">
          {STATUS.map((s, i) => (
            <button key={s.label} className="chip" aria-pressed={status === i} onClick={() => setStatus(i)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Category">
          <button className="chip" aria-pressed={category === null} onClick={() => setCategory(null)}>
            Everything
          </button>
          {CATEGORIES.map((c) => (
            <button key={c} className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {drops.isLoading ? (
        <DropGridSkeleton count={6} />
      ) : drops.isError ? (
        <div className="empty">
          <h3>Signal lost</h3>
          <p>We couldn't reach the Sui network. Check your connection and try again.</p>
          <button className="btn" onClick={() => drops.refetch()}>
            Retry
          </button>
        </div>
      ) : visible.length ? (
        <div className="grid-drops">
          {visible.map((drop, i) => (
            <DropCard key={drop.id} drop={drop} index={i} />
          ))}
        </div>
      ) : (
        <div className="empty">
          <h3>Nothing here yet</h3>
          <p>No drops match those filters. Try another category, or launch the drop you wish existed.</p>
          <Link to="/create" className="btn btn-primary">
            Launch a drop
          </Link>
        </div>
      )}
    </div>
  );
}
