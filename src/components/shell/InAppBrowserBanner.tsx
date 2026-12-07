'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import {
  IN_APP_BROWSER_LABELS,
  detectInAppBrowser,
  type InAppBrowserName,
} from '@/lib/inAppBrowser';
import { safeGet, safeSet } from '@/lib/storage';

const INAPP_DISMISS_KEY = 'cso.inapp.banner.dismissed';

export function InAppBrowserBanner() {
  const [detectedApp, setDetectedApp] = useState<InAppBrowserName | null>(null);
  const [dismissed, setDismissed] = useState(true);
  const [copied, setCopied] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const alreadyDismissed = safeGet('session', INAPP_DISMISS_KEY) === '1';
    if (alreadyDismissed) {
      setDismissed(true);
      return;
    }

    const result = detectInAppBrowser();
    if (result.isInApp && result.name) {
      setDetectedApp(result.name);
      setDismissed(false);
    }
  }, []);

  useEffect(() => {
    if (!fallbackUrl) return;
    const input = fallbackInputRef.current;
    if (input) {
      input.focus();
      input.select();
    }
  }, [fallbackUrl]);

  if (dismissed || !detectedApp) {
    return null;
  }

  const appLabel = IN_APP_BROWSER_LABELS[detectedApp] ?? 'LINE/Facebook/Instagram';

  const handleDismiss = () => {
    safeSet('session', INAPP_DISMISS_KEY, '1');
    setDismissed(true);
  };

  const handleCopyLink = async () => {
    const currentUrl =
      typeof window !== 'undefined' ? window.location.href : '';
    if (!currentUrl) return;

    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(currentUrl);
        setFallbackUrl(null);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
        return;
      } catch {
        // Fall through to read-only input fallback
      }
    }

    setFallbackUrl(currentUrl);
    window.setTimeout(() => {
      const input = fallbackInputRef.current;
      if (input) {
        input.focus();
        input.select();
        try {
          if (document.execCommand('copy')) {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2200);
          }
        } catch {
          // User can copy directly from the focused read-only input
        }
      }
    }, 0);
  };

  return (
    <div
      role="region"
      aria-label="คำแนะนำเปิดลิงก์ในเบราว์เซอร์หลัก"
      className="w-full min-w-0 border-b border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-slate-800 md:px-7 print:hidden"
    >
      <div className="mx-auto flex min-h-[24px] w-full max-w-[1360px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="flex min-w-0 items-start gap-2 sm:items-center">
          <ExternalLink
            className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 sm:mt-0"
            strokeWidth={1.75}
          />
          <p className="line-clamp-2 min-w-0 text-xs leading-snug text-slate-700 sm:line-clamp-1">
            เปิดในแอป {appLabel}: ไมค์, PDF และการดาวน์โหลดอาจใช้ไม่ได้
          </p>
          <HelpTip
            title="ทำไมต้องเปิดใน Safari / Chrome"
            what={`เบราว์เซอร์ภายในแอป ${appLabel} มักปิดกั้นสิทธิ์ไมโครโฟน การพิมพ์ PDF และการดาวน์โหลดไฟล์`}
            when="เมื่อเห็นแถบแจ้งเตือนนี้ขณะเปิดลิงก์จากแชท LINE, Facebook หรือ Instagram"
            result="คัดลอกลิงก์แล้วนำไปวางใน Safari หรือ Chrome เพื่อใช้งานทุกฟีเจอร์ได้สมบูรณ์"
          />
        </div>

        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:shrink-0">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 sm:h-7 sm:flex-initial"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                คัดลอกลิงก์แล้ว
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                คัดลอกลิงก์ไปเปิดใน Safari / Chrome
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="ปิดแถบแจ้งเตือนเบราว์เซอร์ในแอป"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-blue-100/70 hover:text-slate-800 sm:h-7 sm:w-7"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {fallbackUrl ? (
        <div className="mx-auto mt-2 flex w-full max-w-[1360px] flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
          <label
            htmlFor="inapp-fallback-url"
            className="shrink-0 text-[11px] font-medium text-blue-800"
          >
            กดคัดลอกลิงก์ด้านล่างเพื่อเปิดใน Safari / Chrome:
          </label>
          <input
            ref={fallbackInputRef}
            id="inapp-fallback-url"
            type="text"
            readOnly
            value={fallbackUrl}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            className="h-8 w-full min-w-0 rounded-lg border border-blue-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
      ) : null}
    </div>
  );
}
