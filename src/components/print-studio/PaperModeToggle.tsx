import React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { LabelFinish, PrintQuality, SheetMode } from '../../types/print';
import { SHEET_CONFIGS } from '../../utils/bookGeometry';
import { BottomSheet } from '../layout/BottomSheet';

export const PaperFormatIcon: React.FC<{
  mode: SheetMode;
  active?: boolean;
  size?: 'sm' | 'md';
}> = ({ mode, active = false, size = 'md' }) => {
  const stroke = active ? 'var(--accent-primary)' : 'var(--ink-secondary)';
  const fill = active ? 'rgba(184, 93, 59, 0.22)' : 'rgba(107, 98, 89, 0.14)';
  const cls = size === 'sm' ? 'h-5 w-4 shrink-0' : 'h-8 w-6 shrink-0';

  if (mode === '4x6') {
    return (
      <svg viewBox="0 0 24 32" className={cls} aria-hidden="true">
        <rect
          x="2"
          y="2"
          width="20"
          height="28"
          rx="2.5"
          fill="var(--bg-surface)"
          stroke={stroke}
          strokeWidth="1.5"
        />
        <rect x="4.5" y="4.5" width="15" height="9.5" rx="1.2" fill={fill} stroke={stroke} strokeWidth="1" />
        <line x1="3.5" y1="16" x2="20.5" y2="16" stroke={stroke} strokeWidth="1.2" strokeDasharray="2 1.8" />
        <rect x="4.5" y="18" width="15" height="9.5" rx="1.2" fill={fill} stroke={stroke} strokeWidth="1" />
      </svg>
    );
  }

  const rows = mode === 'letter-10up' ? 5 : 4;
  const cellH = rows === 5 ? 3.8 : 4.9;
  const gapY = rows === 5 ? 1.2 : 1.4;
  const startY = rows === 5 ? 3.8 : 4.1;

  return (
    <svg viewBox="0 0 24 32" className={cls} aria-hidden="true">
      <rect
        x="2"
        y="1.5"
        width="20"
        height="29"
        rx="2"
        fill="var(--bg-surface)"
        stroke={stroke}
        strokeWidth="1.5"
      />
      {Array.from({ length: rows }, (_, r) => {
        const y = startY + r * (cellH + gapY);
        return (
          <g key={r}>
            <rect x="4.5" y={y} width="6.5" height={cellH} rx="0.9" fill={fill} stroke={stroke} strokeWidth="0.9" />
            <rect x="13" y={y} width="6.5" height={cellH} rx="0.9" fill={fill} stroke={stroke} strokeWidth="0.9" />
          </g>
        );
      })}
    </svg>
  );
};

interface PaperModePillProps {
  mode: SheetMode;
  onClick: () => void;
}

export const PaperModePill: React.FC<PaperModePillProps> = ({ mode, onClick }) => {
  const { printQuality, labelFinish } = useStudio();
  const cfg = SHEET_CONFIGS[mode];
  const detailShort =
    labelFinish === 'matte'
      ? 'Matte'
      : labelFinish === 'glossy'
        ? 'Glossy'
        : printQuality === 'best'
          ? 'Best'
          : 'Normal';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Paper and quality: ${cfg.plainLabel}, ${detailShort}. Change paper or quality`}
      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-[#F2E2DA]/40 active:scale-[0.98]"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        color: 'var(--ink-primary)',
      }}
    >
      <PaperFormatIcon mode={mode} active size="sm" />
      <span>
        {cfg.shortPlainLabel} · {detailShort}
      </span>
      <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--ink-secondary)' }} aria-hidden="true" />
    </button>
  );
};

interface PaperModeSheetProps {
  open: boolean;
  onClose: () => void;
  mode: SheetMode;
  onChangeMode: (mode: SheetMode) => void;
}

const FORMAT_ORDER: SheetMode[] = ['avery-94237', 'letter-10up', '4x6'];

const QUALITY_OPTIONS: Array<{ id: PrintQuality; label: string; sub: string }> = [
  { id: 'best', label: 'Best', sub: 'Crisp photo ink' },
  { id: 'normal', label: 'Normal', sub: 'Faster everyday' },
];

const FINISH_OPTIONS: Array<{ id: LabelFinish; label: string }> = [
  { id: 'plain', label: 'Plain' },
  { id: 'matte', label: 'Matte' },
  { id: 'glossy', label: 'Glossy' },
];

export const PaperModeSheet: React.FC<PaperModeSheetProps> = ({
  open,
  onClose,
  mode,
  onChangeMode,
}) => {
  const { printQuality, setPrintQuality, labelFinish, setLabelFinish } = useStudio();

  const stickyFooter = (
    <button
      type="button"
      onClick={onClose}
      className="flex min-h-[48px] w-full items-center justify-center rounded-2xl px-4 text-sm font-bold text-white transition-transform active:scale-[0.98]"
      style={{ backgroundColor: 'var(--accent-primary)' }}
    >
      Done
    </button>
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Sticker Paper & Quality"
      subtitle="Matches the sheets loaded in your printer"
      stickyFooter={stickyFooter}
    >
      <div className="space-y-5">
        {/* Paper Size */}
        <section aria-label="Paper size" className="space-y-2">
          <p
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Paper Size
          </p>
          <div className="space-y-2">
            {FORMAT_ORDER.map((id) => {
              const cfg = SHEET_CONFIGS[id];
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeMode(id)}
                  className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99]"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  }}
                >
                  <PaperFormatIcon mode={id} active={active} size="md" />

                  <div className="min-w-0 flex-1">
                    <p
                      className="text-[13.5px] font-semibold leading-tight"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {cfg.plainLabel}
                    </p>
                    <p
                      className="mt-0.5 text-[11.5px] leading-snug"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      {cfg.description}
                    </p>
                    <p
                      className="font-mono-stamp mt-1 text-[10px] tracking-wide"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      {cfg.skuTag}
                    </p>
                  </div>

                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
                    style={{
                      backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                      color: '#FFFDF9',
                    }}
                    aria-hidden="true"
                  >
                    {active && <Check className="h-3.5 w-3.5" strokeWidth={2.6} />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Print Quality */}
        <section aria-label="Print quality" className="space-y-2">
          <p
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Print Quality
          </p>
          <div
            className="grid grid-cols-2 gap-1.5 rounded-xl border p-1"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            {QUALITY_OPTIONS.map((opt) => {
              const active = printQuality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPrintQuality(opt.id)}
                  className="min-h-[48px] rounded-lg px-3 py-1.5 text-left transition-all"
                  style={{
                    backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                    color: active ? 'var(--accent-sage-ink)' : 'var(--ink-secondary)',
                    boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                  }}
                >
                  <p className="text-[13px] font-semibold leading-tight">{opt.label}</p>
                  <p className="text-[11px] opacity-85">{opt.sub}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Label Finish */}
        <section aria-label="Label finish" className="space-y-2">
          <p
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Label Finish
          </p>
          <div
            className="grid grid-cols-3 gap-1.5 rounded-xl border p-1"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            {FINISH_OPTIONS.map((opt) => {
              const active = labelFinish === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLabelFinish(opt.id)}
                  className="flex min-h-[48px] items-center justify-center rounded-lg px-2 py-1.5 text-center text-[13px] font-semibold transition-all"
                  style={{
                    backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                    color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                    boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </BottomSheet>
  );
};
