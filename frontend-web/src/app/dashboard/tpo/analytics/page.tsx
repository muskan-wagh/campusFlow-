"use client";

import { Alert, EmptyState, PageHeader, SectionHeading, StatCard } from "@/components/ui";
import { StatusBadge } from "@/components/status-badge";
import { PageSkeleton } from "@/components/skeleton";
import { getAnalyticsOverview } from "@/lib/api";
import { formatDateTime, formatStatus } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";

export default function TpoAnalyticsPage() {
  const analytics = useAsyncData(() => getAnalyticsOverview(), []);

  if (analytics.error) {
    return (
      <div className="stack">
        <PageHeader eyebrow="Analytics" title="Placement analytics" />
        <Alert tone="error" title="Could not load analytics" action={<button type="button" className="btn btn-secondary btn-sm" onClick={analytics.reload}>Retry</button>}>
          {analytics.error}
        </Alert>
      </div>
    );
  }
  if (analytics.loading && !analytics.data) return <PageSkeleton />;
  if (!analytics.data) return null;

  const data = analytics.data;
  const maxStatus = Math.max(1, ...data.applicationsByStatus.map((entry) => entry.count));
  const maxDepartment = Math.max(1, ...data.applicationsByDepartment.map((entry) => entry.count));
  const maxMonth = Math.max(1, ...data.monthlyApplications.map((entry) => Math.max(entry.applications, entry.offers)));
  const daily = (data.dailyApplications ?? []).slice(-30);
  const maxDaily = Math.max(1, ...daily.map((entry) => entry.applications));

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Analytics"
        title="Placement analytics"
        description="Live aggregates computed from the placement database."
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={analytics.reload} disabled={analytics.loading}>Refresh</button>}
      />

      <div className="stat-grid">
        <StatCard label="Students" value={data.totals.students} hint={`${data.totals.selectedStudents} selected`} icon="users" tone="indigo" />
        <StatCard label="Companies" value={data.totals.companies} hint={`${data.totals.recruiters} recruiters`} icon="building" tone="sky" />
        <StatCard label="Applications" value={data.totals.applications} hint={`${data.totals.offers} offers issued`} icon="file" tone="amber" />
        <StatCard label="Placement rate" value={`${data.totals.placementRate}%`} hint={`${data.totals.placedStudents} students placed`} icon="award" tone="emerald" />
      </div>

      <div className="analytics-grid">
        <section className="card card-pad">
          <SectionHeading title="Applications by status" description="Where every application currently sits." />
          <ul className="bar-list">
            {data.applicationsByStatus.map((entry) => (
              <li key={entry.label} className="bar-row">
                <span className="bar-label">{formatStatus(entry.label)}</span>
                <span className="bar-track"><span className="bar-fill" style={{ width: `${(entry.count / maxStatus) * 100}%` }} /></span>
                <span className="bar-value">{entry.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card card-pad">
          <SectionHeading title="Applications by department" description="Top departments by applicant volume." />
          {data.applicationsByDepartment.length === 0 ? (
            <EmptyState icon="chart" title="No applications yet" description="Department breakdowns appear once students apply." />
          ) : (
            <ul className="bar-list">
              {data.applicationsByDepartment.map((entry) => (
                <li key={entry.label} className="bar-row">
                  <span className="bar-label">{entry.label}</span>
                  <span className="bar-track"><span className="bar-fill bar-fill-teal" style={{ width: `${(entry.count / maxDepartment) * 100}%` }} /></span>
                  <span className="bar-value">{entry.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card card-pad">
          <SectionHeading title="Top companies" description="Most applications and offers." />
          {data.topCompanies.length === 0 ? (
            <EmptyState icon="building" title="No company activity yet" description="Application counts per company appear here." />
          ) : (
            <ul className="bar-list">
              {data.topCompanies.map((company) => (
                <li key={company.companyId} className="bar-row">
                  <span className="bar-label">{company.companyName}</span>
                  <span className="bar-track"><span className="bar-fill" style={{ width: `${(company.applications / Math.max(1, data.topCompanies[0].applications)) * 100}%` }} /></span>
                  <span className="bar-value">{company.applications} / {company.offers}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card card-pad">
          <SectionHeading title="Monthly activity" description="Applications vs offers per month." />
          {data.monthlyApplications.length === 0 ? (
            <EmptyState icon="chart" title="No activity yet" description="Monthly trends appear once applications start." />
          ) : (
            <div className="month-chart">
              {data.monthlyApplications.map((month) => (
                <div key={month.month} className="month-column">
                  <div className="month-bars">
                    <div className="month-bar" style={{ height: `${Math.max(4, (month.applications / maxMonth) * 120)}px` }} title={`${month.applications} applications`} />
                    <div className="month-bar month-bar-offer" style={{ height: `${Math.max(2, (month.offers / maxMonth) * 120)}px` }} title={`${month.offers} offers`} />
                  </div>
                  <span>{month.month.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad">
          <SectionHeading title="Daily applications" description="Applications received per day (last 30 days)." />
          {daily.length === 0 ? (
            <EmptyState icon="chart" title="No activity yet" description="Daily trends appear once applications start." />
          ) : (
            <div className="month-chart" data-testid="daily-chart">
              {daily.map((day) => (
                <div key={day.date} className="month-column">
                  <div className="month-bars">
                    <div className="month-bar" style={{ height: `${Math.max(4, (day.applications / maxDaily) * 120)}px` }} title={`${day.applications} applications`} />
                  </div>
                  <span>{day.date.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card card-pad">
        <SectionHeading title="Upcoming interviews" description="Next five scheduled rounds across the campus." />
        {data.upcomingInterviews.length === 0 ? (
          <EmptyState icon="calendar" title="No upcoming interviews" description="Scheduled rounds will appear here." />
        ) : (
          <div className="card table-wrap">
            <table className="data-table">
              <caption className="visually-hidden">Upcoming interviews</caption>
              <thead>
                <tr>
                  <th scope="col">Candidate</th>
                  <th scope="col">Drive</th>
                  <th scope="col">Round</th>
                  <th scope="col">Scheduled</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.upcomingInterviews.map((interview) => (
                  <tr key={interview.roundId}>
                    <td>{interview.studentName ?? "Candidate"}</td>
                    <td>{interview.driveTitle ?? "Drive"}</td>
                    <td>{interview.roundType} #{interview.roundNumber}</td>
                    <td>{formatDateTime(interview.scheduledAt)}</td>
                    <td><StatusBadge kind="interview" status={interview.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
