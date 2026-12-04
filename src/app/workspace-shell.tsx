"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./workspace-shell.module.css";

const pages = [
  { href: "/", label: "Overview" },
  { href: "/reviews", label: "Reviews" },
  { href: "/outputs", label: "Pulse & fees" },
  { href: "/how-it-works", label: "How it Works" },
];

export function WorkspaceShell({
  children,
  activePath,
}: {
  children: ReactNode;
  activePath?: string;
}) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;

  return (
    <div className={styles.appShell}>
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <Link className={styles.brand} href="/" aria-label="GrowwLens home">
            <Image
              className={styles.brandLogo}
              src="/growwlens-logo.png"
              alt="GrowwLens"
              width={2172}
              height={724}
            />
          </Link>
          <div className={styles.topBarRight}>
            <span className={styles.workspaceLabel}>PRODUCT WORKSPACE</span>
            <span className={styles.avatar} aria-hidden="true">D</span>
          </div>
        </div>
      </header>
      <div className={styles.navWrap}>
        <nav className={styles.nav} aria-label="Main navigation">
          {pages.map(({ href, label }) => {
            const isActive = currentPath === href;
            return (
              <Link
                className={`${styles.navLink} ${isActive ? styles.navLinkActive : ""}`}
                href={href}
                key={href}
                aria-current={isActive ? "page" : undefined}
              >
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
      <main className={styles.pageWrap}>{children}</main>
    </div>
  );
}
