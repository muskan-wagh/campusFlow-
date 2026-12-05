"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DriveForm } from "@/components/drive-form";
import { Icon } from "@/components/icon";
import { Alert, EmptyState, LoadingBlock, PageHeader } from "@/components/ui";
import { createDrive, listCompanies, type CreateDriveRequest } from "@/lib/api";
import { errorMessage } from "@/lib/ui-errors";
import { useAsyncData } from "@/lib/use-async";

export default function NewDrivePage() {
  const router = useRouter();
  const companies = useAsyncData(() => listCompanies({ limit: 100 }), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(payload: CreateDriveRequest) {
    setBusy(true);
    setError(null);
    try {
      const drive = await createDrive(payload);
      router.push(`/dashboard/tpo/drives/${drive.driveId}`);
    } catch (err) {
      setError(errorMessage(err, "Unable to create the drive."));
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Link href="/dashboard/tpo/drives" className="breadcrumb">
        <Icon name="chevron-left" size={14} /> Back to drives
      </Link>

      <PageHeader
        eyebrow="New drive"
        title="Create a placement drive"
        description="Draft the drive first. Publish it when eligibility and dates are final."
      />

      {error ? <Alert tone="error" title="Could not create drive">{error}</Alert> : null}
      {companies.error ? <Alert tone="error" title="Could not load companies">{companies.error}</Alert> : null}

      {companies.loading && !companies.data ? <LoadingBlock label="Loading companies…" /> : null}

      {companies.data && companies.data.items.length === 0 ? (
        <EmptyState
          icon="building"
          title="Add a company first"
          description="Every drive belongs to a company. Create one, then come back."
          action={<Link href="/dashboard/tpo/companies" className="btn btn-primary">Manage companies</Link>}
        />
      ) : null}

      {companies.data && companies.data.items.length > 0 ? (
        <section className="card card-pad">
          <DriveForm companies={companies.data.items} busy={busy} onSubmit={submit} />
        </section>
      ) : null}
    </div>
  );
}
