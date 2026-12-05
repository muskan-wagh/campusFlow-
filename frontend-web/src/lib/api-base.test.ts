import { describe, expect, it } from "vitest";
import { resolveApiBaseUrl } from "./api-base";

describe("resolveApiBaseUrl", () => {
  it("keeps an explicit HTTPS API URL and strips trailing slashes", () => {
    expect(resolveApiBaseUrl("https://api.campusflow.example/v1/", "production")).toEqual({
      url: "https://api.campusflow.example/v1",
    });
  });

  it("falls back to localhost in development when unset", () => {
    expect(resolveApiBaseUrl(undefined, "development")).toEqual({ url: "http://localhost:4000/v1" });
  });

  it("warns in production when the URL is missing or local", () => {
    const missing = resolveApiBaseUrl(undefined, "production");
    expect(missing.url).toBe("http://localhost:4000/v1");
    expect(missing.warning).toMatch(/not set/);

    const local = resolveApiBaseUrl("http://localhost:4000/v1", "production");
    expect(local.warning).toMatch(/localhost/);

    const http = resolveApiBaseUrl("http://api.campusflow.example/v1", "production");
    expect(http.url).toBe("http://api.campusflow.example/v1");
    expect(http.warning).toMatch(/HTTPS/);
  });

  it("rejects malformed URLs", () => {
    const result = resolveApiBaseUrl("api.campusflow.example", "development");
    expect(result.url).toBe("http://localhost:4000/v1");
    expect(result.warning).toMatch(/absolute/);
  });
});
