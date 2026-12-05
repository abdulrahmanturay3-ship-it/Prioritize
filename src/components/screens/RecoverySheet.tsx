import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Lock } from 'lucide-react';
import type { RecoveryOption } from '../../domain/types';
import { BottomSheet } from '../primitives/BottomSheet';
import { EditorialArtwork } from '../artwork/BrandIllustrations';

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
      title="Reschedule Plan"
      badgeText="Simple"
      maxWidthClass="lg:max-w-[560px]"
      footer={
        selected ? (
          <div className="space-y-1.5">
            <button
              type="button"
              disabled={!isOnline || applying}
              onClick={() => onApplyOption(selected)}
              className="w-full min-h-[46px] bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] disabled:opacity-50 text-[#1A1B2E] font-extrabold text-sm py-2.5 rounded-2xl border-b-[3px] border-[#D49D1F] shadow-sm transition"
            >
              {applying ? 'Updating plan...' : 'Use This Plan'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[36px] text-xs font-bold text-[#52546E] hover:text-[#1A1B2E] py-1.5 rounded-full transition"
            >
              Keep Current Plan
            </button>
          </div>
        ) : undefined
      }
    >
      {!selected ? (
        <div className="space-y-4 text-center py-4">
          <p className="text-sm font-bold text-[#1A1B2E]">Nothing is overlapping right now.</p>
          <button
            type="button"
            onClick={onClose}
            className="bg-[#ECE9FF] text-[#5552D6] font-bold text-xs px-5 py-2.5 rounded-full"
          >
            Close
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Calm Recovery Visual Header */}
          <div className="rounded-[18px] bg-[#F7F6FF] border border-[#E8E6F5] p-3 flex items-center gap-3.5">
            <EditorialArtwork
              scene="recovery"
              className="w-20 h-16 rounded-xl shrink-0 border border-[#E0DCFA]"
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#5552D6]">Easy Schedule Fix</div>
              <p className="text-xs text-[#52546E] leading-snug mt-0.5">
                Moving flexible tasks around your busy times so nothing overlaps.
              </p>
            </div>
          </div>

          {/* Clear 4-part Explanation Card */}
          <div className="rounded-[20px] border border-[#E8E6F5] divide-y divide-[#F0EFFA] bg-white overflow-hidden">
            <div className="p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#767894]">
                What changes
              </div>
              <div className="text-sm font-bold text-[#1A1B2E] mt-0.5 leading-snug">
                {selected.explanation.whatChanged}
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#767894]">
                Why
              </div>
              <div className="text-sm font-medium text-[#1A1B2E] mt-0.5 leading-snug">
                {selected.explanation.why}
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#767894]">
                Kept safe
              </div>
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1A1B2E] mt-0.5">
                <Lock className="w-3.5 h-3.5 text-[#5552D6] shrink-0" strokeWidth={2.2} />
                <span>{selected.explanation.whatWasProtected}</span>
              </div>
            </div>

            <div className="p-3.5 bg-[#FCFCFF]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#767894]">
                Next step
              </div>
              <div className="text-xs font-medium text-[#52546E] mt-0.5">
                {selected.explanation.whatCanIDo}
              </div>
            </div>
          </div>

          {/* Honest Infeasibility Notice if applicable */}
          {selected.infeasibilityKind !== 'NONE' && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#FFF3D6] border border-[#F5E4B8] p-3 text-xs text-[#B86E14]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {selected.infeasibilityKind === 'PROVEN_CAPACITY_INFEASIBLE'
                  ? 'Today has more tasks than free time. Moving one to tomorrow or finishing a bit later will make it fit.'
                  : 'Your open time slots are smaller than this task. Splitting it into two parts or moving it to tomorrow solves it.'}
              </span>
            </div>
          )}

          {/* Ranked Recovery Candidates */}
          <div className="space-y-2" role="radiogroup" aria-label="Choose a plan option">
            {options.map((opt) => {
              const active = opt.id === selected.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedId(opt.id)}
                  className={`w-full text-left rounded-2xl p-3.5 flex items-center justify-between gap-3 transition ${
                    active
                      ? 'border-2 border-[#5552D6] bg-[#F7F6FF]'
                      : 'border border-[#E8E6F5] bg-white hover:border-[#C7C4F0]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#1A1B2E] leading-snug">{opt.title}</div>
                    <div
                      className={`text-xs font-semibold mt-0.5 ${
                        opt.recommended
                          ? 'text-[#5552D6]'
                          : opt.isAdvisoryOnly
                            ? 'text-[#B86E14]'
                            : 'text-[#52546E]'
                      }`}
                    >
                      {opt.recommended ? `Best fit · ${opt.subtitle}` : opt.subtitle}
                    </div>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#5552D6] text-white'
                        : 'border-2 border-[#D8D6EC] bg-white'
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
