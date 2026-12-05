import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  ApiError,
  applyToDrive,
  checkDriveEligibility,
  getDrive,
  getDrives,
  isNetworkError,
  type DriveView,
} from "../api";
import {
  createIdempotencyKey,
  deadlineLabel,
  evaluateCachedApplyEligibility,
  filterCachedDrives,
} from "../offline/offline-utils";
import {
  enqueuePendingApplication,
  getLastSyncedAt,
  listPendingApplicationViews,
  loadCachedDrives,
  loadCachedProfile,
  saveCachedApplication,
  saveCachedDrives,
} from "../offline/service";
import {
  Button,
  CacheBanner,
  Card,
  Chip,
  EmptyState,
  Field,
  Message,
  SearchBar,
  StatusBadge,
  colors,
  commonStyles,
  formatDate,
} from "../ui";

type DriveFilter = "all" | "eligible" | "applied";

export function DrivesScreen(props: {
  userId: string;
  online: boolean;
  refreshKey: number;
  onSessionExpired: () => void;
  onChanged: () => void;
}) {
  const [drives, setDrives] = useState<DriveView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DriveFilter>("all");
  const [selected, setSelected] = useState<DriveView | null>(null);
  const [pendingDriveIds, setPendingDriveIds] = useState<Set<string>>(new Set());

  const [coverNote, setCoverNote] = useState("");
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyMessage, setApplyMessage] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);

  const refreshPending = useCallback(async () => {
    const pending = await listPendingApplicationViews(props.userId);
    setPendingDriveIds(new Set(pending.map((operation) => operation.driveId)));
  }, [props.userId]);

  const load = useCallback(async (mode: "initial" | "refresh" = "initial") => {
    if (mode === "initial") setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      if (props.online) {
        const result = await getDrives({ limit: 100 });
        setDrives(result.items);
        setFromCache(false);
        await saveCachedDrives(props.userId, result.items);
        setCachedAt(await getLastSyncedAt(props.userId));
      } else {
        const cached = await loadCachedDrives(props.userId);
        setDrives(cached.items);
        setFromCache(true);
        setCachedAt(cached.cachedAt);
        if (!cached.available || cached.items.length === 0) {
          setError("No cached drives yet. Connect to load published drives.");
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
        return;
      }
      const cached = await loadCachedDrives(props.userId);
      setDrives(cached.items);
      setFromCache(true);
      setCachedAt(cached.cachedAt);
      setError(
        cached.items.length > 0
          ? `Could not refresh. ${err instanceof Error ? err.message : "Showing cached drives."}`
          : err instanceof Error
            ? err.message
            : "Could not load drives.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [props.online, props.onSessionExpired, props.userId]);

  useEffect(() => {
    void load();
  }, [load, props.refreshKey]);

  useEffect(() => {
    void refreshPending();
  }, [refreshPending, props.refreshKey]);

  const filtered = filterCachedDrives(drives, {
    q: query,
    eligibleOnly: filter === "eligible",
    appliedOnly: filter === "applied",
  });

  async function openDrive(drive: DriveView) {
    setSelected(drive);
    setCoverNote("");
    setApplyMessage(null);
    setApplyError(null);
    setReasons(drive.eligibilityReasons?.map((reason) => reason.message) ?? []);
    if (!props.online) return;
    try {
      const fresh = await getDrive(drive.driveId);
      setSelected(fresh);
      setReasons(fresh.eligibilityReasons?.map((reason) => reason.message) ?? []);
      setDrives((current) =>
        current.map((item) => (item.driveId === fresh.driveId ? fresh : item)),
      );
    } catch {
      // Keep the cached/list version if the detail refresh fails.
    }
  }

  async function onRecheckEligibility() {
    if (!selected) return;
    setApplyError(null);
    setApplyMessage(null);
    try {
      const result = await checkDriveEligibility(selected.driveId);
      setReasons(result.reasons.map((reason) => reason.message));
      setApplyMessage(result.eligible ? "You meet the eligibility criteria for this drive." : null);
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : "Could not check eligibility.");
    }
  }

  async function onApply() {
    if (!selected) return;
    setApplyBusy(true);
    setApplyError(null);
    setApplyMessage(null);

    if (!props.online) {
      try {
        const cachedProfile = await loadCachedProfile(props.userId);
        const validation = evaluateCachedApplyEligibility({ drive: selected, profile: cachedProfile.profile });
        if (!validation.ok) {
          setReasons(validation.reasons.map((reason) => reason.message));
          setApplyError("This application was not queued because the cached data shows an eligibility issue.");
          return;
        }
        const operation = await enqueuePendingApplication({
          userId: props.userId,
          drive: selected,
          coverNote,
        });
        setApplyMessage(
          `Queued locally as PENDING_SYNC (${operation.idempotencyKey.slice(0, 8)}…). It has not been submitted yet and will sync automatically when you reconnect.`,
        );
        setPendingDriveIds((current) => new Set(current).add(selected.driveId));
        props.onChanged();
      } catch (err) {
        setApplyError(err instanceof Error ? err.message : "Could not queue the application.");
      } finally {
        setApplyBusy(false);
      }
      return;
    }

    const idempotencyKey = createIdempotencyKey();
    try {
      const application = await applyToDrive(selected.driveId, { coverNote }, idempotencyKey);
      await saveCachedApplication(props.userId, application);
      const updated = { ...selected, hasApplied: true, applicationId: application.applicationId };
      setSelected(updated);
      setDrives((current) => current.map((drive) => (drive.driveId === updated.driveId ? updated : drive)));
      setApplyMessage("Application submitted.");
      props.onChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        setApplyError(err.message);
        void load();
        return;
      }
      if (isNetworkError(err)) {
        try {
          const cachedProfile = await loadCachedProfile(props.userId);
          const validation = evaluateCachedApplyEligibility({ drive: selected, profile: cachedProfile.profile });
          if (!validation.ok) {
            setReasons(validation.reasons.map((reason) => reason.message));
            setApplyError("Connection lost. The application was not queued because cached data shows an eligibility issue.");
            return;
          }
          const operation = await enqueuePendingApplication({
            userId: props.userId,
            drive: selected,
            coverNote,
            idempotencyKey,
          });
          setApplyMessage(
            `Connection lost. Application queued as PENDING_SYNC (${operation.idempotencyKey.slice(0, 8)}…); it will retry with the same idempotency key.`,
          );
          setPendingDriveIds((current) => new Set(current).add(selected.driveId));
          props.onChanged();
        } catch (queueError) {
          setApplyError(queueError instanceof Error ? queueError.message : "Could not queue the application.");
        }
        return;
      }
      setApplyError(err instanceof Error ? err.message : "Could not submit the application.");
    } finally {
      setApplyBusy(false);
    }
  }

  if (selected) {
    const isQueued = pendingDriveIds.has(selected.driveId);
    const deadlinePassed = Date.parse(selected.applicationDeadline) <= Date.now();
    return (
      <ScrollView style={commonStyles.screen} contentContainerStyle={commonStyles.scrollContent}>
        <Button label="← Back to drives" variant="ghost" compact onPress={() => setSelected(null)} />
        <Card>
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{selected.title}</Text>
              <Text style={commonStyles.subtitle}>{selected.companyName}</Text>
            </View>
            <StatusBadge status={selected.status} />
          </View>
          <View style={styles.metaGrid}>
            <Meta label="Location" value={selected.jobLocation || "Not specified"} />
            <Meta label="Type" value={selected.employmentType || "Not specified"} />
            <Meta label="Deadline" value={formatDate(selected.applicationDeadline)} />
            <Meta label="Drive date" value={formatDate(selected.driveDate)} />
          </View>
          {selected.description ? <Text style={commonStyles.body}>{selected.description}</Text> : null}
          <View style={styles.badges}>
            {selected.isEligible === true ? <StatusBadge status="ELIGIBLE" /> : null}
            {selected.isEligible === false ? <StatusBadge status="NOT ELIGIBLE" /> : null}
            {selected.hasApplied ? <StatusBadge status="APPLIED" /> : null}
            {isQueued ? <StatusBadge status="PENDING_SYNC" /> : null}
          </View>
        </Card>

        <Card>
          <Text style={styles.cardTitle}>Eligibility</Text>
          <EligibilityCriteriaSummary drive={selected} />
          {reasons.length > 0 ? (
            <View style={{ gap: 6 }}>
              {reasons.map((reason) => (
                <Message key={reason} tone={selected.hasApplied ? "info" : "warning"}>
                  {reason}
                </Message>
              ))}
            </View>
          ) : (
            <Message tone="success">No eligibility blockers reported for your profile.</Message>
          )}
          {props.online && !selected.hasApplied ? (
            <Button label="Re-check eligibility" variant="secondary" compact onPress={() => void onRecheckEligibility()} />
          ) : null}
        </Card>

        {selected.hasApplied ? (
          <Message tone="info">You have already applied to this drive. Track progress in Applications.</Message>
        ) : isQueued ? (
          <Message tone="warning">
            This application is queued locally as PENDING_SYNC and has not been submitted. It will be sent automatically when you reconnect.
          </Message>
        ) : deadlinePassed ? (
          <Message tone="warning">The application deadline has passed.</Message>
        ) : (
          <Card>
            <Text style={styles.cardTitle}>Apply</Text>
            <Text style={commonStyles.muted}>
              {props.online
                ? "Your profile and resume snapshot will be attached by the server."
                : "Offline applications are validated against cached profile/drive data and queued with an idempotency key."}
            </Text>
            <Field
              label="Cover note (optional)"
              value={coverNote}
              onChangeText={setCoverNote}
              placeholder="A short note for the recruiter"
              multiline
              maxLength={2000}
            />
            {applyError ? <Message tone="error">{applyError}</Message> : null}
            {applyMessage ? <Message tone={applyMessage.startsWith("Queued") || applyMessage.startsWith("Connection lost") ? "warning" : "success"}>{applyMessage}</Message> : null}
            <Button
              label={props.online ? "Submit application" : "Queue application offline"}
              onPress={() => void onApply()}
              busy={applyBusy}
            />
          </Card>
        )}

        {applyError && (selected.hasApplied || isQueued || deadlinePassed) ? <Message tone="error">{applyError}</Message> : null}
        {applyMessage && (selected.hasApplied || isQueued || deadlinePassed) ? (
          <Message tone={applyMessage.startsWith("Queued") || applyMessage.startsWith("Connection lost") ? "warning" : "success"}>{applyMessage}</Message>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={commonStyles.screen}
      contentContainerStyle={commonStyles.scrollContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} />}
    >
      <Text style={commonStyles.title}>Placement drives</Text>
      <Text style={commonStyles.subtitle}>Published drives, eligibility, and one-tap applications.</Text>

      {fromCache || error ? (
        <CacheBanner
          offline={!props.online}
          cachedAt={cachedAt}
          error={error}
          onRetry={() => void load("refresh")}
          retrying={refreshing}
        />
      ) : null}

      <SearchBar value={query} onChangeText={setQuery} placeholder="Search company, role, location..." />
      <View style={styles.filters}>
        <Chip label="All" active={filter === "all"} onPress={() => setFilter("all")} />
        <Chip label="Eligible" active={filter === "eligible"} onPress={() => setFilter("eligible")} />
        <Chip label="Applied" active={filter === "applied"} onPress={() => setFilter("applied")} />
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={commonStyles.muted}>Loading drives...</Text>
        </View>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No drives found"
          message={
            drives.length === 0
              ? "There are no drives available right now. Pull to refresh when you are online."
              : "No drives match this search/filter. Try clearing the filters."
          }
        />
      ) : (
        filtered.map((drive) => {
          const isQueued = pendingDriveIds.has(drive.driveId);
          const blockingReason = drive.eligibilityReasons?.[0]?.message;
          return (
            <Card key={drive.driveId} style={styles.driveCard}>
              <View style={styles.titleRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.driveTitle}>{drive.title}</Text>
                  <Text style={commonStyles.muted}>
                    {drive.companyName}
                    {drive.jobLocation ? ` · ${drive.jobLocation}` : ""}
                    {drive.employmentType ? ` · ${drive.employmentType}` : ""}
                  </Text>
                </View>
                {isQueued ? <StatusBadge status="PENDING_SYNC" /> : drive.hasApplied ? <StatusBadge status="APPLIED" /> : null}
              </View>
              <View style={styles.badges}>
                <BadgeDeadline deadline={drive.applicationDeadline} />
                {drive.isEligible === true ? <StatusBadge status="ELIGIBLE" /> : null}
                {drive.isEligible === false ? <StatusBadge status="NOT ELIGIBLE" /> : null}
                {drive.applicationCount !== undefined ? (
                  <Text style={styles.applicationCount}>{drive.applicationCount} applicants</Text>
                ) : null}
              </View>
              {blockingReason && !drive.hasApplied ? (
                <Text style={styles.blockingReason} numberOfLines={2}>
                  {blockingReason}
                </Text>
              ) : null}
              <Button label="View details" variant="secondary" compact onPress={() => void openDrive(drive)} />
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

function Meta(props: { label: string; value: string }) {
  return (
    <View style={styles.meta}>
      <Text style={styles.metaLabel}>{props.label}</Text>
      <Text style={styles.metaValue}>{props.value}</Text>
    </View>
  );
}

function BadgeDeadline(props: { deadline: string }) {
  const label = deadlineLabel(props.deadline);
  const passed = label === "Deadline passed";
  return <StatusBadge status={passed ? "DEADLINE PASSED" : label.toUpperCase()} />;
}

function EligibilityCriteriaSummary(props: { drive: DriveView }) {
  const criteria = props.drive.eligibility ?? {};
  const rows: string[] = [];
  if (criteria.minCgpa !== undefined) rows.push(`Minimum CGPA: ${criteria.minCgpa}`);
  if (criteria.allowedDepartments?.length) rows.push(`Departments: ${criteria.allowedDepartments.join(", ")}`);
  if (criteria.allowedGraduationYears?.length) rows.push(`Graduation years: ${criteria.allowedGraduationYears.join(", ")}`);
  if (criteria.requiredSkills?.length) rows.push(`Required skills: ${criteria.requiredSkills.join(", ")}`);
  if (criteria.requireResume) rows.push("Resume required");
  if (criteria.notes) rows.push(criteria.notes);
  if (rows.length === 0) rows.push("No additional eligibility criteria were specified.");
  return (
    <View style={{ gap: 4 }}>
      {rows.map((row) => (
        <Text key={row} style={commonStyles.body}>
          • {row}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  loading: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 20 },
  driveCard: { gap: 9 },
  titleRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  title: { fontSize: 21, fontWeight: "700", color: colors.text },
  driveTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  applicationCount: { fontSize: 12, color: colors.textMuted },
  blockingReason: { fontSize: 12, color: colors.warning, lineHeight: 17 },
  metaGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  meta: { minWidth: "45%", flexGrow: 1 },
  metaLabel: { fontSize: 11, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  metaValue: { fontSize: 14, color: colors.text, marginTop: 1 },
});
