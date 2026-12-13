import React, { useState } from 'react';
import { Bug, CheckCircle2, FileText, Lightbulb, Mail, MessageSquare, Shield } from 'lucide-react';
import { OFFICIAL_APP_EMAIL } from '../domain/appRoutes';
import { BottomSheet } from './primitives/BottomSheet';

interface LegalSheetProps {
  open: boolean;
  initialTab?: 'privacy' | 'terms';
  onClose: () => void;
}

export const LegalSheet: React.FC<LegalSheetProps> = ({
  open,
  initialTab = 'privacy',
  onClose,
}) => {
  const [tab, setTab] = useState<'privacy' | 'terms'>(initialTab);

  React.useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={tab === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
      subtitle="Clear, plain-English terms for your data and account."
    >
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Legal documents"
          className="grid grid-cols-2 gap-1 bg-[#F2F0FB] p-1 rounded-xl"
        >
          <button
            id="legal-tab-privacy"
            type="button"
            role="tab"
            aria-selected={tab === 'privacy'}
            aria-controls="legal-panel"
            onClick={() => setTab('privacy')}
            className={`min-h-[44px] sm:min-h-[36px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              tab === 'privacy'
                ? 'bg-white text-[#4332C8] shadow-2xs'
                : 'text-[#52546E] hover:text-[#1A1B2E]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Privacy Policy</span>
          </button>
          <button
            id="legal-tab-terms"
            type="button"
            role="tab"
            aria-selected={tab === 'terms'}
            aria-controls="legal-panel"
            onClick={() => setTab('terms')}
            className={`min-h-[44px] sm:min-h-[36px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              tab === 'terms'
                ? 'bg-white text-[#4332C8] shadow-2xs'
                : 'text-[#52546E] hover:text-[#1A1B2E]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Terms of Service</span>
          </button>
        </div>

        <div id="legal-panel" role="tabpanel" aria-labelledby={`legal-tab-${tab}`}>
        {tab === 'privacy' ? (
          <div className="space-y-3 text-xs text-[#52546E] leading-relaxed">
            <div>
              <h3 className="text-sm font-extrabold text-[#1A1B2E]">1. What We Store</h3>
              <p className="mt-1">
                Prioritize stores only the data you create: your account email, display name,
                tasks, custom lists, repeating reminders, and alarm preferences.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#1A1B2E]">2. How Your Data Is Used</h3>
              <p className="mt-1">
                Your schedule is used solely to display your daily timeline, run your focus timer,
                and deliver reminders you opt into. We never sell your personal data or show
                third-party ads.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#1A1B2E]">3. Payments &amp; Security</h3>
              <p className="mt-1">
                Subscriptions are processed securely by Stripe. Prioritize never sees or stores your
                credit card number. All sign-ins use Google Firebase Authentication.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#1A1B2E]">4. Export, Deletion &amp; Contact</h3>
              <p className="mt-1">
                You can export your complete data as JSON or permanently delete your account and all
                associated cloud records at any time from the Dashboard tab. Questions? Email{' '}
                <a
                  href={`mailto:${OFFICIAL_APP_EMAIL}`}
                  className="font-bold text-[#4332C8] underline underline-offset-2"
                >
                  {OFFICIAL_APP_EMAIL}
                </a>
                .
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs text-[#52546E] leading-relaxed">
            <div>
              <h3 className="text-sm font-extrabold text-[#1A1B2E]">1. Using Prioritize</h3>
              <p className="mt-1">
                Prioritize is a personal task planner, visual timeline, and alarm reminder app. You
                retain full ownership of everything you add to your workspace.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#1A1B2E]">2. Founding Beta &amp; Fair Use</h3>
              <p className="mt-1">
                Prioritize and its built-in add-on tools (habits, repeating routines, insights,
                Live Voice, and Charlie Blue AI planning) are unlocked for our Founding Cohort. AI
                tools include fair daily usage allowances so the service stays fast and reliable for
                everyone.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#1A1B2E]">3. Reminders &amp; Support</h3>
              <p className="mt-1">
                Device notifications depend on your phone or browser notification settings. Do not
                rely solely on app alerts for medical or safety-critical reminders. Reach us anytime
                at{' '}
                <a
                  href={`mailto:${OFFICIAL_APP_EMAIL}`}
                  className="font-bold text-[#4332C8] underline underline-offset-2"
                >
                  {OFFICIAL_APP_EMAIL}
                </a>
                .
              </p>
            </div>
          </div>
        )}
        </div>
      </div>
    </BottomSheet>
  );
};

interface FeedbackSheetProps {
  open: boolean;
  onClose: () => void;
  currentScreen: string;
  onSubmitFeedback: (payload: {
    category: 'BUG' | 'IDEA' | 'BILLING' | 'OTHER';
    message: string;
    screen: string;
  }) => Promise<void>;
}

export const FeedbackSheet: React.FC<FeedbackSheetProps> = ({
  open,
  onClose,
  currentScreen,
  onSubmitFeedback,
}) => {
  const [category, setCategory] = useState<'BUG' | 'IDEA' | 'BILLING' | 'OTHER'>('BUG');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setSubmitError(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 5 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmitFeedback({ category, message: message.trim(), screen: currentScreen });
      setSubmitted(true);
      setMessage('');
      window.setTimeout(() => {
        setSubmitted(false);
        onClose();
      }, 1100);
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not send right now. Please try again or email us directly.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Report a Bug or Share an Idea"
      subtitle="Tell us what felt confusing or broken so we can fix it fast."
    >
      {submitted ? (
        <div className="py-6 text-center space-y-2">
          <span className="w-12 h-12 rounded-2xl bg-[#E6F6EE] text-[#1E7A4F] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </span>
          <div className="text-sm font-extrabold text-[#1A1B2E]">Thank you!</div>
          <p className="text-xs text-[#52546E]">Your note has been saved for the team.</p>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'BUG', label: 'Bug', Icon: Bug },
                { id: 'IDEA', label: 'Idea', Icon: Lightbulb },
                { id: 'OTHER', label: 'Question', Icon: MessageSquare },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = category === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(id)}
                  className={`min-h-[44px] rounded-2xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                      : 'bg-white border-[#E6E3F4] text-[#4A4C66] hover:border-[#C9C1F6]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div>
            <label htmlFor="feedback-message-input" className="sr-only">
              Describe your bug, idea, or question
            </label>
            <textarea
              id="feedback-message-input"
              rows={4}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (submitError) setSubmitError(null);
              }}
              placeholder="Describe what happened or what would make Prioritize easier for you..."
              className="w-full rounded-2xl bg-[#F7F6FF] border border-[#E3DFF5] focus:border-[#5B4BE7] focus:bg-white p-3.5 text-sm font-medium text-[#1A1B2E] placeholder:text-[#595B75] outline-none resize-none"
            />
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] border border-[#F8BABA] px-3 py-2 text-xs font-bold text-[#9C2B2B]"
            >
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={message.trim().length < 5 || submitting}
            className="w-full min-h-[46px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4B3CD6] disabled:opacity-50 text-white text-sm font-extrabold transition cursor-pointer"
          >
            {submitting ? 'Sending...' : 'Send Feedback'}
          </button>

          <p className="text-[11px] text-center text-[#52546E] font-medium">
            Prefer email? Write to{' '}
            <a
              href={`mailto:${OFFICIAL_APP_EMAIL}`}
              className="inline-flex items-center gap-1 font-bold text-[#4332C8] hover:underline"
            >
              <Mail className="w-3 h-3" />
              <span>{OFFICIAL_APP_EMAIL}</span>
            </a>
          </p>
        </form>
      )}
    </BottomSheet>
  );
};
