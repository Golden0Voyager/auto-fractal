export const VERTEX_SHADER = `
attribute vec2 a_position;
attribute vec2 a_uv;
varying vec2 v_uv;

void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_position, 0.0, 1.0);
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

const int SAMPLES = 4;
const int WARMUP = 20;
const int MAX_ITERATIONS = 200;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec2 hash2(vec2 p) {
  return vec2(hash(p), hash(p + vec2(1.0, 0.0)));
}

vec2 clifford(vec2 p) {
  float nx = sin(u_a * p.y) + u_c * cos(u_a * p.x);
  float ny = sin(u_b * p.x) + u_d * cos(u_b * p.y);
  return vec2(nx, ny);
}

vec2 orbitToScreen(vec2 orbit) {
  float px = (orbit.x * u_zoom + u_offset.x) * u_resolution.x / 4.0 + u_resolution.x / 2.0;
  float py = (orbit.y * u_zoom + u_offset.y) * u_resolution.y / 4.0 + u_resolution.y / 2.0;
  return vec2(px, py);
}

void main() {
  vec2 fragPos = v_uv * u_resolution;
  float density = 0.0;
  int effectiveIterations = u_iterations > 0 ? u_iterations : 1;

  for (int s = 0; s < SAMPLES; s++) {
    // Frame-dependent seed so each frame explores different orbit seeds.
    vec2 seed = hash2(v_uv * 123.456 + float(s) * 37.719 + float(u_frame) * 0.173);
    seed = seed * 4.0 - 2.0;

    vec2 p = seed;
    for (int i = 0; i < WARMUP; i++) {
      p = clifford(p);
    }

    for (int i = 0; i < MAX_ITERATIONS; i++) {
      if (i >= effectiveIterations) break;
      p = clifford(p);

      // Chaos erosion: perturb the orbit so the attractor diffuses.
      float jitterScale = u_chaos * 0.1;
      p += (hash2(p * 73.319 + float(i) * 0.13 + float(u_frame) * 0.017) - 0.5) * jitterScale;

      vec2 screenPos = orbitToScreen(p);
      float d = length(screenPos - fragPos);

      // Tight Gaussian splat; accumulation over frames builds the density.
      float sigma = 0.5 + u_chaos * 7.5;
      density += exp(-(d * d) / (2.0 * sigma * sigma));
    }
  }

  // Normalize by the actual number of orbit evaluations.
  density = density / float(SAMPLES * effectiveIterations);

  gl_FragColor = vec4(density * u_density, 0.0, 0.0, 1.0);
}
`;

export const DISPLAY_FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;

uniform sampler2D u_densityTexture;
uniform int u_sampleCount;
uniform float u_gamma;
uniform float u_exposure;
uniform vec3 u_background;
uniform vec3 u_foreground;
uniform int u_palette;
uniform int u_blendMode;

vec3 inferno(float t) {
  return vec3(
    clamp(t * 2.2, 0.0, 1.0),
    clamp(t * 1.5 - 0.2, 0.0, 1.0),
    clamp(t * 3.0 - 1.5, 0.0, 1.0)
  );
}

vec3 plasma(float t) {
  return vec3(
    clamp(t * 2.0, 0.0, 1.0),
    clamp(t * 1.2 - 0.1, 0.0, 1.0),
    clamp(t * 2.5 - 1.0, 0.0, 1.0)
  );
}

vec3 viridis(float t) {
  return vec3(
    clamp(t * 1.5 - 0.5, 0.0, 1.0),
    clamp(t * 1.8 - 0.2, 0.0, 1.0),
    clamp(t * 2.0, 0.0, 1.0)
  );
}

vec3 magma(float t) {
  return vec3(
    clamp(t * 2.5 - 0.5, 0.0, 1.0),
    clamp(t * 1.5, 0.0, 1.0),
    clamp(t * 2.0, 0.0, 1.0)
  );
}

vec3 applyPalette(float t, int palette) {
  if (palette == 0) return inferno(t);
  if (palette == 1) return plasma(t);
  if (palette == 2) return viridis(t);
  if (palette == 3) return magma(t);
  return vec3(t);
}

vec3 blendLayer(vec3 source, vec3 backdrop, int mode) {
  if (mode == 0) return source;
  if (mode == 1) return source * backdrop;
  if (mode == 2) return 1.0 - (1.0 - source) * (1.0 - backdrop);
  if (mode == 3) return max(source, backdrop);
  if (mode == 4) return min(source, backdrop);
  return 1.0 - source;
}

void main() {
  float intensity = texture2D(u_densityTexture, v_uv).r;

  if (u_sampleCount > 0) {
    intensity = intensity / float(u_sampleCount);
  }

  // Reinhard-like tone mapping: smooth rolloff and stable gamma/exposure.
  float x = intensity * u_exposure * 30.0;
  float t = x / (x + 1.0);
  intensity = pow(t, u_gamma);
  intensity = clamp(intensity, 0.0, 1.0);

  vec3 source = applyPalette(intensity, u_palette);
  source *= u_foreground;
  vec3 blended = blendLayer(source, u_background, u_blendMode);
  vec3 color = mix(u_background, blended, intensity);

  gl_FragColor = vec4(color, 1.0);
}
`;

// Fallback single-pass preview for devices that do not support
// floating-point render targets (no EXT_color_buffer_float).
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

const int SAMPLES = 4;
const int WARMUP = 20;
const int MAX_ITERATIONS = 500;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec2 hash2(vec2 p) {
  return vec2(hash(p), hash(p + vec2(1.0, 0.0)));
}

vec2 clifford(vec2 p) {
  float nx = sin(u_a * p.y) + u_c * cos(u_a * p.x);
  float ny = sin(u_b * p.x) + u_d * cos(u_b * p.y);
  return vec2(nx, ny);
}

vec2 orbitToScreen(vec2 orbit) {
  float px = (orbit.x * u_zoom + u_offset.x) * u_resolution.x / 4.0 + u_resolution.x / 2.0;
  float py = (orbit.y * u_zoom + u_offset.y) * u_resolution.y / 4.0 + u_resolution.y / 2.0;
  return vec2(px, py);
}

vec3 inferno(float t) {
  return vec3(
    clamp(t * 2.2, 0.0, 1.0),
    clamp(t * 1.5 - 0.2, 0.0, 1.0),
    clamp(t * 3.0 - 1.5, 0.0, 1.0)
  );
}

vec3 plasma(float t) {
  return vec3(
    clamp(t * 2.0, 0.0, 1.0),
    clamp(t * 1.2 - 0.1, 0.0, 1.0),
    clamp(t * 2.5 - 1.0, 0.0, 1.0)
  );
}

vec3 viridis(float t) {
  return vec3(
    clamp(t * 1.5 - 0.5, 0.0, 1.0),
    clamp(t * 1.8 - 0.2, 0.0, 1.0),
    clamp(t * 2.0, 0.0, 1.0)
  );
}

vec3 magma(float t) {
  return vec3(
    clamp(t * 2.5 - 0.5, 0.0, 1.0),
    clamp(t * 1.5, 0.0, 1.0),
    clamp(t * 2.0, 0.0, 1.0)
  );
}

vec3 applyPalette(float t, int palette) {
  if (palette == 0) return inferno(t);
  if (palette == 1) return plasma(t);
  if (palette == 2) return viridis(t);
  if (palette == 3) return magma(t);
  return vec3(t);
}

vec3 blendLayer(vec3 source, vec3 backdrop, int mode) {
  if (mode == 0) return source;
  if (mode == 1) return source * backdrop;
  if (mode == 2) return 1.0 - (1.0 - source) * (1.0 - backdrop);
  if (mode == 3) return max(source, backdrop);
  if (mode == 4) return min(source, backdrop);
  return 1.0 - source;
}

void main() {
  vec2 fragPos = v_uv * u_resolution;
  float density = 0.0;
  int effectiveIterations = u_iterations > 0 ? u_iterations : 1;

  for (int s = 0; s < SAMPLES; s++) {
    vec2 seed = hash2(v_uv * 123.456 + float(s) * 37.719);
    seed = seed * 4.0 - 2.0;

    vec2 p = seed;
    for (int i = 0; i < WARMUP; i++) {
      p = clifford(p);
    }

    for (int i = 0; i < MAX_ITERATIONS; i++) {
      if (i >= effectiveIterations) break;
      p = clifford(p);

      // Chaos erosion: perturb the orbit so the attractor diffuses.
      float jitterScale = u_chaos * 0.1;
      p += (hash2(p * 73.319 + float(i) * 0.13) - 0.5) * jitterScale;

      vec2 screenPos = orbitToScreen(p);
      float d = length(screenPos - fragPos);

      float sigma = 0.5 + u_chaos * 7.5;
      density += exp(-(d * d) / (2.0 * sigma * sigma));
    }
  }

  density = density / float(SAMPLES * effectiveIterations);
  density *= u_density;

  // Reinhard-like tone mapping: smooth rolloff and stable gamma/exposure.
  float x = density * u_exposure * 30.0;
  float t = x / (x + 1.0);
  float intensity = pow(t, u_gamma);
  intensity = clamp(intensity, 0.0, 1.0);

  vec3 source = applyPalette(intensity, u_palette);
  source *= u_foreground;
  vec3 blended = blendLayer(source, u_background, u_blendMode);
  vec3 color = mix(u_background, blended, intensity);

  gl_FragColor = vec4(color, 1.0);
}
`;
