import { ChevronLeft, ChevronRight } from 'lucide-react';

interface HorizontalScrollArrowButtonProps {
  direction: 'left' | 'right';
  visible: boolean;
  onClick: () => void;
  title?: string;
  size?: 'sm' | 'md';
}

export function HorizontalScrollArrowButton({
  direction,
  visible,
  onClick,
  title,
  size = 'sm',
}: HorizontalScrollArrowButtonProps) {
  if (!visible) return null;

  const dim = size === 'md' ? 28 : 26;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={title}
      aria-label={title || (direction === 'left' ? 'Scroll left' : 'Scroll right')}
      className="mt-hscroll-arrow"
      style={{
        width: `${dim}px`,
        height: `${dim}px`,
        minWidth: `${dim}px`,
        borderRadius: '8px',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        background: 'rgba(18, 19, 28, 0.92)',
        color: '#cbd5e1',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        flexShrink: 0,
        padding: 0,
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.38)',
        transition: 'border-color 0.15s ease, background 0.15s ease, color 0.15s ease',
      }}
    >
      {direction === 'left' ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
    </button>
  );
}
