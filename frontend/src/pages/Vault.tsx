import { useCurrentAccount } from "@mysten/dapp-kit-react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { grpc } from "../app/clients.ts";
import { openConnectModal } from "../components/ConnectButton.tsx";
import { IconUnlock } from "../components/Icons.tsx";
import { PassArt } from "../components/PassArt.tsx";
import { usePasses } from "../hooks/data.ts";
import { formatBytes } from "../lib/format.ts";
import { mediaKind, type Drop, type Pass } from "../lib/models.ts";
import { getDrops } from "../lib/queries.ts";
import { Cover } from "../components/DropBits.tsx";
import { UnlockModal } from "./DropPage.tsx";

export function Vault() {
  const account = useCurrentAccount();
  const passes = usePasses(account?.address);
  const dropIds = useMemo(() => [...new Set((passes.data ?? []).map((p) => p.dropId))], [passes.data]);
  const drops = useQuery({
    queryKey: ["vault-drops", ...dropIds],
    queryFn: () => getDrops(grpc, dropIds),
    enabled: dropIds.length > 0,
  });
  const dropsById = useMemo(() => new Map((drops.data ?? []).map((d) => [d.id, d])), [drops.data]);
  const [open, setOpen] = useState<{ drop: Drop; pass: Pass } | null>(null);

  if (!account) {
    return (
      <div className="container page">
        <div className="empty">
          <h3>Your vault is locked</h3>
          <p>Sign in to see the passes you hold and unlock everything they open.</p>
          <button className="btn btn-primary" onClick={openConnectModal}>
            Sign in
          </button>
        </div>
      </div>
    );
  }

  const list = [...(passes.data ?? [])].sort((a, b) => b.mintedAt - a.mintedAt);

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">Vault</span>
        <h1 className="page-title">
          Everything <span className="serif">you own</span>
        </h1>
        <p className="muted page-lead">
          {list.length > 0
            ? `${list.length} pass${list.length === 1 ? "" : "es"} across ${dropIds.length} drop${dropIds.length === 1 ? "" : "s"}. Each one is a key.`
            : "Passes you collect show up here, ready to unlock."}
        </p>
      </header>

      {passes.isLoading ? (
        <div className="vault-grid">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton" style={{ aspectRatio: "3 / 4" }} />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="empty">
          <h3>Nothing collected yet</h3>
          <p>Find a drop you love and collect its pass. Free drops are a great place to start.</p>
          <Link to="/explore" className="btn btn-primary">
            Explore drops
          </Link>
        </div>
      ) : (
        <div className="vault-grid">
          {list.map((pass, i) => {
            const drop = dropsById.get(pass.dropId);
            return (
              <motion.article
                key={pass.id}
                className="vault-card"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 8) * 0.05, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="vault-card-art">
                  {drop ? <Cover drop={drop} /> : <PassArt seed={pass.dropId} />}
                  <span className="vault-sig">
                    <PassArt seed={pass.id} />
                  </span>
                  <span className="vault-edition mono">#{String(pass.edition).padStart(3, "0")}</span>
                </div>
                <div className="vault-card-body">
                  <Link to={`/drop/${pass.dropId}`} className="drop-card-title">
                    {pass.title}
                  </Link>
                  <div className="drop-card-artist">{pass.artist}</div>
                  {drop && (
                    <div className="dim mono" style={{ fontSize: 12, marginTop: 8 }}>
                      {mediaKind(drop.contentType)} · {formatBytes(drop.contentSize)}
                    </div>
                  )}
                  <button
                    className="btn btn-primary btn-block"
                    style={{ marginTop: 16 }}
                    disabled={!drop?.isLive}
                    onClick={() => drop && setOpen({ drop, pass })}
                  >
                    <IconUnlock size={17} /> Unlock
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {open && (
        <UnlockModal
          open
          onClose={() => setOpen(null)}
          drop={open.drop}
          proof={{ kind: "pass", passId: open.pass.id }}
        />
      )}
    </div>
  );
}
