import { render, screen } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useRef } from 'react';
import { WebGLCanvas } from './WebGLCanvas';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';

const createMockGl = () => {
  const createObject = () => ({} as unknown as WebGLShader);

  return {
    createShader: vi.fn(createObject),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => true),
    getShaderInfoLog: vi.fn(() => ''),
    deleteShader: vi.fn(),
    createProgram: vi.fn(createObject),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    bindAttribLocation: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(() => ''),
    deleteProgram: vi.fn(),
    useProgram: vi.fn(),
    getUniformLocation: vi.fn(() => ({}) as WebGLUniformLocation),
    uniform1f: vi.fn(),
    uniform1i: vi.fn(),
    uniform2f: vi.fn(),
    uniform3f: vi.fn(),
    createBuffer: vi.fn(createObject),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    createVertexArray: vi.fn(createObject),
    bindVertexArray: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    createTexture: vi.fn(createObject),
    texImage2D: vi.fn(),
    texParameteri: vi.fn(),
    bindTexture: vi.fn(),
    activeTexture: vi.fn(),
    createFramebuffer: vi.fn(createObject),
    bindFramebuffer: vi.fn(),
    framebufferTexture2D: vi.fn(),
    checkFramebufferStatus: vi.fn(() => 0x8cd5), // FRAMEBUFFER_COMPLETE
    getExtension: vi.fn(() => ({})), // EXT_color_buffer_float available
    viewport: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    enable: vi.fn(),
    disable: vi.fn(),
    blendFunc: vi.fn(),
    drawArrays: vi.fn(),
    deleteFramebuffer: vi.fn(),
    deleteTexture: vi.fn(),
    requestAnimationFrame: vi.fn((cb) => setTimeout(cb, 0)),
    TEXTURE0: 0x84c0,
    TEXTURE_2D: 0x0de1,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88e4,
    FLOAT: 0x1406,
    TRIANGLES: 0x0004,
    FRAMEBUFFER: 0x8d40,
    COLOR_BUFFER_BIT: 0x00004000,
    BLEND: 0x0be2,
    ONE: 1,
    RGBA32F: 0x8814,
    RGBA: 0x1908,
    FRAMEBUFFER_COMPLETE: 0x8cd5,
  } as unknown as WebGL2RenderingContext;
};

describe('WebGLCanvas', () => {
  const originalGetContext = HTMLCanvasElement.prototype.getContext;

  beforeEach(() => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() =>
      createMockGl()
    ) as unknown as typeof originalGetContext;
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
  });

  it('renders a canvas element', () => {
    render(<WebGLCanvas params={DEFAULT_PARAMS} />);
    const canvas = screen.getByRole('img', { name: '分形实时预览' });
    expect(canvas).toBeInTheDocument();
  });

  it('renders with preview quality set to draft without throwing', () => {
    const draftParams = {
      ...DEFAULT_PARAMS,
      preview: { ...DEFAULT_PARAMS.preview, quality: 'draft' as const },
    };
    expect(() => render(<WebGLCanvas params={draftParams} />)).not.toThrow();
  });

  it('renders with preview quality set to balanced without throwing', () => {
    const balancedParams = {
      ...DEFAULT_PARAMS,
      preview: { ...DEFAULT_PARAMS.preview, quality: 'balanced' as const },
    };
    expect(() => render(<WebGLCanvas params={balancedParams} />)).not.toThrow();
  });

  it('renders with preview quality set to refined without throwing', () => {
    const refinedParams = {
      ...DEFAULT_PARAMS,
      preview: { ...DEFAULT_PARAMS.preview, quality: 'refined' as const },
    };
    expect(() => render(<WebGLCanvas params={refinedParams} />)).not.toThrow();
  });

  it('renders with interaction ref set to true without throwing', () => {
    function Wrapper() {
      const isInteractingRef = useRef(true);
      return <WebGLCanvas params={DEFAULT_PARAMS} isInteractingRef={isInteractingRef} />;
    }
    expect(() => render(<Wrapper />)).not.toThrow();
  });
});
