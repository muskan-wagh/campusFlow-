export interface HealthResponse {
  status: "ok";
  service: string;
  stage?: string;
  timestamp: string;
  requestId?: string;
}
