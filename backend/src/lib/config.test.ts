import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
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

  it("defaults documents bucket region to ap-southeast-2 for this project", () => {
    const cfg = loadConfig({ AWS_REGION: "ap-south-1" } as NodeJS.ProcessEnv);
    expect(cfg.documentsBucketRegion).toBe("ap-southeast-2");
  });

  it("keeps the SES region independent from Cognito", () => {
    const cfg = loadConfig({
      AWS_REGION: "ap-south-1",
      COGNITO_REGION: "ap-southeast-2",
    } as NodeJS.ProcessEnv);
    expect(cfg.sesRegion).toBe("ap-south-1");
    const override = loadConfig({
      AWS_REGION: "ap-south-1",
      COGNITO_REGION: "ap-southeast-2",
      SES_REGION: "us-east-1",
    } as NodeJS.ProcessEnv);
    expect(override.sesRegion).toBe("us-east-1");
  });

  it("keeps DynamoDB, Cognito and S3 regions separate and derives the issuer from the pool", () => {
    const cfg = loadConfig({
      AWS_REGION: "ap-south-1",
      COGNITO_USER_POOL_ID: "ap-southeast-2_zw9E6Z13B",
      DOCUMENTS_BUCKET_REGION: "ap-southeast-2",
    } as NodeJS.ProcessEnv);
    expect(cfg.region).toBe("ap-south-1");
    expect(cfg.cognitoRegion).toBe("ap-southeast-2");
    expect(cfg.documentsBucketRegion).toBe("ap-southeast-2");
    expect(cfg.cognitoIssuer).toBe("https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_zw9E6Z13B");
  });
});
