import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  actOnApplication,
  ApiError,
  getApplication,
  getApplicationInterviews,
  getDriveApplications,
  getFileDownloadUrl,
  getMyRecruiterDrives,
  getMyRecruiterProfile,
  issueOffer,
  scheduleInterview,
  updateInterview,
  type ApplicationStatus,
  type ApplicationView,
  type DriveView,
  type InterviewView,
  type RecruiterApplicationAction,
  type RecruiterSummary,
} from "../api";
import { humanizeStatus } from "../offline/offline-utils";
import {
  Badge,
  Button,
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
  formatDateTime,
} from "../ui";

export function RecruiterScreen(props: {
  online: boolean;
  refreshKey: number;
  onSessionExpired: () => void;
}) {
  const [recruiter, setRecruiter] = useState<RecruiterSummary | null | undefined>(undefined);
  const [drives, setDrives] = useState<DriveView[]>([]);
  const [selectedDrive, setSelectedDrive] = useState<DriveView | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (mode: "initial" | "refresh" = "initial") => {
      if (!props.online) {
        setLoading(false);
        setError("The recruiter workspace requires a connection.");
        return;
      }
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const [profile, driveResult] = await Promise.all([
          getMyRecruiterProfile(),
          getMyRecruiterDrives({ limit: 100 }),
        ]);
        setRecruiter(profile.recruiter);
        setDrives(driveResult.items);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          props.onSessionExpired();
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load the recruiter workspace.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [props.online, props.onSessionExpired],
  );

  useEffect(() => {
    void load();
  }, [load, props.refreshKey]);

  if (selectedDrive) {
    return (
      <DriveApplicantsScreen
        drive={selectedDrive}
        online={props.online}
        onBack={() => setSelectedDrive(null)}
        onSessionExpired={props.onSessionExpired}
      />
    );
  }

  return (
    <ScrollView
      style={commonStyles.screen}
      contentContainerStyle={commonStyles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} />}
    >
      <Text style={commonStyles.title}>Recruiter workspace</Text>
      <Text style={commonStyles.subtitle}>Only drives assigned to you and their applicants are visible here.</Text>

      {error ? <Message tone="error">{error}</Message> : null}
      {!props.online ? <Message tone="warning">Applicant data and hiring actions require a connection.</Message> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={commonStyles.muted}>Loading assigned drives...</Text>
        </View>
      ) : (
        <>
          <Card>
            <Text style={styles.cardTitle}>Recruiter account</Text>
            {recruiter === undefined || recruiter === null ? (
              <Message tone="warning">
                No recruiter profile is linked to this account yet. A TPO admin can provision and assign you from the web dashboard.
              </Message>
            ) : (
              <>
                <Text style={commonStyles.body}>{recruiter.fullName}</Text>
                <Text style={commonStyles.muted}>{recruiter.email}</Text>
                <Text style={commonStyles.muted}>
                  {recruiter.companyName || "Company"} {recruiter.designation ? `· ${recruiter.designation}` : ""}
                </Text>
                <View style={styles.badges}>
                  <Badge label={recruiter.active ? "Active" : "Inactive"} tone={recruiter.active ? "success" : "danger"} />
                </View>
              </>
            )}
          </Card>

          <Text style={styles.sectionTitle}>Assigned drives ({drives.length})</Text>
          {drives.length === 0 ? (
            <EmptyState
              title="No drives assigned"
              message="Once a TPO assigns you to a drive, its applicants and hiring actions will appear here."
            />
          ) : (
            drives.map((drive) => (
              <Card key={drive.driveId} style={styles.driveCard}>
                <View style={styles.rowHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.driveTitle}>{drive.title}</Text>
                    <Text style={commonStyles.muted}>{drive.companyName}</Text>
                  </View>
                  <StatusBadge status={drive.status} />
                </View>
                <View style={styles.badges}>
                  <Badge label={`${drive.applicationCount ?? 0} applicants`} tone="info" />
                  <Badge label={`Closes ${formatDate(drive.applicationDeadline)}`} />
                </View>
                <Button label="Open applicants" onPress={() => setSelectedDrive(drive)} />
              </Card>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

type StatusFilter = ApplicationStatus | "ALL";

const STATUS_FILTERS: Array<{ label: string; value: StatusFilter }> = [
  { label: "All", value: "ALL" },
  { label: "Applied", value: "APPLIED" },
  { label: "In review", value: "UNDER_REVIEW" },
  { label: "Shortlisted", value: "SHORTLISTED" },
  { label: "Interview", value: "INTERVIEW_SCHEDULED" },
  { label: "Selected", value: "SELECTED" },
  { label: "Offered", value: "OFFERED" },
  { label: "Rejected", value: "REJECTED" },
];

function DriveApplicantsScreen(props: {
  drive: DriveView;
  online: boolean;
  onBack: () => void;
  onSessionExpired: () => void;
}) {
  const [applications, setApplications] = useState<ApplicationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);

  const load = useCallback(
    async (mode: "initial" | "refresh" = "initial") => {
      if (!props.online) {
        setLoading(false);
        setError("Recruiter applicant data requires a connection.");
        return;
      }
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const result = await getDriveApplications(props.drive.driveId, { limit: 100 });
        setApplications(result.items);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          props.onSessionExpired();
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load applicants.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [props.drive.driveId, props.online, props.onSessionExpired],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const q = search.trim().toLowerCase();
  const visible = applications.filter((application) => {
    if (statusFilter !== "ALL" && application.status !== statusFilter) return false;
    if (!q) return true;
    return `${application.studentName} ${application.studentEmail} ${application.department ?? ""}`
      .toLowerCase()
      .includes(q);
  });

  function onChanged(message: string) {
    setNotice(message);
    setDetailRefreshKey((value) => value + 1);
    void load("refresh");
  }

  return (
    <ScrollView
      style={commonStyles.screen}
      contentContainerStyle={commonStyles.scrollContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} />}
    >
      <Button label="← Back to assigned drives" variant="ghost" compact onPress={props.onBack} />
      <Text style={commonStyles.title}>{props.drive.title}</Text>
      <Text style={commonStyles.subtitle}>
        {props.drive.companyName} · {applications.length} applicants
      </Text>

      {error ? <Message tone="error">{error}</Message> : null}
      {notice ? <Message tone="success">{notice}</Message> : null}
      {!props.online ? <Message tone="warning">Reconnect to review applicants or run hiring actions.</Message> : null}

      <SearchBar value={search} onChangeText={setSearch} placeholder="Search applicant name, email, department..." />
      <View style={styles.filters}>
        {STATUS_FILTERS.map((filter) => (
          <Chip
            key={filter.value}
            label={filter.label}
            active={statusFilter === filter.value}
            onPress={() => setStatusFilter(filter.value)}
          />
        ))}
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={commonStyles.muted}>Loading applicants...</Text>
        </View>
      ) : visible.length === 0 ? (
        <EmptyState
          title="No applicants match"
          message="Try a different status filter or search. Applicants appear after students apply to this drive."
        />
      ) : (
        visible.map((application) => (
          <ApplicantCard
            key={application.applicationId}
            application={application}
            drive={props.drive}
            online={props.online}
            expanded={expandedId === application.applicationId}
            onToggle={() =>
              setExpandedId((current) => (current === application.applicationId ? null : application.applicationId))
            }
            detailRefreshKey={detailRefreshKey}
            onSessionExpired={props.onSessionExpired}
            onChanged={onChanged}
          />
        ))
      )}
    </ScrollView>
  );
}

function ApplicantCard(props: {
  application: ApplicationView;
  drive: DriveView;
  online: boolean;
  expanded: boolean;
  onToggle: () => void;
  detailRefreshKey: number;
  onSessionExpired: () => void;
  onChanged: (message: string) => void;
}) {
  const app = props.application;
  const next = new Set(app.allowedNextStatuses);
  return (
    <Card style={styles.applicantCard}>
      <View style={styles.rowHeader}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.applicantName}>{app.studentName}</Text>
          <Text style={commonStyles.muted}>{app.studentEmail}</Text>
        </View>
        <StatusBadge status={app.status} />
      </View>
      <View style={styles.badges}>
        {app.department ? <Badge label={app.department} /> : null}
        {app.cgpa !== undefined ? <Badge label={`CGPA ${app.cgpa}`} tone="info" /> : null}
        {app.graduationYear ? <Badge label={`Class of ${app.graduationYear}`} /> : null}
        <Badge label={`Applied ${formatDate(app.appliedAt)}`} />
      </View>

      {next.has("UNDER_REVIEW") ? (
        <Button
          label="Move to review"
          variant="secondary"
          disabled={!props.online}
          onPress={() => void runAction(app, "review", props, "Moved to review.")}
        />
      ) : null}
      {next.has("SHORTLISTED") ? (
        <Button
          label="Shortlist"
          variant="secondary"
          disabled={!props.online}
          onPress={() => void runAction(app, "shortlist", props, "Applicant shortlisted.")}
        />
      ) : null}
      {next.has("SELECTED") ? (
        <Button
          label="Select candidate"
          variant="secondary"
          disabled={!props.online}
          onPress={() =>
            confirmAction("Select candidate?", "This moves the application to SELECTED.", () =>
              runAction(app, "select", props, "Candidate selected."),
            )
          }
        />
      ) : null}
      {next.has("REJECTED") ? (
        <Button
          label="Reject"
          variant="danger"
          disabled={!props.online}
          onPress={() =>
            confirmAction("Reject applicant?", "This moves the application to REJECTED and cannot be undone.", () =>
              runAction(app, "reject", props, "Applicant rejected."),
            )
          }
        />
      ) : null}

      <Button
        label={props.expanded ? "Hide details & actions" : "View details & actions"}
        variant="ghost"
        compact
        onPress={props.onToggle}
      />

      {props.expanded ? (
        <ApplicationDetailPanel
          application={app}
          online={props.online}
          refreshKey={props.detailRefreshKey}
          onSessionExpired={props.onSessionExpired}
          onChanged={props.onChanged}
        />
      ) : null}
    </Card>
  );
}

async function runAction(
  application: ApplicationView,
  action: RecruiterApplicationAction,
  props: { onSessionExpired: () => void; onChanged: (message: string) => void },
  successMessage: string,
): Promise<void> {
  try {
    await actOnApplication(application.applicationId, action);
    props.onChanged(successMessage);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      props.onSessionExpired();
      return;
    }
    props.onChanged(`Action failed: ${err instanceof Error ? err.message : "Unknown error"}`);
  }
}

function confirmAction(title: string, message: string, action: () => void) {
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Confirm", style: "destructive", onPress: action },
  ]);
}

function ApplicationDetailPanel(props: {
  application: ApplicationView;
  online: boolean;
  refreshKey: number;
  onSessionExpired: () => void;
  onChanged: (message: string) => void;
}) {
  const [detail, setDetail] = useState<ApplicationView>(props.application);
  const [interviews, setInterviews] = useState<InterviewView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [roundType, setRoundType] = useState("TECHNICAL");
  const [scheduledAt, setScheduledAt] = useState(new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString());
  const [location, setLocation] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [instructions, setInstructions] = useState("");

  const [offerTitle, setOfferTitle] = useState("");
  const [offerCtc, setOfferCtc] = useState("");
  const [offerNotes, setOfferNotes] = useState("");

  const load = useCallback(async () => {
    if (!props.online) return;
    setLoading(true);
    setError(null);
    try {
      const [fresh, roundResult] = await Promise.all([
        getApplication(props.application.applicationId),
        getApplicationInterviews(props.application.applicationId),
      ]);
      setDetail(fresh);
      setInterviews(roundResult.items);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) props.onSessionExpired();
      else setError(err instanceof Error ? err.message : "Could not load application details.");
    } finally {
      setLoading(false);
    }
  }, [props.application.applicationId, props.online, props.onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load, props.refreshKey]);

  async function downloadResume() {
    if (!detail.resumeFileId) return;
    try {
      const link = await getFileDownloadUrl(detail.resumeFileId);
      await Linking.openURL(link.downloadUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the resume.");
    }
  }

  async function onScheduleInterview() {
    setBusy(true);
    setError(null);
    try {
      if (!Number.isFinite(Date.parse(scheduledAt))) throw new Error("Scheduled time must be a valid ISO date/time.");
      if (!location.trim() && !meetingLink.trim()) throw new Error("Provide a location or a meeting link.");
      await scheduleInterview(detail.applicationId, {
        roundType: roundType.trim() || "TECHNICAL",
        scheduledAt,
        location: location.trim() || undefined,
        meetingLink: meetingLink.trim() || undefined,
        instructions: instructions.trim() || undefined,
      });
      setLocation("");
      setMeetingLink("");
      setInstructions("");
      props.onChanged("Interview scheduled.");
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not schedule the interview.");
    } finally {
      setBusy(false);
    }
  }

  async function onUpdateInterview(round: InterviewView, payload: Parameters<typeof updateInterview>[1], note: string) {
    setBusy(true);
    setError(null);
    try {
      await updateInterview(round.roundId, payload);
      props.onChanged(note);
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not update the interview.");
    } finally {
      setBusy(false);
    }
  }

  async function onIssueOffer() {
    setBusy(true);
    setError(null);
    try {
      await issueOffer(detail.applicationId, {
        title: offerTitle.trim() || undefined,
        ctc: offerCtc.trim() || undefined,
        notes: offerNotes.trim() || undefined,
      });
      props.onChanged("Offer issued.");
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not issue the offer.");
    } finally {
      setBusy(false);
    }
  }

  const canSchedule = detail.status === "SHORTLISTED" || detail.status === "INTERVIEW_SCHEDULED";
  const canOffer = detail.status === "SELECTED" || detail.status === "INTERVIEW_SCHEDULED";
  const canDecide = detail.allowedNextStatuses.includes("SELECTED") || detail.allowedNextStatuses.includes("REJECTED");

  return (
    <View style={styles.detailPanel}>
      <Text style={styles.subheading}>Applicant details</Text>
      {error ? <Message tone="error">{error}</Message> : null}
      {loading ? <Text style={commonStyles.muted}>Refreshing details...</Text> : null}
      <View style={styles.detailGrid}>
        <Detail label="Department" value={detail.department || "—"} />
        <Detail label="CGPA" value={detail.cgpa !== undefined ? String(detail.cgpa) : "—"} />
        <Detail label="Graduation" value={detail.graduationYear ? String(detail.graduationYear) : "—"} />
        <Detail label="Applied" value={formatDate(detail.appliedAt)} />
      </View>
      {detail.skills?.length ? <Text style={commonStyles.muted}>Skills: {detail.skills.join(", ")}</Text> : null}
      {detail.coverNote ? (
        <View style={{ gap: 2 }}>
          <Text style={styles.smallLabel}>Cover note</Text>
          <Text style={commonStyles.body}>{detail.coverNote}</Text>
        </View>
      ) : null}
      {detail.resumeFileId ? (
        <Button label="Open resume (secure link)" variant="secondary" compact onPress={() => void downloadResume()} />
      ) : (
        <Text style={commonStyles.muted}>No resume attached to this application.</Text>
      )}

      <Text style={styles.subheading}>Status timeline</Text>
      {(detail.timeline ?? []).length === 0 ? (
        <Text style={commonStyles.muted}>Timeline is not available yet.</Text>
      ) : (
        (detail.timeline ?? []).map((entry) => (
          <View key={`${entry.status}-${entry.at}`} style={styles.timelineRow}>
            <StatusBadge status={entry.status} />
            <Text style={commonStyles.muted}>{formatDateTime(entry.at)}</Text>
            {entry.note ? <Text style={styles.timelineNote}>{entry.note}</Text> : null}
          </View>
        ))
      )}

      <Text style={styles.subheading}>Interview rounds ({interviews.length})</Text>
      {interviews.length === 0 ? (
        <Text style={commonStyles.muted}>No interview rounds scheduled yet.</Text>
      ) : (
        interviews.map((round) => (
          <View key={round.roundId} style={styles.roundBox}>
            <View style={commonStyles.spread}>
              <Text style={styles.roundTitle}>
                Round {round.roundNumber}: {round.roundType}
              </Text>
              <StatusBadge status={round.status} />
            </View>
            <Text style={commonStyles.muted}>{formatDateTime(round.scheduledAt)}</Text>
            {round.location ? <Text style={commonStyles.muted}>Location: {round.location}</Text> : null}
            {round.meetingLink ? <Text style={commonStyles.muted}>Link: {round.meetingLink}</Text> : null}
            {round.status === "SCHEDULED" ? (
              <View style={styles.actionRow}>
                <Button
                  label="Completed"
                  variant="secondary"
                  compact
                  disabled={!props.online || busy}
                  onPress={() => void onUpdateInterview(round, { status: "COMPLETED" }, "Interview marked completed.")}
                />
                <Button
                  label="No show"
                  variant="secondary"
                  compact
                  disabled={!props.online || busy}
                  onPress={() => void onUpdateInterview(round, { status: "NO_SHOW" }, "Interview marked no-show.")}
                />
                <Button
                  label="Cancel"
                  variant="danger"
                  compact
                  disabled={!props.online || busy}
                  onPress={() => void onUpdateInterview(round, { status: "CANCELLED" }, "Interview cancelled.")}
                />
              </View>
            ) : null}
            {canDecide ? (
              <View style={styles.actionRow}>
                <Button
                  label="Next round"
                  variant="secondary"
                  compact
                  disabled={!props.online || busy}
                  onPress={() =>
                    void onUpdateInterview(round, { status: "COMPLETED", outcome: "NEXT_ROUND" }, "Candidate moved to the next round.")
                  }
                />
                <Button
                  label="Select"
                  variant="secondary"
                  compact
                  disabled={!props.online || busy}
                  onPress={() => void onUpdateInterview(round, { status: "COMPLETED", outcome: "SELECTED" }, "Candidate selected.")}
                />
                <Button
                  label="Reject"
                  variant="danger"
                  compact
                  disabled={!props.online || busy}
                  onPress={() => void onUpdateInterview(round, { status: "COMPLETED", outcome: "REJECTED" }, "Candidate rejected.")}
                />
              </View>
            ) : null}
          </View>
        ))
      )}

      {canSchedule ? (
        <View style={styles.formBox}>
          <Text style={styles.subheading}>Schedule next interview</Text>
          <Field label="Round type" value={roundType} onChangeText={setRoundType} placeholder="TECHNICAL" />
          <Field
            label="Scheduled at (ISO)"
            value={scheduledAt}
            onChangeText={setScheduledAt}
            autoCapitalize="none"
            placeholder="2026-05-01T10:00:00.000Z"
            hint="Use an ISO date/time. The backend rejects past times."
          />
          <Field label="Location" value={location} onChangeText={setLocation} placeholder="Room / address" />
          <Field label="Meeting link" value={meetingLink} onChangeText={setMeetingLink} autoCapitalize="none" placeholder="https://..." />
          <Field label="Instructions" value={instructions} onChangeText={setInstructions} multiline />
          <Button label="Schedule interview" disabled={!props.online} busy={busy} onPress={() => void onScheduleInterview()} />
        </View>
      ) : null}

      {canOffer ? (
        <View style={styles.formBox}>
          <Text style={styles.subheading}>Issue offer</Text>
          <Field label="Offer title" value={offerTitle} onChangeText={setOfferTitle} placeholder="Software Engineer" />
          <Field label="CTC" value={offerCtc} onChangeText={setOfferCtc} placeholder="12 LPA" />
          <Field label="Notes" value={offerNotes} onChangeText={setOfferNotes} multiline />
          <Button label="Issue offer" disabled={!props.online} busy={busy} onPress={() => void onIssueOffer()} />
        </View>
      ) : null}
    </View>
  );
}

function Detail(props: { label: string; value: string }) {
  return (
    <View style={{ minWidth: "45%", flexGrow: 1 }}>
      <Text style={styles.smallLabel}>{props.label}</Text>
      <Text style={commonStyles.body}>{props.value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 20 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text, marginTop: 4 },
  driveCard: { gap: 8 },
  rowHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  driveTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  filters: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  applicantCard: { gap: 8 },
  applicantName: { fontSize: 16, fontWeight: "700", color: colors.text },
  detailPanel: { gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  subheading: { fontSize: 14, fontWeight: "700", color: colors.text },
  detailGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  smallLabel: { fontSize: 11, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  timelineRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  timelineNote: { fontSize: 12, color: colors.textMuted, fontStyle: "italic" },
  roundBox: { gap: 6, backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 10 },
  roundTitle: { fontSize: 13, fontWeight: "700", color: colors.text, flex: 1 },
  actionRow: { flexDirection: "row", gap: 7, flexWrap: "wrap" },
  formBox: { gap: 8, backgroundColor: "#fbfcff", borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12 },
});

// Keep the status union referenced in this module for API parity.
const _statuses: ApplicationStatus[] = ["APPLIED", "UNDER_REVIEW", "SHORTLISTED", "REJECTED", "INTERVIEW_SCHEDULED", "SELECTED", "OFFERED", "DECLINED"];
void _statuses;
void humanizeStatus;
