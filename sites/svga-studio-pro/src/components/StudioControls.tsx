import React from 'react';

interface StudioSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  format?: (val: number) => string;
  onChange: (val: number) => void;
}

export const StudioSlider: React.FC<StudioSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  format,
  onChange,
}) => {
  const display = format ? format(value) : `${value}${suffix}`;
  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(0.0001, max - min)) * 100));

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-400 truncate">{label}</span>
        <span className="font-mono tabular-nums text-slate-200 shrink-0">{display}</span>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{
          background: `linear-gradient(to right, #3b82f6 0%, #3b82f6 ${pct}%, #262936 ${pct}%, #262936 100%)`,
        }}
        className="studio-slider w-full block"
      />
    </div>
  );
};

interface StudioToggleBtnProps {
  label: string;
  active: boolean;
  onClick: () => void;
  showDot?: boolean;
}

export const StudioToggleBtn: React.FC<StudioToggleBtnProps> = ({
  label,
  active,
  onClick,
  showDot = false,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`relative h-8 px-2.5 rounded-md text-[11.5px] font-medium border transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center ${
      active
        ? 'bg-[#202d4a] border-[#3b82f6] text-white'
        : 'bg-[#1a1c24] border-[#272a36] text-slate-300 hover:bg-[#222530] hover:text-white'
    }`}
  >
    <span>{label}</span>
    {showDot && active && (
      <span
        aria-hidden="true"
        className="w-1.5 h-1.5 rounded-full bg-rose-500 absolute top-1 right-1"
      />
    )}
  </button>
);
