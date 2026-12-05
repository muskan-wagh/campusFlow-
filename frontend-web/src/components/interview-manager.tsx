"use client";

import { useState } from "react";
import posthog from "posthog-js";
import {
  updateInterview,
  type InterviewRoundStatus,
  type InterviewView,
  type UpdateInterviewRequest,
} from "@/lib/api";
import { formatDateTime, relativeTime } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { Icon } from "./icon";
import { StatusBadge } from "./status-badge";
import { Alert, Field, Modal } from "./ui";

function DateTile({ iso }: { iso: string }) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return (
    <span className="date-tile" aria-hidden="true">
      <strong>{date.getDate()}</strong>
      <span>{date.toLocaleString("en-IN", { month: "short" })}</span>
    </span>
  );
}

export function InterviewManager({
  interview,
  onUpdated,
  onApplicationChanged,
}: {
  interview: InterviewView;
  onUpdated: (updated: InterviewView) => void;
  onApplicationChanged?: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [rating, setRating] = useState(interview.rating ? String(interview.rating) : "");
  const [feedbackNotes, setFeedbackNotes] = useState(interview.feedbackNotes ?? "");
  const [outcome, setOutcome] = useState<"" | "NEXT_ROUND" | "SELECTED" | "REJECTED">("");

  async function updateStatus(status: InterviewRoundStatus) {
    setBusy(status);
    setError(null);
    try {
      const updated = await updateInterview(interview.roundId, { status });
      onUpdated(updated);
      posthog.capture("interview_status_updated", { status });
    } catch (err) {
      setError(errorMessage(err, "Unable to update this interview."));
    } finally {
      setBusy(null);
    }
  }

  async function saveFeedback() {
    setBusy("feedback");
    setError(null);
    const payload: UpdateInterviewRequest = {};
    if (rating) payload.rating = Number(rating);
    if (feedbackNotes.trim()) payload.feedbackNotes = feedbackNotes.trim();
    if (outcome) payload.outcome = outcome;
    try {
      const updated = await updateInterview(interview.roundId, payload);
      onUpdated(updated);
      posthog.capture("interview_feedback_saved", {
        has_rating: Boolean(rating),
        outcome: outcome || "unchanged",
      });
      setFeedbackOpen(false);
      if (outcome && onApplicationChanged) onApplicationChanged();
    } catch (err) {
      setError(errorMessage(err, "Unable to save interview feedback."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="interview-card">
      <DateTile iso={interview.scheduledAt} />
      <div className="interview-body">
        <div className="between" style={{ alignItems: "center" }}>
          <h3>
            Round {interview.roundNumber} · {interview.roundType}
          </h3>
          <StatusBadge kind="interview" status={interview.status} />
        </div>
        <p>
          {formatDateTime(interview.scheduledAt)} · {relativeTime(interview.scheduledAt)}
        </p>
        <div className="drive-meta">
          {interview.location ? (
            <span>
              <Icon name="map-pin" size={13} /> {interview.location}
            </span>
          ) : null}
          {interview.meetingLink ? (
            <a href={interview.meetingLink} target="_blank" rel="noreferrer" className="inline-link">
              <Icon name="link" size={13} /> Join meeting
            </a>
          ) : null}
          {interview.rating ? <span>Rating {interview.rating}/5</span> : null}
        </div>
        {interview.instructions ? <p className="muted">Instructions: {interview.instructions}</p> : null}
        {interview.feedbackNotes ? <p className="muted">Feedback: {interview.feedbackNotes}</p> : null}
        {error ? (
          <div style={{ marginTop: 10 }}>
            <Alert tone="error">{error}</Alert>
          </div>
        ) : null}
      </div>
      <div className="interview-actions">
        {interview.status === "SCHEDULED" ? (
          <>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={busy !== null}
              onClick={() => void updateStatus("COMPLETED")}
            >
              {busy === "COMPLETED" ? "Saving…" : "Mark completed"}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={busy !== null}
              onClick={() => void updateStatus("NO_SHOW")}
            >
              No show
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={busy !== null}
              onClick={() => void updateStatus("CANCELLED")}
            >
              Cancel
            </button>
          </>
        ) : null}
        <button type="button" className="btn btn-secondary btn-xs" onClick={() => setFeedbackOpen(true)}>
          <Icon name="edit" size={13} /> Feedback
        </button>
      </div>

      <Modal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        title="Interview feedback"
        description={`Round ${interview.roundNumber} · ${interview.roundType}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFeedbackOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void saveFeedback()} disabled={busy !== null}>
              {busy === "feedback" ? "Saving…" : "Save feedback"}
            </button>
          </>
        }
      >
        <div className="stack" style={{ gap: 14 }}>
          <Field label="Rating" htmlFor={`rating-${interview.roundId}`} hint="Optional, 1 to 5">
            <select
              id={`rating-${interview.roundId}`}
              className="select"
              value={rating}
              onChange={(event) => setRating(event.target.value)}
            >
              <option value="">No rating</option>
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value} / 5
                </option>
              ))}
            </select>
          </Field>
          <Field label="Feedback notes" htmlFor={`feedback-${interview.roundId}`}>
            <textarea
              id={`feedback-${interview.roundId}`}
              className="textarea"
              value={feedbackNotes}
              onChange={(event) => setFeedbackNotes(event.target.value)}
              placeholder="Strengths, concerns, recommended next steps…"
            />
          </Field>
          <Field label="Application outcome" htmlFor={`outcome-${interview.roundId}`} hint="Optional. This can move the application to its next status.">
            <select
              id={`outcome-${interview.roundId}`}
              className="select"
              value={outcome}
              onChange={(event) => setOutcome(event.target.value as typeof outcome)}
            >
              <option value="">No status change</option>
              <option value="NEXT_ROUND">Advance to next round</option>
              <option value="SELECTED">Select candidate</option>
              <option value="REJECTED">Reject candidate</option>
            </select>
          </Field>
        </div>
      </Modal>
    </article>
  );
}
