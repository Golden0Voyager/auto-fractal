import { GLSL_HASH, GLSL_ORBIT_TO_SCREEN, GLSL_PALETTES, GLSL_BLEND } from './common.glsl';

const FORMULA_GLSL = `
vec2 hopalong(vec2 p) {
  float sgn = p.x >= 0.0 ? 1.0 : -1.0;
  float nx = p.y - sgn * sqrt(abs(u_b * p.x - u_c));
  float ny = u_a - p.x;
  return vec2(nx, ny);
}
`;

export const ACCUMULATION_FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_a;
uniform float u_b;
uniform float u_c;
uniform float u_d;
uniform float u_zoom;
uniform vec2 u_offset;
uniform int u_frame;
uniform int u_iterations;
uniform float u_chaos;
uniform float u_density;
uniform int u_splatMode;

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
    vec2 seed = hash2(v_uv * 123.456 + float(s) * 37.719 + float(u_frame) * 0.173);
    seed = (seed * 2.0 - 1.0) * 0.1;

    vec2 p = seed;
    for (int i = 0; i < WARMUP; i++) {
      p = hopalong(p);
    }

    for (int i = 0; i < MAX_ITERATIONS; i++) {
      if (i >= effectiveIterations) break;
      p = hopalong(p);

      if (abs(p.x) > 250.0 || abs(p.y) > 250.0) {
        break;
      }

      float jitterScale = u_chaos * 0.1;
      p += (hash2(p * 73.319 + float(i) * 0.13 + float(u_frame) * 0.017) - 0.5) * jitterScale;

      // Hopalong scale factor: divide by 25
      vec2 screenPos = orbitToScreen(p / 25.0);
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

export const SINGLE_PASS_FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_a;
uniform float u_b;
uniform float u_c;
uniform float u_d;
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
    vec2 seed = hash2(v_uv * 123.456 + float(s) * 37.719);
    seed = (seed * 2.0 - 1.0) * 0.1;

    vec2 p = seed;
    for (int i = 0; i < WARMUP; i++) {
      p = hopalong(p);
    }

    for (int i = 0; i < MAX_ITERATIONS; i++) {
      if (i >= effectiveIterations) break;
      p = hopalong(p);

      if (abs(p.x) > 250.0 || abs(p.y) > 250.0) {
        break;
      }

      float jitterScale = u_chaos * 0.1;
      p += (hash2(p * 73.319 + float(i) * 0.13) - 0.5) * jitterScale;

      vec2 screenPos = orbitToScreen(p / 25.0);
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
  density *= u_density;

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
