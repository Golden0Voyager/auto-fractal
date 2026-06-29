import type { CliffordParams } from '../../lib/types';

interface FamilySelectorProps {
  family: CliffordParams['family'];
  onFamilyChange: (family: CliffordParams['family']) => void;
  onUndo: () => void;
  onRedo: () => void;
  onRandomize: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

const FAMILIES: { value: CliffordParams['family']; label: string }[] = [
  { value: 'clifford', label: 'Clifford 吸引子' },
  { value: 'dejong', label: 'Peter de Jong 吸引子' },
  { value: 'svensson', label: 'Svensson 吸引子' },
  { value: 'gumowskimira', label: 'Gumowski-Mira 吸引子' },
  { value: 'hopalong', label: 'Hopalong 吸引子' },
  { value: 'ikeda', label: 'Ikeda 吸引子' },
  { value: 'ifs', label: 'IFS 迭代函数系统' },
  { value: 'lsystem', label: 'L-System 林氏系统' },
];

export function FamilySelector({
  family,
  onFamilyChange,
  onUndo,
  onRedo,
  onRandomize,
  canUndo,
  canRedo,
}: FamilySelectorProps) {
  return (
    <div className="family-selector">
      <label htmlFor="attractor-family">算法家族</label>
      <select
        id="attractor-family"
        value={family}
        onChange={(event) =>
          onFamilyChange(event.target.value as CliffordParams['family'])
        }
      >
        {FAMILIES.map((f) => (
          <option key={f.value} value={f.value}>
            {f.label}
          </option>
        ))}
      </select>
      <div className="family-actions">
        <button type="button" className="undo-button" onClick={onUndo} disabled={!canUndo} title="撤销">
          撤销
        </button>
        <button type="button" className="redo-button" onClick={onRedo} disabled={!canRedo} title="重做">
          重做
        </button>
        <button type="button" className="randomize-button" onClick={onRandomize}>
          随机生成
        </button>
      </div>
    </div>
  );
}
