const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const CURRENCY_FORMAT = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return DATE_FORMAT.format(date);
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return DATE_TIME_FORMAT.format(date);
}

export function formatCurrencyMinor(amountMinor?: number | null): string {
  if (amountMinor === undefined || amountMinor === null) return "—";
  return CURRENCY_FORMAT.format(amountMinor / 100);
}

export function formatStatus(value?: string | null): string {
  if (!value) return "—";
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function initials(name?: string | null, fallback = "?"): string {
  const source = (name ?? "").trim();
  if (!source) return fallback;
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatCgpa(value?: number | null): string {
  if (value === undefined || value === null) return "—";
  return Number(value).toFixed(2).replace(/\.00$/, "");
}

export function toDateTimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

export function fromDateTimeLocalValue(value: string): string {
  return new Date(value).toISOString();
}

export function isPast(value?: string | null): boolean {
  if (!value) return false;
  return new Date(value).getTime() < Date.now();
}

export function daysUntil(value?: string | null): number | null {
  if (!value) return null;
  const diff = new Date(value).getTime() - Date.now();
  if (Number.isNaN(diff)) return null;
  return Math.ceil(diff / 86_400_000);
}

export function relativeTime(value?: string | null): string {
  if (!value) return "";
  const diff = new Date(value).getTime() - Date.now();
  if (Number.isNaN(diff)) return "";
  const abs = Math.abs(diff);
  const minutes = Math.round(abs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return diff < 0 ? `${minutes}m ago` : `in ${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return diff < 0 ? `${hours}h ago` : `in ${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 30) return diff < 0 ? `${days}d ago` : `in ${days}d`;
  return formatDate(value);
}

export function eligibilitySummary(criteria?: {
  minCgpa?: number;
  allowedDepartments?: string[];
  allowedGraduationYears?: number[];
  requiredSkills?: string[];
  requireResume?: boolean;
}): string {
  if (!criteria) return "Open to all eligible students";
  const parts: string[] = [];
  if (criteria.minCgpa !== undefined) parts.push(`CGPA ${criteria.minCgpa}+`);
  if (criteria.allowedDepartments?.length) parts.push(criteria.allowedDepartments.join(", "));
  if (criteria.allowedGraduationYears?.length) {
    parts.push(`Batch ${criteria.allowedGraduationYears.join(", ")}`);
  }
  if (criteria.requiredSkills?.length) parts.push(`Skills: ${criteria.requiredSkills.join(", ")}`);
  if (criteria.requireResume) parts.push("Resume required");
  return parts.length ? parts.join(" · ") : "Open to all eligible students";
}

export function truncate(value: string, length = 120): string {
  if (value.length <= length) return value;
  return `${value.slice(0, length - 1).trimEnd()}…`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
