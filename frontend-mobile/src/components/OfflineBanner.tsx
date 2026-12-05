import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { formatLastSynced, type QueueSummary } from "../offline/offline-utils";
import { Button, colors } from "../ui";

export function OfflineBanner(props: {
  online: boolean;
  lastSyncedAt: string | null;
  queue: QueueSummary;
  syncing: boolean;
  error?: string | null;
  onSyncNow: () => void;
}) {
  const hasQueue = props.queue.active > 0;
  if (props.online && !hasQueue && !props.syncing) return null;

  const failed = props.queue.failed;
  const retryable = props.queue.retryableFailed;
  return (
    <View style={[styles.banner, props.online ? styles.online : styles.offline]}>
      <View style={styles.content}>
        <View style={styles.titleRow}>
          {props.syncing ? <ActivityIndicator size="small" color={colors.primary} /> : null}
          <Text style={styles.title}>
            {!props.online
              ? "Offline — student reads use cached data"
              : props.syncing
                ? "Syncing queued applications..."
                : "Offline application queue"}
          </Text>
        </View>
        <Text style={styles.subtitle}>
          {hasQueue
            ? `${props.queue.active} application${props.queue.active === 1 ? "" : "s"} waiting${
                failed > 0 ? ` · ${failed} failed${retryable > 0 ? ` (${retryable} retryable)` : ""}` : ""
              }`
            : formatLastSynced(props.lastSyncedAt)}
        </Text>
        {props.error ? <Text style={styles.error}>{props.error}</Text> : null}
      </View>
      {props.online && hasQueue ? (
        <Button label="Sync now" variant="secondary" compact busy={props.syncing} onPress={props.onSyncNow} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  offline: { backgroundColor: colors.warningSoft, borderBottomColor: "#efd5a4" },
  online: { backgroundColor: colors.primarySoft, borderBottomColor: "#c7d4f8" },
  content: { flex: 1, gap: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 13, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 12, color: colors.textMuted },
  error: { fontSize: 12, color: colors.danger },
});
