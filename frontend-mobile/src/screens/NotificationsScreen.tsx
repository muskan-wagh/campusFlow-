import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  ApiError,
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationView,
} from "../api";
import {
  getLastSyncedAt,
  loadCachedNotifications,
  markAllNotificationsReadInCache,
  markNotificationReadInCache,
  readCachedUnreadCount,
  saveCachedNotifications,
} from "../offline/service";
import {
  Badge,
  Button,
  CacheBanner,
  Card,
  Chip,
  EmptyState,
  Message,
  colors,
  commonStyles,
  formatDateTime,
} from "../ui";

export function NotificationsScreen(props: {
  userId: string;
  online: boolean;
  refreshKey: number;
  onSessionExpired: () => void;
  onUnreadChange: (count: number) => void;
}) {
  const [notifications, setNotifications] = useState<NotificationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busy, setBusy] = useState(false);

  const applyUnreadCount = useCallback(
    (items: NotificationView[]) => {
      props.onUnreadChange(items.filter((notification) => !notification.readAt).length);
    },
    [props.onUnreadChange],
  );

  const load = useCallback(
    async (mode: "initial" | "refresh" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        if (props.online) {
          const [list, unread] = await Promise.all([getNotifications({ limit: 100 }), getUnreadNotificationCount()]);
          setNotifications(list.items);
          setFromCache(false);
          await saveCachedNotifications(props.userId, list.items);
          setCachedAt(await getLastSyncedAt(props.userId));
          props.onUnreadChange(unread.unreadCount);
        } else {
          const cached = await loadCachedNotifications(props.userId);
          setNotifications(cached.items);
          setFromCache(true);
          setCachedAt(cached.cachedAt);
          props.onUnreadChange(await readCachedUnreadCount(props.userId));
          if (!cached.available) setError("Offline cache is unavailable on this device.");
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          props.onSessionExpired();
          return;
        }
        const cached = await loadCachedNotifications(props.userId);
        setNotifications(cached.items);
        setFromCache(true);
        setCachedAt(cached.cachedAt);
        props.onUnreadChange(await readCachedUnreadCount(props.userId));
        setError(
          cached.items.length > 0
            ? `Could not refresh notifications. ${err instanceof Error ? err.message : ""}`.trim()
            : err instanceof Error
              ? err.message
              : "Could not load notifications.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [props.online, props.onSessionExpired, props.onUnreadChange, props.userId],
  );

  useEffect(() => {
    void load();
  }, [load, props.refreshKey]);

  async function onMarkRead(notification: NotificationView) {
    if (notification.readAt) return;
    if (!props.online) {
      setError("Reconnect to mark notifications as read.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await markNotificationRead(notification.notificationId);
      const readAt = new Date().toISOString();
      const next = notifications.map((item) =>
        item.notificationId === notification.notificationId ? { ...item, readAt } : item,
      );
      setNotifications(next);
      await saveCachedNotifications(props.userId, next);
      await markNotificationReadInCache(props.userId, notification.notificationId);
      applyUnreadCount(next);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not mark the notification as read.");
    } finally {
      setBusy(false);
    }
  }

  async function onMarkAllRead() {
    if (!props.online) {
      setError("Reconnect to mark all notifications as read.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await markAllNotificationsRead();
      const readAt = new Date().toISOString();
      const next = notifications.map((item) => (item.readAt ? item : { ...item, readAt }));
      setNotifications(next);
      await saveCachedNotifications(props.userId, next);
      await markAllNotificationsReadInCache(props.userId);
      applyUnreadCount(next);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not mark all notifications as read.");
    } finally {
      setBusy(false);
    }
  }

  const unreadCount = notifications.filter((notification) => !notification.readAt).length;
  const visible = unreadOnly ? notifications.filter((notification) => !notification.readAt) : notifications;

  return (
    <ScrollView
      style={commonStyles.screen}
      contentContainerStyle={commonStyles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} />}
    >
      <View style={commonStyles.spread}>
        <View style={{ flex: 1 }}>
          <Text style={commonStyles.title}>Notifications</Text>
          <Text style={commonStyles.subtitle}>Application, interview, and offer updates.</Text>
        </View>
        <Badge label={`${unreadCount} unread`} tone={unreadCount > 0 ? "warning" : "neutral"} />
      </View>

      {fromCache || error ? (
        <CacheBanner
          offline={!props.online}
          cachedAt={cachedAt}
          error={error}
          onRetry={() => void load("refresh")}
          retrying={refreshing}
        />
      ) : null}

      <View style={commonStyles.spread}>
        <View style={styles.filters}>
          <Chip label="All" active={!unreadOnly} onPress={() => setUnreadOnly(false)} />
          <Chip label={`Unread${unreadCount > 0 ? ` (${unreadCount})` : ""}`} active={unreadOnly} onPress={() => setUnreadOnly(true)} />
        </View>
        <Button
          label="Mark all read"
          variant="secondary"
          compact
          disabled={!props.online || unreadCount === 0}
          busy={busy}
          onPress={() => void onMarkAllRead()}
        />
      </View>

      {!props.online ? <Message tone="warning">Read receipts require a connection. Unread notifications are cached locally.</Message> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={commonStyles.muted}>Loading notifications...</Text>
        </View>
      ) : visible.length === 0 ? (
        <EmptyState
          title={unreadOnly ? "No unread notifications" : "No notifications yet"}
          message="Updates about your applications, interviews, offers, and payments will appear here."
        />
      ) : (
        visible.map((notification) => (
          <Pressable
            key={notification.notificationId}
            accessibilityRole="button"
            onPress={() => void onMarkRead(notification)}
          >
            <Card style={[styles.card, !notification.readAt && styles.unreadCard]}>
              <View style={styles.headerRow}>
                <View style={styles.dotColumn}>
                  <View style={[styles.dot, !notification.readAt && styles.dotUnread]} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.title, !notification.readAt && styles.titleUnread]}>{notification.title}</Text>
                  <Text style={commonStyles.body}>{notification.message}</Text>
                  <Text style={styles.time}>{formatDateTime(notification.createdAt)}</Text>
                </View>
              </View>
              {!notification.readAt ? <Text style={styles.tapHint}>Tap to mark read</Text> : null}
            </Card>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: "row", gap: 8, flexWrap: "wrap", flex: 1 },
  loading: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 20 },
  card: { gap: 6 },
  unreadCard: { borderColor: "#c7d4f8", backgroundColor: "#fbfcff" },
  headerRow: { flexDirection: "row", gap: 10 },
  dotColumn: { paddingTop: 6 },
  dot: { width: 9, height: 9, borderRadius: 999, backgroundColor: "#cbd5e1" },
  dotUnread: { backgroundColor: colors.primary },
  title: { fontSize: 15, fontWeight: "600", color: colors.text },
  titleUnread: { fontWeight: "700" },
  time: { fontSize: 11, color: colors.textMuted, marginTop: 3 },
  tapHint: { fontSize: 11, color: colors.primary, fontWeight: "600", textAlign: "right" },
});
