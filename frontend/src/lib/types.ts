export interface AttractorEquations {
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface RenderSettings {
  iterations: number;
  width: number;
  height: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  gamma: number;
  exposure: number;
  format: 'tiff' | 'png';
  splatMode: 'gaussian' | 'binning';
}

export interface PreviewSettings {
  density: number;
  chaos: number;
}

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

export type CliffordParams =
  | CliffordSpecific
  | DeJongSpecific
  | SvenssonSpecific
  | GumowskiMiraSpecific
  | HopalongSpecific
  | IkedaSpecific;

export interface KeyframeParams {
  equations: AttractorEquations;
  render: Pick<RenderSettings, 'zoom' | 'offsetX' | 'offsetY' | 'gamma' | 'exposure'>;
  color: Pick<ColorSettings, 'background' | 'foreground'>;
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

export interface Preset {
  id: string;
  name: string;
  family: string;
  params: CliffordParams;
  isAnimation?: boolean;
  timeline?: Timeline;
  createdAt: string;
}

export interface AnimationPreset extends Preset {
  isAnimation: true;
  timeline: Timeline;
}

export type AnyPreset = Preset | AnimationPreset;

export interface AnimationRequest {
  family: CliffordParams['family'];
  version: '1.0.0';
  timeline: Timeline;
  render: RenderSettings;
  color: Pick<ColorSettings, 'palette' | 'blendMode'>;
}

export interface SensoryMapping {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  paramPath: string;
}
