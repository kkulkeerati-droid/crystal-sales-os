'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';

export interface HelpTipProps {
  title: string;
  what: string;
  when: string;
  result: string;
  className?: string;
}

export function HelpTip({
  title,
  what,
  when,
  result,
  className = '',
}: HelpTipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const btn = btnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const popWidth = 288;
      const popHeight = popRef.current?.offsetHeight || 190;
      const margin = 12;

      let left = rect.left + rect.width / 2 - popWidth / 2;
      if (left < margin) left = margin;
      if (left + popWidth > window.innerWidth - margin) {
        left = window.innerWidth - popWidth - margin;
      }

      let top = rect.bottom + 8;
      if (top + popHeight > window.innerHeight - margin) {
        top = Math.max(margin, rect.top - popHeight - 8);
      }

      setCoords({ top, left, ready: true });
    };

    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        btnRef.current?.contains(target) ||
        popRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={`คำอธิบาย: ${title}`}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-400 transition-colors hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${className}`}
      >
        <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
      </button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popRef}
              id={popoverId}
              role="dialog"
              aria-label={title}
              style={{
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                opacity: coords.ready ? 1 : 0,
              }}
              onClick={(e) => e.stopPropagation()}
              className="fixed z-50 w-72 rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_12px_32px_rgba(15,23,42,0.12)] transition-opacity duration-150"
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  {title}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="ปิดคำอธิบาย"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>

              <dl className="space-y-2 text-xs leading-relaxed text-slate-600">
                <div>
                  <dt className="font-medium text-slate-800">ทำอะไร</dt>
                  <dd>{what}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-800">ใช้เมื่อไหร่</dt>
                  <dd>{when}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-800">กดแล้วเกิดอะไรขึ้น</dt>
                  <dd>{result}</dd>
                </div>
              </dl>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
