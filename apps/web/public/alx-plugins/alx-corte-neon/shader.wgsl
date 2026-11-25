// Corte neon: borda (filtro de Sobel sobre a luminância) desenhada com a cor do neon, com um brilho mais largo por cima da imagem escurecida.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let nW = vec3<f32>(0.2126, 0.7152, 0.0722);
  let nStep = vec2<f32>(params.width) / host.resolution;
  let nTl = dot(orSample(uv + nStep * vec2<f32>(-1.0, -1.0)).rgb, nW);
  let nT = dot(orSample(uv + nStep * vec2<f32>(0.0, -1.0)).rgb, nW);
  let nTr = dot(orSample(uv + nStep * vec2<f32>(1.0, -1.0)).rgb, nW);
  let nL = dot(orSample(uv + nStep * vec2<f32>(-1.0, 0.0)).rgb, nW);
  let nR = dot(orSample(uv + nStep * vec2<f32>(1.0, 0.0)).rgb, nW);
  let nBl = dot(orSample(uv + nStep * vec2<f32>(-1.0, 1.0)).rgb, nW);
  let nB = dot(orSample(uv + nStep * vec2<f32>(0.0, 1.0)).rgb, nW);
  let nBr = dot(orSample(uv + nStep * vec2<f32>(1.0, 1.0)).rgb, nW);
  let nGx = -nTl - 2.0 * nL - nBl + nTr + 2.0 * nR + nBr;
  let nGy = -nTl - 2.0 * nT - nTr + nBl + 2.0 * nB + nBr;
  let nEdge = clamp(length(vec2<f32>(nGx, nGy)) * params.gain, 0.0, 1.0);

  // brilho largo: a mesma borda lida mais longe, mais fraca
  let nWide = nStep * 3.0;
  let wTl = dot(orSample(uv + nWide * vec2<f32>(-1.0, -1.0)).rgb, nW);
  let wTr = dot(orSample(uv + nWide * vec2<f32>(1.0, -1.0)).rgb, nW);
  let wBl = dot(orSample(uv + nWide * vec2<f32>(-1.0, 1.0)).rgb, nW);
  let wBr = dot(orSample(uv + nWide * vec2<f32>(1.0, 1.0)).rgb, nW);
  let nGlow = clamp(abs(wTr - wTl + wBr - wBl) * params.gain * 0.5 + abs(wBl - wTl + wBr - wTr) * params.gain * 0.5, 0.0, 1.0);

  let nBase = src.rgb * (1.0 - params.darken);
  let nLight = params.tint.rgb * (nEdge * 1.6 + nGlow * 0.6) * params.amount;
  let nOut = nBase + nLight + vec3<f32>(nEdge * nEdge * 0.4 * params.amount);
  return vec4<f32>(clamp(nOut, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
