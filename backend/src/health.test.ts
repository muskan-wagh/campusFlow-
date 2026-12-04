import { describe, expect, it } from "vitest";
import { getHealth } from "./health";

describe("getHealth", () => {
  it("returns ok health response", () => {
    const result = getHealth();
    expect(result.status).toBe("ok");
    expect(result.service).toBe("campusflow-backend");
    expect(typeof result.timestamp).toBe("string");
  });
});
