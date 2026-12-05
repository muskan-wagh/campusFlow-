import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  ApiError,
  getApplication,
  getMyApplications,
  type ApplicationStatus,
  type ApplicationView,
} from "../api";
import {
  deriveApplicationTimeline,
  humanizeStatus,
  queueStatusLabel,
  type PendingApplicationView,
} from "../offline/offline-utils";
import {
  getLastSyncedAt,
  listPendingApplicationViews,
  loadCachedApplications,
  saveCachedApplication,
  saveCachedApplications,
} from "../offline/service";
import {
  Badge,
  Button,
  CacheBanner,
  Card,
  Chip,
  EmptyState,
  Message,
  StatusBadge,
  colors,
  commonStyles,
  formatDate,
  formatDateTime,
} from "../ui";

type ListFilter = "all" | "active" | "offer" | "closed";

type Selected = ApplicationView | PendingApplicationView;

function isPending(value: Selected): value is PendingApplicationView {
  return "queueStatus" in value;
}

export function ApplicationsScreen(props: {
  userId: string;
  online: boolean;
  refreshKey: number;
  syncing: boolean;
  onSessionExpired: () => void;
  onSyncNow: () => void;
  onRetryOperation: (operationId: string) => void;
}) {
  const [applications, setApplications] = useState<ApplicationView[]>([]);
  const [pending, setPending] = useState<PendingApplicationView[]>([]);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ListFilter>("all");

  const load = useCallback(
    async (mode: "initial" | "refresh" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const pendingViews = await listPendingApplicationViews(props.userId);
        setPending(pendingViews);
        if (props.online) {
          const result = await getMyApplications({ limit: 100 });
          setApplications(result.items);
          setFromCache(false);
          await saveCachedApplications(props.userId, result.items);
          setCachedAt(await getLastSyncedAt(props.userId));
        } else {
          const cached = await loadCachedApplications(props.userId);
          setApplications(cached.items);
          setFromCache(true);
          setCachedAt(cached.cachedAt);
          if (!cached.available) setError("Offline cache is unavailable on this device.");
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          props.onSessionExpired();
          return;
        }
        const cached = await loadCachedApplications(props.userId);
        setApplications(cached.items);
        setFromCache(true);
        setCachedAt(cached.cachedAt);
        setError(
          cached.items.length > 0
            ? `Could not refresh applications. ${err instanceof Error ? err.message : ""}`.trim()
            : err instanceof Error
              ? err.message
              : "Could not load applications.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [props.online, props.onSessionExpired, props.userId],
  );

  useEffect(() => {
    void load();
  }, [load, props.refreshKey]);

  function openApplication(application: Selected) {
    setSelected(application);
  }

  function matchesFilter(application: ApplicationView): boolean {
    if (filter === "all") return true;
    if (filter === "active") {
      return ["APPLIED", "UNDER_REVIEW", "SHORTLISTED", "INTERVIEW_SCHEDULED", "SELECTED"].includes(application.status);
    }
    if (filter === "offer") return ["OFFERED", "SELECTED"].includes(application.status);
    return ["REJECTED", "DECLINED"].includes(application.status);
  }

  if (selected) {
    return (
      <ScrollView style={commonStyles.screen} contentContainerStyle={commonStyles.scrollContent}>
        <Button label="← Back to applications" variant="ghost" compact onPress={() => setSelected(null)} />
        {isPending(selected) ? (
          <PendingApplicationDetail
            application={selected}
            syncing={props.syncing}
            online={props.online}
            onRetry={() => props.onRetryOperation(selected.operationId)}
          />
        ) : (
          <ApplicationDetail application={selected} online={props.online} userId={props.userId} />
        )}
      </ScrollView>
    );
  }

  const visible = applications.filter(matchesFilter);

  return (
    <ScrollView
      style={commonStyles.screen}
      contentContainerStyle={commonStyles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} />}
    >
      <Text style={commonStyles.title}>Applications</Text>
      <Text style={commonStyles.subtitle}>Every application, its current stage, and the full status timeline.</Text>

      {fromCache || error ? (
        <CacheBanner
          offline={!props.online}
          cachedAt={cachedAt}
          error={error}
          onRetry={() => void load("refresh")}
          retrying={refreshing}
        />
      ) : null}

      {pending.length > 0 ? (
        <Card style={styles.queueCard}>
          <View style={commonStyles.spread}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Offline application queue</Text>
              <Text style={commonStyles.muted}>
                {pending.length} queued application{pending.length === 1 ? "" : "s"} not yet submitted. PENDING_SYNC is not an applied
                status.
              </Text>
            </View>
            <Badge label={`${pending.length} queued`} tone="warning" />
          </View>
          {!props.online ? (
            <Message tone="warning">Reconnect to sync the queue automatically. The idempotency keys are stored on this device.</Message>
          ) : (
            <Button label="Sync queue now" variant="secondary" compact busy={props.syncing} onPress={props.onSyncNow} />
          )}
        </Card>
      ) : null}

      <View style={styles.filters}>
        <Chip label="All" active={filter === "all"} onPress={() => setFilter("all")} />
        <Chip label="Active" active={filter === "active"} onPress={() => setFilter("active")} />
        <Chip label="Offers" active={filter === "offer"} onPress={() => setFilter("offer")} />
        <Chip label="Closed" active={filter === "closed"} onPress={() => setFilter("closed")} />
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={commonStyles.muted}>Loading applications...</Text>
        </View>
      ) : pending.length === 0 && visible.length === 0 ? (
        <EmptyState
          title="No applications yet"
          message="Apply to a published drive and it will appear here with a live status timeline."
        />
      ) : (
        <>
          {pending.map((application) => (
            <ApplicationRow key={application.key} application={application} onPress={() => void openApplication(application)} />
          ))}
          {visible.map((application) => (
            <ApplicationRow
              key={application.applicationId}
              application={application}
              onPress={() => void openApplication(application)}
            />
          ))}
        </>
      )}
    </ScrollView>
  );
}

function ApplicationRow(props: { application: Selected; onPress: () => void }) {
  const application = props.application;
  const pending = isPending(application);
  return (
    <Card style={styles.rowCard}>
      <View style={styles.rowHeader}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.rowTitle}>{application.driveTitle}</Text>
          <Text style={commonStyles.muted}>{application.companyName}</Text>
        </View>
        <StatusBadge status={pending ? "PENDING_SYNC" : application.status} />
      </View>
      <View style={commonStyles.spread}>
        <Text style={commonStyles.muted}>{pending ? `Queued ${formatDateTime(application.appliedAt)}` : `Applied ${formatDate(application.appliedAt)}`}</Text>
        {pending ? <Badge label={queueStatusLabel(application.queueStatus)} tone="warning" /> : null}
        {!pending && application.cgpa !== undefined ? <Text style={commonStyles.muted}>CGPA {application.cgpa}</Text> : null}
      </View>
      <Button label="View timeline" variant="secondary" compact onPress={props.onPress} />
    </Card>
  );
}

function ApplicationDetail(props: { application: ApplicationView; online: boolean; userId: string }) {
  const [detail, setDetail] = useState(props.application);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!props.online) return;
    let cancelled = false;
    setLoading(true);
    getApplication(props.application.applicationId)
      .then((fresh) => {
        if (cancelled) return;
        setDetail(fresh);
        void saveCachedApplication(props.userId, fresh);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not refresh the timeline.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [props.application.applicationId, props.online, props.userId]);

  const timeline = deriveApplicationTimeline({
    status: detail.status,
    appliedAt: detail.appliedAt,
    statusUpdatedAt: detail.statusUpdatedAt,
    timeline: detail.timeline,
  });

  return (
    <>
      <Card>
        <View style={styles.rowHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailTitle}>{detail.driveTitle}</Text>
            <Text style={commonStyles.subtitle}>{detail.companyName}</Text>
          </View>
          <StatusBadge status={detail.status} />
        </View>
        <View style={styles.detailMeta}>
          <DetailMeta label="Applied" value={formatDate(detail.appliedAt)} />
          <DetailMeta label="Last update" value={formatDate(detail.statusUpdatedAt)} />
          <DetailMeta label="Application ID" value={detail.applicationId.slice(0, 12) + "…"} />
        </View>
        {detail.coverNote ? (
          <View style={{ gap: 3 }}>
            <Text style={styles.smallLabel}>Your cover note</Text>
            <Text style={commonStyles.body}>{detail.coverNote}</Text>
          </View>
        ) : null}
        {error ? <Message tone="warning">{error} Showing cached timeline.</Message> : null}
        {loading ? <Text style={commonStyles.muted}>Refreshing timeline...</Text> : null}
      </Card>

      <Card>
        <Text style={styles.cardTitle}>Status timeline</Text>
        <Timeline
          entries={timeline.map((entry) => ({ status: entry.status, at: entry.at, note: entry.note }))}
          currentStatus={detail.status}
        />
      </Card>

      {detail.allowedNextStatuses.length > 0 ? (
        <Message tone="info">
          Next possible stage: {detail.allowedNextStatuses.map(humanizeStatus).join(", ")}. Recruiter or TPO action is required.
        </Message>
      ) : (
        <Message tone="info">This application is at a terminal stage.</Message>
      )}
    </>
  );
}

function PendingApplicationDetail(props: {
  application: PendingApplicationView;
  syncing: boolean;
  online: boolean;
  onRetry: () => void;
}) {
  const application = props.application;
  return (
    <>
      <Card>
        <View style={styles.rowHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailTitle}>{application.driveTitle}</Text>
            <Text style={commonStyles.subtitle}>{application.companyName}</Text>
          </View>
          <StatusBadge status="PENDING_SYNC" />
        </View>
        <Message tone="warning">
          This application has NOT been submitted. It is queued locally because the device was offline and will be sent when a connection
          is available.
        </Message>
        <View style={styles.detailMeta}>
          <DetailMeta label="Queued" value={formatDateTime(application.appliedAt)} />
          <DetailMeta label="Queue state" value={queueStatusLabel(application.queueStatus)} />
          <DetailMeta label="Attempts" value={String(application.attempts)} />
        </View>
        <View style={{ gap: 3 }}>
          <Text style={styles.smallLabel}>Idempotency key</Text>
          <Text style={styles.mono}>{application.idempotencyKey}</Text>
        </View>
        {application.coverNote ? (
          <View style={{ gap: 3 }}>
            <Text style={styles.smallLabel}>Cover note</Text>
            <Text style={commonStyles.body}>{application.coverNote}</Text>
          </View>
        ) : null}
        {application.lastError ? <Message tone="error">{application.lastError}</Message> : null}
        {!props.online ? (
          <Message tone="info">Reconnect to retry. The same key is reused so the server will not create a duplicate application.</Message>
        ) : application.retryable ? (
          <Button label="Retry this application" variant="secondary" busy={props.syncing} onPress={props.onRetry} />
        ) : (
          <Message tone="error">This queued application needs attention and cannot be retried automatically.</Message>
        )}
      </Card>

      <Card>
        <Text style={styles.cardTitle}>Timeline</Text>
        <Timeline
          entries={[
            { status: "QUEUED_OFFLINE" as ApplicationStatus, at: application.appliedAt, note: "Saved on this device" },
            ...(application.status === "PENDING_SYNC"
              ? [{ status: "PENDING_SYNC" as ApplicationStatus, at: application.appliedAt, note: "Awaiting connection" }]
              : []),
          ]}
          currentStatus="PENDING_SYNC"
        />
      </Card>
    </>
  );
}

function Timeline(props: {
  entries: Array<{ status: string; at: string; note?: string }>;
  currentStatus: string;
}) {
  return (
    <View style={styles.timeline}>
      {props.entries.map((entry, index) => {
        const isLast = index === props.entries.length - 1;
        const active = entry.status === props.currentStatus || isLast;
        return (
          <View key={`${entry.status}-${entry.at}-${index}`} style={styles.timelineRow}>
            <View style={styles.timelineRail}>
              <View style={[styles.timelineDot, active && styles.timelineDotActive]} />
              {!isLast ? <View style={styles.timelineLine} /> : null}
            </View>
            <View style={styles.timelineContent}>
              <Text style={[styles.timelineStatus, active && { color: colors.primaryDark }]}>{humanizeStatus(entry.status)}</Text>
              <Text style={commonStyles.muted}>{formatDateTime(entry.at)}</Text>
              {entry.note ? <Text style={styles.timelineNote}>{entry.note}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function DetailMeta(props: { label: string; value: string }) {
  return (
    <View style={styles.detailMetaItem}>
      <Text style={styles.smallLabel}>{props.label}</Text>
      <Text style={commonStyles.body}>{props.value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  loading: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 20 },
  queueCard: { borderColor: "#efd5a4", backgroundColor: "#fffdf7" },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  rowCard: { gap: 8 },
  rowHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  rowTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  detailTitle: { fontSize: 21, fontWeight: "700", color: colors.text },
  detailMeta: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  detailMetaItem: { minWidth: "28%", flexGrow: 1, gap: 1 },
  smallLabel: { fontSize: 11, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  mono: { fontSize: 12, color: colors.text, fontFamily: "monospace" },
  timeline: { gap: 0 },
  timelineRow: { flexDirection: "row", gap: 12 },
  timelineRail: { width: 18, alignItems: "center" },
  timelineDot: { width: 11, height: 11, borderRadius: 999, backgroundColor: "#cbd5e1", marginTop: 4 },
  timelineDotActive: { backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.primarySoft, width: 14, height: 14 },
  timelineLine: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 3 },
  timelineContent: { flex: 1, paddingBottom: 16, gap: 1 },
  timelineStatus: { fontSize: 14, fontWeight: "700", color: colors.text },
  timelineNote: { fontSize: 12, color: colors.textMuted, marginTop: 2, fontStyle: "italic" },
});
