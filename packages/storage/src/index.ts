export type { S3Like } from "./types";
export { MemoryS3 } from "./memory";
export { createS3, s3ConfigFromEnv, type S3Config } from "./s3";

/** Onde fica a miniatura (JPEG) de um vídeo guardado. Não tem linha própria no banco: vale enquanto o asset existir. */
export const thumbKey = (assetId: string): string => `thumbs/${assetId}.jpg`;

/** Cópia leve (720p, 30 quadros/s) do vídeo, só para a prévia do editor rodar lisa. Também sem linha no banco; exportar e baixar usam o original. */
export const proxyKey = (assetId: string): string => `proxies/${assetId}.mp4`;
