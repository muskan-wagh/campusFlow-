"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, Field, LoadingBlock, Modal, PageHeader, Pagination } from "@/components/ui";
import { listAllPayments, refundPayment, type PaymentStatus, type PaymentView } from "@/lib/api";
import { formatCurrencyMinor, formatDate } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { useAsyncData } from "@/lib/use-async";
import { useCursorPager } from "@/lib/use-pagination";

const STATUS_OPTIONS: PaymentStatus[] = [
  "PENDING",
  "AUTHORIZED",
  "CAPTURED",
  "FAILED",
  "REFUND_PENDING",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
];

export default function TpoPaymentsPage() {
  const [status, setStatus] = useState<PaymentStatus | "">("");
  const pager = useCursorPager();
  const payments = useAsyncData(
    () => listAllPayments({ limit: 20, cursor: pager.cursor, ...(status ? { status } : {}) }),
    [status, pager.cursor],
  );
  const [refundTarget, setRefundTarget] = useState<PaymentView | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function submitRefund() {
    if (!refundTarget) return;
    setBusy(true);
    setError(null);
    try {
      const refund = await refundPayment(refundTarget.paymentId, {
        ...(amount.trim() ? { amountMinor: Math.round(Number(amount) * 100) } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setSuccess(`Refund ${refund.status.toLowerCase()} for ${formatCurrencyMinor(refund.amountMinor)}.`);
      setRefundTarget(null);
      setAmount("");
      setReason("");
      payments.reload();
    } catch (err) {
      setError(errorMessage(err, "Unable to process the refund."));
    } finally {
      setBusy(false);
    }
  }

  const refundable = refundTarget ? refundTarget.status === "CAPTURED" || refundTarget.status === "PARTIALLY_REFUNDED" : false;

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Payments"
        title="Workshop payments"
        description="Every Razorpay test-mode payment with its server-verified state. Refunds are issued through the backend provider."
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={payments.reload} disabled={payments.loading}><Icon name="refresh" size={15} /> Refresh</button>}
      />

      {error ? <Alert tone="error" title="Payment action failed">{error}</Alert> : null}
      {success ? <Alert tone="success" title="Updated">{success}</Alert> : null}
      {payments.error ? <Alert tone="error" title="Could not load payments">{payments.error}</Alert> : null}

      <section className="card card-pad">
        <div className="inline-form">
          <div className="field">
            <label className="label" htmlFor="payment-status-filter">Status</label>
            <select
              id="payment-status-filter"
              className="select"
              value={status}
              onChange={(event) => {
                pager.reset();
                setStatus(event.target.value as PaymentStatus | "");
              }}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>{option.replaceAll("_", " ")}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {payments.loading && !payments.data ? <LoadingBlock label="Loading payments…" /> : null}

      {payments.data && payments.data.items.length === 0 && !payments.loading ? (
        <EmptyState icon="card" title="No payments match" description="Payments appear here after students check out." />
      ) : null}

      {payments.data && payments.data.items.length > 0 ? (
        <>
          <div className="card table-wrap">
            <table className="data-table">
              <caption className="visually-hidden">Workshop payments</caption>
              <thead>
                <tr>
                  <th scope="col">Payment</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                  <th scope="col">Failure reason</th>
                  <th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {payments.data.items.map((payment) => (
                  <tr key={payment.paymentId}>
                    <td>
                      <strong>{payment.paymentId.slice(0, 12)}…</strong>
                      <span className="cell-sub">{payment.razorpayPaymentId ?? payment.razorpayOrderId ?? "No provider id"}</span>
                    </td>
                    <td>{formatCurrencyMinor(payment.amountMinor)}</td>
                    <td><StatusBadge kind="payment" status={payment.status} /></td>
                    <td>{formatDate(payment.createdAt)}</td>
                    <td>{payment.failureReason ?? "—"}</td>
                    <td>
                      <div className="table-actions">
                        {payment.status === "CAPTURED" || payment.status === "PARTIALLY_REFUNDED" ? (
                          <button type="button" className="btn btn-secondary btn-xs" onClick={() => { setRefundTarget(payment); setAmount(""); setReason(""); }}>
                            Refund
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={pager.page}
            hasNext={Boolean(payments.data.nextCursor)}
            hasPrevious={pager.hasPrevious}
            onNext={() => pager.next(payments.data?.nextCursor)}
            onPrevious={pager.previous}
            busy={payments.loading}
          />
        </>
      ) : null}

      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Issue refund"
        description={refundTarget ? `Payment ${refundTarget.paymentId.slice(0, 12)}… · ${formatCurrencyMinor(refundTarget.amountMinor)}` : undefined}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setRefundTarget(null)}>Cancel</button>
            <button type="button" className="btn btn-danger" onClick={() => void submitRefund()} disabled={busy || !refundable}>
              {busy ? "Processing…" : "Issue refund"}
            </button>
          </>
        }
      >
        {refundTarget ? (
          <div className="stack" style={{ gap: 12 }}>
            {!refundable ? <Alert tone="warning">Only captured payments can be refunded.</Alert> : null}
            <Field label="Amount (₹)" htmlFor="refund-amount" hint="Leave empty to refund the remaining balance.">
              <input id="refund-amount" className="input" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={String(refundTarget.amountMinor / 100)} />
            </Field>
            <Field label="Reason" htmlFor="refund-reason">
              <input id="refund-reason" className="input" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Requested by student…" />
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
