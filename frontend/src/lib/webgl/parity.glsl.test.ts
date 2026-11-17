import { describe, expect, it } from 'vitest';
import { GLSL_ORBIT_TO_SCREEN } from './common.glsl';
import * as clifford from './clifford.glsl';
import * as dejong from './dejong.glsl';
import * as svensson from './svensson.glsl';
import * as gumowskimira from './gumowskimira.glsl';
import * as hopalong from './hopalong.glsl';
import * as ikeda from './ikeda.glsl';
import * as ifs from './ifs.glsl';

const FAMILY_SHADERS = {
  clifford,
  dejong,
  svensson,
  gumowskimira,
  hopalong,
  ikeda,
  ifs,
};

describe('preview/export visual parity contracts', () => {
  it('maps positive orbit Y upward in screen space like the CPU image rows', () => {
    expect(GLSL_ORBIT_TO_SCREEN).toContain(
      'float py = u_resolution.y / 2.0 - (orbit.y * u_zoom + u_offset.y) * u_resolution.y / 4.0;',
    );
  });

  it.each(Object.entries(FAMILY_SHADERS))(
    '%s keeps Gaussian splatting independent from preview-only chaos',
    (_family, shaders) => {
      for (const shader of [shaders.ACCUMULATION_FRAGMENT_SHADER, shaders.SINGLE_PASS_FRAGMENT_SHADER]) {
        expect(shader).toContain('float sigma = 1.0;');
        expect(shader).not.toContain('0.5 + u_chaos * 7.5');
      }
    },
  );

  it.each(Object.entries(FAMILY_SHADERS))(
    '%s shares each orbit sample across pixels instead of reseeding per pixel',
    (_family, shaders) => {
      for (const shader of [shaders.ACCUMULATION_FRAGMENT_SHADER, shaders.SINGLE_PASS_FRAGMENT_SHADER]) {
        expect(shader).not.toContain('hash2(v_uv * 123.456');
      }
    },
  );

  it.each(Object.entries(FAMILY_SHADERS))(
    '%s calibrates Gaussian and binning tone scales independently',
    (_family, shaders) => {
      expect(shaders.SINGLE_PASS_FRAGMENT_SHADER).toContain(
        'u_splatMode == 0 ? 300.0 : 3000.0',
      );
      expect(shaders.SINGLE_PASS_FRAGMENT_SHADER).toContain('u_exposure * toneScale');
    },
  );

  it('uses the same calibrated tone scales for accumulation display', () => {
    expect(clifford.DISPLAY_FRAGMENT_SHADER).toContain(
      'u_splatMode == 0 ? 300.0 : 3000.0',
    );
    expect(clifford.DISPLAY_FRAGMENT_SHADER).toContain('u_exposure * toneScale');
  });
});
