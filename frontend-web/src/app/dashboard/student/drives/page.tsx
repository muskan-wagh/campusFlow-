"use client";

import { FormEvent, useState } from "react";
import { DriveCard } from "@/components/drive-card";
import { Icon } from "@/components/icon";
import { Alert, EmptyState, LoadingBlock, PageHeader, Pagination } from "@/components/ui";
import { listDrives, type DriveListQuery } from "@/lib/api";
import { useAsyncData } from "@/lib/use-async";
import { useCursorPager } from "@/lib/use-pagination";

type Filters = {
  q: string;
  branch: string;
  location: string;
  eligibleOnly: boolean;
};

const EMPTY_FILTERS: Filters = { q: "", branch: "", location: "", eligibleOnly: false };

export default function StudentDrivesPage() {
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const pager = useCursorPager();

  const query: DriveListQuery = {
    limit: 12,
    cursor: pager.cursor,
    ...(filters.q.trim() ? { q: filters.q.trim() } : {}),
    ...(filters.branch.trim() ? { branch: filters.branch.trim() } : {}),
    ...(filters.location.trim() ? { location: filters.location.trim() } : {}),
    ...(filters.eligibleOnly ? { eligibleOnly: true } : {}),
  };
  const drives = useAsyncData(() => listDrives(query), [filters, pager.cursor]);

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    pager.reset();
    setFilters({ ...draft });
  }

  function reset() {
    setDraft(EMPTY_FILTERS);
    pager.reset();
    setFilters(EMPTY_FILTERS);
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Placement drives"
        title="Discover drives"
        description="Browse published drives you can apply to. Eligibility is checked against your profile in real time."
      />

      <section className="card card-pad">
        <form className="inline-form filters-card" onSubmit={applyFilters} role="search" aria-label="Filter drives">
          <div className="search-field">
            <Icon name="search" size={16} />
            <input
              className="input"
              aria-label="Search drives"
              placeholder="Company, role, keyword…"
              value={draft.q}
              onChange={(event) => setDraft((current) => ({ ...current, q: event.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="drive-branch">
              Branch
            </label>
            <input
              id="drive-branch"
              className="input"
              placeholder="CSE"
              value={draft.branch}
              onChange={(event) => setDraft((current) => ({ ...current, branch: event.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="drive-location">
              Location
            </label>
            <input
              id="drive-location"
              className="input"
              placeholder="Bengaluru"
              value={draft.location}
              onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))}
            />
          </div>
          <label className="checkbox-row" htmlFor="eligible-only">
            <input
              id="eligible-only"
              type="checkbox"
              checked={draft.eligibleOnly}
              onChange={(event) => setDraft((current) => ({ ...current, eligibleOnly: event.target.checked }))}
            />
            Eligible only
          </label>
          <button type="submit" className="btn btn-primary">
            Apply filters
          </button>
          <button type="button" className="btn btn-ghost" onClick={reset}>
            Clear
          </button>
        </form>
      </section>

      {drives.error ? (
        <Alert tone="error" title="Could not load drives" action={<button type="button" className="btn btn-secondary btn-sm" onClick={drives.reload}>Retry</button>}>
          {drives.error}
        </Alert>
      ) : null}

      {drives.loading && !drives.data ? <LoadingBlock label="Finding drives for you…" /> : null}

      {drives.data && drives.data.items.length === 0 && !drives.loading ? (
        <EmptyState
          icon="briefcase"
          title="No drives match these filters"
          description="Try clearing the filters. New drives appear here as soon as they are published."
        />
      ) : null}

      {drives.data && drives.data.items.length > 0 ? (
        <>
          <div className="drive-list" style={drives.loading ? { opacity: 0.6 } : undefined}>
            {drives.data.items.map((drive) => (
              <DriveCard key={drive.driveId} drive={drive} href={`/dashboard/student/drives/${drive.driveId}`} />
            ))}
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
