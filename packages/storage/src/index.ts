export type { S3Like } from "./types";
export { MemoryS3 } from "./memory";
export { createS3, s3ConfigFromEnv, type S3Config } from "./s3";

/** Onde fica a miniatura (JPEG) de um vídeo guardado. Não tem linha própria no banco: vale enquanto o asset existir. */
export const thumbKey = (assetId: string): string => `thumbs/${assetId}.jpg`;
