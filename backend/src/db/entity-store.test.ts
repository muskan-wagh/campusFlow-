import { describe, expect, it } from "vitest";
import { InMemoryEntityStore, queryAll } from "./entity-store";

function companyItem(index: number, prefix = "COMPANY") {
  const createdAt = new Date(Date.UTC(2026, 0, 1) + index * 1000).toISOString();
  return {
    PK: `COMPANY#${index}`,
    SK: "PROFILE",
    GSI1PK: prefix,
    GSI1SK: `COMPANY#${createdAt}#${index}`,
    GSI2PK: "DRIVES",
    GSI2SK: `CREATED#${createdAt}#${index}`,
    entityType: "COMPANY",
    name: `Company ${index}`,
    createdAt,
  };
}

describe("InMemoryEntityStore pagination and performance", () => {
  it("paginates 1,205 records with cursors without duplication or loss", async () => {
    const store = new InMemoryEntityStore();
    const total = 1205;
    for (let i = 0; i < total; i += 1) await store.put(companyItem(i));

    const first = await store.queryGsi1("COMPANY", "COMPANY#", { limit: 100 });
    expect(first.items).toHaveLength(100);
    expect(first.nextCursor).toBeDefined();

    const seen = new Set(first.items.map((item) => item.PK as string));
    let cursor = first.nextCursor;
    let pages = 1;
    while (cursor) {
      const page = await store.queryGsi1("COMPANY", "COMPANY#", { limit: 100, cursor });
      for (const item of page.items) {
        const pk = item.PK as string;
        expect(seen.has(pk)).toBe(false);
        seen.add(pk);
      }
      cursor = page.nextCursor;
      pages += 1;
    }
    expect(seen.size).toBe(total);
    expect(pages).toBe(13);
  });

  it("returns all records via queryAll and keeps GSI ordering stable", async () => {
    const store = new InMemoryEntityStore();
    for (let i = 0; i < 1100; i += 1) await store.put(companyItem(i));

    const started = Date.now();
    const all = await queryAll((opts) => store.queryGsi1("COMPANY", "COMPANY#", opts));
    const elapsed = Date.now() - started;

    expect(all).toHaveLength(1100);
    expect(all[0].name).toBe("Company 0");
    expect(all[1099].name).toBe("Company 1099");
    expect(elapsed).toBeLessThan(5000);
  });

  it("enforces conditional put and supports get/delete", async () => {
    const store = new InMemoryEntityStore();
    const item = companyItem(1);
    await store.put(item, { ifNotExists: true });
    await expect(store.put(item, { ifNotExists: true })).rejects.toThrow(/already exists/i);
    expect(await store.get(item.PK, item.SK)).toMatchObject({ name: "Company 1" });
    await store.delete(item.PK, item.SK);
    expect(await store.get(item.PK, item.SK)).toBeNull();
  });
});
