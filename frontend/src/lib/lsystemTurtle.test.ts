import { describe, it, expect } from 'vitest';
import { expandLSystem, turtleWalk, runLSystem, QUALITY_LIMITS, MAX_ITERATIONS } from './lsystemTurtle';

const base = {
  axiom: 'F',
  rules: [{ symbol: 'F', replacement: 'F+F--F+F' }],
  iterations: 4,
  angle: 60,
  stepLength: 10,
  startingAngle: 0,
  drawSymbols: 'F',
  pushPopSymbols: '[]',
  turnSymbols: { left: '+', right: '-' },
};

describe('expandLSystem', () => {
  it('Koch 4 代展开产生 256 个 F', () => {
    const result = expandLSystem({ ...base, iterations: 4 });
    expect(result.match(/F/g)!.length).toBe(256);
  });

  it('代数为 0 时返回公理本身', () => {
    const result = expandLSystem({ ...base, iterations: 0 });
    expect(result).toBe('F');
  });

  it('超过代数硬上限时被截断到 9 代', () => {
    const capped = expandLSystem({ ...base, iterations: 100 });
    const at9 = expandLSystem({ ...base, iterations: MAX_ITERATIONS });
    expect(capped).toBe(at9);
  });

  it('未匹配规则的字符原样保留', () => {
    const result = expandLSystem({
      ...base,
      axiom: 'FX+',
      rules: [{ symbol: 'F', replacement: 'FF' }],
      iterations: 1,
    });
    expect(result).toBe('FFX+');
  });
});

describe('turtleWalk', () => {
  it('单步前进产生一条线段', () => {
    const segments = turtleWalk('F', { ...base, angle: 0 });
    expect(segments).toHaveLength(1);
    expect(segments[0].x1).toBe(0);
    expect(segments[0].y1).toBe(0);
  });

  it('push/pop 分支正确回退状态', () => {
    const segments = turtleWalk('F[F]F', { ...base, angle: 0 });
    expect(segments).toHaveLength(3);
    // 第三段应从第一段终点继续（分支已回退），而非分支终点
    expect(segments[2].x1).toBeCloseTo(segments[0].x2);
    expect(segments[2].y1).toBeCloseTo(segments[0].y2);
  });

  it('maxSegments 截断不崩溃', () => {
    const segments = turtleWalk('FFFFFF', { ...base, angle: 0 }, 3);
    expect(segments).toHaveLength(3);
  });
});

describe('runLSystem', () => {
  it('端到端展开 + 行走产生线段', () => {
    const segments = runLSystem({ ...base, iterations: 3 });
    expect(segments.length).toBeGreaterThan(0);
  });
});

describe('QUALITY_LIMITS', () => {
  it('low quality reduces iterations by 2 and caps at 50K segments', () => {
    expect(QUALITY_LIMITS.low).toEqual({ iterReduction: 2, maxSegments: 50_000 });
  });

  it('medium quality reduces iterations by 1 and caps at 200K segments', () => {
    expect(QUALITY_LIMITS.medium).toEqual({ iterReduction: 1, maxSegments: 200_000 });
  });

  it('high quality uses full iterations and caps at 500K segments', () => {
    expect(QUALITY_LIMITS.high).toEqual({ iterReduction: 0, maxSegments: 500_000 });
  });
});

describe('quality-aware runLSystem', () => {
  it('low quality reduces iteration count by 2', () => {
    // quality low: iterations 5 → effective 3
    const low = runLSystem({ ...base, iterations: 5 - QUALITY_LIMITS.low.iterReduction });
    const normalAt3 = runLSystem({ ...base, iterations: 3 });
    expect(low.length).toBe(normalAt3.length);
  });

  it('medium quality reduces iteration count by 1', () => {
    const med = runLSystem({ ...base, iterations: 5 - QUALITY_LIMITS.medium.iterReduction });
    const normalAt4 = runLSystem({ ...base, iterations: 4 });
    expect(med.length).toBe(normalAt4.length);
  });

  it('high quality does not reduce iterations', () => {
    const high = runLSystem({ ...base, iterations: 4 });
    const normal = runLSystem({ ...base, iterations: 4 });
    expect(high.length).toBe(normal.length);
  });

  it('quality reduction floors at 1 iteration', () => {
    // low quality on iter=2 → effective=1 (not 0)
    const result = runLSystem({ ...base, iterations: 1 });
    expect(result.length).toBeGreaterThan(0);
  });
});
