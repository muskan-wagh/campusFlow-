"use client";

import Link from "next/link";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, LoadingBlock, PageHeader } from "@/components/ui";
import { getMyRecruiterDrives, listDriveApplications, type ApplicationView } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";

const ACTIVE_STAGES = new Set(["SHORTLISTED", "INTERVIEW_SCHEDULED", "SELECTED", "OFFERED"]);

export default function RecruiterActivityPage() {
  const activity = useAsyncData(async () => {
    const drives = await getMyRecruiterDrives({ limit: 50 });
    const pages = await Promise.all(
      drives.items.map(async (drive) => {
        const applications = await listDriveApplications(drive.driveId, { limit: 100 });
        return applications.items
          .filter((application) => ACTIVE_STAGES.has(application.status))
          .map((application) => ({ application, driveTitle: drive.title }));
      }),
    );
    return pages.flat().sort((a, b) => b.application.statusUpdatedAt.localeCompare(a.application.statusUpdatedAt));
  }, []);

  const items: Array<{ application: ApplicationView; driveTitle: string }> = activity.data ?? [];

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Recruiter"
        title="Interviews & offers"
        description="Candidates in active interview or offer stages across your assigned drives."
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={activity.reload} disabled={activity.loading}><Icon name="refresh" size={15} /> Refresh</button>}
      />

      {activity.error ? <Alert tone="error" title="Could not load activity">{activity.error}</Alert> : null}
      {activity.loading && !activity.data ? <LoadingBlock label="Gathering candidate activity…" /> : null}

      {activity.data && items.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="No active candidates"
          description="Shortlisted, interviewing or offered candidates will appear here."
        />
      ) : null}

      {items.length > 0 ? (
        <div className="card table-wrap">
          <table className="data-table">
            <caption className="visually-hidden">Candidates in active stages</caption>
            <thead>
              <tr>
                <th scope="col">Candidate</th>
                <th scope="col">Drive</th>
                <th scope="col">Status</th>
                <th scope="col">Updated</th>
                <th scope="col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ application, driveTitle }) => (
                <tr key={application.applicationId}>
                  <td>
                    <strong>{application.studentName}</strong>
                    <span className="cell-sub">{application.studentEmail}</span>
                  </td>
                  <td>{driveTitle}</td>
                  <td><StatusBadge kind="application" status={application.status} /></td>
                  <td>{formatDate(application.statusUpdatedAt)}</td>
                  <td>
                    <div className="table-actions">
                      <Link className="btn btn-secondary btn-xs" href={`/dashboard/recruiter/applications/${application.applicationId}`}>
                        Open <Icon name="chevron-right" size={13} />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
