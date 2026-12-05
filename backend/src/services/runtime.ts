import { InMemoryEntityStore } from "../db/entity-store";
import { InMemoryFileRepository, InMemoryResumeAccessRepository } from "../repositories/file-repository";
import { InMemoryStudentProfileRepository } from "../repositories/student-profile-repository";
import { InMemoryUserRepository } from "../repositories/user-repository";
import { LocalS3PresignService } from "./local-s3";

/**
 * Shared in-process state for local development and tests. This keeps /v1/me,
 * profile, resume and core APIs consistent when no DynamoDB is configured.
 */
export const localRuntime = {
  users: new InMemoryUserRepository(),
  profiles: new InMemoryStudentProfileRepository(),
  files: new InMemoryFileRepository(),
  access: new InMemoryResumeAccessRepository(),
  store: new InMemoryEntityStore(),
  localS3: new LocalS3PresignService(),
};

export function isDynamoMode(env: NodeJS.ProcessEnv = process.env): boolean {
  const authStore = (env.AUTH_STORE ?? "").toLowerCase();
  return authStore === "dynamodb" || (!authStore && Boolean(env.AWS_EXECUTION_ENV));
}
