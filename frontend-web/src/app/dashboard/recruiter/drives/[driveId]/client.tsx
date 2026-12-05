"use client";

import Link from "next/link";
import { ApplicantsTable } from "@/components/applicants-table";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, LoadingBlock, PageHeader } from "@/components/ui";
import { getDrive } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";

export default function RecruiterDriveDetailClient({ driveId }: { driveId: string }) {
  const drive = useAsyncData(() => getDrive(driveId), [driveId]);

  if (drive.loading && !drive.data) return <LoadingBlock label="Loading drive…" />;
  if (drive.error && !drive.data) {
    return (
      <div className="stack">
        <Link href="/dashboard/recruiter/drives" className="breadcrumb"><Icon name="chevron-left" size={14} /> Back to drives</Link>
        <Alert tone="error" title="Drive unavailable">{drive.error}</Alert>
      </div>
    );
  }
  if (!drive.data) return null;
  const data = drive.data;

  return (
    <div className="stack">
      <Link href="/dashboard/recruiter/drives" className="breadcrumb"><Icon name="chevron-left" size={14} /> Back to drives</Link>
      <PageHeader
        eyebrow={data.companyName}
        title={data.title}
        description={
          <span className="row wrap" style={{ gap: 8 }}>
            <StatusBadge kind="drive" status={data.status} />
            <span>· Deadline {formatDate(data.applicationDeadline)}</span>
            <span>· {data.applicationCount ?? 0} applicants</span>
          </span>
        }
      />
      <ApplicantsTable driveId={driveId} detailBasePath="/dashboard/recruiter/applications" />
    </div>
  );
}
