"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getAccessToken } from "@/lib/auth";
import { getUnreadNotificationCount } from "@/lib/api";
import { Icon } from "./icon";

const POLL_INTERVAL_MS = 30_000;

export function NotificationBell() {
  const [unread, setUnread] = useState(0);
  const [realtime, setRealtime] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);

  const refresh = useCallback(() => {
    getUnreadNotificationCount()
      .then((response) => setUnread(response.unreadCount))
      .catch(() => {
        // Non-critical background refresh; the page surfaces actionable errors.
      });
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
          // Let any data view refresh itself for real-time entity updates
          // (e.g. recruiter status changes) without a page reload.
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

  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <Link
      href="/dashboard/notifications"
      className="icon-button notification-button"
      aria-label={label}
      title={realtime ? `${label} · live updates on` : label}
    >
      <Icon name="bell" size={20} />
      {unread > 0 ? (
        <span className="notification-count" aria-hidden="true">
          {unread > 99 ? "99+" : unread}
        </span>
      ) : null}
      {realtime ? <span className="live-dot" aria-hidden="true" /> : null}
    </Link>
  );
}
