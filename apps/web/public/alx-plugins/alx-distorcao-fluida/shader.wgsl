// Distorção fluida: o quadro é lido com um deslocamento que ondula no tempo, nos dois eixos, somando duas ondas de tamanhos diferentes.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let dT = host.time * params.speed;
  let dAspect = host.resolution.x / host.resolution.y;
  let dX = sin(uv.y * params.scale * 6.2831853 + dT * 2.0) * 0.5 + sin(uv.y * params.scale * 13.0 - dT * 3.1) * 0.25;
  let dY = cos(uv.x * dAspect * params.scale * 6.2831853 + dT * 1.7) * 0.5 + sin(uv.x * dAspect * params.scale * 11.0 + dT * 2.3) * 0.25;
  let dOff = vec2<f32>(dX, dY) * 0.02 * params.amount;
  return vec4<f32>(orSample(uv + dOff).rgb, src.a);
}
