"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ROLE_LABELS, ROLE_SHORT_LABELS, type UserRole } from "@/lib/roles";
import { Icon } from "./icon";
import { Avatar } from "./ui";

export function UserMenu({
  name,
  email,
  role,
  onSignOut,
  profileHref,
}: {
  name: string;
  email: string;
  role: UserRole;
  onSignOut: () => void;
  profileHref?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${name}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar name={name} size="sm" />
        <span className="topbar-user" style={{ maxWidth: 160 }}>
          <span>{name}</span>
        </span>
        <Icon name="chevron-down" size={15} />
      </button>

      {open ? (
        <div className="menu-panel" role="menu" aria-label="Account">
          <div className="menu-header">
            <strong title={name}>{name}</strong>
            <small title={email}>{email}</small>
          </div>
          <p className="menu-label">{ROLE_LABELS[role] ?? ROLE_SHORT_LABELS[role]}</p>
          {profileHref ? (
            <Link href={profileHref} className="menu-item" role="menuitem" onClick={() => setOpen(false)}>
              <Icon name="user" size={16} /> My profile
            </Link>
          ) : null}
          <div className="menu-separator" />
          <button
            type="button"
            className="menu-item menu-item-danger"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
          >
            <Icon name="logout" size={16} /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
