export const GLSL_HASH = `
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec2 hash2(vec2 p) {
  return vec2(hash(p), hash(p + vec2(1.0, 0.0)));
}

vec2 hash2(float p) {
  return hash2(vec2(p));
}
`;

export const GLSL_ORBIT_TO_SCREEN = `
vec2 orbitToScreen(vec2 orbit) {
  float px = (orbit.x * u_zoom + u_offset.x) * u_resolution.x / 4.0 + u_resolution.x / 2.0;
  float py = u_resolution.y / 2.0 - (orbit.y * u_zoom + u_offset.y) * u_resolution.y / 4.0;
  return vec2(px, py);
}
`;

export const GLSL_PALETTES = `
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
`;

export const GLSL_BLEND = `
vec3 blendLayer(vec3 source, vec3 backdrop, int mode) {
  if (mode == 0) return source;
  if (mode == 1) return source * backdrop;
  if (mode == 2) return 1.0 - (1.0 - source) * (1.0 - backdrop);
  if (mode == 3) return max(source, backdrop);
  if (mode == 4) return min(source, backdrop);
  return 1.0 - source;
}
`;
