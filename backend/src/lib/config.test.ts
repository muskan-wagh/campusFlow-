import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("defaults the AWS region to ap-southeast-2 (Sydney)", () => {
    const cfg = loadConfig({} as NodeJS.ProcessEnv);
    expect(cfg.region).toBe("ap-southeast-2");
    expect(cfg.documentsBucketRegion).toBe("ap-southeast-2");
    expect(cfg.sesRegion).toBe("ap-southeast-2");
  });

  it("keeps DynamoDB and S3 bucket regions configurable independently", () => {
    const cfg = loadConfig({
      AWS_REGION: "ap-south-1",
      DOCUMENTS_BUCKET_NAME: "campusflow-dev-documents-muskan",
      DOCUMENTS_BUCKET_REGION: "ap-southeast-2",
      COGNITO_REGION: "ap-southeast-2",
    } as NodeJS.ProcessEnv);

    expect(cfg.region).toBe("ap-south-1");
    expect(cfg.documentsBucketRegion).toBe("ap-southeast-2");
    expect(cfg.cognitoRegion).toBe("ap-southeast-2");
    expect(cfg.documentsBucketName).toBe("campusflow-dev-documents-muskan");
  });

  it("keeps the SES region independent from Cognito", () => {
    const cfg = loadConfig({
      AWS_REGION: "ap-southeast-2",
      COGNITO_REGION: "ap-southeast-2",
    } as NodeJS.ProcessEnv);
    expect(cfg.sesRegion).toBe("ap-southeast-2");
    const override = loadConfig({
      AWS_REGION: "ap-southeast-2",
      COGNITO_REGION: "ap-southeast-2",
      SES_REGION: "us-east-1",
    } as NodeJS.ProcessEnv);
    expect(override.sesRegion).toBe("us-east-1");
  });

  it("enables payments only with an explicit PAYMENTS_ENABLED=true and both API keys", () => {
    const keys = { RAZORPAY_KEY_ID: "rzp_test_unit", RAZORPAY_KEY_SECRET: "unit-key-secret" };
    expect(loadConfig({ ...keys } as NodeJS.ProcessEnv).paymentsEnabled).toBe(false);
    expect(loadConfig({ ...keys, PAYMENTS_ENABLED: "false" } as NodeJS.ProcessEnv).paymentsEnabled).toBe(false);
    expect(loadConfig({ PAYMENTS_ENABLED: "true" } as NodeJS.ProcessEnv).paymentsEnabled).toBe(false);
    expect(loadConfig({ ...keys, PAYMENTS_ENABLED: "true" } as NodeJS.ProcessEnv).paymentsEnabled).toBe(true);
  });

  it("keeps the webhook secret separate from the key secret and optional", () => {
    const cfg = loadConfig({
      RAZORPAY_KEY_ID: "rzp_test_unit",
      RAZORPAY_KEY_SECRET: "unit-key-secret",
      RAZORPAY_WEBHOOK_SECRET: "unit-webhook-secret",
    } as NodeJS.ProcessEnv);
    expect(cfg.razorpayKeySecret).toBe("unit-key-secret");
    expect(cfg.razorpayWebhookSecret).toBe("unit-webhook-secret");
    expect(loadConfig({ RAZORPAY_KEY_ID: "rzp_test_unit", RAZORPAY_KEY_SECRET: "unit-key-secret" } as NodeJS.ProcessEnv).razorpayWebhookSecret)
      .toBeUndefined();
  });

  it("uses the Sydney resources together and derives the issuer from the pool", () => {
    const cfg = loadConfig({
      AWS_REGION: "ap-southeast-2",
      COGNITO_USER_POOL_ID: "ap-southeast-2_zw9E6Z13B",
      DOCUMENTS_BUCKET_REGION: "ap-southeast-2",
    } as NodeJS.ProcessEnv);
    expect(cfg.region).toBe("ap-southeast-2");
    expect(cfg.cognitoRegion).toBe("ap-southeast-2");
    expect(cfg.documentsBucketRegion).toBe("ap-southeast-2");
    expect(cfg.cognitoIssuer).toBe("https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_zw9E6Z13B");
  });
});
