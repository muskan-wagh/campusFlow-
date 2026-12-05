"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, LoadingBlock, PageHeader, Pagination } from "@/components/ui";
import { listDrives, type DriveStatus } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";
import { useCursorPager } from "@/lib/use-pagination";

const STATUS_OPTIONS: DriveStatus[] = ["DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"];

export default function TpoDrivesPage() {
  const [status, setStatus] = useState<DriveStatus | "">("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const pager = useCursorPager();
  const drives = useAsyncData(
    () => listDrives({ limit: 12, cursor: pager.cursor, ...(status ? { status } : {}), ...(search.trim() ? { q: search.trim() } : {}) }),
    [status, search, pager.cursor],
  );

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Placement drives"
        title="Manage drives"
        description="Create, publish and track placement drives. Applicants are reviewed per drive."
        actions={
          <Link href="/dashboard/tpo/drives/new" className="btn btn-primary">
            <Icon name="plus" size={16} /> Create drive
          </Link>
        }
      />

      <section className="card card-pad">
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            pager.reset();
            setSearch(q);
          }}
          role="search"
        >
          <div className="search-field">
            <Icon name="search" size={16} />
            <input className="input" aria-label="Search drives" placeholder="Search title or company…" value={q} onChange={(event) => setQ(event.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="tpo-drive-status">Status</label>
            <select
              id="tpo-drive-status"
              className="select"
              value={status}
              onChange={(event) => {
                pager.reset();
                setStatus(event.target.value as DriveStatus | "");
              }}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-primary">Search</button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setQ("");
              setSearch("");
              setStatus("");
              pager.reset();
            }}
          >
            Clear
          </button>
        </form>
      </section>

      {drives.error ? <Alert tone="error" title="Could not load drives">{drives.error}</Alert> : null}
      {drives.loading && !drives.data ? <LoadingBlock label="Loading drives…" /> : null}

      {drives.data && drives.data.items.length === 0 && !drives.loading ? (
        <EmptyState
          icon="briefcase"
          title="No drives match"
          description="Adjust the filters or create a new drive."
          action={<Link href="/dashboard/tpo/drives/new" className="btn btn-primary">Create drive</Link>}
        />
      ) : null}

      {drives.data && drives.data.items.length > 0 ? (
        <>
          <div className="card table-wrap">
            <table className="data-table">
              <caption className="visually-hidden">Placement drives</caption>
              <thead>
                <tr>
                  <th scope="col">Drive</th>
                  <th scope="col">Status</th>
                  <th scope="col">Deadline</th>
                  <th scope="col">Applicants</th>
                  <th scope="col">Recruiters</th>
                  <th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {drives.data.items.map((drive) => (
                  <tr key={drive.driveId}>
                    <td>
                      <div className="table-title">
                        <div>
                          <strong>{drive.title}</strong>
                          <small>{drive.companyName}</small>
                        </div>
                      </div>
                    </td>
                    <td><StatusBadge kind="drive" status={drive.status} /></td>
                    <td>{formatDate(drive.applicationDeadline)}</td>
                    <td>{drive.applicationCount ?? 0}</td>
                    <td>{drive.assignedRecruiterIds.length}</td>
                    <td>
                      <div className="table-actions">
                        <Link className="btn btn-secondary btn-xs" href={`/dashboard/tpo/drives/${drive.driveId}`}>
                          Manage <Icon name="chevron-right" size={13} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={pager.page}
            hasNext={Boolean(drives.data.nextCursor)}
            hasPrevious={pager.hasPrevious}
            onNext={() => pager.next(drives.data?.nextCursor)}
            onPrevious={pager.previous}
            busy={drives.loading}
          />
        </>
      ) : null}
    </div>
  );
}
