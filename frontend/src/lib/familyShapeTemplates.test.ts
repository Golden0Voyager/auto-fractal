import { describe, it, expect } from 'vitest';
import { IFS_SHAPE_TEMPLATES, LSYSTEM_SHAPE_TEMPLATES } from './familyShapeTemplates';

describe('familyShapeTemplates', () => {
  it('IFS shape templates have probabilities summing to 1', () => {
    for (const [, template] of Object.entries(IFS_SHAPE_TEMPLATES)) {
      const sum = template.transforms.reduce((acc, t) => acc + t.prob, 0);
      expect(Math.abs(sum - 1)).toBeLessThan(0.01);
    }
  });

  it('L-System shape templates have valid rules', () => {
    for (const [, template] of Object.entries(LSYSTEM_SHAPE_TEMPLATES)) {
      expect(template.axiom.length).toBeGreaterThan(0);
      expect(template.rules.length).toBeGreaterThan(0);
      for (const rule of template.rules) {
        expect(rule.symbol.length).toBe(1);
        expect(rule.replacement.length).toBeGreaterThan(0);
      }
    }
  });
});
