export interface AppConfig {
  stage: string;
  serviceName: string;
  tableName: string;
  region: string;
  corsAllowedOrigins: string[];
  cognitoUserPoolId?: string;
  cognitoClientIds: string[];
  cognitoIssuer?: string;
}

function splitCsv(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const region = env.AWS_REGION ?? env.AWS_DEFAULT_REGION ?? "ap-south-1";
  const cognitoUserPoolId = env.COGNITO_USER_POOL_ID || undefined;
  const cognitoIssuer =
    env.COGNITO_JWT_ISSUER ||
    (cognitoUserPoolId ? `https://cognito-idp.${region}.amazonaws.com/${cognitoUserPoolId}` : undefined);

  return {
    stage: env.STAGE ?? env.NODE_ENV ?? "local",
    serviceName: env.SERVICE_NAME ?? "campusflow-api",
    tableName: env.TABLE_NAME ?? "CampusFlow-dev",
    region,
    corsAllowedOrigins: splitCsv(env.CORS_ALLOWED_ORIGINS),
    cognitoUserPoolId,
    cognitoClientIds: splitCsv(env.COGNITO_CLIENT_IDS ?? env.COGNITO_USER_POOL_CLIENT_ID),
    cognitoIssuer,
  };
}
