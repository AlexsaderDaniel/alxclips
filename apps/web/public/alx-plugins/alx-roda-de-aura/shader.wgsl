// Roda de aura: anel brilhante (gaussiana em volta de um raio) cuja cor gira pelo arco-íris, somado à imagem.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let aC = (uv - params.center) * vec2<f32>(host.resolution.x / host.resolution.y, 1.0);
  let aR = length(aC);
  let aAng = atan2(aC.y, aC.x);
  let aD = (aR - params.radius) / max(params.thickness, 0.01);
  let aRing = exp(-aD * aD);
  let aHue = aAng / 6.2831853 + host.time * params.speed;
  let aRainbow = vec3<f32>(0.5) + vec3<f32>(0.5) * cos(6.2831853 * (vec3<f32>(aHue) + vec3<f32>(0.0, 0.3333, 0.6667)));
  let aCol = mix(params.tint.rgb, aRainbow, params.rainbow);
  let aPulse = 0.8 + 0.2 * sin(host.time * 3.0);
  let aOut = src.rgb + aCol * aRing * params.amount * aPulse * 1.4;
  return vec4<f32>(clamp(aOut, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
