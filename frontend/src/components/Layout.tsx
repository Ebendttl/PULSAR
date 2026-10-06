import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { NETWORK } from "../lib/config.ts";
import { ConnectButton, ConnectModal } from "./ConnectButton.tsx";
import { IconCompass, IconPlus, IconStudio, IconVault } from "./Icons.tsx";

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="PULSAR home">
      <svg className="logo-mark" viewBox="0 0 28 28" aria-hidden="true">
        <g className="beam">
          <path d="M14 14 L28 11 L28 17 Z" fill="var(--solar)" />
          <path d="M14 14 L0 11 L0 17 Z" fill="var(--solar)" opacity="0.5" />
        </g>
        <circle cx="14" cy="14" r="4.5" fill="var(--text)" />
        <circle cx="14" cy="14" r="8" fill="none" stroke="var(--text)" strokeOpacity="0.25" />
      </svg>
      PULSAR
    </Link>
  );
}

const NAV = [
  { to: "/explore", label: "Explore", icon: IconCompass },
  { to: "/create", label: "Launch", icon: IconPlus },
  { to: "/vault", label: "Vault", icon: IconVault },
  { to: "/studio", label: "Studio", icon: IconStudio },
];

export function Layout() {
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    // Braces matter: newer browsers return a Promise from scrollTo.
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return (
    <>
      <header className="header" data-scrolled={scrolled}>
        <div className="container header-inner">
          <Logo />
          <nav className="nav" aria-label="Main">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="header-actions">
            <span className="net-pill">
              <span className="live-dot" /> Sui {NETWORK}
            </span>
            <ConnectButton />
          </div>
        </div>
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <div>
            <Logo />
            <p style={{ marginTop: 12, maxWidth: 360 }}>
              Built in Lagos for creators everywhere. Encrypted with Seal, stored on Walrus, owned on Sui.
            </p>
          </div>
          <div className="footer-links">
            <a href="https://github.com/Ebendttl/PULSAR" target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href="https://sui.io" target="_blank" rel="noreferrer">
              Sui
            </a>
            <a href="https://walrus.xyz" target="_blank" rel="noreferrer">
              Walrus
            </a>
            <a href="https://seal.mystenlabs.com" target="_blank" rel="noreferrer">
              Seal
            </a>
          </div>
        </div>
      </footer>

      <nav className="tabbar" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to}>
            <Icon size={22} />
            {label}
          </NavLink>
        ))}
      </nav>

      <ConnectModal />
    </>
  );
}
