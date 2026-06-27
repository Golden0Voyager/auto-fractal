// L-System turtle 解释器：字符串重写 + turtle graphics。
// 纯 CPU 计算，输出线段数组供 WebGL gl.LINES 渲染。
// 防卡死：线段硬上限 500K，展开字符串硬上限 ~10M 字符，代数硬上限 9。

export interface LSystemParams {
  axiom: string;
  rules: Array<{ symbol: string; replacement: string }>;
  iterations: number;
  angle: number;
  stepLength: number;
  startingAngle: number;
  drawSymbols: string;
  pushPopSymbols: string;
  turnSymbols: { left: string; right: string };
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const MAX_SEGMENTS = 500_000;
export const MAX_STRING_LENGTH = 10_000_000; // ~10MB 安全上限
export const MAX_ITERATIONS = 9; // 代数硬上限，与后端一致

/**
 * 按规则重复重写公理字符串。超出长度上限或代数上限时提前停止，绝不崩溃。
 */
export function expandLSystem(params: LSystemParams): string {
  const { axiom, rules } = params;
  const iterations = Math.min(Math.max(params.iterations, 0), MAX_ITERATIONS);
  const ruleMap = new Map(rules.map((r) => [r.symbol, r.replacement]));
  let current = axiom;

  for (let i = 0; i < iterations; i++) {
    let next = '';
    for (const ch of current) {
      next += ruleMap.get(ch) ?? ch;
      if (next.length > MAX_STRING_LENGTH) break;
    }
    current = next;
    if (current.length > MAX_STRING_LENGTH) break;
  }

  return current;
}

/**
 * 解释展开后的字符串，沿途生成线段。
 * 维护位置与朝向，push/pop 用栈保存分支状态；超出线段上限时截断。
 */
export function turtleWalk(
  expanded: string,
  params: LSystemParams,
  maxSegments = MAX_SEGMENTS,
): Segment[] {
  const { angle, stepLength, startingAngle, drawSymbols, pushPopSymbols, turnSymbols } = params;
  const drawSet = new Set(drawSymbols);
  const pushCh = pushPopSymbols[0] ?? '[';
  const popCh = pushPopSymbols[1] ?? ']';

  let x = 0;
  let y = 0;
  let heading = startingAngle;
  const stack: Array<[number, number, number]> = [];
  const segments: Segment[] = [];

  for (const ch of expanded) {
    if (ch === turnSymbols.left) {
      heading += angle;
    } else if (ch === turnSymbols.right) {
      heading -= angle;
    } else if (ch === pushCh) {
      stack.push([x, y, heading]);
    } else if (ch === popCh && stack.length > 0) {
      [x, y, heading] = stack.pop()!;
    } else if (drawSet.has(ch)) {
      const radH = (heading * Math.PI) / 180;
      const nx = x + stepLength * Math.cos(radH);
      const ny = y + stepLength * Math.sin(radH);
      segments.push({ x1: x, y1: y, x2: nx, y2: ny });
      x = nx;
      y = ny;
      if (segments.length >= maxSegments) break;
    }
  }

  return segments;
}

/**
 * 入口：展开 + turtle 行走，返回线段数组。
 */
export function runLSystem(params: LSystemParams): Segment[] {
  const expanded = expandLSystem(params);
  return turtleWalk(expanded, params);
}
