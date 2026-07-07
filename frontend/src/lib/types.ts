export interface AttractorEquations {
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface RenderSettings {
  zoom: number;
  offsetX: number;
  offsetY: number;
  gamma: number;
  exposure: number;
  splatMode: 'gaussian' | 'binning';
}

export interface OutputRecipe {
  iterations: number;
  width: number;
  height: number;
  dpi: number;
  format: 'tiff' | 'png';
  colorSpace: 'sRGB' | 'AdobeRGB' | 'DisplayP3';
}

export interface PreviewSettings {
  density: number;
  chaos: number;
  quality: PreviewQuality;
}

export type PreviewQuality = 'draft' | 'balanced' | 'refined';

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'lighten' | 'darken' | 'invert';

export type EasingType =
  | 'linear'
  | 'easeInQuad'
  | 'easeOutQuad'
  | 'easeInOutQuad'
  | 'easeInCubic'
  | 'easeOutCubic'
  | 'easeInOutCubic';

export interface ColorSettings {
  palette: 'inferno' | 'viridis' | 'plasma' | 'magma' | 'custom';
  background: [number, number, number];
  foreground: [number, number, number];
  blendMode: BlendMode;
}

export interface BaseParams {
  version: '1.0.0';
  equations: AttractorEquations;
  render: RenderSettings;
  outputRecipe: OutputRecipe;
  preview: PreviewSettings;
  color: ColorSettings;
}

export interface CliffordSpecific extends BaseParams {
  family: 'clifford';
}

export interface DeJongSpecific extends BaseParams {
  family: 'dejong';
}

export interface SvenssonSpecific extends BaseParams {
  family: 'svensson';
}

export interface GumowskiMiraSpecific extends BaseParams {
  family: 'gumowskimira';
}

export interface HopalongSpecific extends BaseParams {
  family: 'hopalong';
}

export interface IkedaSpecific extends BaseParams {
  family: 'ikeda';
}

export interface IFSTransform {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  prob: number;
}

export interface IFSSpecific {
  family: 'ifs';
  version: '1.0.0';
  transforms: IFSTransform[];
  affineMode?: 'deterministic' | 'random';
  iterations?: number;
  initialX?: number;
  initialY?: number;
  colorByTransform?: boolean;
  render: RenderSettings;
  outputRecipe: OutputRecipe;
  preview: PreviewSettings;
  color: ColorSettings;
}

export interface LSystemRule {
  symbol: string;
  replacement: string;
}

export interface LSystemSpecific {
  family: 'lsystem';
  version: '1.0.0';
  axiom: string;
  rules: LSystemRule[];
  iterations: number;
  angle: number;
  stepLength: number;
  startingAngle: number;
  drawSymbols: string;
  pushPopSymbols: string;
  turnSymbols: { left: string; right: string };
  render: Omit<RenderSettings, 'splatMode'>;
  outputRecipe: OutputRecipe;
  color: ColorSettings;
  preview: PreviewSettings;
  /** 前端独有：预览触发模式，不参与后端序列化 */
  lSystemPreview: LSystemPreviewSettings;
}

export type CliffordParams =
  | CliffordSpecific
  | DeJongSpecific
  | SvenssonSpecific
  | GumowskiMiraSpecific
  | HopalongSpecific
  | IkedaSpecific
  | IFSSpecific
  | LSystemSpecific;

/** 基于方程 a/b/c/d 的吸引子家族（均含 equations / preview / render.splatMode）。 */
export type AttractorParams =
  | CliffordSpecific
  | DeJongSpecific
  | SvenssonSpecific
  | GumowskiMiraSpecific
  | HopalongSpecific
  | IkedaSpecific;

export type AttractorFamily = AttractorParams['family'];

/** 运行时类型守卫：是否为基于方程的吸引子家族。 */
export function isAttractorParams(p: CliffordParams): p is AttractorParams {
  return p.family !== 'ifs' && p.family !== 'lsystem';
}

export function isIFSParams(p: CliffordParams): p is IFSSpecific {
  return p.family === 'ifs';
}

export function isLSystemParams(p: CliffordParams): p is LSystemSpecific {
  return p.family === 'lsystem';
}

/** L-System 实时预览设置（前端独有，不属于参数 schema）。 */
export interface LSystemPreviewSettings {
  /** 重算时机：拖动时实时 / 松手后 / 仅手动触发。 */
  triggerMode: 'drag' | 'release' | 'manual';
  /** 预览精度：低 / 中 / 高。 */
  precision: 'low' | 'medium' | 'high';
}

export interface KeyframeParams {
  equations: AttractorEquations;
  render: Pick<RenderSettings, 'zoom' | 'offsetX' | 'offsetY' | 'gamma' | 'exposure'>;
  color: Pick<ColorSettings, 'background' | 'foreground'>;
  /** IFS keyframe: linearly interpolated transforms (same length across keyframes) */
  ifsTransforms?: IFSTransform[];
  /** L-System keyframe: linearly interpolated angle */
  lsystemAngle?: number;
  /** L-System keyframe: linearly interpolated step length */
  lsystemStepLength?: number;
  /** L-System keyframe: rules are hard-switched at t > 0.5 (string interpolation is meaningless) */
  lsystemRules?: LSystemRule[];
}

export interface Keyframe {
  time: number;
  params: KeyframeParams;
  easing: EasingType;
}

export interface Timeline {
  duration: number;
  fps: number;
  keyframes: Keyframe[];
}

export type FractalParams = CliffordParams;

export type FractalFamily = FractalParams['family'];

export interface VisualAnchor {
  id: string;
  family: FractalFamily;
  name: string;
  params: FractalParams;
}

export interface CreationSnapshot {
  id: string;
  family: FractalFamily;
  name: string;
  params: FractalParams;
  timeline: Timeline | null;
  createdAt: string;
}

/** Backend payload for /api/v1/animation/render (snake_case fields). */
export interface BackendRenderSettings {
  zoom: number;
  offset_x: number;
  offset_y: number;
  gamma: number;
  exposure: number;
  /** L-System render does not include splat_mode. */
  splat_mode?: RenderSettings['splatMode'];
}

/** Backend payload counterpart of {@link OutputRecipe}. */
export interface BackendOutputRecipe {
  iterations: number;
  width: number;
  height: number;
  dpi: number;
  format: OutputRecipe['format'];
  color_space: OutputRecipe['colorSpace'];
}

/** Backend payload counterpart of color settings sent to the animation endpoint. */
export interface BackendColorSettings {
  palette: ColorSettings['palette'];
  blend_mode: BlendMode;
}

/** Backend payload counterpart of {@link KeyframeRender}. */
export interface BackendKeyframeRender {
  zoom: number;
  offset_x: number;
  offset_y: number;
  gamma: number;
  exposure: number;
}

/** Backend payload counterpart of {@link KeyframeParams} (snake_case fields). */
export interface BackendKeyframeParams {
  equations: AttractorEquations;
  render: BackendKeyframeRender;
  color: Pick<ColorSettings, 'background' | 'foreground'>;
  ifs_transforms?: IFSTransform[];
  lsystem_angle?: number;
  lsystem_step_length?: number;
  lsystem_rules?: LSystemRule[];
}

/** Backend payload counterpart of {@link Keyframe}. */
export interface BackendKeyframe {
  time: number;
  params: BackendKeyframeParams;
  easing: EasingType;
}

/** Backend payload counterpart of {@link Timeline}. */
export interface BackendTimeline {
  duration: number;
  fps: number;
  keyframes: BackendKeyframe[];
}

/** Backend payload for /api/v1/animation/render (snake_case fields). */
export interface BackendAnimationRequest {
  family: CliffordParams['family'];
  version: '1.0.0';
  timeline: BackendTimeline;
  render: BackendRenderSettings;
  output_recipe: BackendOutputRecipe;
  color: BackendColorSettings;

  // Additional L-System configuration
  axiom?: string;
  iterations?: number;
  starting_angle?: number;
  draw_symbols?: string;
  push_pop_symbols?: string;
  turn_symbols?: {
    left: string;
    right: string;
  };

  // Additional IFS configuration
  affine_mode?: 'deterministic' | 'random';
  initial_x?: number;
  initial_y?: number;
  color_by_transform?: boolean;
}

export interface SensoryMapping {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  paramPath: string;
}
