import { GLSL_HASH, GLSL_ORBIT_TO_SCREEN, GLSL_PALETTES, GLSL_BLEND } from './common.glsl';

// IFS（迭代函数系统）通过 chaos game 在每个片元上累积密度：
// 每个采样从随机种子出发，按概率加权随机选择仿射变换迭代，
// 经过 warmup 收敛到吸引子后，把轨道点溅射到当前片元上。
// 与 clifford 共用 VERTEX_SHADER / DISPLAY_FRAGMENT_SHADER，因此此处仅提供
// ACCUMULATION 与 SINGLE_PASS 两个片元着色器。

// 最多支持 6 个仿射变换；变换公式：x' = a*x + b*y + e, y' = c*x + d*y + f
const FORMULA_GLSL = `
vec2 ifsTransform(vec2 p, int idx) {
  float a, b, c, d, e, f;
  if (idx == 0) { a=u_t0_a; b=u_t0_b; c=u_t0_c; d=u_t0_d; e=u_t0_e; f=u_t0_f; }
  else if (idx == 1) { a=u_t1_a; b=u_t1_b; c=u_t1_c; d=u_t1_d; e=u_t1_e; f=u_t1_f; }
  else if (idx == 2) { a=u_t2_a; b=u_t2_b; c=u_t2_c; d=u_t2_d; e=u_t2_e; f=u_t2_f; }
  else if (idx == 3) { a=u_t3_a; b=u_t3_b; c=u_t3_c; d=u_t3_d; e=u_t3_e; f=u_t3_f; }
  else if (idx == 4) { a=u_t4_a; b=u_t4_b; c=u_t4_c; d=u_t4_d; e=u_t4_e; f=u_t4_f; }
  else { a=u_t5_a; b=u_t5_b; c=u_t5_c; d=u_t5_d; e=u_t5_e; f=u_t5_f; }
  return vec2(a * p.x + b * p.y + e, c * p.x + d * p.y + f);
}

float ifsTotalProb() {
  float total = 0.0;
  if (u_numTransforms > 0) total += u_t0_p;
  if (u_numTransforms > 1) total += u_t1_p;
  if (u_numTransforms > 2) total += u_t2_p;
  if (u_numTransforms > 3) total += u_t3_p;
  if (u_numTransforms > 4) total += u_t4_p;
  if (u_numTransforms > 5) total += u_t5_p;
  return total > 0.0 ? total : 1.0;
}

// 按累积概率（自动归一化）选择变换索引；保证返回值落在 [0, u_numTransforms-1]。
int selectTransform(float r) {
  float t = r * ifsTotalProb();
  float cum = 0.0;
  if (u_numTransforms > 0) { cum += u_t0_p; if (t < cum) return 0; }
  if (u_numTransforms > 1) { cum += u_t1_p; if (t < cum) return 1; }
  if (u_numTransforms > 2) { cum += u_t2_p; if (t < cum) return 2; }
  if (u_numTransforms > 3) { cum += u_t3_p; if (t < cum) return 3; }
  if (u_numTransforms > 4) { cum += u_t4_p; if (t < cum) return 4; }
  if (u_numTransforms > 5) { cum += u_t5_p; if (t < cum) return 5; }
  return u_numTransforms - 1;
}
`;

const IFS_UNIFORMS = `
uniform int u_numTransforms;
uniform float u_t0_a, u_t0_b, u_t0_c, u_t0_d, u_t0_e, u_t0_f, u_t0_p;
uniform float u_t1_a, u_t1_b, u_t1_c, u_t1_d, u_t1_e, u_t1_f, u_t1_p;
uniform float u_t2_a, u_t2_b, u_t2_c, u_t2_d, u_t2_e, u_t2_f, u_t2_p;
uniform float u_t3_a, u_t3_b, u_t3_c, u_t3_d, u_t3_e, u_t3_f, u_t3_p;
uniform float u_t4_a, u_t4_b, u_t4_c, u_t4_d, u_t4_e, u_t4_f, u_t4_p;
uniform float u_t5_a, u_t5_b, u_t5_c, u_t5_d, u_t5_e, u_t5_f, u_t5_p;
`;

export const ACCUMULATION_FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_zoom;
uniform vec2 u_offset;
uniform int u_frame;
uniform int u_iterations;
uniform float u_chaos;
uniform float u_density;
uniform int u_splatMode;
${IFS_UNIFORMS}
const int SAMPLES = 4;
const int WARMUP = 20;
const int MAX_ITERATIONS = 200;

${GLSL_HASH}
${FORMULA_GLSL}
${GLSL_ORBIT_TO_SCREEN}

void main() {
  vec2 fragPos = v_uv * u_resolution;
  float density = 0.0;
  int effectiveIterations = u_iterations > 0 ? u_iterations : 1;

  for (int s = 0; s < SAMPLES; s++) {
    // Frame-dependent seed so each frame explores different chaos-game paths.
    vec2 p = hash2(v_uv * 123.456 + float(s) * 37.719 + float(u_frame) * 0.173);
    p = p * 4.0 - 2.0;

    for (int w = 0; w < WARMUP; w++) {
      float r = hash(p * 91.7 + float(w) * 0.137 + float(u_frame) * 0.019);
      p = ifsTransform(p, selectTransform(r));
    }

    for (int i = 0; i < MAX_ITERATIONS; i++) {
      if (i >= effectiveIterations) break;
      float r = hash(p * 57.31 + float(i) * 0.789 + float(u_frame) * 0.017);
      p = ifsTransform(p, selectTransform(r));

      vec2 screenPos = orbitToScreen(p);
      float d = length(screenPos - fragPos);

      // Splat mode: Gaussian (soft) or binning (sharp).
      float sigma = 0.5 + u_chaos * 7.5;
      if (u_splatMode == 0) {
        density += exp(-(d * d) / (2.0 * sigma * sigma));
      } else {
        if (d < 0.5) {
          density += 1.0;
        }
      }
    }
  }

  density = density / float(SAMPLES * effectiveIterations);

  gl_FragColor = vec4(density * u_density, 0.0, 0.0, 1.0);
}
`;

// Fallback single-pass preview for devices without floating-point render targets.
export const SINGLE_PASS_FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_zoom;
uniform vec2 u_offset;
uniform float u_gamma;
uniform float u_exposure;
uniform vec3 u_background;
uniform vec3 u_foreground;
uniform int u_palette;
uniform int u_iterations;
uniform float u_chaos;
uniform int u_blendMode;
uniform float u_density;
uniform int u_splatMode;
${IFS_UNIFORMS}
const int SAMPLES = 4;
const int WARMUP = 20;
const int MAX_ITERATIONS = 500;

${GLSL_HASH}
${FORMULA_GLSL}
${GLSL_ORBIT_TO_SCREEN}
${GLSL_PALETTES}
${GLSL_BLEND}

void main() {
  vec2 fragPos = v_uv * u_resolution;
  float density = 0.0;
  int effectiveIterations = u_iterations > 0 ? u_iterations : 1;

  for (int s = 0; s < SAMPLES; s++) {
    vec2 p = hash2(v_uv * 123.456 + float(s) * 37.719);
    p = p * 4.0 - 2.0;

    for (int w = 0; w < WARMUP; w++) {
      float r = hash(p * 91.7 + float(w) * 0.137);
      p = ifsTransform(p, selectTransform(r));
    }

    for (int i = 0; i < MAX_ITERATIONS; i++) {
      if (i >= effectiveIterations) break;
      float r = hash(p * 57.31 + float(i) * 0.789);
      p = ifsTransform(p, selectTransform(r));

      vec2 screenPos = orbitToScreen(p);
      float d = length(screenPos - fragPos);

      float sigma = 0.5 + u_chaos * 7.5;
      if (u_splatMode == 0) {
        density += exp(-(d * d) / (2.0 * sigma * sigma));
      } else {
        if (d < 0.5) {
          density += 1.0;
        }
      }
    }
  }

  density = density / float(SAMPLES * effectiveIterations);
  density *= u_density;

  // Reinhard-like tone mapping: smooth rolloff and stable gamma/exposure.
  float x = density * u_exposure * 30.0;
  float t = x / (x + 1.0);
  float intensity = pow(t, 1.0 / u_gamma);
  intensity = clamp(intensity, 0.0, 1.0);

  vec3 source = applyPalette(intensity, u_palette);
  source *= u_foreground;
  vec3 blended = blendLayer(source, u_background, u_blendMode);
  vec3 color = mix(u_background, blended, intensity);

  gl_FragColor = vec4(color, 1.0);
}
`;
