import { describe, it, expect } from 'vitest';
import { IFS_PRESETS, LSYSTEM_PRESETS } from './familyPresets';

describe('familyPresets', () => {
  it('IFS presets have probabilities summing to 1', () => {
    for (const [, preset] of Object.entries(IFS_PRESETS)) {
      const sum = preset.transforms.reduce((acc, t) => acc + t.prob, 0);
      expect(Math.abs(sum - 1)).toBeLessThan(0.01);
    }
  });

  it('L-System presets have valid rules', () => {
    for (const [, preset] of Object.entries(LSYSTEM_PRESETS)) {
      expect(preset.axiom.length).toBeGreaterThan(0);
      expect(preset.rules.length).toBeGreaterThan(0);
      for (const rule of preset.rules) {
        expect(rule.symbol.length).toBe(1);
        expect(rule.replacement.length).toBeGreaterThan(0);
      }
    }
  });
});
