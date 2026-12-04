import { getHealth } from "../health";
import { jsonResponse, withHttpLogging } from "../lib/http";
import type { ApiGatewayHttpEvent, ApiGatewayHttpResult, RequestContext } from "../lib/http";

export async function healthHandler(
  _event: ApiGatewayHttpEvent,
  context: RequestContext,
): Promise<ApiGatewayHttpResult> {
  const body = getHealth({
    stage: process.env.STAGE ?? context.stage,
    requestId: context.requestId,
  });
  return jsonResponse(200, body, context.requestId);
}

export const handler = withHttpLogging("health", healthHandler);
