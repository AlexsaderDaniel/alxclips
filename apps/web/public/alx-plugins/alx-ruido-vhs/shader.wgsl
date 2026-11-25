// Ruído VHS: tremida horizontal, faixa de tracking que sobe, cor escorrendo, linhas de varredura, chuvisco e cor um pouco gasta.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let vT = host.time;
  let vRow = floor(uv.y * host.resolution.y / 2.0);
  let vWob = (sin(uv.y * 40.0 + vT * 6.0) * 0.0012 + (orHash21(vec2<f32>(vRow, floor(vT * 24.0))) - 0.5) * 0.0025) * params.wobble;
  let vBandY = fract(vT * 0.12);
  let vInBand = smoothstep(0.07, 0.0, abs(uv.y - vBandY)) * params.tracking;
  let vBandShift = vInBand * 0.035 * sin(uv.y * 220.0 + vT * 30.0);
  let vU = vec2<f32>(uv.x + vWob + vBandShift, uv.y);
  let vPx = params.bleed / host.resolution.x;
  var vC = vec3<f32>(
    orSample(vec2<f32>(vU.x + vPx, vU.y)).r,
    orSample(vU).g,
    orSample(vec2<f32>(vU.x - vPx, vU.y)).b,
  );
  let vLine = 0.5 + 0.5 * sin(uv.y * host.resolution.y * 3.14159265);
  vC = vC * (1.0 - params.scanlines * 0.35 * (1.0 - vLine));
  let vN = orHash21(floor(uv * host.resolution / 2.0) + vec2<f32>(floor(vT * 30.0) * 13.0, 7.0)) - 0.5;
  vC = vC + vec3<f32>(vN * params.noise * 0.25 + vInBand * 0.12 * (vN + 0.5));
  let vL = dot(vC, vec3<f32>(0.299, 0.587, 0.114));
  vC = mix(vec3<f32>(vL), vC, 0.85) * vec3<f32>(1.02, 1.0, 0.96);
  return vec4<f32>(clamp(vC, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
