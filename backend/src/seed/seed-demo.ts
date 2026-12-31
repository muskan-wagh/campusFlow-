import { createCoreServices } from "../services/core-services";
import { logger } from "../lib/logger";
import { seedDemoData } from "./demo-data";

/**
 * CLI entry point:
 *   pnpm --filter backend seed:demo
 *
 * Writes demo data to the configured DynamoDB table using the same service
 * APIs as the Lambda handlers (requires AWS credentials and TABLE_NAME).
 * Cognito users must exist in the User Pool for the demo accounts to sign in.
 */
async function main(): Promise<void> {
  const services = createCoreServices();
  const summary = await seedDemoData(services);
  logger.info("seed.demo.complete", { alreadySeeded: summary.alreadySeeded, applications: summary.applications });
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

main().catch((error: unknown) => {
  logger.error("seed.demo.failed", { errorMessage: error instanceof Error ? error.message : String(error) });
  process.exitCode = 1;
});
