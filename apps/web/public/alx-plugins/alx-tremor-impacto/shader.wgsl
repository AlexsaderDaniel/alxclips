// Tremor de impacto: desloca e gira o quadro entre pontos aleatórios (suavizados) e borra no sentido do movimento.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let sT = host.time * params.rate;
  let sI = floor(sT);
  let sF = fract(sT);
  let sS = sF * sF * (3.0 - 2.0 * sF);
  let sA = vec2<f32>(orHash21(vec2<f32>(sI, 1.0)), orHash21(vec2<f32>(sI, 2.0))) - vec2<f32>(0.5);
  let sB = vec2<f32>(orHash21(vec2<f32>(sI + 1.0, 1.0)), orHash21(vec2<f32>(sI + 1.0, 2.0))) - vec2<f32>(0.5);
  let sOff = mix(sA, sB, sS) * 0.08 * params.amount;
  let sRot = (mix(orHash21(vec2<f32>(sI, 3.0)), orHash21(vec2<f32>(sI + 1.0, 3.0)), sS) - 0.5) * 0.08 * params.amount;
  let sAspect = host.resolution.x / host.resolution.y;
  var sP = (uv - vec2<f32>(0.5)) * (1.0 - params.zoom);
  sP.x = sP.x * sAspect;
  let sCs = cos(sRot);
  let sSn = sin(sRot);
  sP = vec2<f32>(sP.x * sCs - sP.y * sSn, sP.x * sSn + sP.y * sCs);
  sP.x = sP.x / sAspect;
  let sQ = sP + vec2<f32>(0.5) + sOff;
  let sBlur = sOff * params.blur * 2.0;
  let sC = (orSample(sQ) + orSample(sQ + sBlur) + orSample(sQ - sBlur)) / 3.0;
  return vec4<f32>(sC.rgb, src.a);
}
