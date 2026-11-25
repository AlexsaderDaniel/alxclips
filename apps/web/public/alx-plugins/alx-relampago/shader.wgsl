// Relâmpago: a cada intervalo sorteia se cai um raio; quando cai, são duas piscadas (uma forte, uma mais fraca) que clareiam e tingem a imagem.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let lT = host.time * params.rate;
  let lI = floor(lT);
  let lF = fract(lT);
  let lOn = step(1.0 - params.chance, orHash21(vec2<f32>(lI, 1.0)));
  let lA = (lF - 0.15) * 14.0;
  let lB = (lF - 0.32) * 10.0;
  let lPulse = max(exp(-lA * lA), 0.7 * exp(-lB * lB));
  let lAmt = lOn * lPulse * params.amount;
  let lOut = src.rgb * (1.0 + lAmt * 1.2) + params.tint.rgb * lAmt * 0.6;
  return vec4<f32>(clamp(lOut, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
