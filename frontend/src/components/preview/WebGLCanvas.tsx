import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  ACCUMULATION_FRAGMENT_SHADER,
  DISPLAY_FRAGMENT_SHADER,
  SINGLE_PASS_FRAGMENT_SHADER,
  VERTEX_SHADER,
} from '../../lib/webgl/clifford.glsl';
import {
  bindTextureUnit,
  createFloatTexture,
  createFramebuffer,
  createScreenQuad,
} from '../../lib/webgl/accumulation';
import { createProgram, getUniformLocation } from '../../lib/webgl/renderer';
import type { CliffordParams } from '../../lib/types';

interface WebGLCanvasProps {
  params: CliffordParams;
  className?: string;
}

/** Schedule a state update outside the current render/effect cycle. */
function scheduleStateUpdate<T>(
  setter: Dispatch<SetStateAction<T>>,
  value: T
) {
  setTimeout(() => setter(value), 0);
}

const PALETTE_INDEX: Record<CliffordParams['color']['palette'], number> = {
  inferno: 0,
  plasma: 1,
  viridis: 2,
  magma: 3,
  custom: 4,
};

const BLEND_MODE_INDEX: Record<CliffordParams['color']['blendMode'], number> = {
  normal: 0,
  multiply: 1,
  screen: 2,
  lighten: 3,
  darken: 4,
  invert: 5,
};

// Limit internal rendering resolution so the fallback single-pass preview
// stays responsive on large monitors.
const MAX_PREVIEW_PIXELS = 1024;

// Map export iterations (1M–100M) to a preview iteration count the shader
// can use directly. Higher values make the preview denser / less noisy.
function getPreviewIterations(renderIterations: number, max: number): number {
  const t = Math.max(1_000_000, Math.min(100_000_000, renderIterations));
  const normalized = (t - 1_000_000) / 99_000_000;
  return Math.max(10, Math.min(max, Math.round(10 + normalized * (max - 10))));
}

export function WebGLCanvas({ params, className }: WebGLCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<WebGL2RenderingContext | null>(null);
  const accumulationProgramRef = useRef<WebGLProgram | null>(null);
  const displayProgramRef = useRef<WebGLProgram | null>(null);
  const singlePassProgramRef = useRef<WebGLProgram | null>(null);
  const accumulationUniformsRef = useRef<Record<string, WebGLUniformLocation | null>>({});
  const displayUniformsRef = useRef<Record<string, WebGLUniformLocation | null>>({});
  const singlePassUniformsRef = useRef<Record<string, WebGLUniformLocation | null>>({});
  const quadRef = useRef<ReturnType<typeof createScreenQuad> | null>(null);
  const fboRef = useRef<{ texture: WebGLTexture; framebuffer: WebGLFramebuffer } | null>(null);
  const animationRef = useRef<number | null>(null);
  const paramsRef = useRef(params);
  const frameRef = useRef(0);
  const sampleCountRef = useRef(0);
  const sizeRef = useRef({ width: 0, height: 0 });
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  const getParamsSignature = (p: CliffordParams) =>
    JSON.stringify({
      equations: p.equations,
      render: {
        zoom: p.render.zoom,
        offsetX: p.render.offsetX,
        offsetY: p.render.offsetY,
      },
      preview: {
        density: p.preview.density,
        chaos: p.preview.chaos,
      },
    });

  const lastParamsSigRef = useRef(getParamsSignature(params));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: false });
    if (!gl) {
      setError('浏览器不支持 WebGL2');
      return;
    }

    glRef.current = gl;

    try {
      quadRef.current = createScreenQuad(gl);

      // Try the high-quality accumulation pipeline first.
      const accumulationProgram = createProgram(
        gl,
        VERTEX_SHADER,
        ACCUMULATION_FRAGMENT_SHADER,
        { a_position: 0, a_uv: 1 }
      ).program;
      const displayProgram = createProgram(
        gl,
        VERTEX_SHADER,
        DISPLAY_FRAGMENT_SHADER,
        { a_position: 0, a_uv: 1 }
      ).program;

      accumulationProgramRef.current = accumulationProgram;
      displayProgramRef.current = displayProgram;

      accumulationUniformsRef.current = {
        u_resolution: getUniformLocation(gl, accumulationProgram, 'u_resolution'),
        u_a: getUniformLocation(gl, accumulationProgram, 'u_a'),
        u_b: getUniformLocation(gl, accumulationProgram, 'u_b'),
        u_c: getUniformLocation(gl, accumulationProgram, 'u_c'),
        u_d: getUniformLocation(gl, accumulationProgram, 'u_d'),
        u_zoom: getUniformLocation(gl, accumulationProgram, 'u_zoom'),
        u_offset: getUniformLocation(gl, accumulationProgram, 'u_offset'),
        u_frame: getUniformLocation(gl, accumulationProgram, 'u_frame'),
        u_iterations: getUniformLocation(gl, accumulationProgram, 'u_iterations'),
        u_chaos: getUniformLocation(gl, accumulationProgram, 'u_chaos'),
        u_density: getUniformLocation(gl, accumulationProgram, 'u_density'),
      };

      displayUniformsRef.current = {
        u_densityTexture: getUniformLocation(gl, displayProgram, 'u_densityTexture'),
        u_sampleCount: getUniformLocation(gl, displayProgram, 'u_sampleCount'),
        u_gamma: getUniformLocation(gl, displayProgram, 'u_gamma'),
        u_exposure: getUniformLocation(gl, displayProgram, 'u_exposure'),
        u_background: getUniformLocation(gl, displayProgram, 'u_background'),
        u_foreground: getUniformLocation(gl, displayProgram, 'u_foreground'),
        u_palette: getUniformLocation(gl, displayProgram, 'u_palette'),
        u_blendMode: getUniformLocation(gl, displayProgram, 'u_blendMode'),
      };

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssWidth = rect.width;
        const cssHeight = rect.height;
        const scale = Math.min(
          1,
          (MAX_PREVIEW_PIXELS * dpr) / Math.max(cssWidth, cssHeight)
        );
        const width = Math.floor(cssWidth * dpr * scale);
        const height = Math.floor(cssHeight * dpr * scale);

        if (width === sizeRef.current.width && height === sizeRef.current.height) {
          return;
        }

        canvas.width = width;
        canvas.height = height;
        sizeRef.current = { width, height };
        gl.viewport(0, 0, width, height);

        if (fboRef.current) {
          gl.deleteFramebuffer(fboRef.current.framebuffer);
          gl.deleteTexture(fboRef.current.texture);
        }
        const texture = createFloatTexture(gl, width, height);
        const framebuffer = createFramebuffer(gl, texture);
        fboRef.current = { texture, framebuffer };

        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.clearColor(0.0, 0.0, 0.0, 0.0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        sampleCountRef.current = 0;
        frameRef.current = 0;
        lastParamsSigRef.current = getParamsSignature(paramsRef.current);
      };

      resize();
      window.addEventListener('resize', resize);

      const drawQuad = () => {
        const quad = quadRef.current;
        if (!quad) return;
        gl.bindVertexArray(quad.vao);
        gl.drawArrays(gl.TRIANGLES, 0, quad.count);
      };

      const render = () => {
        const gl = glRef.current;
        const accumulationProgram = accumulationProgramRef.current;
        const displayProgram = displayProgramRef.current;
        const fbo = fboRef.current;
        if (!gl || !accumulationProgram || !displayProgram || !fbo) return;

        const p = paramsRef.current;
        const currentSig = getParamsSignature(p);

        if (currentSig !== lastParamsSigRef.current) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.framebuffer);
          gl.clearColor(0.0, 0.0, 0.0, 0.0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          sampleCountRef.current = 0;
          lastParamsSigRef.current = currentSig;
        }

        // Accumulation pass.
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.framebuffer);
        gl.viewport(0, 0, sizeRef.current.width, sizeRef.current.height);
        gl.useProgram(accumulationProgram);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);

        gl.uniform2f(
          accumulationUniformsRef.current.u_resolution,
          sizeRef.current.width,
          sizeRef.current.height
        );
        gl.uniform1f(accumulationUniformsRef.current.u_a, p.equations.a);
        gl.uniform1f(accumulationUniformsRef.current.u_b, p.equations.b);
        gl.uniform1f(accumulationUniformsRef.current.u_c, p.equations.c);
        gl.uniform1f(accumulationUniformsRef.current.u_d, p.equations.d);
        gl.uniform1f(accumulationUniformsRef.current.u_zoom, p.render.zoom);
        gl.uniform2f(
          accumulationUniformsRef.current.u_offset,
          p.render.offsetX,
          p.render.offsetY
        );
        gl.uniform1i(accumulationUniformsRef.current.u_frame, frameRef.current);
        gl.uniform1i(
          accumulationUniformsRef.current.u_iterations,
          getPreviewIterations(p.render.iterations, 200)
        );
        gl.uniform1f(
          accumulationUniformsRef.current.u_chaos,
          p.preview.chaos
        );
        gl.uniform1f(
          accumulationUniformsRef.current.u_density,
          p.preview.density
        );

        drawQuad();
        sampleCountRef.current += 1;
        frameRef.current += 1;

        // Display pass.
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, sizeRef.current.width, sizeRef.current.height);
        gl.useProgram(displayProgram);
        gl.disable(gl.BLEND);

        bindTextureUnit(gl, fbo.texture, 0);
        gl.uniform1i(displayUniformsRef.current.u_densityTexture, 0);
        gl.uniform1i(
          displayUniformsRef.current.u_sampleCount,
          sampleCountRef.current
        );
        gl.uniform1f(displayUniformsRef.current.u_gamma, p.render.gamma);
        gl.uniform1f(displayUniformsRef.current.u_exposure, p.render.exposure);
        gl.uniform3f(
          displayUniformsRef.current.u_background,
          p.color.background[0],
          p.color.background[1],
          p.color.background[2]
        );
        gl.uniform3f(
          displayUniformsRef.current.u_foreground,
          p.color.foreground[0],
          p.color.foreground[1],
          p.color.foreground[2]
        );
        gl.uniform1i(
          displayUniformsRef.current.u_palette,
          PALETTE_INDEX[p.color.palette]
        );
        gl.uniform1i(
          displayUniformsRef.current.u_blendMode,
          BLEND_MODE_INDEX[p.color.blendMode]
        );

        drawQuad();

        animationRef.current = requestAnimationFrame(render);
      };

      render();

      return () => {
        window.removeEventListener('resize', resize);
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
          animationRef.current = null;
        }
      };
    } catch (err) {
      // Ensure we do not leave an incomplete FBO bound for fallback rendering.
      const gl = glRef.current;
      if (gl) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      // Float FBO not supported; fall back to single-pass preview.
      const message = err instanceof Error ? err.message : String(err);
      if (
        typeof message === 'string' &&
        message.toLowerCase().includes('framebuffer')
      ) {
        console.warn('Float FBO unavailable, falling back to single-pass preview:', err);
        scheduleStateUpdate<boolean>(setFallback, true);
      } else {
        console.error('WebGL preview setup failed:', err);
        scheduleStateUpdate<string | null>(setError, message);
        return;
      }
    }
  }, []);

  // Fallback single-pass preview: runs when accumulation FBO is unsupported.
  useEffect(() => {
    if (!fallback) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = glRef.current;
    if (!gl) return;

    try {
      const singlePassProgram = createProgram(
        gl,
        VERTEX_SHADER,
        SINGLE_PASS_FRAGMENT_SHADER,
        { a_position: 0, a_uv: 1 }
      ).program;
      singlePassProgramRef.current = singlePassProgram;

      singlePassUniformsRef.current = {
        u_resolution: getUniformLocation(gl, singlePassProgram, 'u_resolution'),
        u_a: getUniformLocation(gl, singlePassProgram, 'u_a'),
        u_b: getUniformLocation(gl, singlePassProgram, 'u_b'),
        u_c: getUniformLocation(gl, singlePassProgram, 'u_c'),
        u_d: getUniformLocation(gl, singlePassProgram, 'u_d'),
        u_zoom: getUniformLocation(gl, singlePassProgram, 'u_zoom'),
        u_offset: getUniformLocation(gl, singlePassProgram, 'u_offset'),
        u_gamma: getUniformLocation(gl, singlePassProgram, 'u_gamma'),
        u_exposure: getUniformLocation(gl, singlePassProgram, 'u_exposure'),
        u_background: getUniformLocation(gl, singlePassProgram, 'u_background'),
        u_foreground: getUniformLocation(gl, singlePassProgram, 'u_foreground'),
        u_palette: getUniformLocation(gl, singlePassProgram, 'u_palette'),
        u_iterations: getUniformLocation(gl, singlePassProgram, 'u_iterations'),
        u_blendMode: getUniformLocation(gl, singlePassProgram, 'u_blendMode'),
        u_chaos: getUniformLocation(gl, singlePassProgram, 'u_chaos'),
        u_density: getUniformLocation(gl, singlePassProgram, 'u_density'),
      };

      if (!quadRef.current) {
        quadRef.current = createScreenQuad(gl);
      }

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const scale = Math.min(
          1,
          (MAX_PREVIEW_PIXELS * dpr) / Math.max(rect.width, rect.height)
        );
        canvas.width = Math.floor(rect.width * dpr * scale);
        canvas.height = Math.floor(rect.height * dpr * scale);
        gl.viewport(0, 0, canvas.width, canvas.height);
      };

      resize();
      window.addEventListener('resize', resize);

      const drawQuad = () => {
        const quad = quadRef.current;
        if (!quad) return;
        gl.bindVertexArray(quad.vao);
        gl.drawArrays(gl.TRIANGLES, 0, quad.count);
      };

      const render = () => {
        const p = paramsRef.current;
        const program = singlePassProgramRef.current;
        if (!program) return;

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(
          p.color.background[0],
          p.color.background[1],
          p.color.background[2],
          1.0
        );
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.useProgram(program);
        gl.uniform2f(
          singlePassUniformsRef.current.u_resolution,
          canvas.width,
          canvas.height
        );
        gl.uniform1f(singlePassUniformsRef.current.u_a, p.equations.a);
        gl.uniform1f(singlePassUniformsRef.current.u_b, p.equations.b);
        gl.uniform1f(singlePassUniformsRef.current.u_c, p.equations.c);
        gl.uniform1f(singlePassUniformsRef.current.u_d, p.equations.d);
        gl.uniform1f(singlePassUniformsRef.current.u_zoom, p.render.zoom);
        gl.uniform2f(
          singlePassUniformsRef.current.u_offset,
          p.render.offsetX,
          p.render.offsetY
        );
        gl.uniform1f(singlePassUniformsRef.current.u_gamma, p.render.gamma);
        gl.uniform1f(singlePassUniformsRef.current.u_exposure, p.render.exposure);
        gl.uniform3f(
          singlePassUniformsRef.current.u_background,
          p.color.background[0],
          p.color.background[1],
          p.color.background[2]
        );
        gl.uniform3f(
          singlePassUniformsRef.current.u_foreground,
          p.color.foreground[0],
          p.color.foreground[1],
          p.color.foreground[2]
        );
        gl.uniform1i(
          singlePassUniformsRef.current.u_palette,
          PALETTE_INDEX[p.color.palette]
        );
        gl.uniform1i(
          singlePassUniformsRef.current.u_blendMode,
          BLEND_MODE_INDEX[p.color.blendMode]
        );
        gl.uniform1i(
          singlePassUniformsRef.current.u_iterations,
          getPreviewIterations(p.render.iterations, 500)
        );
        gl.uniform1f(
          singlePassUniformsRef.current.u_chaos,
          p.preview.chaos
        );
        gl.uniform1f(
          singlePassUniformsRef.current.u_density,
          p.preview.density
        );

        drawQuad();
        animationRef.current = requestAnimationFrame(render);
      };

      render();

      return () => {
        window.removeEventListener('resize', resize);
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
          animationRef.current = null;
        }
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Fallback preview setup failed:', err);
      scheduleStateUpdate<string | null>(setError, message);
    }
  }, [fallback]);

  if (error) {
    return (
      <div
        className={className}
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#000',
          color: '#ff6b6b',
          padding: '1rem',
          textAlign: 'center',
          fontSize: '0.875rem',
        }}
      >
        实时预览初始化失败：{error}
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label="分形实时预览"
      style={{ width: '100%', height: '100%', display: 'block' }}
    />
  );
}
