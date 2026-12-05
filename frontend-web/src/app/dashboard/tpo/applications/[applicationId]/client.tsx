"use client";

import Link from "next/link";
import { CandidateDetail } from "@/components/candidate-detail";
import { Icon } from "@/components/icon";

export default function TpoCandidateClient({ applicationId }: { applicationId: string }) {
  return (
    <div className="stack">
      <Link href="/dashboard/tpo/drives" className="breadcrumb">
        <Icon name="chevron-left" size={14} /> Back to drives
      </Link>
      <CandidateDetail applicationId={applicationId} role="TPO" />
    </div>
  );
}
