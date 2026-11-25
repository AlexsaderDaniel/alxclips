// Gera assets/effect-preview-sample.jpg: a cena de exemplo das miniaturas dos efeitos (pôr do sol "synthwave": colorida, com contraste, brilho e linhas finas, que mostram bem cada efeito).`n// Uso: node scripts/make-sample-scene.mjs assets/effect-preview-sample.jpg   (precisa do ffmpeg)
import { execFileSync } from "node:child_process";

const W = 1440, H = 540;
const top = [28, 8, 78], mid = [226, 62, 140], hor = [255, 176, 86];
const yel = [255, 232, 96], mag = [255, 56, 160];
const mount = [34, 6, 66], rim = [255, 90, 190];
const f0 = [20, 0, 50], f1 = [78, 6, 110];
const cy = [0, 230, 255], mg = [255, 50, 210];

const HZ = "0.58*H";
const t = `(Y/(${HZ}))`;
const ch = (i) => {
  const sky = `(${top[i]}+(${mid[i]}-${top[i]})*min(1,${t}/0.6)+(${hor[i]}-${mid[i]})*max(0,(${t}-0.6)/0.4))`;
  const sunR = 130;
  const sunDist = `hypot(X-0.5*W,Y-0.46*H)`;
  const sunStripe = `(1-gt(Y,0.46*H)*lt(mod(Y,16),(Y-0.46*H)/${sunR}*11))`;
  const sunCol = `(${yel[i]}+(${mag[i]}-${yel[i]})*clip((Y-0.46*H+${sunR})/${2 * sunR},0,1))`;
  const glow = `${[255, 120, 200][i]}*0.55*exp(-${sunDist}/150)`;
  const withGlow = `min(255,${sky}+${glow})`;
  const withSun = `if(lt(${sunDist},${sunR})*${sunStripe},${sunCol},${withGlow})`;
  const star = `gt(abs(mod(sin(X*12.9898+Y*78.233)*43758.5453,1)),0.9985)*lt(${t},0.5)*gt(${sunDist},${sunR + 20})`;
  const withStars = `if(${star},255,${withSun})`;
  const ridge = `(${HZ}-(52+30*sin(X/70)+20*sin(X/23+1.3)+26*sin(X/150+2)+16*sin(X/410)))`;
  const mountCol = `(${mount[i]}+(Y-${ridge})*0.15)`;
  const mountRim = `if(lt(Y-${ridge},2.5),${rim[i]},${mountCol})`;
  const withMount = `if(gt(Y,${ridge})*lt(Y,${HZ}),${mountRim},${withStars})`;
  // chão com grade em perspectiva
  const d = `(Y/H-0.58+0.0001)`;
  const fade = `clip(${d}*9,0,1)`;
  const hLine = `lt(mod(0.32/${d},1),0.07+0.5*${d})`;
  const vLine = `lt(abs(mod(abs((X-0.5*W)/(Y-${HZ}))*0.6,1)-0.5),0.035)`;
  const line = `gt(${hLine}+${vLine},0)`;
  const lineCol = `(${cy[i]}+(${mg[i]}-${cy[i]})*clip(X/W,0,1))`;
  const floorBase = `(${f0[i]}+(${f1[i]}-${f0[i]})*clip(${d}*2.4,0,1))`;
  const floor = `if(gt(${line}*${fade},0.3),${lineCol}*(0.55+0.45*${fade}),${floorBase})`;
  return `if(gt(Y,${HZ}),${floor},${withMount})`;
};

const vf = `format=gbrp,geq=r='${ch(0)}':g='${ch(1)}':b='${ch(2)}',format=yuvj420p`;
const out = process.argv[2];
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=black:s=${W}x${H}:d=1`, "-vf", vf, "-frames:v", "1", "-q:v", "3", out], { stdio: "inherit" });
console.log("ok", out);
