import React, { useState } from 'react';
import { Download, Share2, Check, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWA';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'secondary' | 'compact';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'secondary',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return variant === 'compact' ? null : (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <Check className="w-3.5 h-3.5" />
        App Installed
      </span>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const baseStyle =
    variant === 'primary'
      ? 'bg-[var(--color-primary)] text-white hover:opacity-90'
      : variant === 'compact'
        ? 'bg-[var(--bg-subtle)] text-[var(--color-primary)] hover:opacity-90 text-xs px-3 py-2'
        : 'border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)]';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-[var(--radius-btn)] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px] ${baseStyle} ${className}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install app instructions"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-display text-lg font-semibold text-[var(--text-main)]">
                Add to Home Screen
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                <li>
                  1. Tap the <strong className="text-[var(--text-main)]">Share</strong>{' '}
                  <Share2 className="inline w-3.5 h-3.5 mx-0.5" /> button in Safari.
                </li>
                <li>
                  2. Scroll down and select <strong className="text-[var(--text-main)]">Add to Home Screen</strong>.
                </li>
                <li>
                  3. Tap <strong className="text-[var(--text-main)]">Add</strong> to open the pharmacy card like a native app.
                </li>
              </ol>
            ) : (
              <p className="mt-4 text-sm text-[var(--text-secondary)] leading-relaxed">
                Open your browser menu (⋮ or address bar icon) and select{' '}
                <strong className="text-[var(--text-main)]">Install app</strong> or{' '}
                <strong className="text-[var(--text-main)]">Add to Home screen</strong> for quick one-tap access.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-[var(--radius-btn)] bg-[var(--color-primary)] py-2.5 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
