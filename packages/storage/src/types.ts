export type S3Like = {
  put(key: string, body: Buffer | string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  signedGetUrl(key: string, ttlSec: number): Promise<string>;
};