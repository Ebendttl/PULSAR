import { useCurrentAccount } from "@mysten/dapp-kit-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { grpc } from "../app/clients.ts";
import { openConnectModal } from "../components/ConnectButton.tsx";
import { Cover, PhasePill, SupplyBar } from "../components/DropBits.tsx";
import { IconLock, IconPlus, IconUnlock } from "../components/Icons.tsx";
import { Modal } from "../components/Modal.tsx";
import { useToast } from "../components/Toast.tsx";
import { keys, useCreatorCaps, useMints, useNow } from "../hooks/data.ts";
import { useExecute } from "../hooks/useExecute.ts";
import { LAUNCH_STEPS, useLaunch } from "../hooks/useLaunch.ts";
import { friendlyError } from "../lib/errors.ts";
import { formatSui } from "../lib/format.ts";
import { dropPhase, type CreatorCap, type Drop, type MintEvent } from "../lib/models.ts";
import { getDrops } from "../lib/queries.ts";
import { setPausedTx, withdrawTx } from "../lib/transactions.ts";
import { UnlockModal } from "./DropPage.tsx";

export function Studio() {
  const account = useCurrentAccount();
  const caps = useCreatorCaps(account?.address);
  const capIds = (caps.data ?? []).map((c) => c.dropId);
  const drops = useQuery({
    queryKey: ["studio-drops", ...capIds],
    queryFn: () => getDrops(grpc, capIds),
    enabled: capIds.length > 0,
    refetchInterval: 10_000,
  });
  const mints = useMints();

  const mine = useMemo(() => {
    const byId = new Map((caps.data ?? []).map((c) => [c.dropId, c]));
    return (drops.data ?? [])
      .map((drop) => ({ drop, cap: byId.get(drop.id)! }))
      .sort((a, b) => b.drop.createdAt - a.drop.createdAt);
  }, [drops.data, caps.data]);

  const totals = useMemo(
    () =>
      mine.reduce(
        (t, { drop }) => ({
          gross: t.gross + drop.grossSales,
          royalties: t.royalties + drop.royaltiesEarned,
          available: t.available + drop.revenue,
          passes: t.passes + drop.minted,
          collectors: t.collectors + drop.collectors,
        }),
        { gross: 0n, royalties: 0n, available: 0n, passes: 0, collectors: 0 },
      ),
    [mine],
  );

  const myMints = useMemo(() => {
    const ids = new Set(capIds);
    return (mints.data ?? []).filter((m) => ids.has(m.dropId));
  }, [mints.data, capIds]);

  if (!account) {
    return (
      <div className="container page">
        <div className="empty">
          <h3>Your studio awaits</h3>
          <p>Sign in to see your drops, earnings and collectors.</p>
          <button className="btn btn-primary" onClick={openConnectModal}>
            Sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container page">
      <header className="page-head page-head-row">
        <div>
          <span className="eyebrow">Creator studio</span>
          <h1 className="page-title">
            Your <span className="serif">signal</span>
          </h1>
        </div>
        <Link to="/create" className="btn btn-primary">
          <IconPlus size={18} /> New drop
        </Link>
      </header>

      {caps.isLoading || (capIds.length > 0 && drops.isLoading) ? (
        <div className="skeleton" style={{ height: 320 }} />
      ) : mine.length === 0 ? (
        <div className="empty">
          <h3>No drops yet</h3>
          <p>Your first release is two minutes away. Fans are waiting.</p>
          <Link to="/create" className="btn btn-primary">
            Launch your first drop
          </Link>
        </div>
      ) : (
        <>
          <div className="kpis">
            <Kpi label="Gross sales" value={`${formatSui(totals.gross, 2)} SUI`} />
            <Kpi label="Ready to withdraw" value={`${formatSui(totals.available, 3)} SUI`} accent />
            <Kpi label="Royalties earned" value={`${formatSui(totals.royalties, 3)} SUI`} />
            <Kpi label="Passes sold" value={String(totals.passes)} />
            <Kpi label="Collectors" value={String(totals.collectors)} />
          </div>

          <section className="panel chart-panel">
            <div className="chart-head">
              <h2 className="lower-title">Recent sales</h2>
              <span className="dim mono">last {myMints.length} mints</span>
            </div>
            <SalesChart mints={myMints} />
          </section>

          <section>
            <h2 className="lower-title" style={{ marginTop: 48 }}>
              Drops
            </h2>
            <div className="studio-list">
              {mine.map(({ drop, cap }) => (
                <StudioRow key={drop.id} drop={drop} cap={cap} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="kpi">
      <span className="dim">{label}</span>
      <strong className={accent ? "accent" : undefined}>{value}</strong>
    </div>
  );
}

/** Cumulative sales curve from real PassMinted events. */
function SalesChart({ mints }: { mints: MintEvent[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (mints.length < 2) {
    return <p className="dim" style={{ padding: "40px 0", textAlign: "center" }}>The curve appears after your second sale.</p>;
  }
  const points = [...mints].sort((a, b) => a.timestamp - b.timestamp);
  const t0 = points[0].timestamp;
  const t1 = points[points.length - 1].timestamp || t0 + 1;
  let cumulative = 0n;
  const series = points.map((m) => ({ t: m.timestamp, v: (cumulative += m.price), m }));
  const max = series[series.length - 1].v || 1n;
  const W = 800;
  const H = 180;
  const xy = series.map((p, i) => ({
    x: t1 === t0 ? (i / (series.length - 1)) * W : ((p.t - t0) / (t1 - t0)) * W,
    y: H - 12 - (Number((p.v * 1000n) / max) / 1000) * (H - 24),
  }));
  const line = xy.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const active = hover !== null ? series[hover] : series[series.length - 1];

  return (
    <div className="chart">
      <div className="chart-readout">
        <strong>{formatSui(active.v, 3)} SUI</strong>
        <span className="dim mono">
          after #{active.m.edition} · {new Date(active.t).toLocaleString()}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--solar)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--solar)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L${W} ${H} L0 ${H} Z`} fill="url(#area)" />
        <path d={line} fill="none" stroke="var(--solar)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {xy.map((p, i) => (
          <rect key={i} x={p.x - W / series.length / 2} y={0} width={W / series.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
        {hover !== null && <circle cx={xy[hover].x} cy={xy[hover].y} r="5" fill="var(--solar)" />}
      </svg>
    </div>
  );
}

function StudioRow({ drop, cap }: { drop: Drop; cap: CreatorCap }) {
  const account = useCurrentAccount()!;
  const now = useNow(5_000);
  const phase = dropPhase(drop, now);
  const { execute } = useExecute();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState<"withdraw" | "pause" | null>(null);
  const [preview, setPreview] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["studio-drops"] }),
      queryClient.invalidateQueries({ queryKey: keys.drop(drop.id) }),
      queryClient.invalidateQueries({ queryKey: ["balance", account.address] }),
    ]);

  const act = async (kind: "withdraw" | "pause") => {
    setBusy(kind);
    try {
      await execute(() =>
        kind === "withdraw"
          ? withdrawTx({ capId: cap.id, dropId: drop.id, recipient: account.address })
          : setPausedTx({ capId: cap.id, dropId: drop.id, paused: !drop.paused }),
      );
      toast(kind === "withdraw" ? `Withdrew ${formatSui(drop.revenue)} SUI` : drop.paused ? "Drop resumed" : "Drop paused", "success");
      await refresh();
    } catch (error) {
      toast(friendlyError(error), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="studio-row">
      <Link to={`/drop/${drop.id}`} className="studio-thumb">
        <Cover drop={drop} />
      </Link>
      <div className="studio-main">
        <div className="studio-title">
          <Link to={`/drop/${drop.id}`}>{drop.title}</Link>
          <PhasePill phase={phase} />
        </div>
        <SupplyBar minted={drop.minted} supply={drop.supply} />
        <span className="dim mono" style={{ fontSize: 12.5 }}>
          {drop.minted} / {drop.supply} · {drop.collectors} collectors · {formatSui(drop.grossSales)} SUI gross
        </span>
      </div>
      <div className="studio-actions">
        {phase === "draft" ? (
          <button className="btn btn-primary btn-sm" onClick={() => setFinishing(true)}>
            Finish launch
          </button>
        ) : (
          <>
            <button className="btn btn-primary btn-sm" disabled={drop.revenue === 0n || !!busy} onClick={() => act("withdraw")}>
              {busy === "withdraw" && <span className="spinner" />} Withdraw {drop.revenue > 0n ? `${formatSui(drop.revenue, 3)}` : ""}
            </button>
            <button className="btn btn-sm" disabled={!!busy} onClick={() => act("pause")}>
              {busy === "pause" && <span className="spinner" />} {drop.paused ? "Resume" : "Pause"}
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setPreview(true)} aria-label="Preview content">
              <IconUnlock size={16} />
            </button>
          </>
        )}
      </div>
      <UnlockModal open={preview} onClose={() => setPreview(false)} drop={drop} proof={{ kind: "creator", capId: cap.id }} />
      <FinishModal open={finishing} onClose={() => setFinishing(false)} drop={drop} cap={cap} />
    </div>
  );
}

/** Completes a launch that stopped after create_drop (wallet closed, tab lost…). */
function FinishModal({ open, onClose, drop, cap }: { open: boolean; onClose: () => void; drop: Drop; cap: CreatorCap }) {
  const { finish, progress } = useLaunch();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [working, setWorking] = useState(false);

  const run = async () => {
    if (!file) return;
    setWorking(true);
    try {
      await finish({ dropId: drop.id, capId: cap.id, content: file });
      toast(`${drop.title} is live`, "success");
      onClose();
    } catch (error) {
      toast(friendlyError(error), "error");
    } finally {
      setWorking(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} label="Finish launch">
      <h2>Finish “{drop.title}”</h2>
      <p className="muted" style={{ marginBottom: 20 }}>
        The drop exists on-chain but has no content yet. Add the work and we'll encrypt, store and publish it.
      </p>
      <label className="dropzone" style={{ minHeight: 140 }}>
        <IconLock size={24} />
        <strong>{file ? file.name : "Choose the file collectors unlock"}</strong>
        <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <ol className="timeline" style={{ margin: "20px 0" }}>
        {LAUNCH_STEPS.slice(2).map((s) => (
          <li key={s.id} data-state={progress[s.id]}>
            <span className="timeline-dot">{progress[s.id] === "active" && <span className="spinner" />}</span>
            {s.label}
          </li>
        ))}
      </ol>
      <button className="btn btn-primary btn-block" disabled={!file || working} onClick={run}>
        {working ? "Publishing…" : "Encrypt & publish"}
      </button>
    </Modal>
  );
}
