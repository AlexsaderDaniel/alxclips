// Moldura CRT: tela abaulada (distorção de barril), borda preta suave, linhas de varredura, cores levemente separadas e brilho que treme.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let cC = uv * 2.0 - vec2<f32>(1.0);
  let cR2 = dot(cC, cC);
  let cU = (cC * (1.0 + params.curve * 0.18 * cR2)) * 0.5 + vec2<f32>(0.5);
  let cPx = vec2<f32>(1.3 / host.resolution.x, 0.0);
  var cRgb = vec3<f32>(orSample(cU + cPx).r, orSample(cU).g, orSample(cU - cPx).b);
  let cScan = 0.5 + 0.5 * sin(cU.y * host.resolution.y * 3.14159265);
  cRgb = cRgb * (1.0 - params.scanlines * 0.3 * (1.0 - cScan));
  let cVig = 1.0 - params.vignette * pow(clamp(length(cC) * 0.72, 0.0, 1.0), 2.5);
  let cFlick = 1.0 - params.flicker * 0.08 * (0.5 + 0.5 * sin(host.time * 60.0));
  let cMask = smoothstep(0.0, 0.02, cU.x) * smoothstep(0.0, 0.02, 1.0 - cU.x) * smoothstep(0.0, 0.02, cU.y) * smoothstep(0.0, 0.02, 1.0 - cU.y);
  return vec4<f32>(clamp(cRgb * cVig * cFlick * cMask, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
