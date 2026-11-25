// Falha digital: faixas horizontais deslocadas, canais RGB separados e chuvisco, em rajadas.
// Tudo é função do tempo do clipe e da posição (sem contador), então a prévia e a exportação saem iguais.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let gTick = floor(host.time * params.rate);
  let gRows = max(params.rows, 2.0);
  let gBand = floor(uv.y * gRows);
  // só uma parte das faixas falha em cada rajada
  let gHit = step(1.0 - params.amount * 0.5, orHash21(vec2<f32>(gBand, gTick)));
  // de vez em quando o quadro inteiro dá um tranco
  let gJolt = step(0.93, orHash21(vec2<f32>(gTick, 3.0)));
  let gShift = (orHash21(vec2<f32>(gBand + 17.0, gTick)) - 0.5) * 0.3 * params.amount * gHit;
  let gU = vec2<f32>(fract(uv.x + gShift + gJolt * 0.02 * params.amount), uv.y);
  let gSplit = params.splitPx / host.resolution.x * (0.25 + gHit * 1.5 + gJolt * 1.5);
  let gR = orSample(vec2<f32>(gU.x + gSplit, gU.y)).r;
  let gG = orSample(gU).g;
  let gB = orSample(vec2<f32>(gU.x - gSplit, gU.y)).b;
  let gNoise = orHash21(floor(uv * host.resolution / 3.0) + vec2<f32>(gTick * 7.0, 1.0)) - 0.5;
  let gRgb = vec3<f32>(gR, gG, gB) + vec3<f32>(gNoise * 0.18 * gHit);
  return vec4<f32>(clamp(gRgb, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
