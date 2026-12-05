"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Alert, EmptyState, LoadingBlock, PageHeader, Pagination } from "@/components/ui";
import { listAuditEvents } from "@/lib/api";
import { formatDateTime, formatStatus } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";
import { useCursorPager } from "@/lib/use-pagination";

export default function TpoAuditPage() {
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [draft, setDraft] = useState({ entityType: "", action: "" });
  const pager = useCursorPager();
  const audit = useAsyncData(
    () => listAuditEvents({ limit: 25, cursor: pager.cursor, ...(entityType ? { entityType } : {}), ...(action ? { action } : {}) }),
    [entityType, action, pager.cursor],
  );

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Audit"
        title="Audit log"
        description="Every important mutation is recorded with actor, request id and before/after state."
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={audit.reload} disabled={audit.loading}><Icon name="refresh" size={15} /> Refresh</button>}
      />

      <section className="card card-pad">
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            pager.reset();
            setEntityType(draft.entityType.trim());
            setAction(draft.action.trim());
          }}
        >
          <div className="field">
            <label className="label" htmlFor="audit-entity">Entity type</label>
            <input id="audit-entity" className="input" placeholder="Application, Offer, Payment…" value={draft.entityType} onChange={(event) => setDraft((current) => ({ ...current, entityType: event.target.value }))} />
          </div>
          <div className="field">
            <label className="label" htmlFor="audit-action">Action</label>
            <input id="audit-action" className="input" placeholder="OFFER_ISSUED…" value={draft.action} onChange={(event) => setDraft((current) => ({ ...current, action: event.target.value }))} />
          </div>
          <button type="submit" className="btn btn-primary">Filter</button>
          <button type="button" className="btn btn-ghost" onClick={() => { setDraft({ entityType: "", action: "" }); setEntityType(""); setAction(""); pager.reset(); }}>Clear</button>
        </form>
      </section>

      {audit.error ? <Alert tone="error" title="Could not load audit events">{audit.error}</Alert> : null}
      {audit.loading && !audit.data ? <LoadingBlock label="Loading audit events…" /> : null}

      {audit.data && audit.data.items.length === 0 && !audit.loading ? (
        <EmptyState icon="history" title="No audit events match" description="Clear the filters or perform an action in the app." />
      ) : null}

      {audit.data && audit.data.items.length > 0 ? (
        <>
          <div className="card table-wrap">
            <table className="data-table">
              <caption className="visually-hidden">Audit events</caption>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Entity</th>
                  <th scope="col">Action</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Request</th>
                </tr>
              </thead>
              <tbody>
                {audit.data.items.map((event) => (
                  <tr key={event.auditId}>
                    <td>{formatDateTime(event.occurredAt)}</td>
                    <td>
                      <strong>{event.entityType}</strong>
                      <span className="cell-sub">{event.entityId}</span>
                    </td>
                    <td><span className="badge badge-neutral">{formatStatus(event.action)}</span></td>
                    <td>
                      {event.actorRole}
                      <span className="cell-sub">{event.actorUserId.slice(0, 12)}…</span>
                    </td>
                    <td><span className="nowrap">{event.requestId}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={pager.page}
            hasNext={Boolean(audit.data.nextCursor)}
            hasPrevious={pager.hasPrevious}
            onNext={() => pager.next(audit.data?.nextCursor)}
            onPrevious={pager.previous}
            busy={audit.loading}
          />
        </>
      ) : null}
    </div>
  );
}
