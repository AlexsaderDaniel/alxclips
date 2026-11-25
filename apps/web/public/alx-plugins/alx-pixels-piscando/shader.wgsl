// Pixels piscando: uma parte dos blocos vira um mosaico (cor média no centro do bloco) e pisca mais claro ou mais escuro, trocando a cada rajada.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let pCell = max(params.size, 2.0);
  let pGrid = floor(uv * host.resolution / pCell);
  let pCenter = (pGrid + vec2<f32>(0.5)) * pCell / host.resolution;
  let pTick = floor(host.time * params.rate);
  let pOn = step(1.0 - params.amount, orHash21(pGrid + vec2<f32>(pTick * 3.1, 5.0)));
  let pFlip = step(0.5, orHash21(pGrid + vec2<f32>(pTick * 7.7, 9.0)));
  let pLevel = mix(0.55, 1.0 + params.glow * 0.6, pFlip);
  let pBlock = orSample(pCenter).rgb * pLevel;
  let pOut = mix(src.rgb, pBlock, pOn);
  return vec4<f32>(clamp(pOut, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
