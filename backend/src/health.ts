import type { HealthResponse } from "@campusflow/contracts";

/**
 * Minimal health handler placeholder.
 * Real API Gateway/Lambda wiring will be added in later tasks (SAM/infra tasks).
 */
export function getHealth(): HealthResponse {
  return {
    status: "ok",
    service: "campusflow-backend",
    timestamp: new Date().toISOString(),
  };
}
