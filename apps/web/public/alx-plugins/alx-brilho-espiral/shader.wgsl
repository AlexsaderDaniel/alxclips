// Brilho espiral: braços de luz que giram e vão apagando com a distância do centro.

fn effect(uv: vec2<f32>, src: vec4<f32>) -> vec4<f32> {
  let bC = (uv - params.center) * vec2<f32>(host.resolution.x / host.resolution.y, 1.0);
  let bR = length(bC);
  let bAng = atan2(bC.y, bC.x);
  let bSpiral = 0.5 + 0.5 * sin(f32(params.arms) * bAng + bR * params.twist * 6.2831853 - host.time * params.speed * 6.2831853);
  let bLight = pow(bSpiral, 4.0) * exp(-bR * params.falloff);
  let bOut = src.rgb + params.tint.rgb * bLight * params.amount * 1.2 + src.rgb * bLight * 0.3 * params.amount;
  return vec4<f32>(clamp(bOut, vec3<f32>(0.0), vec3<f32>(1.0)), src.a);
}
