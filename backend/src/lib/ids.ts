import { createHash, randomUUID } from "node:crypto";

export function newId(): string {
  return randomUUID();
}

export function stableId(...parts: string[]): string {
  return createHash("sha256").update(parts.join("|").toLowerCase()).digest("hex").slice(0, 32);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeSkills(skills: string[] | undefined): string[] {
  if (!skills) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of skills) {
    const s = raw.trim();
    const key = s.toLowerCase();
    if (!s || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}
