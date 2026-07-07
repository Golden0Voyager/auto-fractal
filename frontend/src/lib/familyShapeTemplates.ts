import type { IFSTransform, LSystemRule } from './types';

export interface IFSShapeTemplate {
  name: string;
  transforms: IFSTransform[];
}

export interface LSystemShapeTemplate {
  name: string;
  axiom: string;
  rules: LSystemRule[];
  angle: number;
  iterations: number;
}

export const IFS_SHAPE_TEMPLATES: Record<string, IFSShapeTemplate> = {
  barnsleyFern: {
    name: 'Barnsley 蕨',
    transforms: [
      { a: 0.0, b: 0.0, c: 0.0, d: 0.16, e: 0.0, f: 0.0, prob: 0.01 },
      { a: 0.85, b: 0.04, c: -0.04, d: 0.85, e: 0.0, f: 1.6, prob: 0.85 },
      { a: 0.2, b: -0.26, c: 0.23, d: 0.22, e: 0.0, f: 1.6, prob: 0.07 },
      { a: -0.15, b: 0.28, c: 0.26, d: 0.24, e: 0.0, f: 0.44, prob: 0.07 },
    ],
  },
  sierpinskiTriangle: {
    name: 'Sierpinski 三角',
    transforms: [
      { a: 0.5, b: 0.0, c: 0.0, d: 0.5, e: 0.0, f: 0.0, prob: 0.33 },
      { a: 0.5, b: 0.0, c: 0.0, d: 0.5, e: 0.5, f: 0.0, prob: 0.33 },
      { a: 0.5, b: 0.0, c: 0.0, d: 0.5, e: 0.25, f: 0.5, prob: 0.34 },
    ],
  },
  dragonCurve: {
    name: 'Dragon 曲线',
    transforms: [
      { a: 0.5, b: -0.5, c: 0.5, d: 0.5, e: 0.0, f: 0.0, prob: 0.5 },
      { a: -0.5, b: 0.5, c: 0.5, d: 0.5, e: 1.0, f: 0.0, prob: 0.5 },
    ],
  },
};

export const LSYSTEM_SHAPE_TEMPLATES: Record<string, LSystemShapeTemplate> = {
  kochCurve: {
    name: 'Koch 曲线',
    axiom: 'F',
    rules: [{ symbol: 'F', replacement: 'F+F--F+F' }],
    angle: 60,
    iterations: 4,
  },
  sierpinskiArrowhead: {
    name: 'Sierpinski 箭头',
    axiom: 'X',
    rules: [
      { symbol: 'X', replacement: 'YF+XF+Y' },
      { symbol: 'Y', replacement: 'XF-YF-X' },
    ],
    angle: 60,
    iterations: 5,
  },
  fractalPlant: {
    name: '分形植物',
    axiom: 'X',
    rules: [
      { symbol: 'X', replacement: 'F+[[X]-X]-F[-FX]+X' },
      { symbol: 'F', replacement: 'FF' },
    ],
    angle: 25,
    iterations: 5,
  },
  hilbertCurve: {
    name: 'Hilbert 曲线',
    axiom: 'A',
    rules: [
      { symbol: 'A', replacement: '-BF+AFA+FB-' },
      { symbol: 'B', replacement: '+AF-BFB-FA+' },
    ],
    angle: 90,
    iterations: 5,
  },
  dragonCurve: {
    name: 'Dragon 曲线',
    axiom: 'FX',
    rules: [
      { symbol: 'X', replacement: 'X+YF+' },
      { symbol: 'Y', replacement: '-FX-Y' },
    ],
    angle: 90,
    iterations: 9,
  },
};
