import { useCurrentAccount } from "@mysten/dapp-kit-react";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { openConnectModal } from "../components/ConnectButton.tsx";
import { Countdown, Cover, PhasePill, Price, SupplyBar } from "../components/DropBits.tsx";
import { IconCheck, IconCopy, IconExternal, IconLock, IconUnlock, IconWhatsapp, IconX } from "../components/Icons.tsx";
import { MediaViewer } from "../components/MediaViewer.tsx";
import { MintFeed } from "../components/MintFeed.tsx";
import { Modal } from "../components/Modal.tsx";
import { PassArt } from "../components/PassArt.tsx";
import { useToast } from "../components/Toast.tsx";
import { keys, useCreatorCaps, useDrop, useMints, useNow, usePasses } from "../hooks/data.ts";
import { useExecute } from "../hooks/useExecute.ts";
import { useUnlock, type Unlocked } from "../hooks/useUnlock.ts";
import { EXPLORER } from "../lib/config.ts";
import { friendlyError } from "../lib/errors.ts";
import { bpsToPercent, formatBytes, shortAddress } from "../lib/format.ts";
import { dropPhase, mediaKind, type Drop, type Pass } from "../lib/models.ts";
import { emitPulse } from "../lib/pulse.ts";
import type { AccessProof } from "../lib/seal.ts";
import { mintTx } from "../lib/transactions.ts";
import { blobUrl } from "../lib/walrus.ts";
import { listPasses } from "../lib/queries.ts";
import { grpc } from "../app/clients.ts";

const KIND_LABEL = { audio: "Audio", video: "Film", image: "Image", pdf: "PDF", text: "Text", file: "File" };

export function DropPage() {
  const { id } = useParams();
  const drop = useDrop(id);

  if (drop.isLoading) {
    return (
      <div className="container page drop-layout">
        <div className="skeleton" style={{ aspectRatio: "1", borderRadius: "var(--radius-lg)" }} />
        <div>
          <div className="skeleton" style={{ height: 64, width: "80%" }} />
          <div className="skeleton" style={{ height: 22, width: "40%", marginTop: 18 }} />
          <div className="skeleton" style={{ height: 180, marginTop: 40 }} />
        </div>
      </div>
    );
  }
  if (!drop.data) {
    return (
      <div className="container page">
        <div className="empty">
          <h3>Drop not found</h3>
          <p>There is no PULSAR drop at this address on the current network.</p>
          <Link to="/explore" className="btn">
            Explore drops
          </Link>
        </div>
      </div>
    );
  }
  return <DropView drop={drop.data} />;
}

function DropView({ drop }: { drop: Drop }) {
  const account = useCurrentAccount();
  const now = useNow();
  const phase = dropPhase(drop, now);
  const passes = usePasses(account?.address);
  const caps = useCreatorCaps(account?.address);
  const mints = useMints();
  const { execute, canSponsor } = useExecute();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [minting, setMinting] = useState(false);
  const [justMinted, setJustMinted] = useState<Pass | null>(null);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const buyRef = useRef<HTMLDivElement>(null);
  const [buyVisible, setBuyVisible] = useState(true);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setBuyVisible(entry.isIntersecting));
    if (buyRef.current) observer.observe(buyRef.current);
    return () => observer.disconnect();
  }, []);

  const mine = useMemo(() => (passes.data ?? []).filter((p) => p.dropId === drop.id), [passes.data, drop.id]);
  const cap = caps.data?.find((c) => c.dropId === drop.id);
  const feed = useMemo(() => (mints.data ?? []).filter((m) => m.dropId === drop.id), [mints.data, drop.id]);
  const atLimit = drop.perWalletLimit > 0 && mine.length >= drop.perWalletLimit;
  const proof: AccessProof | null = mine[0]
    ? { kind: "pass", passId: mine[0].id }
    : cap
      ? { kind: "creator", capId: cap.id }
      : null;

  useEffect(() => {
    document.title = `${drop.title} by ${drop.artist} — PULSAR`;
    return () => void (document.title = "PULSAR — Own the drop. Unlock the art.");
  }, [drop.title, drop.artist]);

  const mint = async () => {
    if (!account) return openConnectModal();
    setMinting(true);
    try {
      const result = await execute(({ sponsored }) =>
        mintTx({ dropId: drop.id, price: drop.price, sender: account.address, sponsored }),
      );
      emitPulse({ tone: "solar", strength: 1.4 });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.drop(drop.id) }),
        queryClient.invalidateQueries({ queryKey: keys.passes(account.address) }),
        queryClient.invalidateQueries({ queryKey: keys.mints }),
        queryClient.invalidateQueries({ queryKey: keys.protocol }),
      ]);
      const fresh = await listPasses(grpc, account.address);
      const created = result.changedObjects.find((o) => o.idOperation === "Created" && result.objectTypes[o.objectId]?.endsWith("::drop::Pass"));
      setJustMinted(fresh.find((p) => p.id === created?.objectId) ?? fresh.find((p) => p.dropId === drop.id) ?? null);
    } catch (error) {
      toast(friendlyError(error), "error");
    } finally {
      setMinting(false);
    }
  };

  const kind = mediaKind(drop.contentType);
  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  const shareText = `Just found "${drop.title}" by ${drop.artist} on PULSAR`;

  return (
    <div className="container page">
      <div className="drop-layout">
        <motion.div
          className="drop-art"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="drop-art-glow">
            <PassArt seed={drop.id} />
          </div>
          <div className="drop-art-frame">
            <Cover drop={drop} />
          </div>
        </motion.div>

        <motion.div
          className="drop-info"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="drop-tags">
            <PhasePill phase={phase} />
            <span className="pill">{drop.category}</span>
            <span className="pill">
              <IconLock size={12} /> Seal encrypted
            </span>
          </div>
          <h1 className="drop-title">{drop.title}</h1>
          <p className="drop-artist">
            by <span className="serif">{drop.artist}</span>
          </p>
          {drop.description && <p className="drop-desc">{drop.description}</p>}

          <div className="buy-box panel" ref={buyRef}>
            <div className="buy-row">
              <div>
                <div className="dim mono buy-label">Price</div>
                <div className="buy-price">
                  <Price mist={drop.price} />
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="dim mono buy-label">Collected</div>
                <div className="buy-count">
                  {drop.minted}
                  <span className="dim"> / {drop.supply}</span>
                </div>
              </div>
            </div>
            <SupplyBar minted={drop.minted} supply={drop.supply} />

            {phase === "upcoming" && (
              <div className="buy-countdown">
                <span className="dim mono buy-label">Opens in</span>
                <Countdown to={drop.startsAt} />
              </div>
            )}
            {phase === "live" && drop.endsAt > 0 && (
              <p className="dim mono" style={{ fontSize: 12.5 }}>
                Closes in <Countdown to={drop.endsAt} compact />
              </p>
            )}

            {mine.length > 0 ? (
              <div className="owned">
                <div className="owned-passes">
                  {mine.slice(0, 4).map((p) => (
                    <span key={p.id} className="owned-pass">
                      <PassArt seed={p.id} />
                    </span>
                  ))}
                  <span>
                    You hold {mine.map((p) => `#${p.edition}`).join(", ")}
                  </span>
                </div>
                <button className="btn btn-primary btn-lg btn-block" onClick={() => setUnlockOpen(true)}>
                  <IconUnlock size={18} /> Unlock {KIND_LABEL[kind].toLowerCase()}
                </button>
                {phase === "live" && !atLimit && (
                  <button className="btn btn-block" onClick={mint} disabled={minting}>
                    {minting && <span className="spinner" />} Collect another
                  </button>
                )}
              </div>
            ) : (
              <button
                className="btn btn-primary btn-lg btn-block"
                onClick={mint}
                disabled={minting || (!!account && (phase !== "live" || atLimit))}
              >
                {minting ? (
                  <>
                    <span className="spinner" /> Confirm in your wallet…
                  </>
                ) : !account ? (
                  "Sign in to collect"
                ) : phase === "live" ? (
                  <>
                    Collect pass #{drop.minted + 1} · <Price mist={drop.price} />
                  </>
                ) : phase === "upcoming" ? (
                  "Not open yet"
                ) : phase === "soldout" ? (
                  "Sold out"
                ) : phase === "paused" ? (
                  "Paused by the creator"
                ) : (
                  "This drop has closed"
                )}
              </button>
            )}

            {cap && (
              <button className="btn btn-ghost btn-block" onClick={() => setUnlockOpen(true)}>
                <IconUnlock size={16} /> Preview as creator
              </button>
            )}

            <ul className="buy-facts">
              <li>
                <IconCheck size={16} /> {KIND_LABEL[kind]} · {formatBytes(drop.contentSize)}, unlocked by your pass
              </li>
              {drop.perWalletLimit > 0 && (
                <li>
                  <IconCheck size={16} /> Limit {drop.perWalletLimit} per wallet
                </li>
              )}
              <li>
                <IconCheck size={16} /> {bpsToPercent(drop.royaltyBps)} creator royalty on resales
              </li>
              {canSponsor && (
                <li>
                  <IconCheck size={16} /> Gas sponsored by PULSAR
                </li>
              )}
            </ul>
          </div>

          <div className="share">
            <span className="dim mono">Share</span>
            <button
              className="btn btn-sm"
              onClick={() => {
                navigator.clipboard.writeText(shareUrl);
                toast("Link copied", "success");
              }}
            >
              <IconCopy size={15} /> Copy link
            </button>
            <a
              className="btn btn-sm"
              target="_blank"
              rel="noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`}
            >
              <IconWhatsapp size={15} /> WhatsApp
            </a>
            <a
              className="btn btn-sm"
              target="_blank"
              rel="noreferrer"
              href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
            >
              <IconX size={14} /> Post
            </a>
          </div>
        </motion.div>
      </div>

      {!buyVisible && phase === "live" && mine.length === 0 && (
        <motion.div className="buy-sticky" initial={{ y: 80 }} animate={{ y: 0 }}>
          <div>
            <strong>{drop.title}</strong>
            <span className="dim mono">
              <Price mist={drop.price} /> · {drop.supply - drop.minted} left
            </span>
          </div>
          <button className="btn btn-primary" onClick={mint} disabled={minting || atLimit}>
            {minting ? <span className="spinner" /> : account ? "Collect" : "Sign in"}
          </button>
        </motion.div>
      )}

      <div className="drop-lower">
        <section>
          <h2 className="lower-title">
            <span className="live-dot" /> Collector feed
          </h2>
          <MintFeed mints={feed} empty="No one has collected this yet. Be pass #1." />
        </section>
        <section>
          <h2 className="lower-title">On-chain proof</h2>
          <dl className="proof">
            <ProofRow label="Drop object" value={shortAddress(drop.id, 6)} href={`${EXPLORER}/object/${drop.id}`} />
            <ProofRow label="Creator" value={shortAddress(drop.creator, 6)} href={`${EXPLORER}/account/${drop.creator}`} />
            <ProofRow label="Cover (Walrus)" value={shortAddress(drop.coverBlobId, 6)} href={blobUrl(drop.coverBlobId)} />
            <ProofRow
              label="Ciphertext (Walrus)"
              value={shortAddress(drop.contentBlobId, 6)}
              href={blobUrl(drop.contentBlobId)}
              hint="Open it: without a pass it's unreadable noise."
            />
            <ProofRow label="Collectors" value={String(drop.collectors)} />
            <ProofRow label="Launched" value={new Date(drop.createdAt).toLocaleDateString()} />
          </dl>
        </section>
      </div>

      <Modal open={!!justMinted} onClose={() => setJustMinted(null)} label="Pass collected">
        {justMinted && (
          <div className="minted">
            <motion.div
              className="minted-art"
              initial={{ scale: 0.6, rotate: -8, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 160, damping: 14 }}
            >
              <PassArt seed={justMinted.id} edition={justMinted.edition} />
            </motion.div>
            <span className="eyebrow">Pass collected</span>
            <h2>
              {drop.title} <span className="serif accent">#{justMinted.edition}</span>
            </h2>
            <p className="muted">It's in your wallet and the work is yours to unlock, now and forever.</p>
            <button
              className="btn btn-primary btn-lg btn-block"
              onClick={() => {
                setJustMinted(null);
                setUnlockOpen(true);
              }}
            >
              <IconUnlock size={18} /> Unlock now
            </button>
            <Link to="/vault" className="btn btn-ghost btn-block" onClick={() => setJustMinted(null)}>
              Go to my vault
            </Link>
          </div>
        )}
      </Modal>

      <UnlockModal open={unlockOpen} onClose={() => setUnlockOpen(false)} drop={drop} proof={proof} />
    </div>
  );
}

function ProofRow({ label, value, href, hint }: { label: string; value: string; href?: string; hint?: string }) {
  return (
    <div className="proof-row">
      <dt>
        {label}
        {hint && <span className="dim"> · {hint}</span>}
      </dt>
      <dd className="mono">
        {href ? (
          <a href={href} target="_blank" rel="noreferrer">
            {value} <IconExternal size={13} />
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

export function UnlockModal({
  open,
  onClose,
  drop,
  proof,
}: {
  open: boolean;
  onClose: () => void;
  drop: Drop;
  proof: AccessProof | null;
}) {
  const { unlock } = useUnlock();
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [unlocked, setUnlocked] = useState<Unlocked | null>(null);
  const [error, setError] = useState("");

  useEffect(() => () => void (unlocked && URL.revokeObjectURL(unlocked.url)), [unlocked]);

  const run = async () => {
    if (!proof) return;
    setState("working");
    try {
      setUnlocked(await unlock(drop, proof));
      setState("done");
    } catch (err) {
      setError(friendlyError(err));
      setState("error");
    }
  };

  return (
    <Modal open={open} onClose={onClose} wide={state === "done"} label="Unlock">
      {state === "done" && unlocked ? (
        <>
          <h2 style={{ marginBottom: 18 }}>
            {drop.title} <span className="serif muted">by {drop.artist}</span>
          </h2>
          <MediaViewer drop={drop} unlocked={unlocked} />
        </>
      ) : (
        <div className="unlock">
          <div className="unlock-art" data-working={state === "working"}>
            <PassArt seed={drop.id} />
            <span className="unlock-lock">{state === "working" ? <span className="spinner" /> : <IconLock size={26} />}</span>
          </div>
          <h2>Unlock {drop.title}</h2>
          <p className="muted">
            Sign a one-time message to prove you hold the pass. Seal key servers check it against the chain and release
            the decryption keys. The work is decrypted on your device only.
          </p>
          {error && <p className="field-error">{error}</p>}
          <button className="btn btn-primary btn-lg btn-block" onClick={run} disabled={!proof || state === "working"}>
            {state === "working" ? "Verifying with Seal…" : state === "error" ? "Try again" : "Sign & unlock"}
          </button>
        </div>
      )}
    </Modal>
  );
}
