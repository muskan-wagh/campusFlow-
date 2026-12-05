import { formatStatus } from "@/lib/format";

export type BadgeKind = "application" | "drive" | "offer" | "payment" | "interview" | "refund";

type Tone = "neutral" | "indigo" | "sky" | "emerald" | "amber" | "rose" | "violet";

const APPLICATION_TONES: Record<string, Tone> = {
  APPLIED: "sky",
  UNDER_REVIEW: "amber",
  SHORTLISTED: "indigo",
  REJECTED: "rose",
  INTERVIEW_SCHEDULED: "violet",
  SELECTED: "emerald",
  OFFERED: "emerald",
  DECLINED: "rose",
};

const DRIVE_TONES: Record<string, Tone> = {
  DRAFT: "neutral",
  PUBLISHED: "emerald",
  CLOSED: "amber",
  ARCHIVED: "neutral",
};

const OFFER_TONES: Record<string, Tone> = {
  ISSUED: "indigo",
  ACCEPTED: "emerald",
  DECLINED: "rose",
  WITHDRAWN: "neutral",
};

const PAYMENT_TONES: Record<string, Tone> = {
  CREATED: "neutral",
  PENDING: "amber",
  AUTHORIZED: "sky",
  CAPTURED: "emerald",
  FAILED: "rose",
  REFUND_PENDING: "amber",
  PARTIALLY_REFUNDED: "sky",
  REFUNDED: "indigo",
};

const INTERVIEW_TONES: Record<string, Tone> = {
  SCHEDULED: "indigo",
  COMPLETED: "emerald",
  CANCELLED: "neutral",
  NO_SHOW: "rose",
};

const REFUND_TONES: Record<string, Tone> = {
  REQUESTED: "amber",
  PENDING: "amber",
  PROCESSED: "emerald",
  FAILED: "rose",
};

const TONE_MAPS: Record<BadgeKind, Record<string, Tone>> = {
  application: APPLICATION_TONES,
  drive: DRIVE_TONES,
  offer: OFFER_TONES,
  payment: PAYMENT_TONES,
  interview: INTERVIEW_TONES,
  refund: REFUND_TONES,
};

export function statusTone(kind: BadgeKind, status: string): Tone {
  return TONE_MAPS[kind][status] ?? "neutral";
}

export function StatusBadge({
  kind,
  status,
  label,
  dot = true,
}: {
  kind: BadgeKind;
  status: string;
  label?: string;
  dot?: boolean;
}) {
  const tone = statusTone(kind, status);
  return (
    <span className={`badge badge-${tone}`} data-status={status} title={label ?? formatStatus(status)}>
      {dot ? <span className="badge-dot" aria-hidden="true" /> : null}
      {label ?? formatStatus(status)}
    </span>
  );
}
