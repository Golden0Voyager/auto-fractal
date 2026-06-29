import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ShapeParamsPanel } from './ShapeParamsPanel';
import { DEFAULT_PARAMS, getDefaultParams } from '../../lib/paramBridge';
import type { CliffordParams } from '../../lib/types';

describe('ShapeParamsPanel', () => {
  it('renders attractor editor for clifford', () => {
    render(
      <ShapeParamsPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />
    );
    expect(screen.getByText('a')).toBeInTheDocument();
  });

  it('renders ifs editor for ifs', () => {
    const params = getDefaultParams('ifs') as CliffordParams;
    render(
      <ShapeParamsPanel params={params} onChange={vi.fn()} />
    );
    expect(screen.getByText(/\d+\s*个仿射变换/)).toBeInTheDocument();
  });

  it('renders lsystem editor for lsystem', () => {
    const params = getDefaultParams('lsystem') as CliffordParams;
    render(
      <ShapeParamsPanel params={params} onChange={vi.fn()} />
    );
    expect(screen.getByText('代数')).toBeInTheDocument();
  });
});
