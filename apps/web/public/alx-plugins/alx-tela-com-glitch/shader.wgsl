// Tela com glitch: grade de retângulos; os sorteados deslocam de lado, trocam os canais de cor ou invertem. Uma faixa de rasgo desloca a linha toda.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let tTick = floor(host.time * params.rate);
  let tCell = floor(uv * vec2<f32>(max(params.cols, 1.0), max(params.rows, 1.0)));
  let tHit = step(1.0 - params.amount * 0.35, orHash21(tCell + vec2<f32>(tTick * 1.7, 4.0)));
  let tMode = orHash21(tCell + vec2<f32>(tTick * 2.9, 8.0));
  let tTearY = orHash21(vec2<f32>(tTick, 2.0));
  let tTear = step(abs(uv.y - tTearY), 0.012 * params.amount) * step(0.5, orHash21(vec2<f32>(tTick, 6.0)));
  let tShift = (orHash21(tCell + vec2<f32>(tTick, 13.0)) - 0.5) * 0.3 * tHit + tTear * 0.08;
  var tC = orSample(vec2<f32>(fract(uv.x + tShift), uv.y)).rgb;
  let tInv = tHit * step(0.82, tMode);
  let tSwap = tHit * (1.0 - step(0.25, tMode));
  tC = mix(tC, vec3<f32>(1.0) - tC, tInv);
  tC = mix(tC, tC.gbr, tSwap);
  return vec4<f32>(clamp(tC, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
