import { motion, type Variants } from "motion/react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { DropCard, DropGridSkeleton } from "../components/DropBits.tsx";
import { IconArrow, IconLock } from "../components/Icons.tsx";
import { PulsarCanvas } from "../components/PulsarCanvas.tsx";
import { useDrops, useMints, useNow, useProtocolStats } from "../hooks/data.ts";
import { NETWORK, ZK_LOGIN_ENABLED } from "../lib/config.ts";
import { bpsToPercent, formatSui, shortAddress, timeAgo } from "../lib/format.ts";
import { dropPhase, isTestDrop } from "../lib/models.ts";

const EASE = [0.16, 1, 0.3, 1] as const;

const rise: Variants = {
  hidden: { opacity: 0, y: 28 },
  show: (i: number) => ({ opacity: 1, y: 0, transition: { duration: 0.9, delay: 0.1 + i * 0.09, ease: EASE } }),
};

export function Home() {
  const drops = useDrops();
  const stats = useProtocolStats();
  const mints = useMints();
  const now = useNow(10_000);

  const featured = useMemo(() => {
    const order = { live: 0, upcoming: 1, soldout: 2, ended: 3, paused: 4, draft: 5 };
    return (drops.data ?? [])
      .filter((d) => d.isLive && !isTestDrop(d))
      .sort((a, b) => order[dropPhase(a, now)] - order[dropPhase(b, now)] || b.createdAt - a.createdAt)
      .slice(0, 6);
  }, [drops.data, now]);

  const titles = useMemo(
    () => new Map((drops.data ?? []).filter((d) => !isTestDrop(d)).map((d) => [d.id, d.title])),
    [drops.data],
  );
  const tickerMints = useMemo(() => (mints.data ?? []).filter((m) => titles.has(m.dropId)).slice(0, 14), [mints.data, titles]);
  const creatorShare = stats.data ? bpsToPercent(10_000 - stats.data.feeBps) : "97.5%";

  return (
    <>
      <section className="hero">
        <PulsarCanvas className="hero-canvas" />
        <div className="hero-fade" />
        <div className="container hero-inner">
          <motion.span className="eyebrow" variants={rise} initial="hidden" animate="show" custom={0}>
            Creator drops on Sui · Made in Lagos
          </motion.span>
          <motion.h1 className="hero-title" variants={rise} initial="hidden" animate="show" custom={1}>
            Own the drop.
            <br />
            <span className="serif accent">Unlock the art.</span>
          </motion.h1>
          <motion.p className="hero-lead" variants={rise} initial="hidden" animate="show" custom={2}>
            Musicians, filmmakers and artists sell their work straight to fans. Every release is encrypted with Seal and
            stored on Walrus. Only people holding the pass on Sui can open it.
          </motion.p>
          <motion.div className="hero-ctas" variants={rise} initial="hidden" animate="show" custom={3}>
            <Link to="/explore" className="btn btn-primary btn-lg">
              Explore drops <IconArrow size={18} />
            </Link>
            <Link to="/create" className="btn btn-lg">
              Launch a drop
            </Link>
          </motion.div>
        </div>

        <motion.div className="container hero-stats" variants={rise} initial="hidden" animate="show" custom={5}>
          <div className="hero-stats-label">
            <span className="live-dot" /> Live from Sui {NETWORK}
          </div>
          <Stat label="Drops launched" value={stats.data?.totalDrops} />
          <Stat label="Passes collected" value={stats.data?.totalPasses} />
          <Stat label="Volume" value={stats.data ? `${formatSui(stats.data.totalVolume, 2)} SUI` : undefined} />
          <Stat label="To the creator" value={creatorShare} />
        </motion.div>
      </section>

      {tickerMints.length > 0 && (
        <section className="ticker" aria-label="Recent mints">
          <div className="ticker-track">
            {[0, 1].map((copy) => (
              <div className="ticker-group" key={copy} aria-hidden={copy === 1}>
                {tickerMints.map((m) => (
                  <span className="ticker-item" key={`${copy}-${m.passId}`}>
                    <span className="live-dot" />
                    <span className="mono">{shortAddress(m.buyer)}</span> collected{" "}
                    <strong>{titles.get(m.dropId) ?? "a pass"}</strong> #{m.edition}
                    <span className="dim">{timeAgo(m.timestamp, now)}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">On PULSAR now</span>
            <h2 className="section-title">
              Fresh <span className="serif">signals</span>
            </h2>
          </div>
          <Link to="/explore" className="btn btn-ghost">
            All drops <IconArrow size={16} />
          </Link>
        </div>
        {drops.isLoading ? (
          <DropGridSkeleton />
        ) : featured.length ? (
          <div className="grid-drops">
            {featured.map((drop, i) => (
              <DropCard key={drop.id} drop={drop} index={i} />
            ))}
          </div>
        ) : (
          <div className="empty">
            <h3>The sky is quiet</h3>
            <p>No drops yet on this network. Be the first creator to light it up.</p>
            <Link className="btn btn-primary" to="/create">
              Launch the first drop
            </Link>
          </div>
        )}
      </section>

      <section className="section container manifesto">
        <motion.p
          className="manifesto-quote"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
        >
          Lagos creators go viral every day. <span className="serif accent">Getting paid</span> is the hard part.
        </motion.p>
        <div className="pillars">
          <Pillar n="01" title={`${creatorShare} to the creator`}>
            A flat protocol fee, capped on-chain at 10%. No label cut, no platform reshuffles, no waiting for payouts.
            Withdraw any time.
          </Pillar>
          <Pillar n="02" title="Royalties on every resale">
            A Sui Kiosk transfer policy pays the creator their royalty whenever a pass is resold on a marketplace that
            honours it.
          </Pillar>
          <Pillar n="03" title={ZK_LOGIN_ENABLED ? "Fans don't need crypto" : "Piracy-proof by design"}>
            {ZK_LOGIN_ENABLED
              ? "Fans sign in with Google through zkLogin and gas can be sponsored. No seed phrase, no exchange account."
              : "The work is never public. Seal key servers release decryption keys only to wallets that hold a pass."}
          </Pillar>
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">How it works</span>
            <h2 className="section-title">
              From studio to <span className="serif">superfan</span>
            </h2>
          </div>
        </div>
        <div className="flow">
          {[
            ["Upload", "The creator adds cover art and the full work: a track, film, photo set or zine."],
            ["Encrypt", "The work is encrypted in the browser with Seal, scoped to this drop's on-chain ID."],
            ["Store", "The ciphertext goes to Walrus across independent publishers. The creator owns the blob."],
            ["Collect", "Fans mint a numbered pass on Sui. Payment goes straight to the drop, minus a 2.5% fee."],
            ["Unlock", "Holding the pass is the key. Seal releases decryption shares and the work plays."],
          ].map(([title, body], i) => (
            <motion.div
              key={title}
              className="flow-step"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="flow-n mono">0{i + 1}</span>
              <h3>{title}</h3>
              <p className="muted">{body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Under the hood</span>
            <h2 className="section-title">
              Built on the <span className="serif">Sui stack</span>
            </h2>
          </div>
        </div>
        <div className="stack">
          <StackTile name="Sui Move" tag="Contracts">
            A drop factory with editions, schedules, per-wallet limits, exact-payment mints and indexable events. 26
            unit tests.
          </StackTile>
          <StackTile name="Seal" tag="Access control">
            2-of-2 threshold encryption. The on-chain <code>seal_approve</code> policy checks pass ownership and the
            drop-ID prefix of every identity.
          </StackTile>
          <StackTile name="Walrus" tag="Storage">
            Covers and encrypted works live on Walrus. Uploads fail over across independent publishers, and creators
            own their Blob objects.
          </StackTile>
          <StackTile name="Kiosk" tag="Royalties">
            A <code>TransferPolicy&lt;Pass&gt;</code> rule charges each drop's own royalty on resales and routes it
            to the creator.
          </StackTile>
        </div>
      </section>

      <section className="section container">
        <div className="cta-band">
          <PulsarRings />
          <div>
            <span className="eyebrow">For creators</span>
            <h2 className="section-title" style={{ marginTop: 14 }}>
              Your next release <span className="serif">deserves better.</span>
            </h2>
            <p className="muted" style={{ marginTop: 16, maxWidth: 520 }}>
              Launch in about two minutes. Set your price, supply and royalty, and drop it to the people who actually
              show up for you.
            </p>
          </div>
          <Link to="/create" className="btn btn-primary btn-lg">
            <IconLock size={18} /> Launch a drop
          </Link>
        </div>
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string | number | undefined }) {
  return (
    <div className="hero-stat">
      <strong>{value ?? <span className="skeleton" style={{ display: "inline-block", width: 60, height: 28 }} />}</strong>
      <span>{label}</span>
    </div>
  );
}

function Pillar({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <motion.div
      className="pillar"
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
    >
      <span className="mono dim">{n}</span>
      <h3>{title}</h3>
      <p className="muted">{children}</p>
    </motion.div>
  );
}

function StackTile({ name, tag, children }: { name: string; tag: string; children: React.ReactNode }) {
  return (
    <div className="stack-tile">
      <span className="pill">{tag}</span>
      <h3>{name}</h3>
      <p className="muted">{children}</p>
    </div>
  );
}

function PulsarRings() {
  return (
    <svg className="cta-rings" viewBox="0 0 400 400" aria-hidden="true">
      {[60, 100, 140, 180].map((r, i) => (
        <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="var(--solar)" strokeOpacity={0.35 - i * 0.07}>
          <animate attributeName="r" values={`${r};${r + 40};${r}`} dur={`${6 + i}s`} repeatCount="indefinite" />
        </circle>
      ))}
    </svg>
  );
}
