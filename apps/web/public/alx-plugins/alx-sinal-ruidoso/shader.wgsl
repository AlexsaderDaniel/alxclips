// Sinal ruidoso: faixas finas que tremem de lado, chuvisco mais forte nas faixas afetadas e brilho que oscila a cada troca.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let sTick = floor(host.time * params.rate);
  let sRow = floor(uv.y * host.resolution.y / 3.0);
  let sHit = step(1.0 - params.amount * 0.6, orHash21(vec2<f32>(sRow, sTick)));
  let sShift = (orHash21(vec2<f32>(sRow + 31.0, sTick)) - 0.5) * 0.12 * params.amount * sHit;
  let sU = vec2<f32>(fract(uv.x + sShift), uv.y);
  var sC = orSample(sU).rgb;
  let sSnow = orHash21(floor(uv * host.resolution / 2.0) + vec2<f32>(sTick * 5.0, 11.0));
  sC = mix(sC, vec3<f32>(sSnow), params.snow * (0.12 + 0.6 * sHit));
  let sFlick = 1.0 + (orHash21(vec2<f32>(sTick, 77.0)) - 0.5) * 0.25 * params.amount;
  return vec4<f32>(clamp(sC * sFlick, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
