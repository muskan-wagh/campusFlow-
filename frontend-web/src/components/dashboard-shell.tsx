"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  isNavItemActive,
  isPathAllowedForRole,
  navItemsForRole,
  pageTitleForPath,
  requiredRoleForPath,
  ROLE_SHORT_LABELS,
  roleHomePath,
} from "@/lib/roles";
import { Icon } from "./icon";
import { NotificationBell } from "./notification-bell";
import { SessionProvider, useSession } from "./session";
import { Avatar, LoadingBlock } from "./ui";

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <ShellFrame>{children}</ShellFrame>
    </SessionProvider>
  );
}

function Brand() {
  return (
    <Link href="/dashboard" className="brand" aria-label="CampusFlow dashboard home">
      <span className="brand-mark" aria-hidden="true">
        <span>C</span>
      </span>
      <span className="brand-copy">
        <strong>CampusFlow</strong>
        <small>Placement OS</small>
      </span>
    </Link>
  );
}

function ShellFrame({ children }: { children: ReactNode }) {
  const { me, loading, error, refresh, signOut } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);
  // The drawer is tied to the path it was opened on, so navigation closes it
  // without an effect that writes state.
  const mobileOpen = mobileOpenPath !== null && mobileOpenPath === pathname;

  useEffect(() => {
    if (!me) return;
    if (pathname === "/dashboard") {
      router.replace(roleHomePath(me.user.role));
      return;
    }
    if (!isPathAllowedForRole(pathname, me.user.role)) {
      router.replace(roleHomePath(me.user.role));
    }
  }, [me, pathname, router]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpenPath(null);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  if (loading && !me) {
    return (
      <div className="boot-screen">
        <Brand />
        <LoadingBlock label="Preparing your dashboard…" />
      </div>
    );
  }

  if (error && !me) {
    return (
      <div className="boot-screen">
        <Brand />
        <div className="boot-error">
          <h1>We couldn&apos;t load your account</h1>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!me) return null;

  const requiredRole = requiredRoleForPath(pathname);
  if (requiredRole && requiredRole !== me.user.role) {
    return (
      <div className="boot-screen">
        <Brand />
        <LoadingBlock label="Taking you to your dashboard…" />
      </div>
    );
  }

  const navItems = navItemsForRole(me.user.role);
  const title = pageTitleForPath(pathname);
  const userLabel = me.user.name?.trim() || me.user.email;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {mobileOpen ? (
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileOpenPath(null)}
        />
      ) : null}

      <aside
        id="app-sidebar"
        className={`sidebar${mobileOpen ? " sidebar-open" : ""}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-top">
          <Brand />
          <button
            type="button"
            className="sidebar-close icon-button-dark"
            aria-label="Close navigation"
            onClick={() => setMobileOpenPath(null)}
          >
            <Icon name="x" />
          </button>
        </div>

        <div className="sidebar-role">
          <span>{ROLE_SHORT_LABELS[me.user.role]}</span>
          <p>{userLabel}</p>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const active = isNavItemActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link${active ? " nav-link-active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileOpenPath(null)}
              >
                <Icon name={item.icon} size={18} />
                <span>{item.label}</span>
                {active ? <span className="nav-active-dot" aria-hidden="true" /> : null}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <Avatar name={userLabel} size="sm" />
            <div>
              <strong title={userLabel}>{userLabel}</strong>
              <small title={me.user.email}>{me.user.email}</small>
            </div>
          </div>
          <button type="button" className="sidebar-signout" onClick={signOut}>
            <Icon name="logout" size={17} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="shell-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-button mobile-nav-toggle"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              aria-controls="app-sidebar"
              onClick={() => setMobileOpenPath(pathname)}
            >
              <Icon name="menu" size={21} />
            </button>
            <div className="topbar-title">
              <p className="topbar-role">{ROLE_SHORT_LABELS[me.user.role]} workspace</p>
              <h1>{title}</h1>
            </div>
          </div>
          <div className="topbar-actions">
            <NotificationBell />
            <span className={`role-pill role-${me.user.role.toLowerCase()}`}>{ROLE_SHORT_LABELS[me.user.role]}</span>
            <div className="topbar-user" title={me.user.email}>
              <Avatar name={userLabel} size="sm" />
              <span>{userLabel}</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm topbar-signout" onClick={signOut}>
              <Icon name="logout" size={16} />
              Sign out
            </button>
          </div>
        </header>

        <main id="main-content" className="app-content">
          {children}
        </main>
      </div>
    </div>
  );
}
