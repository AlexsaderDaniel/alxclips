import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { S3Like } from "./types";

export type S3Config = { endpoint: string; region: string; accessKey: string; secretKey: string; bucket: string };

export function s3ConfigFromEnv(env: NodeJS.ProcessEnv = process.env): S3Config {
  return {
    endpoint: env.S3_ENDPOINT || "http://localhost:9000",
    region: env.S3_REGION || "us-east-1",
    accessKey: env.S3_ACCESS_KEY || "alx",
    secretKey: env.S3_SECRET_KEY || "alxalxalx",
    bucket: env.S3_BUCKET || "alxclips",
  };
}

export function createS3(cfg: S3Config): S3Like & { ensureBucket(): Promise<void> } {
  const client = new S3Client({
    endpoint: cfg.endpoint,
    region: cfg.region,
    forcePathStyle: true,
    credentials: { accessKeyId: cfg.accessKey, secretAccessKey: cfg.secretKey },
  });
  return {
    async ensureBucket() {
      try {
        await client.send(new HeadBucketCommand({ Bucket: cfg.bucket }));
      } catch {
        await client.send(new CreateBucketCommand({ Bucket: cfg.bucket }));
      }
    },
    async put(key, body) {
      await client.send(new PutObjectCommand({ Bucket: cfg.bucket, Key: key, Body: body }));
    },
    async get(key) {
      const r = await client.send(new GetObjectCommand({ Bucket: cfg.bucket, Key: key }));
      return Buffer.from(await (r.Body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray());
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }));
    },
    signedGetUrl(key, ttlSec) {
      return getSignedUrl(client, new GetObjectCommand({ Bucket: cfg.bucket, Key: key }), { expiresIn: ttlSec });
    },
  };
}