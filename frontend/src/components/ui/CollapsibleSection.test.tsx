import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CollapsibleSection } from './CollapsibleSection';

describe('CollapsibleSection', () => {
  it('renders title and children when expanded', () => {
    render(
      <CollapsibleSection title="测试区块" defaultExpanded>
        <div data-testid="child">内容</div>
      </CollapsibleSection>,
    );
    expect(screen.getByText('测试区块')).toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeVisible();
  });

  it('hides children when collapsed', () => {
    render(
      <CollapsibleSection title="测试区块" defaultExpanded={false}>
        <div data-testid="child">内容</div>
      </CollapsibleSection>,
    );
    expect(screen.getByTestId('child')).not.toBeVisible();
  });

  it('calls onToggle when header is clicked', () => {
    const onToggle = vi.fn();
    render(
      <CollapsibleSection title="测试区块" expanded onToggle={onToggle}>
        <div>内容</div>
      </CollapsibleSection>,
    );
    fireEvent.click(screen.getByRole('button', { name: /测试区块/ }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
