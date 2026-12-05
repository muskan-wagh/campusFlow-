"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, LoadingBlock, PageHeader, SectionHeading } from "@/components/ui";
import {
  createPaymentOrder,
  listMyPayments,
  reportPaymentFailure,
  verifyPayment,
  WORKSHOP_FEE_AMOUNT_MINOR,
  type PaymentOrderResponse,
  type PaymentView,
} from "@/lib/api";
import { formatCurrencyMinor, formatDate } from "@/lib/format";
import { loadRazorpayCheckout, openRazorpayCheckout, type RazorpayPaymentResult } from "@/lib/razorpay";
import { errorMessage, isPaymentsNotConfigured } from "@/lib/ui-errors";
import { useAsyncData } from "@/lib/use-async";

type Phase = "idle" | "creating" | "pending" | "verifying" | "success" | "failed";

export default function StudentPaymentsPage() {
  const payments = useAsyncData(() => listMyPayments({ limit: 20 }), []);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lastPayment, setLastPayment] = useState<PaymentView | null>(null);
  const [order, setOrder] = useState<PaymentOrderResponse | null>(null);

  async function verify(orderResponse: PaymentOrderResponse, result: RazorpayPaymentResult) {
    setPhase("verifying");
    setError(null);
    try {
      // Success is only trusted after the backend verifies the Razorpay signature.
      const verified = await verifyPayment({
        paymentId: orderResponse.paymentId,
        razorpayOrderId: result.razorpay_order_id,
        razorpayPaymentId: result.razorpay_payment_id,
        razorpaySignature: result.razorpay_signature,
      });
      setLastPayment(verified);
      setPhase(verified.status === "CAPTURED" ? "success" : "failed");
      if (verified.status !== "CAPTURED") {
        setError(verified.failureReason ?? `Payment ended in status ${verified.status}.`);
      }
      payments.reload();
    } catch (err) {
      setPhase("failed");
      setError(errorMessage(err, "We could not verify this payment. No access is granted until verification succeeds."));
      payments.reload();
    }
  }

  async function reportFailure(paymentId: string, reason: string) {
    try {
      await reportPaymentFailure(paymentId, reason);
      payments.reload();
    } catch {
      // The payment stays pending; the webhook/verification flow remains the source of truth.
    }
  }

  async function startPayment() {
    setPhase("creating");
    setError(null);
    setLastPayment(null);
    try {
      const orderResponse = await createPaymentOrder();
      setOrder(orderResponse);
      await loadRazorpayCheckout();
      setPhase("pending");
      const checkout = openRazorpayCheckout({
        key: orderResponse.keyId,
        amount: orderResponse.amountMinor,
        currency: orderResponse.currency,
        order_id: orderResponse.razorpayOrderId,
        name: "CampusFlow",
        description: "Placement workshop fee",
        theme: { color: "#4f46e5" },
        handler: (result) => {
          void verify(orderResponse, result);
        },
        modal: {
          ondismiss: () => {
            void reportFailure(orderResponse.paymentId, "Checkout was dismissed before paying");
            setPhase("idle");
          },
        },
      });
      checkout.on("payment.failed", () => {
        void reportFailure(orderResponse.paymentId, "Razorpay reported a failed payment");
        setPhase("failed");
        setError("The payment failed. You can retry safely — no workshop access is charged twice.");
      });
    } catch (err) {
      setPhase("idle");
      setError(
        isPaymentsNotConfigured(err)
          ? "Payments are not configured on this environment. Razorpay test keys are required to try the workshop checkout."
          : errorMessage(err, "Unable to start the payment."),
      );
    }
  }

  const busy = phase === "creating" || phase === "verifying";

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Workshop & payments"
        title="Workshop registration"
        description="Pay the placement workshop fee securely through Razorpay. This environment uses Razorpay test mode only."
        actions={
          <button type="button" className="btn btn-secondary btn-sm" onClick={payments.reload} disabled={payments.loading}>
            <Icon name="refresh" size={15} /> Refresh
          </button>
        }
      />

      {error ? (
        <Alert tone="error" title="Payment problem">
          {error}
        </Alert>
      ) : null}

      {phase === "success" && lastPayment ? (
        <Alert tone="success" title="Payment verified">
          Your payment of {formatCurrencyMinor(lastPayment.amountMinor)} was verified by the backend. A receipt is listed
          below.
        </Alert>
      ) : null}

      {phase === "pending" ? (
        <Alert tone="info" title="Checkout open">
          Complete the payment in the Razorpay window. This page updates only after the backend verifies the signature.
        </Alert>
      ) : null}

      {phase === "verifying" ? (
        <Alert tone="info" title="Verifying payment">
          Confirming the payment signature with the backend… Do not close this page.
        </Alert>
      ) : null}

      <div className="detail-grid">
        <section className="card card-accent card-pad">
          <SectionHeading title="Placement workshop" description="One-time fee for the placement preparation workshop." />
          <p className="stat-value" style={{ marginTop: 6 }}>{formatCurrencyMinor(WORKSHOP_FEE_AMOUNT_MINOR)}</p>
          <ul className="detail-list" style={{ marginTop: 12 }}>
            <li>Mock interviews and resume reviews</li>
            <li>Aptitude and coding practice sets</li>
            <li>Access stays available even if this payment fails</li>
          </ul>
          <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={() => void startPayment()} disabled={busy}>
            <Icon name="card" size={16} /> {busy ? "Please wait…" : phase === "failed" ? "Retry payment" : "Pay with Razorpay"}
          </button>
          <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
            Test mode only. Use Razorpay test cards; no real money moves and no merchant KYC is involved.
          </p>
          {order ? (
            <p className="muted" style={{ fontSize: 11, marginTop: 4 }}>
              Order {order.razorpayOrderId} · payment {order.paymentId}
            </p>
          ) : null}
        </section>

        <section className="card card-pad">
          <SectionHeading title="Payment history" description="Server-recorded states, including refunds." />
          {payments.error ? (
            <Alert tone="error" title="Could not load payments">
              {payments.error}
            </Alert>
          ) : null}
          {payments.loading && !payments.data ? <LoadingBlock label="Loading payment history…" /> : null}
          {payments.data && payments.data.items.length === 0 ? (
            <EmptyState icon="card" title="No payments yet" description="Your workshop payments and refunds will appear here." />
          ) : (
            <ul className="stack" style={{ gap: 10, listStyle: "none", padding: 0, margin: 0 }}>
              {payments.data?.items.map((payment) => (
                <li key={payment.paymentId} className="list-row">
                  <span className="list-row-main">
                    <strong>{formatCurrencyMinor(payment.amountMinor)}</strong>
                    <small>
                      {formatDate(payment.createdAt)} · {payment.purpose.replaceAll("_", " ").toLowerCase()}
                      {payment.failureReason ? ` · ${payment.failureReason}` : ""}
                    </small>
                  </span>
                  <StatusBadge kind="payment" status={payment.status} />
                </li>
              ))}
            </ul>
          )}
          {payments.data?.items.some((payment) => ["REFUNDED", "PARTIALLY_REFUNDED", "REFUND_PENDING"].includes(payment.status)) ? (
            <p className="muted" style={{ fontSize: 11.5, marginTop: 12 }}>
              Refund updates are applied by the placement office through the backend and are visible here once processed.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
