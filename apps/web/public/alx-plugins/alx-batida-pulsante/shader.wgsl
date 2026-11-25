// Batida pulsante: no começo de cada batida o quadro aproxima, clareia e separa as cores, e volta ao normal até a batida seguinte.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let bPhase = fract(host.time * params.bpm / 60.0);
  let bHit = pow(1.0 - bPhase, 4.0);
  let bUv = (uv - vec2<f32>(0.5)) * (1.0 - params.amount * bHit) + vec2<f32>(0.5);
  let bSplit = vec2<f32>(params.splitPx * bHit / host.resolution.x, 0.0);
  let bRgb = vec3<f32>(orSample(bUv + bSplit).r, orSample(bUv).g, orSample(bUv - bSplit).b);
  let bOut = bRgb * (1.0 + params.glow * bHit);
  return vec4<f32>(clamp(bOut, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
