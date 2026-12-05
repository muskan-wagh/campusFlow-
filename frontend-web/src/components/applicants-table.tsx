"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  listDriveApplications,
  type ApplicationListQuery,
  type ApplicationStatus,
  type ApplicationView,
  type PaginatedResponse,
} from "@/lib/api";
import { formatCgpa, formatDate } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { useCursorPager } from "@/lib/use-pagination";
import { Icon } from "./icon";
import { StatusBadge } from "./status-badge";
import { Alert, Avatar, EmptyState, LoadingBlock, Pagination } from "./ui";

const STATUS_OPTIONS: ApplicationStatus[] = [
  "APPLIED",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "INTERVIEW_SCHEDULED",
  "SELECTED",
  "OFFERED",
  "REJECTED",
  "DECLINED",
];

type Filters = {
  q: string;
  status: ApplicationStatus | "";
  minCgpa: string;
};

const EMPTY_FILTERS: Filters = { q: "", status: "", minCgpa: "" };

export function ApplicantsTable({
  driveId,
  detailBasePath,
}: {
  driveId: string;
  detailBasePath: string;
}) {
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [data, setData] = useState<PaginatedResponse<ApplicationView> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const pager = useCursorPager();

  useEffect(() => {
    let cancelled = false;
    const query: ApplicationListQuery = {
      limit: 20,
      cursor: pager.cursor,
      ...(filters.q.trim() ? { q: filters.q.trim() } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.minCgpa ? { minCgpa: Number(filters.minCgpa) } : {}),
    };
    listDriveApplications(driveId, query)
      .then((response) => {
        if (cancelled) return;
        setData(response);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Unable to load applicants."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [driveId, filters, pager.cursor, version]);

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    pager.reset();
    setFilters({ ...draft });
  }

  function resetFilters() {
    setLoading(true);
    setDraft(EMPTY_FILTERS);
    pager.reset();
    setFilters(EMPTY_FILTERS);
  }

  return (
    <section className="card">
      <div className="card-pad" style={{ paddingBottom: 14 }}>
        <div className="section-heading">
          <div>
            <h2>Applicants</h2>
            <p>Search, filter and open a candidate profile to take action.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setVersion((value) => value + 1)}>
            <Icon name="refresh" size={15} /> Refresh
          </button>
        </div>

        <form className="inline-form filters-card" onSubmit={applyFilters} role="search" aria-label="Filter applicants">
          <div className="search-field">
            <Icon name="search" size={16} />
            <input
              className="input"
              aria-label="Search applicants"
              placeholder="Name, email, company…"
              value={draft.q}
              onChange={(event) => setDraft((current) => ({ ...current, q: event.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="applicant-status">
              Status
            </label>
            <select
              id="applicant-status"
              className="select"
              value={draft.status}
              onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as Filters["status"] }))}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="applicant-cgpa">
              Min CGPA
            </label>
            <input
              id="applicant-cgpa"
              className="input"
              inputMode="decimal"
              placeholder="e.g. 8"
              value={draft.minCgpa}
              onChange={(event) => setDraft((current) => ({ ...current, minCgpa: event.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            Apply
          </button>
          <button type="button" className="btn btn-ghost" onClick={resetFilters}>
            Clear
          </button>
        </form>
      </div>

      {error ? (
        <div className="card-pad" style={{ paddingTop: 0 }}>
          <Alert tone="error" title="Could not load applicants">
            {error}
          </Alert>
        </div>
      ) : null}

      {loading && !data ? <LoadingBlock label="Loading applicants…" /> : null}

      {data && data.items.length === 0 && !loading ? (
        <EmptyState
          icon="users"
          title="No applicants match these filters"
          description="Try clearing the search or status filter. New applications will appear here automatically."
        />
      ) : null}

      {data && data.items.length > 0 ? (
        <>
          <div className="table-wrap" style={{ borderRadius: 0, borderLeft: 0, borderRight: 0, borderBottom: 0 }}>
            <table className="data-table">
              <caption className="visually-hidden">Applicants for this drive</caption>
              <thead>
                <tr>
                  <th scope="col">Candidate</th>
                  <th scope="col">Status</th>
                  <th scope="col">Department</th>
                  <th scope="col">CGPA</th>
                  <th scope="col">Applied</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((application) => (
                  <tr key={application.applicationId} style={loading ? { opacity: 0.55 } : undefined}>
                    <td>
                      <div className="table-title">
                        <Avatar name={application.studentName} size="sm" />
                        <div>
                          <strong>{application.studentName}</strong>
                          <small>{application.studentEmail}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <StatusBadge kind="application" status={application.status} />
                    </td>
                    <td>
                      {application.department ?? "—"}
                      {application.graduationYear ? <span className="cell-sub">Batch {application.graduationYear}</span> : null}
                    </td>
                    <td>{formatCgpa(application.cgpa)}</td>
                    <td>{formatDate(application.appliedAt)}</td>
                    <td>
                      <div className="table-actions">
                        <Link className="btn btn-secondary btn-xs" href={`${detailBasePath}/${application.applicationId}`}>
                          View <Icon name="chevron-right" size={13} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-pad" style={{ paddingTop: 12 }}>
            <Pagination
              page={pager.page}
              hasNext={Boolean(data.nextCursor)}
              hasPrevious={pager.hasPrevious}
              onNext={() => pager.next(data.nextCursor)}
              onPrevious={pager.previous}
              busy={loading}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}
