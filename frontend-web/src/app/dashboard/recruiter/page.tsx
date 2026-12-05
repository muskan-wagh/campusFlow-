"use client";

import Link from "next/link";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, InlineLink, LoadingBlock, PageHeader, StatCard } from "@/components/ui";
import { getMyRecruiterDrives, getMyRecruiterProfile } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";

export default function RecruiterOverviewPage() {
  const profile = useAsyncData(() => getMyRecruiterProfile(), []);
  const drives = useAsyncData(() => getMyRecruiterDrives({ limit: 10 }), []);
  const recruiter = profile.data?.recruiter;
  const items = drives.data?.items ?? [];
  const published = items.filter((drive) => drive.status === "PUBLISHED");
  const applicants = items.reduce((sum, drive) => sum + (drive.applicationCount ?? 0), 0);

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Recruiter workspace"
        title={recruiter?.fullName ? `Welcome, ${recruiter.fullName.split(" ")[0]}` : "Recruiter workspace"}
        description={
          recruiter
            ? `${recruiter.companyName ?? "Company"} · review applicants for the drives assigned to you.`
            : "Review applicants for the drives assigned to you by the placement cell."
        }
        actions={
          <Link href="/dashboard/recruiter/drives" className="btn btn-primary">
            <Icon name="briefcase" size={16} /> Assigned drives
          </Link>
        }
      />

      {!profile.loading && !recruiter ? (
        <Alert tone="warning" title="Recruiter profile not linked">
          Your account is not linked to a recruiter record yet. Ask the placement cell to add you with this email
          address, then sign in again.
        </Alert>
      ) : null}

      {profile.error ? <Alert tone="error" title="Could not load your profile">{profile.error}</Alert> : null}
      {drives.error ? <Alert tone="error" title="Could not load assigned drives">{drives.error}</Alert> : null}
      {(profile.loading || drives.loading) && !drives.data ? <LoadingBlock label="Loading your workspace…" /> : null}

      <div className="stat-grid">
        <StatCard label="Assigned drives" value={items.length} hint={`${published.length} open`} icon="briefcase" tone="indigo" />
        <StatCard label="Applicants" value={applicants} hint="Across assigned drives" icon="users" tone="sky" />
        <StatCard label="Company" value={recruiter?.companyName ?? "—"} hint={recruiter?.designation ?? "Recruiter"} icon="building" tone="emerald" />
      </div>

      <section className="card card-pad">
        <div className="section-heading">
          <div>
            <h2>Assigned drives</h2>
            <p>Only drives assigned to you are visible.</p>
          </div>
          <InlineLink href="/dashboard/recruiter/drives">View all</InlineLink>
        </div>
        {drives.data && items.length === 0 ? (
          <EmptyState icon="briefcase" title="No drives assigned" description="The placement cell will assign drives to you when they are ready for review." />
        ) : (
          <ul className="stack" style={{ gap: 10, listStyle: "none", padding: 0, margin: 0 }}>
            {items.map((drive) => (
              <li key={drive.driveId}>
                <Link href={`/dashboard/recruiter/drives/${drive.driveId}`} className="list-row">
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
    </div>
  );
}
