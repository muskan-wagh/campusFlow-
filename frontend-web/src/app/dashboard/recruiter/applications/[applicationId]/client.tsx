"use client";

import Link from "next/link";
import { CandidateDetail } from "@/components/candidate-detail";
import { Icon } from "@/components/icon";

export default function RecruiterCandidateClient({ applicationId }: { applicationId: string }) {
  return (
    <div className="stack">
      <Link href="/dashboard/recruiter/drives" className="breadcrumb">
        <Icon name="chevron-left" size={14} /> Back to drives
      </Link>
      <CandidateDetail applicationId={applicationId} role="RECRUITER" />
    </div>
  );
}
