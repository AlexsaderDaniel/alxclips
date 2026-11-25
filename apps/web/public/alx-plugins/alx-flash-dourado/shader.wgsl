// Flash dourado: clarão de cor (modo "tela") que apaga com o tempo, mais forte perto do centro.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let fPhase = fract(host.time * params.rate);
  let fPulse = pow(1.0 - fPhase, params.decay) * params.amount;
  let fDist = length((uv - params.center) * vec2<f32>(host.resolution.x / host.resolution.y, 1.0));
  let fRad = mix(1.0, 1.0 - smoothstep(0.0, 0.95, fDist), params.radial);
  let fAmt = clamp(fPulse * fRad, 0.0, 1.0);
  let fRgb = vec3<f32>(1.0) - (vec3<f32>(1.0) - src.rgb) * (vec3<f32>(1.0) - params.tint.rgb * fAmt);
  let fOut = fRgb * (1.0 + fAmt * 0.25);
  return vec4<f32>(clamp(fOut, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
