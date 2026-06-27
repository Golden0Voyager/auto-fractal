import { GLSL_BLEND } from './common.glsl';

// L-System 线段渲染：与累积管线无关，直接用 gl.LINES 绘制 turtle 生成的线段。
// 顶点坐标已在 CPU 端居中归一化；颜色/视图全部作为 draw-time uniform，
// 因此调色或缩放都无需重建顶点缓冲或重编译着色器。

export const LINE_VERTEX_SHADER = `
attribute vec2 a_position;
uniform vec2 u_resolution;
uniform vec2 u_offset;
uniform float u_zoom;

void main() {
  vec2 pos = a_position * u_zoom + u_offset;
  pos.x = pos.x / (u_resolution.x / 2.0);
  pos.y = pos.y / (u_resolution.y / 2.0);
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const LINE_FRAGMENT_SHADER = `
precision highp float;
uniform vec3 u_foreground;
uniform vec3 u_background;
uniform int u_blendMode;

${GLSL_BLEND}

void main() {
  gl_FragColor = vec4(blendLayer(u_foreground, u_background, u_blendMode), 1.0);
}
`;
