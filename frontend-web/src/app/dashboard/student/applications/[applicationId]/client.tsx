"use client";

import Link from "next/link";
import { ApplicationTimeline } from "@/components/application-timeline";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, LoadingBlock, PageHeader, SectionHeading } from "@/components/ui";
import { getApplication, listApplicationInterviews } from "@/lib/api";
import { formatCgpa, formatDate, formatDateTime } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";

export default function ApplicationDetailClient({ applicationId }: { applicationId: string }) {
  const detail = useAsyncData(
    () => Promise.all([getApplication(applicationId), listApplicationInterviews(applicationId)]),
    [applicationId],
  );

  if (detail.loading && !detail.data) return <LoadingBlock label="Loading application…" />;
  if (detail.error && !detail.data) {
    return (
      <div className="stack">
        <Link href="/dashboard/student/applications" className="breadcrumb">
          <Icon name="chevron-left" size={14} /> Back to applications
        </Link>
        <Alert tone="error" title="Application unavailable">
          {detail.error}
        </Alert>
      </div>
    );
  }
  if (!detail.data) return null;
  const [application, interviews] = detail.data;

  return (
    <div className="stack">
      <Link href="/dashboard/student/applications" className="breadcrumb">
        <Icon name="chevron-left" size={14} /> Back to applications
      </Link>

      <PageHeader
        eyebrow={application.companyName}
        title={application.driveTitle}
        description={
          <span className="row wrap" style={{ gap: 8 }}>
            <StatusBadge kind="application" status={application.status} />
            <span>· Applied {formatDate(application.appliedAt)}</span>
            <span>· Last update {formatDateTime(application.statusUpdatedAt)}</span>
          </span>
        }
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={detail.reload}><Icon name="refresh" size={15} /> Refresh</button>}
      />

      {detail.error ? (
        <Alert tone="error" title="Refresh failed">
          {detail.error}
        </Alert>
      ) : null}

      <div className="detail-grid">
        <div className="detail-main stack">
          <section className="card card-pad">
            <SectionHeading title="Status timeline" description="Every transition recorded by the placement system." />
            <ApplicationTimeline entries={application.timeline ?? []} />
          </section>

          <section className="card card-pad">
            <SectionHeading title="Interviews" description={`${interviews.items.length} round${interviews.items.length === 1 ? "" : "s"}`} />
            {interviews.items.length === 0 ? (
              <EmptyState
                icon="calendar"
                title="No interviews scheduled"
                description="Interview rounds appear here once a recruiter schedules them."
              />
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {interviews.items.map((interview) => (
                  <article key={interview.roundId} className="interview-card">
                    <div className="between">
                      <div>
                        <strong>
                          Round {interview.roundNumber} · {interview.roundType}
                        </strong>
                        <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                          {formatDateTime(interview.scheduledAt)}
                          {interview.scheduledEndAt ? ` – ${formatDateTime(interview.scheduledEndAt)}` : ""}
                          {interview.location ? ` · ${interview.location}` : ""}
                        </p>
                        {interview.instructions ? (
                          <p style={{ fontSize: 12.5, marginTop: 6 }}>{interview.instructions}</p>
                        ) : null}
                      </div>
                      <StatusBadge kind="interview" status={interview.status} />
                    </div>
                    {interview.meetingLink ? (
                      <a
                        className="btn btn-secondary btn-sm"
                        style={{ marginTop: 10 }}
                        href={interview.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Icon name="link" size={14} /> Join meeting
                      </a>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="detail-side stack">
          <section className="card card-pad">
            <SectionHeading title="Summary" />
            <dl className="detail-list">
              <div>
                <dt>Company</dt>
                <dd>{application.companyName}</dd>
              </div>
              <div>
                <dt>Department</dt>
                <dd>{application.department ?? "—"}</dd>
              </div>
              <div>
                <dt>CGPA at apply time</dt>
                <dd>{formatCgpa(application.cgpa)}</dd>
              </div>
              <div>
                <dt>Allowed next steps</dt>
                <dd>{application.allowedNextStatuses.length ? application.allowedNextStatuses.join(", ") : "None"}</dd>
              </div>
            </dl>
          </section>

          {application.coverNote ? (
            <section className="card card-pad">
              <SectionHeading title="Your cover note" />
              <p style={{ fontSize: 13, lineHeight: 1.65, whiteSpace: "pre-wrap" }}>{application.coverNote}</p>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
