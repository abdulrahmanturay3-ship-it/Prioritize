import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, ShieldCheck } from 'lucide-react';
import type { RecoveryOption } from '../../domain/types';
import { BottomSheet } from '../primitives/BottomSheet';
import { CharlieBlue } from '../CharlieBlue';

interface RecoverySheetProps {
  open: boolean;
  onClose: () => void;
  options: RecoveryOption[];
  isOnline: boolean;
  applying: boolean;
  onApplyOption: (option: RecoveryOption) => Promise<void>;
}

export const RecoverySheet: React.FC<RecoverySheetProps> = ({
  open,
  onClose,
  options,
  isOnline,
  applying,
  onApplyOption,
}) => {
  const [selectedId, setSelectedId] = useState<string>('');

  useEffect(() => {
    if (options.length > 0) {
      const rec = options.find((o) => o.recommended) ?? options[0];
      setSelectedId(rec.id);
    }
  }, [options, open]);

  const selected = options.find((o) => o.id === selectedId) ?? options[0] ?? null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Fix My Day"
      badgeText="Easy Undo"
      maxWidthClass="lg:max-w-[560px]"
      footer={
        selected ? (
          <div className="space-y-1.5">
            <button
              type="button"
              disabled={!isOnline || applying}
              data-testid="recovery-sheet-apply-btn"
              onClick={() => onApplyOption(selected)}
              className="w-full min-h-[46px] bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] disabled:opacity-50 text-[#1A1B2E] font-extrabold text-sm py-2.5 rounded-2xl border-b-[3px] border-[#D49D1F] shadow-sm transition cursor-pointer"
            >
              {applying ? 'Updating your day...' : 'Use This Plan'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[40px] text-xs font-bold text-[#52546E] dark:text-[#A9AECA] hover:text-[#1A1B2E] dark:hover:text-white py-1.5 rounded-full transition cursor-pointer"
            >
              Keep Current Plan
            </button>
          </div>
        ) : undefined
      }
    >
      {!selected ? (
        <div className="space-y-4 text-center py-4">
          <p className="text-sm font-bold text-[#1A1B2E] dark:text-white">
            Nothing overlaps right now.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] bg-[#ECE9FF] dark:bg-[#26294B] text-[#5552D6] dark:text-[#C5BEFF] font-bold text-xs px-5 py-2.5 rounded-full cursor-pointer"
          >
            Close
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Calm Charlie Rescue Header */}
          <div className="rounded-[18px] bg-[#F7F6FF] dark:bg-[#1C1F38] border border-[#E8E6F5] dark:border-[#2F335C] p-3.5 flex items-center gap-3.5">
            <div className="shrink-0">
              <CharlieBlue
                size={46}
                mood="empathy"
                interactive={false}
                ariaLabel="Charlie Blue helper"
              />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#5552D6] dark:text-[#B5ACFF]">
                Charlie&apos;s Easy Fix
              </div>
              <p className="text-xs text-[#52546E] dark:text-[#C0C5E0] leading-snug mt-0.5">
                Moves tasks around your meetings and keeps your top task safe. You can Undo in 1 tap.
              </p>
            </div>
          </div>

          {/* Clear 3-part Executive Diff Card */}
          <div className="rounded-[20px] border border-[#E8E6F5] dark:border-[#2E3259] divide-y divide-[#F0EFFA] dark:divide-[#272A4B] bg-white dark:bg-[#17192E] overflow-hidden">
            <div className="p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#767894] dark:text-[#989CC0]">
                What moves
              </div>
              <div className="text-sm font-bold text-[#1A1B2E] dark:text-white mt-0.5 leading-snug">
                {selected.explanation.whatChanged}
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#767894] dark:text-[#989CC0]">
                Why
              </div>
              <div className="text-sm font-medium text-[#1A1B2E] dark:text-[#E2E5F8] mt-0.5 leading-snug">
                {selected.explanation.why}
              </div>
            </div>

            <div className="p-3.5 bg-[#FCFCFF] dark:bg-[#1B1E36]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#767894] dark:text-[#989CC0]">
                Protected
              </div>
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1A1B2E] dark:text-white mt-0.5">
                <ShieldCheck
                  className="w-4 h-4 text-[#1E7A4F] dark:text-[#5BD19A] shrink-0"
                  strokeWidth={2.2}
                />
                <span>{selected.explanation.whatWasProtected}</span>
              </div>
            </div>
          </div>

          {/* Honest Infeasibility Notice if applicable */}
          {selected.infeasibilityKind !== 'NONE' && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#FFF3D6] dark:bg-[#2D2414] border border-[#F5E4B8] dark:border-[#5C481E] p-3 text-xs text-[#9C5C0E] dark:text-[#FBC94A]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {selected.infeasibilityKind === 'PROVEN_CAPACITY_INFEASIBLE'
                  ? 'You have more tasks than free time left today. Moving one smaller task to Tomorrow keeps your evening free.'
                  : 'Your free times are shorter than this task. Splitting it into smaller parts or moving it to Tomorrow makes it fit.'}
              </span>
            </div>
          )}

          {/* Ranked Rescue Options */}
          <div className="space-y-2" role="radiogroup" aria-label="Choose a rescue option">
            {options.map((opt) => {
              const active = opt.id === selected.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedId(opt.id)}
                  className={`w-full text-left rounded-2xl p-3.5 flex items-center justify-between gap-3 transition cursor-pointer ${
                    active
                      ? 'border-2 border-[#5552D6] dark:border-[#8D82FF] bg-[#F7F6FF] dark:bg-[#202344]'
                      : 'border border-[#E8E6F5] dark:border-[#2E3259] bg-white dark:bg-[#17192E] hover:border-[#C7C4F0] dark:hover:border-[#494E87]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#1A1B2E] dark:text-white leading-snug">
                      {opt.title}
                    </div>
                    <div
                      className={`text-xs font-semibold mt-0.5 ${
                        opt.recommended
                          ? 'text-[#5552D6] dark:text-[#B5ACFF]'
                          : opt.isAdvisoryOnly
                            ? 'text-[#B86E14] dark:text-[#FBC94A]'
                            : 'text-[#52546E] dark:text-[#A9AECA]'
                      }`}
                    >
                      {opt.recommended ? `Best choice · ${opt.subtitle}` : opt.subtitle}
                    </div>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#5552D6] text-white'
                        : 'border-2 border-[#D8D6EC] dark:border-[#43487A] bg-white dark:bg-[#17192E]'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </BottomSheet>
  );
};
