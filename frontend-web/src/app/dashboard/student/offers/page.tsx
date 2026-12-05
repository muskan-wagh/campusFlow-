"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, LoadingBlock, PageHeader } from "@/components/ui";
import { getOfferDownloadUrl, listMyOffers, updateOfferStatus, type OfferView } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { useAsyncData } from "@/lib/use-async";

export default function StudentOffersPage() {
  const offers = useAsyncData(() => listMyOffers(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function respond(offer: OfferView, status: "ACCEPTED" | "DECLINED") {
    setBusy(`${offer.offerId}:${status}`);
    setError(null);
    setSuccess(null);
    try {
      const updated = await updateOfferStatus(offer.offerId, status);
      offers.setData(offers.data ? { ...offers.data, items: offers.data.items.map((item) => (item.offerId === updated.offerId ? updated : item)) } : offers.data);
      setSuccess(`Offer ${status.toLowerCase()}.`);
    } catch (err) {
      setError(errorMessage(err, "Unable to update this offer."));
    } finally {
      setBusy(null);
    }
  }

  async function download(offer: OfferView) {
    setError(null);
    try {
      const file = await getOfferDownloadUrl(offer.offerId);
      window.open(file.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(errorMessage(err, "No offer letter is available yet."));
    }
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Offers"
        title="My offers"
        description="Review, download and respond to offers issued by recruiters."
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={offers.reload} disabled={offers.loading}><Icon name="refresh" size={15} /> Refresh</button>}
      />

      {error ? <Alert tone="error" title="Offer action failed">{error}</Alert> : null}
      {success ? <Alert tone="success" title="Updated">{success}</Alert> : null}
      {offers.error ? <Alert tone="error" title="Could not load offers">{offers.error}</Alert> : null}

      {offers.loading && !offers.data ? <LoadingBlock label="Loading offers…" /> : null}

      {offers.data && offers.data.items.length === 0 && !offers.loading ? (
        <EmptyState icon="award" title="No offers yet" description="When a recruiter issues you an offer it will appear here." />
      ) : null}

      <div className="stack" style={{ gap: 12 }}>
        {offers.data?.items.map((offer) => (
          <article key={offer.offerId} className="offer-card">
            <div className="between">
              <div>
                <strong>{offer.title ?? offer.driveTitle ?? "Offer"}</strong>
                <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  {offer.companyName ?? "Company"} · {offer.ctc ?? "CTC not specified"} · issued {formatDate(offer.issuedAt)}
                </p>
                {offer.notes ? <p style={{ fontSize: 12.5, marginTop: 6 }}>{offer.notes}</p> : null}
              </div>
              <StatusBadge kind="offer" status={offer.status} />
            </div>
            <div className="row wrap" style={{ marginTop: 12 }}>
              {offer.offerFileId ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void download(offer)}>
                  <Icon name="download" size={14} /> Offer letter
                </button>
              ) : (
                <span className="badge badge-neutral">Letter pending</span>
              )}
              {offer.status === "ISSUED" ? (
                <>
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    onClick={() => void respond(offer, "ACCEPTED")}
                    disabled={busy !== null}
                  >
                    {busy === `${offer.offerId}:ACCEPTED` ? "Accepting…" : "Accept"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => void respond(offer, "DECLINED")}
                    disabled={busy !== null}
                  >
                    {busy === `${offer.offerId}:DECLINED` ? "Declining…" : "Decline"}
                  </button>
                </>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
