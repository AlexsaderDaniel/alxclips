// Círculos de luz: em cada uma de três camadas, uma grade de células deslizando devagar; células sorteadas mostram um disco suave com aro.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let oAspect = host.resolution.x / host.resolution.y;
  var oAcc = vec3<f32>(0.0);
  for (var oI: i32 = 0; oI < 3; oI = oI + 1) {
    let oL = f32(oI);
    let oScale = params.density * (1.0 + oL * 0.7);
    let oP = uv * vec2<f32>(oAspect, 1.0) * oScale + vec2<f32>(host.time * params.speed * 0.05 * (1.0 + oL), host.time * params.speed * 0.03);
    let oCell = floor(oP);
    let oF = fract(oP) - vec2<f32>(0.5);
    let oSeed = vec2<f32>(oL * 17.0, 0.0);
    let oRnd = vec2<f32>(orHash21(oCell + oSeed + vec2<f32>(1.0, 1.0)), orHash21(oCell + oSeed + vec2<f32>(2.0, 2.0))) - vec2<f32>(0.5);
    let oD = length(oF - oRnd * 0.6);
    let oRad = 0.12 + 0.18 * orHash21(oCell + oSeed + vec2<f32>(3.0, 3.0));
    let oDisc = smoothstep(oRad, oRad * 0.7, oD);
    let oRing = smoothstep(oRad * 1.05, oRad * 0.95, oD) - smoothstep(oRad * 0.9, oRad * 0.8, oD);
    let oOn = step(0.45, orHash21(oCell + oSeed + vec2<f32>(4.0, 4.0)));
    let oVar = 0.75 + 0.25 * orHash21(oCell + oSeed + vec2<f32>(5.0, 5.0));
    oAcc = oAcc + params.tint.rgb * oVar * (oDisc * 0.35 + oRing * 0.5) * oOn;
  }
  let oOut = src.rgb + oAcc * params.amount;
  return vec4<f32>(clamp(oOut, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
