import { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export interface PresignPutInput {
  bucket: string;
  key: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds: number;
}

export interface PresignGetInput {
  bucket: string;
  key: string;
  expiresInSeconds: number;
  responseContentDisposition?: string;
  responseContentType?: string;
}

export interface HeadObjectResult {
  exists: boolean;
  contentLength?: number;
  contentType?: string;
}

export interface S3PresignService {
  presignPut(input: PresignPutInput): Promise<string>;
  presignGet(input: PresignGetInput): Promise<string>;
  headObject(bucket: string, key: string): Promise<HeadObjectResult>;
}

export class AwsS3PresignService implements S3PresignService {
  private readonly client: S3Client;
  constructor(region: string) {
    this.client = new S3Client({ region });
  }

  async presignPut(input: PresignPutInput): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: input.bucket,
      Key: input.key,
      ContentType: input.contentType,
      ContentLength: input.contentLength,
    });
    return getSignedUrl(this.client, command, { expiresIn: input.expiresInSeconds });
  }

  async presignGet(input: PresignGetInput): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: input.bucket,
      Key: input.key,
      ResponseContentDisposition: input.responseContentDisposition,
      ResponseContentType: input.responseContentType,
    });
    return getSignedUrl(this.client, command, { expiresIn: input.expiresInSeconds });
  }

  async headObject(bucket: string, key: string): Promise<HeadObjectResult> {
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return {
        exists: true,
        contentLength: typeof res.ContentLength === "number" ? res.ContentLength : undefined,
        contentType: res.ContentType,
      };
    } catch (err: unknown) {
      const name = typeof err === "object" && err !== null && "name" in err ? String((err as { name?: string }).name) : "";
      const status = typeof err === "object" && err !== null && "$metadata" in err
        ? Number((err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode)
        : undefined;
      if (name === "NotFound" || name === "NoSuchKey" || status === 404) {
        return { exists: false };
      }
      throw err;
    }
  }
}

export class FakeS3PresignService implements S3PresignService {
  public puts: PresignPutInput[] = [];
  public gets: PresignGetInput[] = [];
  public heads: Array<{ bucket: string; key: string }> = [];
  public headResult: HeadObjectResult = { exists: true, contentLength: 123, contentType: "application/pdf" };

  async presignPut(input: PresignPutInput): Promise<string> {
    this.puts.push(input);
    return `https://s3.example.test/upload/${encodeURIComponent(input.key)}?sig=fake`;
  }
  async presignGet(input: PresignGetInput): Promise<string> {
    this.gets.push(input);
    return `https://s3.example.test/download/${encodeURIComponent(input.key)}?sig=fake`;
  }
  async headObject(bucket: string, key: string): Promise<HeadObjectResult> {
    this.heads.push({ bucket, key });
    return this.headResult;
  }
}
