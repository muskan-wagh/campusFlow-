"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Alert, EmptyState, LoadingBlock, PageHeader } from "@/components/ui";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api";
import { relativeTime } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { useAsyncData } from "@/lib/use-async";

export default function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const notifications = useAsyncData(() => listNotifications({ limit: 50, unreadOnly }), [unreadOnly]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function announceChange() {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("campusflow:notifications-changed"));
  }

  async function markOne(notificationId: string) {
    setBusy(true);
    setError(null);
    try {
      await markNotificationRead(notificationId);
      notifications.reload();
      announceChange();
    } catch (err) {
      setError(errorMessage(err, "Unable to mark this notification as read."));
    } finally {
      setBusy(false);
    }
  }

  async function markAll() {
    setBusy(true);
    setError(null);
    try {
      await markAllNotificationsRead();
      notifications.reload();
      announceChange();
    } catch (err) {
      setError(errorMessage(err, "Unable to mark notifications as read."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Status changes, interviews, offers and payment updates delivered to your account."
        actions={
          <div className="row wrap">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setUnreadOnly((value) => !value)}>
              <Icon name={unreadOnly ? "check" : "eye"} size={15} /> {unreadOnly ? "Showing unread" : "Show unread only"}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void markAll()} disabled={busy}>
              <Icon name="check" size={15} /> Mark all read
            </button>
          </div>
        }
      />

      {error ? <Alert tone="error" title="Action failed">{error}</Alert> : null}
      {notifications.error ? <Alert tone="error" title="Could not load notifications">{notifications.error}</Alert> : null}

      {notifications.loading && !notifications.data ? <LoadingBlock label="Loading notifications…" /> : null}

      {notifications.data && notifications.data.items.length === 0 && !notifications.loading ? (
        <EmptyState
          icon="bell"
          title={unreadOnly ? "No unread notifications" : "No notifications yet"}
          description="Application status changes, interview invites and offers will show up here."
        />
      ) : null}

      <ul className="notification-list">
        {notifications.data?.items.map((notification) => {
          const unread = !notification.readAt;
          return (
            <li key={notification.notificationId} className={`notification-item${unread ? " notification-item-unread" : ""}`}>
              <span className="notification-icon" aria-hidden="true">
                <Icon name={notification.type.includes("PAYMENT") ? "card" : notification.type.includes("OFFER") ? "award" : notification.type.includes("INTERVIEW") ? "calendar" : "bell"} size={17} />
              </span>
              <div className="notification-content">
                <strong>{notification.title}</strong>
                <p>{notification.message}</p>
                <span className="notification-meta">{relativeTime(notification.createdAt)}</span>
              </div>
              {unread ? (
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => void markOne(notification.notificationId)} disabled={busy}>
                  Mark read
                </button>
              ) : (
                <span className="badge badge-neutral">Read</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
