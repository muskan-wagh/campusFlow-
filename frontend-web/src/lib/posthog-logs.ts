import posthog from "posthog-js";

type SafeLogAttributes = Record<string, string | number | boolean>;

// This dedicated browser logger is the only path this integration uses for PostHog Logs.
// Do not pass user-entered values, tokens, request payloads, or other sensitive data here.
export const posthogAppLogger = {
  info(message: string, attributes?: SafeLogAttributes) {
    posthog.logger.info(message, attributes);
  },
};
