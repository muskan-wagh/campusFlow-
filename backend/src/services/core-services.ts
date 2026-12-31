import { CognitoJwtVerifier, type JwtVerifier } from "../auth/jwt";
import { CognitoUserInfoResolver, type UserEmailResolver } from "../auth/cognito-user-info";
import { createDynamoDbDocumentClient } from "../db/dynamodb";
import { DynamoDbEntityStore, type EntityStore } from "../db/entity-store";
import { DynamoDbFileRepository, type FileRepository } from "../repositories/file-repository";
import { DynamoDbStudentProfileRepository, type StudentProfileRepository } from "../repositories/student-profile-repository";
import { DynamoDbUserRepository, type UserRepository } from "../repositories/user-repository";
import { AppConfig, loadConfig } from "../lib/config";
import { AwsS3PresignService, type S3PresignService } from "./s3-presign";
import { AuditService } from "./audit";
import {
  ApiGatewayRealtimePublisher,
  createEmailService,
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

/**
 * Production-only composition root: DynamoDB repositories, DynamoDB entity
 * store, private S3 presigning and Cognito JWT verification. There is no
 * in-memory fallback; tests compose their own services in test-support.
 */
export function createCoreServices(env: NodeJS.ProcessEnv = process.env): CoreServices {
  const config = loadConfig(env);
  const doc = createDynamoDbDocumentClient(config.region);

  const users: UserRepository = new DynamoDbUserRepository(doc, config.tableName);
  const profiles: StudentProfileRepository = new DynamoDbStudentProfileRepository(doc, config.tableName);
  const files: FileRepository = new DynamoDbFileRepository(doc, config.tableName);
  const store: EntityStore = new DynamoDbEntityStore(doc, config.tableName);
  const s3: S3PresignService = new AwsS3PresignService(config.documentsBucketRegion);

  const realtime: RealtimePublisher = config.websocketEndpoint
    ? new ApiGatewayRealtimePublisher(doc, config.tableName, config.websocketEndpoint)
    : new NoopRealtimePublisher();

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
