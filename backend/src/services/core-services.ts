import { CognitoJwtVerifier, type JwtVerifier } from "../auth/jwt";
import { CognitoUserInfoResolver, type UserEmailResolver } from "../auth/cognito-user-info";
import { createDynamoDbDocumentClient } from "../db/dynamodb";
import { DynamoDbEntityStore, type EntityStore } from "../db/entity-store";
import {
  DynamoDbFileRepository,
  InMemoryFileRepository,
  type FileRepository,
} from "../repositories/file-repository";
import {
  DynamoDbStudentProfileRepository,
  InMemoryStudentProfileRepository,
  type StudentProfileRepository,
} from "../repositories/student-profile-repository";
import {
  DynamoDbUserRepository,
  InMemoryUserRepository,
  type UserRepository,
} from "../repositories/user-repository";
import { AppConfig, loadConfig } from "../lib/config";
import { AwsS3PresignService, type S3PresignService } from "./s3-presign";
import { isDynamoMode, localRuntime } from "./runtime";
import { AuditService } from "./audit";
import {
  ApiGatewayRealtimePublisher,
  createEmailService,
  InMemoryRealtimePublisher,
  NoopRealtimePublisher,
  NotificationService,
  type RealtimePublisher,
} from "./notifications";
import { PlacementService } from "./placement-service";
import { PaymentService } from "./payment-service";
import { createRazorpayProvider } from "./razorpay";

export interface CoreServices {
  config: AppConfig;
  users: UserRepository;
  profiles: StudentProfileRepository;
  files: FileRepository;
  store: EntityStore;
  s3: S3PresignService;
  audit: AuditService;
  notifications: NotificationService;
  realtime: RealtimePublisher;
  placement: PlacementService;
  payments: PaymentService;
  userInfo: UserEmailResolver;
  createVerifier: () => JwtVerifier;
}

export function createCoreServices(env: NodeJS.ProcessEnv = process.env): CoreServices {
  const config = loadConfig(env);
  const dynamo = isDynamoMode(env);
  const doc = dynamo ? createDynamoDbDocumentClient(config.region) : null;

  const users: UserRepository = dynamo && doc
    ? new DynamoDbUserRepository(doc, config.tableName)
    : localRuntime.users;
  const profiles: StudentProfileRepository = dynamo && doc
    ? new DynamoDbStudentProfileRepository(doc, config.tableName)
    : localRuntime.profiles;
  const files: FileRepository = dynamo && doc
    ? new DynamoDbFileRepository(doc, config.tableName)
    : (localRuntime.files ?? new InMemoryFileRepository());
  const store: EntityStore = dynamo && doc
    ? new DynamoDbEntityStore(doc, config.tableName)
    : localRuntime.store;
  const s3: S3PresignService = dynamo
    ? new AwsS3PresignService(config.documentsBucketRegion)
    : localRuntime.localS3;

  let realtime: RealtimePublisher;
  if (dynamo && doc && config.websocketEndpoint) {
    realtime = new ApiGatewayRealtimePublisher(doc, config.tableName, config.websocketEndpoint);
  } else if (!dynamo) {
    realtime = new InMemoryRealtimePublisher();
  } else {
    realtime = new NoopRealtimePublisher();
  }

  const notifications = new NotificationService(store, createEmailService(config), realtime, config);
  const audit = new AuditService(store);
  const placement = new PlacementService({ store, users, profiles, files, s3, audit, notifications, config });
  const payments = new PaymentService({
    store,
    users,
    audit,
    notifications,
    provider: createRazorpayProvider(config),
  });

  return {
    config,
    users,
    profiles,
    files,
    store,
    s3,
    audit,
    notifications,
    realtime,
    placement,
    payments,
    userInfo: new CognitoUserInfoResolver(config.cognitoRegion),
    createVerifier: () => new CognitoJwtVerifier(config),
  };
}

// Re-export for tests that build isolated dependencies.
export { InMemoryUserRepository, InMemoryStudentProfileRepository };
