// Redemoinho: gira cada ponto em volta do centro por um ângulo que diminui com a distância e oscila no tempo.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let wAspect = host.resolution.x / host.resolution.y;
  let wC = (uv - params.center) * vec2<f32>(wAspect, 1.0);
  let wR = length(wC);
  let wAng = params.amount * 6.2831853 * (1.0 - smoothstep(0.0, params.radius, wR)) * sin(host.time * params.speed);
  let wCs = cos(wAng);
  let wSn = sin(wAng);
  let wRot = vec2<f32>(wC.x * wCs - wC.y * wSn, wC.x * wSn + wC.y * wCs);
  let wUv = vec2<f32>(wRot.x / wAspect, wRot.y) + params.center;
  return vec4<f32>(orSample(wUv).rgb, src.a);
}
