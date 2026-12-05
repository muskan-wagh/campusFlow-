import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { ApiError, getMyInterviews, type InterviewView } from "../api";
import { getLastSyncedAt, loadCachedInterviews, saveCachedInterviews } from "../offline/service";
import {
  Button,
  CacheBanner,
  Card,
  Chip,
  EmptyState,
  Message,
  StatusBadge,
  colors,
  commonStyles,
  formatDateTime,
} from "../ui";

type InterviewFilter = "upcoming" | "past" | "all";

export function InterviewsScreen(props: {
  userId: string;
  online: boolean;
  refreshKey: number;
  onSessionExpired: () => void;
}) {
  const [interviews, setInterviews] = useState<InterviewView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<InterviewFilter>("upcoming");
  const [linkError, setLinkError] = useState<string | null>(null);

  const load = useCallback(
    async (mode: "initial" | "refresh" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        if (props.online) {
          const result = await getMyInterviews();
          setInterviews(result.items);
          setFromCache(false);
          await saveCachedInterviews(props.userId, result.items);
          setCachedAt(await getLastSyncedAt(props.userId));
        } else {
          const cached = await loadCachedInterviews(props.userId);
          setInterviews(cached.items);
          setFromCache(true);
          setCachedAt(cached.cachedAt);
          if (!cached.available) setError("Offline cache is unavailable on this device.");
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          props.onSessionExpired();
          return;
        }
        const cached = await loadCachedInterviews(props.userId);
        setInterviews(cached.items);
        setFromCache(true);
        setCachedAt(cached.cachedAt);
        setError(
          cached.items.length > 0
            ? `Could not refresh interviews. ${err instanceof Error ? err.message : ""}`.trim()
            : err instanceof Error
              ? err.message
              : "Could not load interviews.",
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

  async function openLink(url: string) {
    setLinkError(null);
    try {
      await Linking.openURL(url);
    } catch {
      setLinkError("Could not open the meeting link on this device.");
    }
  }

  const now = Date.now();
  const visible = interviews
    .filter((interview) => {
      if (filter === "all") return true;
      const upcoming = Date.parse(interview.scheduledAt) >= now && interview.status === "SCHEDULED";
      return filter === "upcoming" ? upcoming : !upcoming;
    })
    .sort((a, b) =>
      filter === "past"
        ? b.scheduledAt.localeCompare(a.scheduledAt)
        : a.scheduledAt.localeCompare(b.scheduledAt),
    );

  return (
    <ScrollView
      style={commonStyles.screen}
      contentContainerStyle={commonStyles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} />}
    >
      <Text style={commonStyles.title}>Interviews</Text>
      <Text style={commonStyles.subtitle}>Scheduled rounds, joining details, and outcomes.</Text>

      {fromCache || error ? (
        <CacheBanner
          offline={!props.online}
          cachedAt={cachedAt}
          error={error}
          onRetry={() => void load("refresh")}
          retrying={refreshing}
        />
      ) : null}

      <View style={styles.filters}>
        <Chip label="Upcoming" active={filter === "upcoming"} onPress={() => setFilter("upcoming")} />
        <Chip label="Past" active={filter === "past"} onPress={() => setFilter("past")} />
        <Chip label="All" active={filter === "all"} onPress={() => setFilter("all")} />
      </View>

      {linkError ? <Message tone="error">{linkError}</Message> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={commonStyles.muted}>Loading interviews...</Text>
        </View>
      ) : visible.length === 0 ? (
        <EmptyState
          title={filter === "upcoming" ? "No upcoming interviews" : "No interviews here"}
          message="When a recruiter schedules a round, it will show up here with the time and joining details."
        />
      ) : (
        visible.map((interview) => (
          <Card key={interview.roundId} style={styles.card}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{interview.roundType}</Text>
                <Text style={commonStyles.muted}>
                  {interview.driveTitle || "Drive"} · Round {interview.roundNumber}
                </Text>
              </View>
              <StatusBadge status={interview.status} />
            </View>
            <Text style={styles.when}>{formatDateTime(interview.scheduledAt)}</Text>
            {interview.scheduledEndAt ? (
              <Text style={commonStyles.muted}>Ends {formatDateTime(interview.scheduledEndAt)}</Text>
            ) : null}
            {interview.location ? <Text style={commonStyles.body}>Location: {interview.location}</Text> : null}
            {interview.instructions ? <Message tone="info">{interview.instructions}</Message> : null}
            {interview.rating !== undefined ? (
              <Text style={commonStyles.muted}>Interviewer rating: {interview.rating}/5</Text>
            ) : null}
            {interview.feedbackNotes ? (
              <Text style={commonStyles.muted}>Feedback: {interview.feedbackNotes}</Text>
            ) : null}
            {interview.meetingLink ? (
              <Button label="Open meeting link" onPress={() => void openLink(interview.meetingLink as string)} />
            ) : null}
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  loading: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 20 },
  card: { gap: 7 },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  title: { fontSize: 17, fontWeight: "700", color: colors.text },
  when: { fontSize: 15, fontWeight: "600", color: colors.primaryDark },
});
