export interface AppConfig {
  stage: string;
  serviceName: string;
  tableName: string;
  region: string; // DynamoDB/AWS region
  cognitoRegion: string;
  documentsBucketRegion: string; // S3 bucket region (may differ from DynamoDB)
  corsAllowedOrigins: string[];
  cognitoUserPoolId?: string;
  cognitoClientIds: string[];
  cognitoIssuer?: string;
  documentsBucketName: string;
  resumePresignUploadExpiresSeconds: number;
  resumePresignDownloadExpiresSeconds: number;
  appBaseUrl: string;
  emailEnabled: boolean;
  sesFromEmail?: string;
  sesRegion: string;
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  razorpayWebhookSecret?: string;
  paymentsEnabled: boolean;
  websocketEndpoint?: string;
}

function splitCsv(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function inferRegionFromPoolId(poolId: string | undefined): string | undefined {
  if (!poolId) return undefined;
  const m = poolId.match(/^([a-z]{2}-[a-z]+-\d)_/);
  return m?.[1];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const region = env.AWS_REGION ?? env.AWS_DEFAULT_REGION ?? "ap-southeast-2";
  const cognitoUserPoolId = env.COGNITO_USER_POOL_ID || undefined;
  const cognitoRegion =
    env.COGNITO_REGION || inferRegionFromPoolId(cognitoUserPoolId) || region;
  const cognitoIssuer =
    env.COGNITO_JWT_ISSUER ||
    (cognitoUserPoolId ? `https://cognito-idp.${cognitoRegion}.amazonaws.com/${cognitoUserPoolId}` : undefined);

  const uploadExpiry = Number(env.RESUME_PRESIGN_UPLOAD_EXPIRES_SECONDS ?? "300");
  const downloadExpiry = Number(env.RESUME_PRESIGN_DOWNLOAD_EXPIRES_SECONDS ?? "300");
  const documentsBucketRegion = env.DOCUMENTS_BUCKET_REGION ?? env.S3_DOCUMENTS_REGION ?? "ap-southeast-2";
  const razorpayKeyId = env.RAZORPAY_KEY_ID || undefined;
  const razorpayKeySecret = env.RAZORPAY_KEY_SECRET || undefined;
  return {
    stage: env.STAGE ?? env.NODE_ENV ?? "local",
    serviceName: env.SERVICE_NAME ?? "campusflow-api",
    tableName: env.TABLE_NAME ?? "CampusFlow-dev",
    region,
    cognitoRegion,
    documentsBucketRegion,
    corsAllowedOrigins: splitCsv(env.CORS_ALLOWED_ORIGINS),
    cognitoUserPoolId,
    cognitoClientIds: splitCsv(env.COGNITO_CLIENT_IDS ?? env.COGNITO_USER_POOL_CLIENT_ID),
    cognitoIssuer,
    documentsBucketName: env.DOCUMENTS_BUCKET_NAME ?? "campusflow-dev-documents-local",
    resumePresignUploadExpiresSeconds: Number.isFinite(uploadExpiry) && uploadExpiry > 0 ? uploadExpiry : 300,
    resumePresignDownloadExpiresSeconds: Number.isFinite(downloadExpiry) && downloadExpiry > 0 ? downloadExpiry : 300,
    appBaseUrl: env.APP_BASE_URL ?? "http://localhost:3000",
    emailEnabled: env.EMAIL_ENABLED === "true",
    sesFromEmail: env.SES_FROM_EMAIL || undefined,
    sesRegion: env.SES_REGION || region,
    razorpayKeyId,
    razorpayKeySecret,
    razorpayWebhookSecret: env.RAZORPAY_WEBHOOK_SECRET || undefined,
    // Explicit opt-in: keys alone must never enable payments. The webhook secret
    // stays optional so local checkout/mock tests work before the webhook is set up.
    paymentsEnabled: env.PAYMENTS_ENABLED === "true" && Boolean(razorpayKeyId && razorpayKeySecret),
    websocketEndpoint: env.WEBSOCKET_ENDPOINT || undefined,
  };
}
