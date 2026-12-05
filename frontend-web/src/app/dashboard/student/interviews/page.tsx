"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, LoadingBlock, PageHeader, SectionHeading } from "@/components/ui";
import { listMyInterviews } from "@/lib/api";
import { formatDateTime, relativeTime } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";

export default function StudentInterviewsPage() {
  const interviews = useAsyncData(() => listMyInterviews(), []);
  const [now] = useState(() => Date.now());
  const items = interviews.data?.items ?? [];
  const upcoming = items.filter((interview) => new Date(interview.scheduledAt).getTime() >= now - 86_400_000 && interview.status === "SCHEDULED");
  const past = items.filter((interview) => !upcoming.includes(interview));

  function renderList(list: typeof items, emptyTitle: string, emptyDescription: string) {
    if (list.length === 0) {
      return <EmptyState icon="calendar" title={emptyTitle} description={emptyDescription} />;
    }
    return (
      <div className="stack" style={{ gap: 10 }}>
        {list.map((interview) => (
          <article key={interview.roundId} className="interview-card">
            <div className="between">
              <div>
                <strong>
                  {interview.driveTitle ?? "Interview"} · Round {interview.roundNumber} {interview.roundType}
                </strong>
                <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  {formatDateTime(interview.scheduledAt)} · {relativeTime(interview.scheduledAt)}
                  {interview.location ? ` · ${interview.location}` : ""}
                </p>
                {interview.instructions ? <p style={{ fontSize: 12.5, marginTop: 6 }}>{interview.instructions}</p> : null}
                {interview.feedbackNotes ? (
                  <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                    Feedback: {interview.feedbackNotes}
                  </p>
                ) : null}
              </div>
              <StatusBadge kind="interview" status={interview.status} />
            </div>
            {interview.meetingLink && interview.status === "SCHEDULED" ? (
              <a className="btn btn-secondary btn-sm" style={{ marginTop: 10 }} href={interview.meetingLink} target="_blank" rel="noopener noreferrer">
                <Icon name="link" size={14} /> Join meeting
              </a>
            ) : null}
          </article>
        ))}
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Interviews"
        title="My interviews"
        description="Interview rounds scheduled across all your applications."
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={interviews.reload} disabled={interviews.loading}><Icon name="refresh" size={15} /> Refresh</button>}
      />

      {interviews.error ? (
        <Alert tone="error" title="Could not load interviews">
          {interviews.error}
        </Alert>
      ) : null}

      {interviews.loading && !interviews.data ? <LoadingBlock label="Loading interviews…" /> : null}

      {interviews.data ? (
        <>
          <section className="card card-pad">
            <SectionHeading title="Upcoming" description="Prepare for these rounds." />
            {renderList(upcoming, "No upcoming interviews", "Shortlisted applications will show their rounds here.")}
          </section>
          <section className="card card-pad">
            <SectionHeading title="Past & completed" description="History of every round." />
            {renderList(past, "No past interviews", "Completed, cancelled or missed rounds appear here.")}
          </section>
        </>
      ) : null}
    </div>
  );
}
