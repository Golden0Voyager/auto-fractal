export interface CliffordEquations {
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
}

export interface PreviewSettings {
  density: number;
  chaos: number;
}

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'lighten' | 'darken' | 'invert';

export interface ColorSettings {
  palette: 'inferno' | 'viridis' | 'plasma' | 'magma' | 'custom';
  background: [number, number, number];
  foreground: [number, number, number];
  blendMode: BlendMode;
}

export interface CliffordParams {
  family: 'clifford';
  version: '1.0.0';
  equations: CliffordEquations;
  render: RenderSettings;
  preview: PreviewSettings;
  color: ColorSettings;
}

export interface Preset {
  id: string;
  name: string;
  family: string;
  params: CliffordParams;
  createdAt: string;
}

export interface SensoryMapping {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  paramPath: string;
}
