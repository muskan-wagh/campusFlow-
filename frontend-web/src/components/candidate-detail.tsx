"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import posthog from "posthog-js";
import {
  completeOfferUpload,
  createOfferUploadUrl,
  getApplication,
  getFileDownloadUrl,
  getOfferDownloadUrl,
  issueOffer,
  listApplicationInterviews,
  rejectApplication,
  reviewApplication,
  scheduleInterview,
  selectApplication,
  shortlistApplication,
  updateApplicationStatus,
  updateOfferStatus,
  type ApplicationView,
  type InterviewView,
  type OfferView,
  type StatusAction,
} from "@/lib/api";
import { canIssueOffer, canScheduleInterview, statusActionsFor } from "@/lib/application-actions";
import { formatCgpa, formatDate, formatDateTime, initials } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { ApplicationTimeline } from "./application-timeline";
import { Icon } from "./icon";
import { InterviewManager } from "./interview-manager";
import { StatusBadge } from "./status-badge";
import { Alert, Avatar, EmptyState, Field, LoadingBlock, Modal, SectionHeading } from "./ui";

type ActionState = { action: StatusAction } | null;

const MAX_OFFER_BYTES = 5 * 1024 * 1024;
const OFFER_TYPES = ["application/pdf", "image/jpeg", "image/png"];

export function CandidateDetail({
  applicationId,
  role,
}: {
  applicationId: string;
  role: "TPO" | "RECRUITER";
}) {
  const [application, setApplication] = useState<ApplicationView | null>(null);
  const [interviews, setInterviews] = useState<InterviewView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [actionState, setActionState] = useState<ActionState>(null);
  const [actionNote, setActionNote] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [offer, setOffer] = useState<OfferView | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([getApplication(applicationId), listApplicationInterviews(applicationId)])
      .then(([applicationResponse, interviewResponse]) => {
        if (cancelled) return;
        setApplication(applicationResponse);
        setInterviews(interviewResponse.items);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Unable to load this candidate."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applicationId, version]);

  function reload() {
    setVersion((value) => value + 1);
  }

  async function runStatusAction() {
    if (!actionState) return;
    setActionBusy(true);
    setError(null);
    try {
      const { action } = actionState;
      const note = actionNote.trim() || undefined;
      let updated: ApplicationView;
      if (action.endpoint === "review") updated = await reviewApplication(applicationId, note);
      else if (action.endpoint === "shortlist") updated = await shortlistApplication(applicationId, note);
      else if (action.endpoint === "reject") updated = await rejectApplication(applicationId, note);
      else if (action.endpoint === "select") updated = await selectApplication(applicationId, note);
      else updated = await updateApplicationStatus(applicationId, { status: action.status, note });
      setApplication(updated);
      posthog.capture("application_status_updated", { status: action.status, action: action.endpoint });
      setSuccess(`Application moved to ${action.status.replaceAll("_", " ").toLowerCase()}.`);
      setActionState(null);
      setActionNote("");
      reload();
    } catch (err) {
      setError(errorMessage(err, "Unable to update the application."));
    } finally {
      setActionBusy(false);
    }
  }

  async function downloadResume() {
    if (!application?.resumeFileId) return;
    setError(null);
    try {
      const file = await getFileDownloadUrl(application.resumeFileId);
      window.open(file.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(errorMessage(err, "Unable to open the resume."));
    }
  }

  if (loading && !application) return <LoadingBlock label="Loading candidate profile…" />;
  if (error && !application) {
    return (
      <div className="stack">
        <Link href="/dashboard" className="breadcrumb">
          <Icon name="chevron-left" size={14} /> Back to dashboard
        </Link>
        <Alert tone="error" title="Candidate unavailable">
          {error}
        </Alert>
      </div>
    );
  }
  if (!application) return null;

  const drivePath = `/dashboard/${role.toLowerCase()}/drives/${application.driveId}`;
  const actions = statusActionsFor(application.allowedNextStatuses);
  const showSchedule = canScheduleInterview(application.status);
  const showOffer = canIssueOffer(application.status);

  return (
    <div className="stack">
      <div className="between">
        <Link href={drivePath} className="breadcrumb">
          <Icon name="chevron-left" size={14} /> Back to {application.driveTitle}
        </Link>
        <button type="button" className="btn btn-secondary btn-sm" onClick={reload} disabled={loading}>
          <Icon name="refresh" size={15} /> Refresh
        </button>
      </div>

      {error ? (
        <Alert tone="error" title="Something went wrong">
          {error}
        </Alert>
      ) : null}
      {success ? (
        <Alert tone="success" title="Updated">
          {success}
        </Alert>
      ) : null}

      <div className="card card-pad">
        <div className="candidate-header">
          <Avatar name={application.studentName} size="lg" />
          <div style={{ flex: 1 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <h1>{application.studentName}</h1>
              <StatusBadge kind="application" status={application.status} />
            </div>
            <p>
              {application.studentEmail}
              {application.department ? ` · ${application.department}` : ""}
              {application.graduationYear ? ` · Batch ${application.graduationYear}` : ""}
            </p>
            <div className="candidate-links">
              <span className="chip">
                <Icon name="graduation" size={13} /> CGPA {formatCgpa(application.cgpa)}
              </span>
              <span className="chip">
                <Icon name="briefcase" size={13} /> {application.companyName}
              </span>
              <span className="chip">
                <Icon name="clock" size={13} /> Applied {formatDate(application.appliedAt)}
              </span>
            </div>
            {application.skills?.length ? (
              <div className="chip-list" style={{ marginTop: 12 }}>
                {application.skills.map((skill) => (
                  <span className="chip" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          {application.resumeFileId ? (
            <button type="button" className="btn btn-secondary" onClick={() => void downloadResume()}>
              <Icon name="download" size={16} /> Resume
            </button>
          ) : (
            <span className="badge badge-neutral">No resume attached</span>
          )}
        </div>
      </div>

      <div className="detail-grid">
        <div className="detail-main">
          <section className="card card-pad">
            <SectionHeading
              title="Next actions"
              description="Only transitions allowed by the application state are shown."
            />
            {actions.length === 0 && !showSchedule && !showOffer ? (
              <p className="muted">No further actions are available from this status.</p>
            ) : (
              <div className="action-stack">
                {actions.map((action) => (
                  <button
                    key={`${action.endpoint}-${action.status}`}
                    type="button"
                    className={`btn ${action.tone === "danger" ? "btn-danger" : action.tone === "success" ? "btn-success" : action.tone === "primary" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => {
                      setActionNote("");
                      setSuccess(null);
                      setActionState({ action });
                    }}
                  >
                    {action.label}
                  </button>
                ))}
                {showSchedule ? (
                  <button type="button" className="btn btn-secondary" onClick={() => setScheduleOpen(true)}>
                    <Icon name="calendar" size={16} /> Schedule interview
                  </button>
                ) : null}
                {showOffer ? (
                  <button type="button" className="btn btn-primary" onClick={() => setOfferOpen(true)}>
                    <Icon name="award" size={16} /> Issue offer
                  </button>
                ) : null}
              </div>
            )}
          </section>

          {application.coverNote ? (
            <section className="card card-pad">
              <SectionHeading title="Cover note" />
              <blockquote
                style={{
                  margin: 0,
                  padding: "14px 16px",
                  borderLeft: "3px solid var(--primary)",
                  borderRadius: "0 10px 10px 0",
                  background: "var(--surface-soft)",
                  color: "var(--text-soft)",
                  fontSize: 13,
                  lineHeight: 1.65,
                }}
              >
                {application.coverNote}
              </blockquote>
            </section>
          ) : null}

          <section className="card card-pad">
            <SectionHeading
              title="Interviews"
              description={`${interviews.length} round${interviews.length === 1 ? "" : "s"} scheduled`}
            />
            {interviews.length === 0 ? (
              <EmptyState
                icon="calendar"
                title="No interviews yet"
                description={
                  showSchedule
                    ? "Schedule the first round for this shortlisted candidate."
                    : "Interviews will appear here once the candidate reaches the shortlist stage."
                }
              />
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {interviews.map((interview) => (
                  <InterviewManager
                    key={interview.roundId}
                    interview={interview}
                    onUpdated={(updated) =>
                      setInterviews((current) => current.map((item) => (item.roundId === updated.roundId ? updated : item)))
                    }
                    onApplicationChanged={reload}
                  />
                ))}
              </div>
            )}
          </section>

          {offer ? (
            <OfferPanel offer={offer} role={role} onChange={setOffer} />
          ) : null}

          <section className="card card-pad">
            <SectionHeading title="Status timeline" description="A complete, auditable trail of this application." />
            <ApplicationTimeline entries={application.timeline ?? []} />
          </section>
        </div>

        <aside className="detail-side">
          <section className="card card-pad">
            <SectionHeading title="Application summary" />
            <dl className="detail-list">
              <div>
                <dt>Current status</dt>
                <dd>
                  <StatusBadge kind="application" status={application.status} />
                </dd>
              </div>
              <div>
                <dt>Applied on</dt>
                <dd>{formatDate(application.appliedAt)}</dd>
              </div>
              <div>
                <dt>Last update</dt>
                <dd>{formatDateTime(application.statusUpdatedAt)}</dd>
              </div>
              <div>
                <dt>Drive</dt>
                <dd>
                  <Link href={drivePath} className="inline-link">
                    {application.driveTitle}
                  </Link>
                </dd>
              </div>
              <div>
                <dt>Company</dt>
                <dd>{application.companyName}</dd>
              </div>
            </dl>
          </section>

          {showOffer ? (
            <section className="card card-accent card-pad">
              <p className="mini-label">Ready for offer</p>
              <h2 style={{ fontSize: 15 }}>Complete the selection</h2>
              <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                Issuing an offer moves the application to OFFERED and notifies the student.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-block"
                style={{ marginTop: 14 }}
                onClick={() => setOfferOpen(true)}
              >
                Issue offer
              </button>
            </section>
          ) : null}
        </aside>
      </div>

      <StatusActionModal
        actionState={actionState}
        note={actionNote}
        onNoteChange={setActionNote}
        onClose={() => setActionState(null)}
        onSubmit={() => void runStatusAction()}
        busy={actionBusy}
        candidateName={application.studentName}
      />

      <ScheduleInterviewModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        applicationId={applicationId}
        onScheduled={() => {
          setScheduleOpen(false);
          setSuccess("Interview scheduled. The application has been moved to INTERVIEW_SCHEDULED.");
          reload();
        }}
      />

      <IssueOfferModal
        open={offerOpen}
        onClose={() => setOfferOpen(false)}
        applicationId={applicationId}
        candidateName={application.studentName}
        onIssued={(issued) => {
          setOfferOpen(false);
          setOffer(issued);
          setSuccess("Offer issued. The student has been notified.");
          reload();
        }}
      />
    </div>
  );
}

function StatusActionModal({
  actionState,
  note,
  onNoteChange,
  onClose,
  onSubmit,
  busy,
  candidateName,
}: {
  actionState: ActionState;
  note: string;
  onNoteChange: (value: string) => void;
  onClose: () => void;
  onSubmit: () => void;
  busy: boolean;
  candidateName: string;
}) {
  return (
    <Modal
      open={Boolean(actionState)}
      onClose={onClose}
      title={actionState?.action.label ?? "Update application"}
      description={
        actionState
          ? `${actionState.action.description} Candidate: ${candidateName}.`
          : undefined
      }
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${actionState?.action.tone === "danger" ? "btn-danger" : "btn-primary"}`}
            onClick={onSubmit}
            disabled={busy}
          >
            {busy ? "Saving…" : actionState?.action.label ?? "Save"}
          </button>
        </>
      }
    >
      <Field label="Note to student" htmlFor="status-note" hint="Optional. This is included in the status notification.">
        <textarea
          id="status-note"
          className="textarea"
          value={note}
          onChange={(event) => onNoteChange(event.target.value)}
          placeholder="Add context for this decision…"
        />
      </Field>
    </Modal>
  );
}

function ScheduleInterviewModal({
  open,
  onClose,
  applicationId,
  onScheduled,
}: {
  open: boolean;
  onClose: () => void;
  applicationId: string;
  onScheduled: () => void;
}) {
  const [roundType, setRoundType] = useState("Technical");
  const [scheduledAt, setScheduledAt] = useState("");
  const [scheduledEndAt, setScheduledEndAt] = useState("");
  const [location, setLocation] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (!roundType.trim()) {
      setError("Choose an interview round type.");
      return;
    }
    if (!scheduledAt) {
      setError("Choose the interview date and time.");
      return;
    }
    if (new Date(scheduledAt).getTime() < Date.now() - 5 * 60_000) {
      setError("The interview time cannot be in the past.");
      return;
    }
    if (!location.trim() && !meetingLink.trim()) {
      setError("Add a meeting link or a physical location.");
      return;
    }
    setBusy(true);
    try {
      await scheduleInterview(applicationId, {
        roundType: roundType.trim(),
        scheduledAt: new Date(scheduledAt).toISOString(),
        ...(scheduledEndAt ? { scheduledEndAt: new Date(scheduledEndAt).toISOString() } : {}),
        ...(location.trim() ? { location: location.trim() } : {}),
        ...(meetingLink.trim() ? { meetingLink: meetingLink.trim() } : {}),
        ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
      });
      posthog.capture("interview_scheduled", {
        has_meeting_link: Boolean(meetingLink.trim()),
        has_location: Boolean(location.trim()),
        has_end_time: Boolean(scheduledEndAt),
      });
      onScheduled();
    } catch (err) {
      setError(errorMessage(err, "Unable to schedule the interview."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule interview"
      description="Scheduling a round for a shortlisted candidate moves the application to INTERVIEW_SCHEDULED."
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={busy}>
            {busy ? "Scheduling…" : "Schedule interview"}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="form-grid">
          <Field label="Round type" htmlFor="round-type" required>
            <input
              id="round-type"
              className="input"
              value={roundType}
              onChange={(event) => setRoundType(event.target.value)}
              placeholder="Technical, HR, Online test…"
            />
          </Field>
          <Field label="Starts at" htmlFor="round-start" required>
            <input
              id="round-start"
              className="input"
              type="datetime-local"
              value={scheduledAt}
              onChange={(event) => setScheduledAt(event.target.value)}
            />
          </Field>
          <Field label="Ends at" htmlFor="round-end" hint="Optional">
            <input
              id="round-end"
              className="input"
              type="datetime-local"
              value={scheduledEndAt}
              onChange={(event) => setScheduledEndAt(event.target.value)}
            />
          </Field>
          <Field label="Location" htmlFor="round-location" hint="A meeting link or location is required.">
            <input
              id="round-location"
              className="input"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Placement cell, Room 3"
            />
          </Field>
          <Field label="Meeting link" htmlFor="round-link">
            <input
              id="round-link"
              className="input"
              type="url"
              value={meetingLink}
              onChange={(event) => setMeetingLink(event.target.value)}
              placeholder="https://meet.google.com/…"
            />
          </Field>
          <Field label="Instructions" htmlFor="round-instructions" hint="Shared with the student.">
            <textarea
              id="round-instructions"
              className="textarea"
              rows={3}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function IssueOfferModal({
  open,
  onClose,
  applicationId,
  candidateName,
  onIssued,
}: {
  open: boolean;
  onClose: () => void;
  applicationId: string;
  candidateName: string;
  onIssued: (offer: OfferView) => void;
}) {
  const [title, setTitle] = useState("");
  const [ctc, setCtc] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const issued = await issueOffer(applicationId, {
        ...(title.trim() ? { title: title.trim() } : {}),
        ...(ctc.trim() ? { ctc: ctc.trim() } : {}),
        currency: currency.trim() || "INR",
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      posthog.capture("offer_issued", { has_title: Boolean(title.trim()), has_compensation: Boolean(ctc.trim()) });
      onIssued(issued);
    } catch (err) {
      setError(errorMessage(err, "Unable to issue the offer."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Issue offer"
      description={`This moves ${candidateName}'s application to OFFERED and notifies them immediately.`}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={busy}>
            {busy ? "Issuing…" : "Issue offer"}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="form-grid">
          <Field label="Role title" htmlFor="offer-title" hint="e.g. Software Engineer">
            <input id="offer-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field label="CTC / stipend" htmlFor="offer-ctc" hint="Free-form, e.g. ₹12 LPA">
            <input id="offer-ctc" className="input" value={ctc} onChange={(event) => setCtc(event.target.value)} />
          </Field>
          <Field label="Currency" htmlFor="offer-currency">
            <input id="offer-currency" className="input" value={currency} onChange={(event) => setCurrency(event.target.value)} />
          </Field>
          <Field label="Notes" htmlFor="offer-notes">
            <textarea id="offer-notes" className="textarea" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function OfferPanel({
  offer,
  role,
  onChange,
}: {
  offer: OfferView;
  role: "TPO" | "RECRUITER";
  onChange: (offer: OfferView) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);

  async function download() {
    setError(null);
    try {
      const file = await getOfferDownloadUrl(offer.offerId);
      window.open(file.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(errorMessage(err, "No offer letter is available yet."));
    }
  }

  async function withdraw() {
    setBusy("withdraw");
    setError(null);
    try {
      const updated = await updateOfferStatus(offer.offerId, "WITHDRAWN");
      onChange(updated);
      posthog.capture("offer_withdrawn");
      setSuccess("Offer withdrawn.");
    } catch (err) {
      setError(errorMessage(err, "Unable to withdraw the offer."));
    } finally {
      setBusy(null);
    }
  }

  async function onFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setSuccess(null);
    if (!OFFER_TYPES.includes(file.type)) {
      setError("Offer letters must be a PDF, JPG or PNG file.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_OFFER_BYTES) {
      setError("Offer letters must be between 1 byte and 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const presigned = await createOfferUploadUrl(offer.offerId, {
        fileName: file.name,
        contentType: file.type,
        sizeBytes: file.size,
      });
      const upload = await fetch(presigned.uploadUrl, {
        method: presigned.method,
        headers: presigned.requiredHeaders,
        body: file,
      });
      if (!upload.ok) throw new Error(`Upload failed (${upload.status}).`);
      const updated = await completeOfferUpload(offer.offerId, presigned.fileId);
      onChange(updated);
      posthog.capture("offer_letter_uploaded", { file_type: file.type });
      setSuccess("Offer letter uploaded.");
    } catch (err) {
      setError(errorMessage(err, "Unable to upload the offer letter."));
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="card card-accent card-pad">
      <SectionHeading
        title="Offer"
        action={<StatusBadge kind="offer" status={offer.status} />}
        description={`${offer.title ?? "Offer"}${offer.ctc ? ` · ${offer.ctc}` : ""} · issued ${formatDate(offer.issuedAt)}`}
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      <div className="row wrap" style={{ marginTop: 12 }}>
        {offer.offerFileId ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void download()}>
            <Icon name="download" size={15} /> Offer letter
          </button>
        ) : (
          <>
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              className="visually-hidden"
              onChange={(event) => void onFileSelected(event)}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fileInput.current?.click()}
              disabled={uploading || offer.status !== "ISSUED"}
            >
              <Icon name="file" size={15} /> {uploading ? "Uploading…" : "Upload offer letter"}
            </button>
          </>
        )}
        {offer.status === "ISSUED" ? (
          <button type="button" className="btn btn-danger btn-sm" onClick={() => void withdraw()} disabled={busy !== null}>
            {busy === "withdraw" ? "Withdrawing…" : "Withdraw offer"}
          </button>
        ) : null}
      </div>
      <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
        {role === "TPO" ? "TPO" : "Recruiter"} view · Offer status updates are visible to the student immediately.
      </p>
    </section>
  );
}
