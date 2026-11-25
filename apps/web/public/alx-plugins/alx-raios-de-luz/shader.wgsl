// Raios de luz: borrão radial em direção ao centro, só com o que passa do limite de brilho, somado à imagem com a cor dos raios.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let rDir = params.center - uv;
  var rAcc = vec3<f32>(0.0);
  var rSum = 0.0;
  for (var rI: i32 = 0; rI < 20; rI = rI + 1) {
    let rF = f32(rI) / 20.0;
    let rS = orSample(uv + rDir * rF * params.reach).rgb;
    let rL = dot(rS, vec3<f32>(0.2126, 0.7152, 0.0722));
    let rB = max(rL - params.threshold, 0.0) / max(1.0 - params.threshold, 0.05);
    let rW = 1.0 - rF;
    rAcc = rAcc + rS * rB * rW;
    rSum = rSum + rW;
  }
  let rRays = rAcc / rSum;
  let rOut = src.rgb + rRays * params.tint.rgb * params.amount * 4.0;
  return vec4<f32>(clamp(rOut, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
