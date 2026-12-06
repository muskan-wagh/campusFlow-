"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getAccessToken } from "@/lib/auth";
import { getUnreadNotificationCount, listNotifications, markNotificationRead, type NotificationView } from "@/lib/api";
import { relativeTime } from "@/lib/format";
import { Icon } from "./icon";

const POLL_INTERVAL_MS = 30_000;

function notificationIcon(type: string): "card" | "award" | "calendar" | "bell" {
  if (type.includes("PAYMENT")) return "card";
  if (type.includes("OFFER")) return "award";
  if (type.includes("INTERVIEW")) return "calendar";
  return "bell";
}

export function NotificationBell() {
  const [unread, setUnread] = useState(0);
  const [realtime, setRealtime] = useState(false);
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<NotificationView[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const refresh = useCallback(() => {
    getUnreadNotificationCount()
      .then((response) => setUnread(response.unreadCount))
      .catch(() => {
        // Non-critical background refresh; the page surfaces actionable errors.
      });
  }, []);

  const loadRecent = useCallback(() => {
    setRecentLoading(true);
    listNotifications({ limit: 5 })
      .then((response) => setRecent(response.items))
      .catch(() => setRecent([]))
      .finally(() => setRecentLoading(false));
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, POLL_INTERVAL_MS);
    function onChanged() {
      refresh();
    }
    window.addEventListener("campusflow:notifications-changed", onChanged);
    window.addEventListener("focus", onChanged);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("campusflow:notifications-changed", onChanged);
      window.removeEventListener("focus", onChanged);
    };
  }, [refresh]);

  // Real-time WebSocket: preserved exactly; layers on top of polling.
  useEffect(() => {
    const endpoint = process.env.NEXT_PUBLIC_WS_ENDPOINT;
    const token = getAccessToken();
    if (!endpoint || !token) return;
    const wsEndpoint: string = endpoint;
    const wsToken: string = token;

    let disposed = false;
    let reconnectTimer: number | undefined;

    function connect() {
      if (disposed) return;
      const url = `${wsEndpoint}${wsEndpoint.includes("?") ? "&" : "?"}token=${encodeURIComponent(wsToken)}`;
      try {
        const socket = new WebSocket(url);
        socketRef.current = socket;
        socket.onopen = () => setRealtime(true);
        socket.onmessage = (event) => {
          void refresh();
          let parsed: unknown;
          try { parsed = JSON.parse(typeof event.data === "string" ? event.data : ""); } catch { parsed = undefined; }
          window.dispatchEvent(new CustomEvent("campusflow:realtime", { detail: parsed }));
          window.dispatchEvent(new Event("campusflow:notifications-changed"));
        };
        socket.onerror = () => socket.close();
        socket.onclose = () => {
          setRealtime(false);
          if (!disposed) reconnectTimer = window.setTimeout(connect, 10_000);
        };
      } catch {
        reconnectTimer = window.setTimeout(connect, 10_000);
      }
    }

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      setRealtime(false);
      socketRef.current?.close();
    };
  }, [refresh]);

  // Close on outside click / Escape.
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

  async function markOne(notificationId: string) {
    try {
      await markNotificationRead(notificationId);
      setRecent((current) =>
        current.map((item) => (item.notificationId === notificationId ? { ...item, readAt: new Date().toISOString() } : item)),
      );
      refresh();
      window.dispatchEvent(new CustomEvent("campusflow:notifications-changed"));
    } catch {
      // Non-critical; full page surfaces actionable errors.
    }
  }

  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <div className="menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="icon-button notification-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={realtime ? `${label} · live updates on` : label}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadRecent();
        }}
      >
        <Icon name="bell" size={20} />
        {unread > 0 ? (
          <span className="notification-count" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
        {realtime ? <span className="live-dot" aria-hidden="true" /> : null}
      </button>

      {open ? (
        <div className="menu-panel menu-panel-wide" role="menu" aria-label="Notifications">
          <div className="menu-header between" style={{ alignItems: "center" }}>
            <strong>Notifications</strong>
            {unread > 0 ? <span className="badge badge-indigo">{unread} unread</span> : null}
          </div>
          <div className="menu-scroll">
            {recentLoading ? (
              <p className="menu-notif-msg" style={{ padding: 14 }}>Loading…</p>
            ) : recent.length === 0 ? (
              <p className="menu-notif-msg" style={{ padding: 14 }}>No notifications yet.</p>
            ) : (
              recent.map((notification) => {
                const isUnread = !notification.readAt;
                return (
                  <button
                    key={notification.notificationId}
                    type="button"
                    className={`menu-notif${isUnread ? " menu-notif-unread" : ""}`}
                    onClick={() => void markOne(notification.notificationId)}
                  >
                    <span className="notification-icon" aria-hidden="true">
                      <Icon name={notificationIcon(notification.type)} size={15} />
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span className="menu-notif-title">{notification.title}</span>
                      <span className="menu-notif-msg">{notification.message}</span>
                      <span className="menu-notif-time">{relativeTime(notification.createdAt)}</span>
                    </span>
                    {isUnread ? <span className="unread-dot" aria-hidden="true" /> : null}
                  </button>
                );
              })
            )}
          </div>
          <div className="menu-footer">
            <Link href="/dashboard/notifications" className="btn btn-secondary btn-sm btn-block" onClick={() => setOpen(false)}>
              View all notifications
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
