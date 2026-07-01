import type { IFSTransform } from '../../lib/types';

interface TransformProbabilityBarProps {
  transforms: IFSTransform[];
}

export function TransformProbabilityBar({ transforms }: TransformProbabilityBarProps) {
  const sum = transforms.reduce((acc, t) => acc + t.prob, 0) || 1;
  return (
    <div className="ifs-probability-bar" style={{ display: 'flex', height: '6px', background: 'var(--border)', marginBottom: '0.75rem' }}>
      {transforms.map((t, i) => (
        <div
          key={i}
          style={{
            width: `${(t.prob / sum) * 100}%`,
            background: `hsl(${(i * 60) % 360}, 70%, 60%)`,
          }}
          title={`变换 ${i + 1}: ${((t.prob / sum) * 100).toFixed(1)}%`}
        />
      ))}
    </div>
  );
}
