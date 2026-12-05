import { createHmac, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import type { HeadObjectResult, PresignGetInput, PresignPutInput, S3PresignService } from "./s3-presign";

/**
 * Development-only object storage used by the local API server.
 * Uploads are written to a local directory and served through signed local URLs.
 * Production/Lambda always uses AwsS3PresignService (real private S3 bucket).
 */
export class LocalS3PresignService implements S3PresignService {
  private readonly root: string;
  private readonly secret: string;
  private readonly baseUrl: string;

  constructor(opts?: { root?: string; secret?: string; baseUrl?: string }) {
    this.root = opts?.root ?? process.env.LOCAL_FILE_STORAGE_DIR ?? path.join(os.tmpdir(), "campusflow-local-files");
    this.secret = opts?.secret ?? process.env.LOCAL_FILE_SIGNING_SECRET ?? "campusflow-local-dev-only";
    this.baseUrl = opts?.baseUrl ?? process.env.LOCAL_API_BASE_URL ?? `http://localhost:${process.env.PORT ?? 4000}`;
  }

  private safePath(bucket: string, key: string): string {
    const normalized = key.replace(/\\/g, "/").replace(/\.\./g, "_");
    return path.join(this.root, bucket.replace(/[^a-zA-Z0-9._-]/g, "_"), normalized);
  }

  private sign(key: string, exp: number, action: "put" | "get"): string {
    return createHmac("sha256", this.secret).update(`${action}|${key}|${exp}`).digest("hex");
  }

  async presignPut(input: PresignPutInput): Promise<string> {
    const exp = Date.now() + input.expiresInSeconds * 1000;
    const token = this.sign(input.key, exp, "put");
    return `${this.baseUrl}/v1/local-files/upload?key=${encodeURIComponent(input.key)}&bucket=${encodeURIComponent(input.bucket)}&exp=${exp}&token=${token}`;
  }

  async presignGet(input: PresignGetInput): Promise<string> {
    const exp = Date.now() + input.expiresInSeconds * 1000;
    const token = this.sign(input.key, exp, "get");
    return `${this.baseUrl}/v1/local-files/download?key=${encodeURIComponent(input.key)}&bucket=${encodeURIComponent(input.bucket)}&exp=${exp}&token=${token}`;
  }

  async headObject(bucket: string, key: string): Promise<HeadObjectResult> {
    const filePath = this.safePath(bucket, key);
    try {
      const stat = await fs.stat(filePath);
      let contentType: string | undefined;
      try {
        const meta = JSON.parse(await fs.readFile(`${filePath}.meta.json`, "utf8")) as { contentType?: string };
        contentType = meta.contentType;
      } catch {
        contentType = undefined;
      }
      return { exists: true, contentLength: stat.size, contentType };
    } catch {
      return { exists: false };
    }
  }

  async writeObject(bucket: string, key: string, body: Buffer, contentType: string | undefined): Promise<void> {
    const filePath = this.safePath(bucket, key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, body);
    await fs.writeFile(`${filePath}.meta.json`, JSON.stringify({ contentType: contentType ?? "application/octet-stream" }));
  }

  async readObject(bucket: string, key: string): Promise<{ body: Buffer; contentType: string }> {
    const filePath = this.safePath(bucket, key);
    const body = await fs.readFile(filePath);
    let contentType = "application/octet-stream";
    try {
      const meta = JSON.parse(await fs.readFile(`${filePath}.meta.json`, "utf8")) as { contentType?: string };
      contentType = meta.contentType ?? contentType;
    } catch {
      // ignore missing metadata
    }
    return { body, contentType };
  }

  verify(key: string, exp: number, token: string, action: "put" | "get"): boolean {
    if (!Number.isFinite(exp) || exp < Date.now()) return false;
    const expected = Buffer.from(this.sign(key, exp, action), "utf8");
    const actual = Buffer.from(token, "utf8");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}
