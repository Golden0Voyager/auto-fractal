import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FamilySelector } from './FamilySelector';
import type { CliffordParams } from '../../lib/types';

describe('FamilySelector', () => {
  const defaultProps = {
    family: 'clifford' as CliffordParams['family'],
    onFamilyChange: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onRandomize: vi.fn(),
    canUndo: true,
    canRedo: false,
  };

  it('renders family select and action buttons', () => {
    render(<FamilySelector {...defaultProps} />);
    expect(screen.getByLabelText('算法家族')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '撤销' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重做' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '随机生成' })).toBeInTheDocument();
  });

  it('calls onFamilyChange when selection changes', () => {
    render(<FamilySelector {...defaultProps} />);
    fireEvent.change(screen.getByLabelText('算法家族'), { target: { value: 'lsystem' } });
    expect(defaultProps.onFamilyChange).toHaveBeenCalledWith('lsystem');
  });

  it('calls onUndo when undo clicked', () => {
    render(<FamilySelector {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: '撤销' }));
    expect(defaultProps.onUndo).toHaveBeenCalled();
  });
});
