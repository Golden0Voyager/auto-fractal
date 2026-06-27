import type { Segment } from '../lsystemTurtle';
import { createProgram, getUniformLocation } from './renderer';
import { LINE_VERTEX_SHADER, LINE_FRAGMENT_SHADER } from './lsystem.glsl';

type GL = WebGLRenderingContext | WebGL2RenderingContext;

export interface LSystemRenderer {
  setSegments(segments: Segment[]): void;
  draw(gl: GL): void;
  resize(width: number, height: number): void;
  setView(zoom: number, offset: [number, number]): void;
  free(): void;
}

// 每个顶点 5 个 float：位置 (x, y) + 颜色 (r, g, b)，stride = 20 字节。
const FLOATS_PER_VERTEX = 5;
const STRIDE = FLOATS_PER_VERTEX * 4;

/**
 * 创建一个 L-System 线段渲染器。线段坐标会在 setSegments 时按包围盒中心
 * 居中并归一化到合理尺度，使任意 stepLength/代数下都能落在画面内，
 * 再叠加用户的 zoom/offset 控制。
 */
export function createLSystemRenderer(
  gl: GL,
  foreground: [number, number, number],
  background: [number, number, number],
  blendMode: number,
  zoom: number,
  offset: [number, number],
): LSystemRenderer {
  const { program } = createProgram(gl, LINE_VERTEX_SHADER, LINE_FRAGMENT_SHADER, {
    a_position: 0,
    a_color: 1,
  });

  const uResolution = getUniformLocation(gl, program, 'u_resolution');
  const uOffset = getUniformLocation(gl, program, 'u_offset');
  const uZoom = getUniformLocation(gl, program, 'u_zoom');
  const uBackground = getUniformLocation(gl, program, 'u_background');
  const uBlendMode = getUniformLocation(gl, program, 'u_blendMode');

  const buffer = gl.createBuffer()!;
  let vertexCount = 0;
  let resolution: [number, number] = [0, 0];
  let viewZoom = zoom;
  let viewOffset: [number, number] = offset;

  return {
    setSegments(segments: Segment[]) {
      // 计算包围盒以居中并归一化到 [-1, 1] 量级（短边）。
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const seg of segments) {
        minX = Math.min(minX, seg.x1, seg.x2);
        minY = Math.min(minY, seg.y1, seg.y2);
        maxX = Math.max(maxX, seg.x1, seg.x2);
        maxY = Math.max(maxY, seg.y1, seg.y2);
      }

      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const span = Math.max(maxX - minX, maxY - minY, 1e-6);
      // 归一化使最长边约占 1.6（留边距），单位与裁剪空间一致。
      const scale = 1.6 / span;

      vertexCount = segments.length * 2;
      const floats = new Float32Array(vertexCount * FLOATS_PER_VERTEX);
      let o = 0;
      for (const seg of segments) {
        const x1 = (seg.x1 - cx) * scale;
        const y1 = (seg.y1 - cy) * scale;
        const x2 = (seg.x2 - cx) * scale;
        const y2 = (seg.y2 - cy) * scale;
        floats[o++] = x1;
        floats[o++] = y1;
        floats[o++] = foreground[0];
        floats[o++] = foreground[1];
        floats[o++] = foreground[2];
        floats[o++] = x2;
        floats[o++] = y2;
        floats[o++] = foreground[0];
        floats[o++] = foreground[1];
        floats[o++] = foreground[2];
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, floats, gl.DYNAMIC_DRAW);
    },

    draw(glCtx: GL) {
      if (vertexCount === 0) return;

      glCtx.useProgram(program);
      glCtx.uniform2f(uResolution, resolution[0], resolution[1]);
      glCtx.uniform2f(uOffset, viewOffset[0], viewOffset[1]);
      // 居中归一化后坐标在 ±0.8 量级，乘短边一半像素数还原到像素，再叠加用户 zoom。
      glCtx.uniform1f(uZoom, (Math.min(resolution[0], resolution[1]) / 2) * viewZoom);
      glCtx.uniform3f(uBackground, background[0], background[1], background[2]);
      glCtx.uniform1i(uBlendMode, blendMode);

      glCtx.bindBuffer(glCtx.ARRAY_BUFFER, buffer);
      glCtx.enableVertexAttribArray(0);
      glCtx.vertexAttribPointer(0, 2, glCtx.FLOAT, false, STRIDE, 0);
      glCtx.enableVertexAttribArray(1);
      glCtx.vertexAttribPointer(1, 3, glCtx.FLOAT, false, STRIDE, 8);

      glCtx.drawArrays(glCtx.LINES, 0, vertexCount);
    },

    resize(width: number, height: number) {
      resolution = [width, height];
    },

    setView(z: number, off: [number, number]) {
      viewZoom = z;
      viewOffset = off;
    },

    free() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
