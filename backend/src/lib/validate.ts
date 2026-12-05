import { badRequest } from "./errors";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "@campusflow/contracts";

export function asObject(input: unknown): Record<string, unknown> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw badRequest("Request body must be a JSON object");
  }
  return input as Record<string, unknown>;
}

export function requireString(value: unknown, field: string, min: number, max: number): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (s.length < min || s.length > max) {
    throw badRequest(`${field} must be ${min}-${max} characters`, { field });
  }
  return s;
}

export function optionalString(value: unknown, field: string, max: number): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") throw badRequest(`${field} must be a string`, { field });
  const s = value.trim();
  if (s.length > max) throw badRequest(`${field} must be at most ${max} characters`, { field });
  return s || undefined;
}

export function optionalNumber(value: unknown, field: string, min: number, max: number): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw badRequest(`${field} must be between ${min} and ${max}`, { field });
  }
  return n;
}

export function optionalInteger(value: unknown, field: string, min: number, max: number): number | undefined {
  const n = optionalNumber(value, field, min, max);
  if (n !== undefined && !Number.isInteger(n)) throw badRequest(`${field} must be an integer`, { field });
  return n;
}

export function optionalBoolean(value: unknown, field: string): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "boolean") throw badRequest(`${field} must be a boolean`, { field });
  return value;
}

export function optionalStringArray(value: unknown, field: string, maxItems: number, maxItemLength: number): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw badRequest(`${field} must be an array`, { field });
  if (value.length > maxItems) throw badRequest(`${field} must have at most ${maxItems} items`, { field });
  return value.map((v) => {
    if (typeof v !== "string") throw badRequest(`${field} items must be strings`, { field });
    const s = v.trim();
    if (!s || s.length > maxItemLength) throw badRequest(`${field} items must be 1-${maxItemLength} characters`, { field });
    return s;
  });
}

export function optionalEmail(value: unknown, field = "email"): string | undefined {
  const s = optionalString(value, field, 254);
  if (!s) return undefined;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw badRequest(`${field} must be a valid email address`, { field });
  return s.toLowerCase();
}

export function requireEmail(value: unknown, field = "email"): string {
  const email = optionalEmail(value, field);
  if (!email) throw badRequest(`${field} is required`, { field });
  return email;
}

export function optionalUrl(value: unknown, field: string): string | undefined {
  const s = optionalString(value, field, 500);
  if (!s) return undefined;
  try {
    const url = new URL(s);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("bad protocol");
    return url.toString();
  } catch {
    throw badRequest(`${field} must be a valid URL`, { field });
  }
}

export function optionalIsoDate(value: unknown, field: string): string | undefined {
  const s = optionalString(value, field, 40);
  if (!s) return undefined;
  const t = Date.parse(s);
  if (!Number.isFinite(t)) throw badRequest(`${field} must be a valid ISO-8601 date`, { field });
  return new Date(t).toISOString();
}

export function requireIsoDate(value: unknown, field: string): string {
  const s = optionalIsoDate(value, field);
  if (!s) throw badRequest(`${field} is required`, { field });
  return s;
}

export function parsePagination(query: Record<string, string | undefined>): { limit: number; cursor?: string } {
  const rawLimit = query.limit;
  let limit = rawLimit ? Number(rawLimit) : DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(limit) || limit < 1) limit = DEFAULT_PAGE_SIZE;
  limit = Math.min(limit, MAX_PAGE_SIZE);
  const cursor = query.cursor?.trim() || undefined;
  return { limit, cursor };
}

export function parseBooleanQuery(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return undefined;
}

export function paginate<T>(items: T[], limit: number, cursor?: string): { items: T[]; nextCursor?: string } {
  let offset = 0;
  if (cursor) {
    try {
      const parsed = Number(Buffer.from(cursor, "base64url").toString("utf8"));
      if (Number.isInteger(parsed) && parsed >= 0) offset = parsed;
    } catch {
      offset = 0;
    }
  }
  const page = items.slice(offset, offset + limit);
  const next = offset + page.length;
  return {
    items: page,
    nextCursor: next < items.length ? Buffer.from(String(next), "utf8").toString("base64url") : undefined,
  };
}
