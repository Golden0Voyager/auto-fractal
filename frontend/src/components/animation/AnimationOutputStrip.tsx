import { OutputRecipeFields } from '../ui/OutputRecipeFields';
import type { CliffordParams } from '../../lib/types';

interface AnimationOutputStripProps {
  params: CliffordParams;
  onChange: (path: string, value: unknown) => void;
}

export function AnimationOutputStrip({ params, onChange }: AnimationOutputStripProps) {
  return (
    <div className="animation-output-strip" style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px dashed var(--border)' }}>
      <h3>输出设置</h3>
      <OutputRecipeFields outputRecipe={params.outputRecipe} onChange={onChange} />
    </div>
  );
}
