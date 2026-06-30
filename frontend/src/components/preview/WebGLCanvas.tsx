import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  ACCUMULATION_FRAGMENT_SHADER as CLIFFORD_ACCUMULATION,
  DISPLAY_FRAGMENT_SHADER,
  SINGLE_PASS_FRAGMENT_SHADER as CLIFFORD_SINGLE_PASS,
  VERTEX_SHADER,
} from '../../lib/webgl/clifford.glsl';
import {
  ACCUMULATION_FRAGMENT_SHADER as DEJONG_ACCUMULATION,
  SINGLE_PASS_FRAGMENT_SHADER as DEJONG_SINGLE_PASS,
} from '../../lib/webgl/dejong.glsl';
import {
  ACCUMULATION_FRAGMENT_SHADER as SVENSSON_ACCUMULATION,
  SINGLE_PASS_FRAGMENT_SHADER as SVENSSON_SINGLE_PASS,
} from '../../lib/webgl/svensson.glsl';
import {
  ACCUMULATION_FRAGMENT_SHADER as GUMOWSKIMIRA_ACCUMULATION,
  SINGLE_PASS_FRAGMENT_SHADER as GUMOWSKIMIRA_SINGLE_PASS,
} from '../../lib/webgl/gumowskimira.glsl';
import {
  ACCUMULATION_FRAGMENT_SHADER as HOPALONG_ACCUMULATION,
  SINGLE_PASS_FRAGMENT_SHADER as HOPALONG_SINGLE_PASS,
} from '../../lib/webgl/hopalong.glsl';
import {
  ACCUMULATION_FRAGMENT_SHADER as IKEDA_ACCUMULATION,
  SINGLE_PASS_FRAGMENT_SHADER as IKEDA_SINGLE_PASS,
} from '../../lib/webgl/ikeda.glsl';
import {
  ACCUMULATION_FRAGMENT_SHADER as IFS_ACCUMULATION,
  SINGLE_PASS_FRAGMENT_SHADER as IFS_SINGLE_PASS,
} from '../../lib/webgl/ifs.glsl';
import {
  bindTextureUnit,
  createFloatTexture,
  createFramebuffer,
  createScreenQuad,
} from '../../lib/webgl/accumulation';
import { createProgram, getUniformLocation } from '../../lib/webgl/renderer';
import { createLSystemRenderer, type LSystemRenderer } from '../../lib/webgl/lsystemRenderer';
import { runLSystemAsync, type LSystemPreviewQuality } from '../../lib/lsystemTurtle';
import {
  FRAME_TIME_THRESHOLD_MS,
  FRAME_WINDOW_SIZE,
  resolveAccumulationBudget,
  resolvePreviewQuality,
  updateFrameMetrics,
  type PerformanceBudget,
} from '../../lib/previewAdaptive';
import {
  isAttractorParams,
  isIFSParams,
  isLSystemParams,
  type CliffordParams,
  type IFSSpecific,
  type LSystemSpecific,
  type RenderSettings,
  type PreviewQuality,
} from '../../lib/types';

interface WebGLCanvasProps {
  params: CliffordParams;
  className?: string;
  isInteractingRef?: RefObject<boolean>;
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

const SPLAT_MODE_INDEX: Record<RenderSettings['splatMode'], number> = {
  gaussian: 0,
  binning: 1,
};

const LSYSTEM_QUALITY_MAP: Record<PreviewQuality, LSystemPreviewQuality> = {
  draft: 'low',
  balanced: 'medium',
  refined: 'high',
};

// IFS 着色器的变换 uniform 名称（最多 6 个变换，每个 a..f + p）。
const IFS_UNIFORM_KEYS: string[] = (() => {
  const keys = ['u_numTransforms'];
  for (let i = 0; i < 6; i++) {
    for (const ch of ['a', 'b', 'c', 'd', 'e', 'f', 'p']) {
      keys.push(`u_t${i}_${ch}`);
    }
  }
  return keys;
})();

function addIFSUniformLocations(
  gl: WebGL2RenderingContext,
  prog: WebGLProgram,
  dict: Record<string, WebGLUniformLocation | null>
) {
  for (const key of IFS_UNIFORM_KEYS) {
    dict[key] = getUniformLocation(gl, prog, key);
  }
}

function uploadIFSUniforms(
  gl: WebGL2RenderingContext,
  uniforms: Record<string, WebGLUniformLocation | null>,
  p: IFSSpecific
) {
  const numT = Math.min(p.transforms.length, 6);
  gl.uniform1i(uniforms.u_numTransforms, numT);
  for (let i = 0; i < numT; i++) {
    const t = p.transforms[i];
    gl.uniform1f(uniforms[`u_t${i}_a`], t.a);
    gl.uniform1f(uniforms[`u_t${i}_b`], t.b);
    gl.uniform1f(uniforms[`u_t${i}_c`], t.c);
    gl.uniform1f(uniforms[`u_t${i}_d`], t.d);
    gl.uniform1f(uniforms[`u_t${i}_e`], t.e);
    gl.uniform1f(uniforms[`u_t${i}_f`], t.f);
    gl.uniform1f(uniforms[`u_t${i}_p`], t.prob);
  }
}

// L-System 的结构签名：仅 turtle/规则相关字段变化才需要重新展开线段。
function lsystemStructuralSignature(p: LSystemSpecific): string {
  return JSON.stringify({
    axiom: p.axiom,
    rules: p.rules,
    iterations: p.iterations,
    angle: p.angle,
    stepLength: p.stepLength,
    startingAngle: p.startingAngle,
    drawSymbols: p.drawSymbols,
    pushPopSymbols: p.pushPopSymbols,
    turnSymbols: p.turnSymbols,
    quality: p.preview.quality,
  });
}

// Limit internal rendering resolution so the fallback single-pass preview
// stays responsive on large monitors.
const MAX_PREVIEW_PIXELS = 1024;

export function WebGLCanvas({ params, className, isInteractingRef }: WebGLCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<WebGL2RenderingContext | null>(null);
  const accumulationProgramsRef = useRef<Record<string, WebGLProgram> | null>(null);
  const displayProgramRef = useRef<WebGLProgram | null>(null);
  const singlePassProgramsRef = useRef<Record<string, WebGLProgram> | null>(null);
  const accumulationUniformsDictRef = useRef<Record<string, Record<string, WebGLUniformLocation | null>>>({});
  const displayUniformsRef = useRef<Record<string, WebGLUniformLocation | null>>({});
  const singlePassUniformsDictRef = useRef<Record<string, Record<string, WebGLUniformLocation | null>>>({});
  const quadRef = useRef<ReturnType<typeof createScreenQuad> | null>(null);
  const fboRef = useRef<{ texture: WebGLTexture; framebuffer: WebGLFramebuffer } | null>(null);
  const animationRef = useRef<number | null>(null);
  const paramsRef = useRef(params);
  const frameRef = useRef(0);
  const sampleCountRef = useRef(0);
  const sizeRef = useRef({ width: 0, height: 0 });
  const lsystemRendererRef = useRef<LSystemRenderer | null>(null);
  const lsystemSigRef = useRef<string>('');
  const lsystemPendingRef = useRef(false);
  const frameSamplesRef = useRef<number[]>([]);
  const performanceBudgetRef = useRef<PerformanceBudget>('normal');
  const targetSamplesRef = useRef<number>(1);
  const lastInteractingRef = useRef(false);
  const lastFrameTimeRef = useRef<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  const getParamsSignature = (p: CliffordParams) => {
    const view = {
      family: p.family,
      zoom: p.render.zoom,
      offsetX: p.render.offsetX,
      offsetY: p.render.offsetY,
    };
    if (isLSystemParams(p)) {
      return JSON.stringify({ ...view, ls: lsystemStructuralSignature(p) });
    }
    if (isIFSParams(p)) {
      return JSON.stringify({
        ...view,
        transforms: p.transforms,
        splatMode: p.render.splatMode,
        density: p.preview.density,
        chaos: p.preview.chaos,
      });
    }
    return JSON.stringify({
      ...view,
      equations: p.equations,
      splatMode: p.render.splatMode,
      density: p.preview.density,
      chaos: p.preview.chaos,
    });
  };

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
      // Check for float color buffer support before attempting accumulation FBO.
      // Without this extension, RGBA32F render targets cannot be used as
      // framebuffer attachments, so we fall back to single-pass preview.
      const colorBufferFloat = gl.getExtension('EXT_color_buffer_float');
      if (!colorBufferFloat) {
        console.warn('EXT_color_buffer_float not supported, falling back to single-pass preview');
        requestAnimationFrame(() => setFallback(true));
        return;
      }

      quadRef.current = createScreenQuad(gl);

      const displayProgram = createProgram(
        gl,
        VERTEX_SHADER,
        DISPLAY_FRAGMENT_SHADER,
        { a_position: 0, a_uv: 1 }
      ).program;

      displayProgramRef.current = displayProgram;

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

      const families = ['clifford', 'dejong', 'svensson', 'gumowskimira', 'hopalong', 'ikeda', 'ifs'] as const;
      const shaders = {
        clifford: { acc: CLIFFORD_ACCUMULATION, sp: CLIFFORD_SINGLE_PASS },
        dejong: { acc: DEJONG_ACCUMULATION, sp: DEJONG_SINGLE_PASS },
        svensson: { acc: SVENSSON_ACCUMULATION, sp: SVENSSON_SINGLE_PASS },
        gumowskimira: { acc: GUMOWSKIMIRA_ACCUMULATION, sp: GUMOWSKIMIRA_SINGLE_PASS },
        hopalong: { acc: HOPALONG_ACCUMULATION, sp: HOPALONG_SINGLE_PASS },
        ikeda: { acc: IKEDA_ACCUMULATION, sp: IKEDA_SINGLE_PASS },
        ifs: { acc: IFS_ACCUMULATION, sp: IFS_SINGLE_PASS },
      };

      // Compile accumulation programs for all families
      const accPrograms: Record<string, WebGLProgram> = {};
      const accUniforms: Record<string, Record<string, WebGLUniformLocation | null>> = {};

      for (const fam of families) {
        const prog = createProgram(gl, VERTEX_SHADER, shaders[fam].acc, { a_position: 0, a_uv: 1 }).program;
        accPrograms[fam] = prog;
        accUniforms[fam] = {
          u_resolution: getUniformLocation(gl, prog, 'u_resolution'),
          u_a: getUniformLocation(gl, prog, 'u_a'),
          u_b: getUniformLocation(gl, prog, 'u_b'),
          u_c: getUniformLocation(gl, prog, 'u_c'),
          u_d: getUniformLocation(gl, prog, 'u_d'),
          u_zoom: getUniformLocation(gl, prog, 'u_zoom'),
          u_offset: getUniformLocation(gl, prog, 'u_offset'),
          u_frame: getUniformLocation(gl, prog, 'u_frame'),
          u_iterations: getUniformLocation(gl, prog, 'u_iterations'),
          u_chaos: getUniformLocation(gl, prog, 'u_chaos'),
          u_density: getUniformLocation(gl, prog, 'u_density'),
          u_splatMode: getUniformLocation(gl, prog, 'u_splatMode'),
        };
        if (fam === 'ifs') {
          addIFSUniformLocations(gl, prog, accUniforms[fam]);
        }
      }

      accumulationProgramsRef.current = accPrograms;
      accumulationUniformsDictRef.current = accUniforms;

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

      // L-System：独立的线段管线，不经过累积/显示。线段在结构签名变化时重算。
      const drawLSystem = (glCtx: WebGL2RenderingContext, p: LSystemSpecific, quality: PreviewQuality) => {
        if (!lsystemRendererRef.current) {
          lsystemRendererRef.current = createLSystemRenderer(glCtx);
        }
        const lr = lsystemRendererRef.current;
        lr.resize(sizeRef.current.width, sizeRef.current.height);

        const sig = lsystemStructuralSignature(p);
        if (sig !== lsystemSigRef.current) {
          lsystemSigRef.current = sig;
          if (!lsystemPendingRef.current) {
            lsystemPendingRef.current = true;
            runLSystemAsync(
              {
                axiom: p.axiom,
                rules: p.rules,
                iterations: p.iterations,
                angle: p.angle,
                stepLength: p.stepLength,
                startingAngle: p.startingAngle,
                drawSymbols: p.drawSymbols,
                pushPopSymbols: p.pushPopSymbols,
                turnSymbols: p.turnSymbols,
              },
              LSYSTEM_QUALITY_MAP[quality] ?? 'medium',
            ).then((segments) => {
                if (lsystemRendererRef.current) {
                  lsystemRendererRef.current.setSegments(segments);
                }
              }).catch((err) => {
                console.warn('L-System worker failed, keeping previous segments:', err);
              }).finally(() => {
                lsystemPendingRef.current = false;
              });
            }
          }

        lr.setStyle(p.color.foreground, p.color.background, BLEND_MODE_INDEX[p.color.blendMode]);
        lr.setView(p.render.zoom, [p.render.offsetX, p.render.offsetY]);

        glCtx.bindFramebuffer(glCtx.FRAMEBUFFER, null);
        glCtx.viewport(0, 0, sizeRef.current.width, sizeRef.current.height);
        glCtx.disable(glCtx.BLEND);
        glCtx.clearColor(p.color.background[0], p.color.background[1], p.color.background[2], 1.0);
        glCtx.clear(glCtx.COLOR_BUFFER_BIT);
        // 绑定默认 VAO，避免线段属性指针污染累积管线的 quad VAO。
        glCtx.bindVertexArray(null);
        lr.draw(glCtx);
      };

      const render = () => {
        const gl = glRef.current;
        const p = paramsRef.current;
        if (!gl) return;

        const now = performance.now();
        const frameTime = lastFrameTimeRef.current !== null ? now - lastFrameTimeRef.current : 0;
        lastFrameTimeRef.current = now;

        const { nextSamples, budget } = updateFrameMetrics(
          frameSamplesRef.current,
          frameTime,
          FRAME_TIME_THRESHOLD_MS,
          FRAME_WINDOW_SIZE,
        );
        frameSamplesRef.current = nextSamples;

        const isInteracting = isInteractingRef?.current ?? false;
        const effectiveQuality = resolvePreviewQuality(p.preview.quality, isInteracting);
        const accBudget = resolveAccumulationBudget(
          effectiveQuality,
          false,
          performanceBudgetRef.current,
        );
        targetSamplesRef.current = accBudget.targetSamples;

        performanceBudgetRef.current = budget;
        lastInteractingRef.current = isInteracting;

        if (isLSystemParams(p)) {
          drawLSystem(gl, p, effectiveQuality);
          animationRef.current = requestAnimationFrame(render);
          return;
        }

        const displayProgram = displayProgramRef.current;
        const fbo = fboRef.current;
        const accumulationProgram = accumulationProgramsRef.current?.[p.family];
        const uniforms = accumulationUniformsDictRef.current[p.family];

        if (!accumulationProgram || !uniforms || !displayProgram || !fbo) return;

        const currentSig = getParamsSignature(p);

        if (currentSig !== lastParamsSigRef.current) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.framebuffer);
          gl.clearColor(0.0, 0.0, 0.0, 0.0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          sampleCountRef.current = 0;
          lastParamsSigRef.current = currentSig;
        }

        // Accumulation pass: only run until we reach the quality target.
        if (sampleCountRef.current < targetSamplesRef.current) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.framebuffer);
          gl.viewport(0, 0, sizeRef.current.width, sizeRef.current.height);
          gl.useProgram(accumulationProgram);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);

          gl.uniform2f(
            uniforms.u_resolution,
            sizeRef.current.width,
            sizeRef.current.height
          );
          if (isIFSParams(p)) {
            uploadIFSUniforms(gl, uniforms, p);
          } else if (isAttractorParams(p)) {
            gl.uniform1f(uniforms.u_a, p.equations.a);
            gl.uniform1f(uniforms.u_b, p.equations.b);
            gl.uniform1f(uniforms.u_c, p.equations.c);
            gl.uniform1f(uniforms.u_d, p.equations.d);
          }
          gl.uniform1f(uniforms.u_zoom, p.render.zoom);
          gl.uniform2f(
            uniforms.u_offset,
            p.render.offsetX,
            p.render.offsetY
          );
          gl.uniform1i(uniforms.u_frame, frameRef.current);
          gl.uniform1i(
            uniforms.u_iterations,
            accBudget.iterationsPerFrame
          );
          gl.uniform1f(
            uniforms.u_chaos,
            p.preview.chaos
          );
          gl.uniform1f(
            uniforms.u_density,
            p.preview.density
          );
          gl.uniform1i(
            uniforms.u_splatMode,
            SPLAT_MODE_INDEX[p.render.splatMode]
          );

          drawQuad();
          sampleCountRef.current += 1;
        }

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
        if (lsystemRendererRef.current) {
          lsystemRendererRef.current.free();
          lsystemRendererRef.current = null;
          lsystemSigRef.current = '';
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
        requestAnimationFrame(() => setFallback(true));
      } else {
        console.error('WebGL preview setup failed:', err);
        requestAnimationFrame(() => setError(message));
        return;
      }
    }
  }, [isInteractingRef]);

  // Fallback single-pass preview: runs when accumulation FBO is unsupported.
  useEffect(() => {
    if (!fallback) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = glRef.current;
    if (!gl) return;

    try {
      const families = ['clifford', 'dejong', 'svensson', 'gumowskimira', 'hopalong', 'ikeda', 'ifs'] as const;
      const shaders = {
        clifford: CLIFFORD_SINGLE_PASS,
        dejong: DEJONG_SINGLE_PASS,
        svensson: SVENSSON_SINGLE_PASS,
        gumowskimira: GUMOWSKIMIRA_SINGLE_PASS,
        hopalong: HOPALONG_SINGLE_PASS,
        ikeda: IKEDA_SINGLE_PASS,
        ifs: IFS_SINGLE_PASS,
      };

      const spPrograms: Record<string, WebGLProgram> = {};
      const spUniforms: Record<string, Record<string, WebGLUniformLocation | null>> = {};

      for (const fam of families) {
        const prog = createProgram(gl, VERTEX_SHADER, shaders[fam], { a_position: 0, a_uv: 1 }).program;
        spPrograms[fam] = prog;
        spUniforms[fam] = {
          u_resolution: getUniformLocation(gl, prog, 'u_resolution'),
          u_a: getUniformLocation(gl, prog, 'u_a'),
          u_b: getUniformLocation(gl, prog, 'u_b'),
          u_c: getUniformLocation(gl, prog, 'u_c'),
          u_d: getUniformLocation(gl, prog, 'u_d'),
          u_zoom: getUniformLocation(gl, prog, 'u_zoom'),
          u_offset: getUniformLocation(gl, prog, 'u_offset'),
          u_gamma: getUniformLocation(gl, prog, 'u_gamma'),
          u_exposure: getUniformLocation(gl, prog, 'u_exposure'),
          u_background: getUniformLocation(gl, prog, 'u_background'),
          u_foreground: getUniformLocation(gl, prog, 'u_foreground'),
          u_palette: getUniformLocation(gl, prog, 'u_palette'),
          u_iterations: getUniformLocation(gl, prog, 'u_iterations'),
          u_blendMode: getUniformLocation(gl, prog, 'u_blendMode'),
          u_chaos: getUniformLocation(gl, prog, 'u_chaos'),
          u_density: getUniformLocation(gl, prog, 'u_density'),
          u_splatMode: getUniformLocation(gl, prog, 'u_splatMode'),
        };
        if (fam === 'ifs') {
          addIFSUniformLocations(gl, prog, spUniforms[fam]);
        }
      }

      singlePassProgramsRef.current = spPrograms;
      singlePassUniformsDictRef.current = spUniforms;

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

        const now = performance.now();
        const frameTime = lastFrameTimeRef.current !== null ? now - lastFrameTimeRef.current : 0;
        lastFrameTimeRef.current = now;

        const { nextSamples, budget } = updateFrameMetrics(
          frameSamplesRef.current,
          frameTime,
          FRAME_TIME_THRESHOLD_MS,
          FRAME_WINDOW_SIZE,
        );
        frameSamplesRef.current = nextSamples;
        performanceBudgetRef.current = budget;
        lastInteractingRef.current = isInteractingRef?.current ?? false;

        const effectiveQuality = resolvePreviewQuality(
          p.preview.quality,
          lastInteractingRef.current,
        );
        const spBudget = resolveAccumulationBudget(
          effectiveQuality,
          true,
          performanceBudgetRef.current,
        );
        const effectiveIterations = spBudget.iterationsPerFrame;

        if (isLSystemParams(p)) {
          if (!lsystemRendererRef.current) {
            lsystemRendererRef.current = createLSystemRenderer(gl);
          }
          const lr = lsystemRendererRef.current;
          lr.resize(canvas.width, canvas.height);
          const sig = lsystemStructuralSignature(p);
          if (sig !== lsystemSigRef.current) {
            lsystemSigRef.current = sig;
            if (!lsystemPendingRef.current) {
              lsystemPendingRef.current = true;
              runLSystemAsync(
                {
                  axiom: p.axiom,
                  rules: p.rules,
                  iterations: p.iterations,
                  angle: p.angle,
                  stepLength: p.stepLength,
                  startingAngle: p.startingAngle,
                  drawSymbols: p.drawSymbols,
                  pushPopSymbols: p.pushPopSymbols,
                  turnSymbols: p.turnSymbols,
                },
                LSYSTEM_QUALITY_MAP[effectiveQuality] ?? 'medium',
              ).then((segments) => {
                if (lsystemRendererRef.current) {
                  lsystemRendererRef.current.setSegments(segments);
                }
                lsystemPendingRef.current = false;
              }).catch((err) => {
                console.warn('L-System worker failed, keeping previous segments:', err);
                lsystemPendingRef.current = false;
              });
            }
          }
          lr.setStyle(p.color.foreground, p.color.background, BLEND_MODE_INDEX[p.color.blendMode]);
          lr.setView(p.render.zoom, [p.render.offsetX, p.render.offsetY]);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.disable(gl.BLEND);
          gl.clearColor(p.color.background[0], p.color.background[1], p.color.background[2], 1.0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.bindVertexArray(null);
          lr.draw(gl);
          animationRef.current = requestAnimationFrame(render);
          return;
        }

        const program = singlePassProgramsRef.current?.[p.family];
        const uniforms = singlePassUniformsDictRef.current[p.family];
        if (!program || !uniforms) return;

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
          uniforms.u_resolution,
          canvas.width,
          canvas.height
        );
        if (isIFSParams(p)) {
          uploadIFSUniforms(gl, uniforms, p);
        } else if (isAttractorParams(p)) {
          gl.uniform1f(uniforms.u_a, p.equations.a);
          gl.uniform1f(uniforms.u_b, p.equations.b);
          gl.uniform1f(uniforms.u_c, p.equations.c);
          gl.uniform1f(uniforms.u_d, p.equations.d);
        }
        gl.uniform1f(uniforms.u_zoom, p.render.zoom);
        gl.uniform2f(
          uniforms.u_offset,
          p.render.offsetX,
          p.render.offsetY
        );
        gl.uniform1f(uniforms.u_gamma, p.render.gamma);
        gl.uniform1f(uniforms.u_exposure, p.render.exposure);
        gl.uniform3f(
          uniforms.u_background,
          p.color.background[0],
          p.color.background[1],
          p.color.background[2]
        );
        gl.uniform3f(
          uniforms.u_foreground,
          p.color.foreground[0],
          p.color.foreground[1],
          p.color.foreground[2]
        );
        gl.uniform1i(
          uniforms.u_palette,
          PALETTE_INDEX[p.color.palette]
        );
        gl.uniform1i(
          uniforms.u_blendMode,
          BLEND_MODE_INDEX[p.color.blendMode]
        );
        gl.uniform1i(
          uniforms.u_iterations,
          effectiveIterations
        );
        gl.uniform1f(
          uniforms.u_chaos,
          p.preview.chaos
        );
        gl.uniform1f(
          uniforms.u_density,
          p.preview.density
        );
        gl.uniform1i(
          uniforms.u_splatMode,
          SPLAT_MODE_INDEX[p.render.splatMode]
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
      requestAnimationFrame(() => setError(message));
    }
  }, [fallback, isInteractingRef]);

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
          background: 'var(--bg)',
          color: 'var(--error)',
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
