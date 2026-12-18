import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { attemptChunkReloadOnce, isDynamicImportError } from '../lib/lazyWithRetry';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isChunkError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isChunkError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering issue occurred.',
      isChunkError: isDynamicImportError(error),
    };
  }

  componentDidCatch(error: Error) {
    if (isDynamicImportError(error) && attemptChunkReloadOnce()) {
      return;
    }
    console.error('Prioritize UI boundary caught error:', error?.message);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '', isChunkError: false });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-[#F7F6FF] flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-[28px] bg-white border border-[#E6E2F8] shadow-xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF3D6] text-[#B86E14] flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-extrabold text-[#1A1B2E]">
                {this.state.isChunkError
                  ? 'A fresh update is ready'
                  : 'Something paused unexpectedly'}
              </h1>
              <p className="text-xs text-[#52546E] leading-relaxed">
                {this.state.isChunkError
                  ? 'Prioritize updated in the background. Tap below to load the latest version—your day and tasks are safe.'
                  : 'Your schedule and tasks are safe. Reload Prioritize to pick up right where you left off.'}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[46px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4838D4] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload Prioritize</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
