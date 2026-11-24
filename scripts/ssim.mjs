// Mede a semelhança (SSIM) entre dois quadros (PNG/JPG) com o filtro ssim do ffmpeg, na mesma resolução.
// Uso: node scripts/ssim.mjs <previa.png> <render.png> [limiar]   (sai com código 1 se ficar abaixo do limiar)
import { spawnSync } from "node:child_process";

const [a, b, threshold] = process.argv.slice(2);
if (!a || !b) {
  console.error("uso: ssim.mjs <previa.png> <render.png> [limiar]");
  process.exit(2);
}
const r = spawnSync("ffmpeg", ["-i", a, "-i", b, "-lavfi", "[0:v]scale=270:480,format=yuv420p[a];[1:v]scale=270:480,format=yuv420p[b];[a][b]ssim", "-f", "null", "-"], { encoding: "utf8" });
const m = /All:([0-9.]+)/.exec(r.stderr);
if (!m) {
  console.error(r.stderr.slice(-400));
  process.exit(2);
}
const value = Number(m[1]);
console.log(`SSIM ${value.toFixed(4)}`);
if (threshold !== undefined && value < Number(threshold)) {
  console.error(`abaixo do limiar ${threshold}`);
  process.exit(1);
}
