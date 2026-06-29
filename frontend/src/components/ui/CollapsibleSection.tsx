import { useState } from 'react';

interface CollapsibleSectionProps {
  title: string;
  children: React.ReactNode;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
}

export function CollapsibleSection({
  title,
  children,
  defaultExpanded = true,
  expanded,
  onToggle,
}: CollapsibleSectionProps) {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isExpanded = expanded !== undefined ? expanded : internalExpanded;

  const handleToggle = () => {
    if (onToggle) {
      onToggle();
    } else {
      setInternalExpanded((prev) => !prev);
    }
  };

  return (
    <section className={`panel-section ${isExpanded ? 'expanded' : 'collapsed'}`}>
      <button
        type="button"
        className="section-header"
        onClick={handleToggle}
        aria-expanded={isExpanded}
      >
        <h2>{title}</h2>
        <span className="section-chevron" aria-hidden="true">
          {isExpanded ? '▼' : '▶'}
        </span>
      </button>
      <div className="section-content" hidden={!isExpanded}>{children}</div>
    </section>
  );
}
