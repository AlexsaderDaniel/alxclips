// Revolta grunge: tira cor, aumenta o contraste, soma granulado, risca o quadro com linhas verticais claras que aparecem e somem e escurece os cantos.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let gT = floor(host.time * 12.0);
  let gL = dot(src.rgb, vec3<f32>(0.299, 0.587, 0.114));
  var gC = mix(src.rgb, vec3<f32>(gL), params.desat);
  gC = (gC - vec3<f32>(0.5)) * (1.0 + params.contrast) + vec3<f32>(0.5);
  let gGrain = orHash21(floor(uv * host.resolution / 1.5) + vec2<f32>(gT * 9.0, 3.0)) - 0.5;
  gC = gC + vec3<f32>(gGrain * params.grain * 0.3);
  let gX = floor(uv.x * host.resolution.x / 2.0);
  let gScratch = step(0.992, orHash21(vec2<f32>(gX, gT))) * step(0.4, orHash21(vec2<f32>(gX + 1.0, gT + 5.0)));
  gC = gC + vec3<f32>(gScratch * 0.35 * params.scratches);
  let gVig = 1.0 - params.vignette * pow(clamp(length((uv - vec2<f32>(0.5)) * 1.4), 0.0, 1.0), 2.2);
  gC = gC * gVig * vec3<f32>(1.05, 1.0, 0.92);
  return vec4<f32>(clamp(gC, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
