import type { HealthResponse } from "@campusflow/contracts";

export interface HealthContext {
  stage?: string;
  requestId?: string;
}

/**
 * Health response builder. Used by the Lambda handler and local dev server.
 */
export function getHealth(context: HealthContext = {}): HealthResponse {
  return {
    status: "ok",
    service: "campusflow-api",
    stage: context.stage ?? process.env.STAGE ?? "local",
    timestamp: new Date().toISOString(),
    ...(context.requestId ? { requestId: context.requestId } : {}),
  };
}
