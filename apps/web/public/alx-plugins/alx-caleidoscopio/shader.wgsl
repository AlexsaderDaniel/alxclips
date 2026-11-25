// Caleidoscópio: o ângulo em volta do centro é dobrado em fatias espelhadas e a imagem é lida a partir daí.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let kAspect = host.resolution.x / host.resolution.y;
  let kC = (uv - vec2<f32>(0.5)) * vec2<f32>(kAspect, 1.0);
  let kR = length(kC);
  let kSeg = 6.2831853 / max(f32(params.segments), 2.0);
  let kA0 = atan2(kC.y, kC.x) + host.time * params.spin;
  let kA1 = ((kA0 % kSeg) + kSeg) % kSeg;
  let kA = abs(kA1 - kSeg * 0.5);
  let kP = vec2<f32>(cos(kA), sin(kA)) * kR * params.zoom;
  let kUv = vec2<f32>(kP.x / kAspect, kP.y) + vec2<f32>(0.5);
  return vec4<f32>(mix(src.rgb, orSample(kUv).rgb, params.blend), src.a);
}
