"use client";

import Link from "next/link";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, InlineLink, LoadingBlock, PageHeader, StatCard } from "@/components/ui";
import { getAnalyticsOverview, listDrives } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";

export default function TpoOverviewPage() {
  const analytics = useAsyncData(() => getAnalyticsOverview(), []);
  const drives = useAsyncData(() => listDrives({ limit: 5 }), []);

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Placement cell"
        title="TPO overview"
        description="Monitor drives, applications and placements across the campus."
        actions={
          <Link href="/dashboard/tpo/drives/new" className="btn btn-primary">
            <Icon name="plus" size={16} /> Create drive
          </Link>
        }
      />

      {analytics.error ? (
        <Alert tone="error" title="Could not load analytics" action={<button type="button" className="btn btn-secondary btn-sm" onClick={analytics.reload}>Retry</button>}>
          {analytics.error}
        </Alert>
      ) : null}
      {analytics.loading && !analytics.data ? <LoadingBlock label="Crunching placement metrics…" /> : null}

      {analytics.data ? (
        <div className="stat-grid">
          <StatCard label="Students" value={analytics.data.totals.students} hint={`${analytics.data.totals.selectedStudents} selected`} icon="users" tone="indigo" />
          <StatCard label="Applications" value={analytics.data.totals.applications} hint={`${analytics.data.totals.offers} offers`} icon="file" tone="sky" />
          <StatCard label="Placed" value={analytics.data.totals.placedStudents} hint={`${analytics.data.totals.placementRate}% placement rate`} icon="award" tone="emerald" />
          <StatCard label="Published drives" value={analytics.data.totals.publishedDrives} hint={`${analytics.data.totals.drives} total drives`} icon="briefcase" tone="amber" />
        </div>
      ) : null}

      <div className="content-grid">
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>Recent drives</h2>
              <p>Newest drives first. Open one to manage applicants.</p>
            </div>
            <InlineLink href="/dashboard/tpo/drives">Manage drives</InlineLink>
          </div>
          {drives.loading && !drives.data ? <LoadingBlock label="Loading drives…" /> : null}
          {drives.data && drives.data.items.length === 0 ? (
            <EmptyState
              icon="briefcase"
              title="No drives yet"
              description="Create a company, then publish your first placement drive."
              action={<Link href="/dashboard/tpo/drives/new" className="btn btn-primary">Create drive</Link>}
            />
          ) : (
            <ul className="stack" style={{ gap: 10, listStyle: "none", padding: 0, margin: 0 }}>
              {drives.data?.items.map((drive) => (
                <li key={drive.driveId}>
                  <Link href={`/dashboard/tpo/drives/${drive.driveId}`} className="list-row">
                    <span className="list-row-main">
                      <strong>{drive.title}</strong>
                      <small>
                        {drive.companyName} · deadline {formatDate(drive.applicationDeadline)} · {drive.applicationCount ?? 0} applicants
                      </small>
                    </span>
                    <StatusBadge kind="drive" status={drive.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>Upcoming interviews</h2>
              <p>Scheduled rounds across all drives.</p>
            </div>
            <InlineLink href="/dashboard/tpo/analytics">Analytics</InlineLink>
          </div>
          {analytics.data && analytics.data.upcomingInterviews.length === 0 ? (
            <EmptyState icon="calendar" title="No upcoming interviews" description="Scheduled rounds will appear here." />
          ) : (
            <ul className="stack" style={{ gap: 10, listStyle: "none", padding: 0, margin: 0 }}>
              {analytics.data?.upcomingInterviews.map((interview) => (
                <li key={interview.roundId} className="list-row">
                  <span className="list-row-main">
                    <strong>{interview.studentName ?? "Candidate"} · {interview.roundType}</strong>
                    <small>
                      {interview.driveTitle ?? "Drive"} · {formatDateTime(interview.scheduledAt)}
                    </small>
                  </span>
                  <StatusBadge kind="interview" status={interview.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
