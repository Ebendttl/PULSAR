import {
  useCurrentAccount,
  useCurrentWallet,
  useDAppKit,
  useWalletConnection,
  useWallets,
} from "@mysten/dapp-kit-react";
import { isEnokiWallet } from "@mysten/enoki";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { grpc } from "../app/clients.ts";
import { ZK_LOGIN_ENABLED } from "../lib/config.ts";
import { formatSui, shortAddress } from "../lib/format.ts";
import { IconCopy, IconGoogle, IconLogout, IconStudio, IconVault } from "./Icons.tsx";
import { Modal } from "./Modal.tsx";
import { PassArt } from "./PassArt.tsx";
import { useToast } from "./Toast.tsx";

/** Shared open/close state so "Connect" CTAs anywhere can open the modal. */
const listeners = new Set<(open: boolean) => void>();
export const openConnectModal = () => listeners.forEach((fn) => fn(true));

export function ConnectModal() {
  const [open, setOpen] = useState(false);
  const wallets = useWallets();
  const dAppKit = useDAppKit();
  const toast = useToast();
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    listeners.add(setOpen);
    return () => void listeners.delete(setOpen);
  }, []);

  const social = wallets.filter((w) => isEnokiWallet(w));
  const extensions = wallets.filter((w) => !isEnokiWallet(w));

  const connect = async (wallet: (typeof wallets)[number]) => {
    setPending(wallet.name);
    try {
      await dAppKit.connectWallet({ wallet });
      setOpen(false);
      toast(`Connected with ${wallet.name}`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Connection failed", "error");
    } finally {
      setPending(null);
    }
  };

  return (
    <Modal open={open} onClose={() => setOpen(false)} label="Connect">
      <h2>Step inside</h2>
      <p className="muted" style={{ marginBottom: 24 }}>
        {ZK_LOGIN_ENABLED
          ? "Sign in with Google for a Sui account in seconds, with no seed phrase. Or bring your own wallet."
          : "Connect a Sui wallet to collect passes and launch drops."}
      </p>
      <div className="wallet-list">
        {social.map((wallet) => (
          <button key={wallet.name} className="wallet-option featured" onClick={() => connect(wallet)} disabled={!!pending}>
            <IconGoogle size={28} />
            <span style={{ flex: 1 }}>Continue with Google</span>
            {pending === wallet.name ? <span className="spinner" /> : <span className="pill">zkLogin</span>}
          </button>
        ))}
        {extensions.map((wallet) => (
          <button key={wallet.name} className="wallet-option" onClick={() => connect(wallet)} disabled={!!pending}>
            <img src={wallet.icon} alt="" />
            <span style={{ flex: 1 }}>{wallet.name}</span>
            {pending === wallet.name && <span className="spinner" />}
          </button>
        ))}
        {wallets.length === 0 && (
          <div className="empty" style={{ padding: 32 }}>
            <p>
              No Sui wallet detected. Install{" "}
              <a className="accent" href="https://slush.app" target="_blank" rel="noreferrer">
                Slush
              </a>{" "}
              to get started.
            </p>
          </div>
        )}
      </div>
      <p className="dim" style={{ fontSize: 13, marginTop: 20 }}>
        PULSAR is non-custodial. We never see your keys.
      </p>
    </Modal>
  );
}

export function ConnectButton() {
  const account = useCurrentAccount();
  const wallet = useCurrentWallet();
  const { isConnecting, isReconnecting } = useWalletConnection();
  const dAppKit = useDAppKit();
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const balance = useQuery({
    queryKey: ["balance", account?.address],
    queryFn: () => grpc.core.getBalance({ owner: account!.address }),
    enabled: Boolean(account),
    refetchInterval: 15_000,
  });

  useEffect(() => {
    if (!menu) return;
    const close = (event: MouseEvent) => !ref.current?.contains(event.target as Node) && setMenu(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  if (!account) {
    return (
      <button className="btn btn-primary btn-sm" onClick={openConnectModal} disabled={isConnecting || isReconnecting}>
        {isConnecting || isReconnecting ? <span className="spinner" /> : null}
        {isReconnecting ? "Reconnecting" : "Sign in"}
      </button>
    );
  }

  const sui = balance.data ? BigInt(balance.data.balance.balance) : null;

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button className="account-btn" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
        <span className="avatar">
          <PassArt seed={account.address} label="Account avatar" />
        </span>
        <span className="mono">{shortAddress(account.address)}</span>
      </button>
      <AnimatePresence>
        {menu && (
          <motion.div
            className="menu"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <div style={{ padding: "10px 12px 12px" }}>
              <div className="dim mono">{wallet?.name}</div>
              <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                {sui === null ? "—" : formatSui(sui, 3)} <span className="muted" style={{ fontSize: 14 }}>SUI</span>
              </div>
            </div>
            <div className="menu-sep" />
            <Link className="menu-item" to="/vault" onClick={() => setMenu(false)}>
              <IconVault size={18} /> My vault
            </Link>
            <Link className="menu-item" to="/studio" onClick={() => setMenu(false)}>
              <IconStudio size={18} /> Creator studio
            </Link>
            <button
              className="menu-item"
              onClick={() => {
                navigator.clipboard.writeText(account.address);
                toast("Address copied", "success");
                setMenu(false);
              }}
            >
              <IconCopy size={18} /> Copy address
            </button>
            <div className="menu-sep" />
            <button className="menu-item" onClick={() => dAppKit.disconnectWallet().then(() => setMenu(false))}>
              <IconLogout size={18} /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
