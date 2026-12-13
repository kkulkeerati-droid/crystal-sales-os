'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  Loader2,
  Printer,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { formatNumber, formatThaiDate, formatThb } from '@/lib/formatters';

interface PublicLineItem {
  name: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

interface PublicProposal {
  token: string;
  quote_no: string;
  company: string;
  contact_name: string | null;
  title: string;
  tier_label: string;
  seller_company: string;
  line_items: PublicLineItem[];
  subtotal: number;
  vat_amount: number;
  wht_amount: number;
  net_total: number;
  valid_until: string | null;
  notes: string | null;
  status: 'sent' | 'viewed' | 'accepted';
  view_count: number;
  first_viewed_at: string | null;
  last_viewed_at: string | null;
  accepted_at: string | null;
  accepted_by_name: string | null;
  created_at: string;
}

function isPastDate(dateStr?: string | null): boolean {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
  return dateStr < todayIso;
}

export default function PublicProposalPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === 'string' ? params.token : '';

  const [proposal, setProposal] = useState<PublicProposal | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [signerName, setSignerName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setErrorMsg('ไม่พบรหัสลิงก์ใบเสนอราคา');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    fetch(`/api/proposals/public/${encodeURIComponent(token)}`, {
      method: 'GET',
      cache: 'no-store',
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          proposal?: PublicProposal;
          message?: string;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !json.ok || !json.proposal) {
          setErrorMsg(
            json.message ||
              json.error ||
              'ไม่พบใบเสนอราคาตามลิงก์ที่ระบุ หรือลิงก์อาจหมดอายุแล้ว'
          );
          setProposal(null);
          return;
        }
        setProposal(json.proposal);
        if (json.proposal.contact_name && !signerName) {
          setSignerName(json.proposal.contact_name);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อเปิดดูใบเสนอราคาได้');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const expired = useMemo(
    () => isPastDate(proposal?.valid_until),
    [proposal?.valid_until]
  );

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proposal || submitting) return;

    const cleanName = signerName.trim();
    if (cleanName.length < 2) {
      setAcceptError('กรุณากรอกชื่อ-นามสกุลผู้มีอำนาจยืนยันอย่างน้อย 2 ตัวอักษร');
      return;
    }

    setSubmitting(true);
    setAcceptError(null);
    try {
      const res = await fetch(`/api/proposals/public/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acceptedByName: cleanName }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        proposal?: PublicProposal;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.proposal) {
        setAcceptError(
          json.message ||
            json.error ||
            'ไม่สามารถบันทึกการยืนยันใบเสนอราคาได้ กรุณาลองใหม่อีกครั้ง'
        );
        return;
      }
      setProposal(json.proposal);
    } catch {
      setAcceptError('การเชื่อมต่อขัดข้อง กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4">
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" strokeWidth={2} />
          <span className="text-xs font-medium text-slate-700">
            กำลังโหลดใบเสนอราคา (Loading Quotation)...
          </span>
        </div>
      </div>
    );
  }

  if (errorMsg || !proposal) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-[0_4px_20px_rgba(15,23,42,0.05)]">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
            <AlertCircle className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h1 className="mt-4 text-base font-semibold text-slate-900">
            ไม่สามารถเปิดใบเสนอราคานี้ได้
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {errorMsg || 'ลิงก์ใบเสนอราคาไม่ถูกต้องหรือถูกยกเลิกแล้ว'}
          </p>
          <p className="mt-3 text-[11px] text-slate-400">
            Quotation link unavailable · กรุณาติดต่อผู้เสนอราคาเพื่อขอลิงก์ล่าสุด
          </p>
        </div>
      </div>
    );
  }

  const isAccepted = proposal.status === 'accepted';
  const grossWithVat =
    Math.round((proposal.subtotal + proposal.vat_amount) * 100) / 100;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 print:bg-white">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          [data-print-hide="true"] {
            display: none !important;
          }
          body {
            background: #FFFFFF !important;
          }
          #public-quote-card {
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            border-radius: 0 !important;
          }
        }
      `}</style>

      {/* Top Sticky Action Bar (Hidden in Print) */}
      <header
        data-print-hide="true"
        className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md print:hidden"
      >
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white">
              <FileText className="h-4 w-4 text-blue-400" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {proposal.seller_company}
              </p>
              <p className="truncate text-[11px] text-slate-500 tabular-nums">
                Quotation · {proposal.quote_no}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAccepted ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                ยืนยันแล้ว / Accepted
              </span>
            ) : expired ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800">
                <Clock className="h-3.5 w-3.5 text-amber-600" strokeWidth={2} />
                เกินกำหนดยืนราคา / Expired
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700">
                <Clock className="h-3.5 w-3.5 text-blue-600" strokeWidth={2} />
                รอการยืนยัน / Pending
              </span>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
            >
              <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>พิมพ์ / Save PDF</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0">
        {/* Main Crystal Blue & Obsidian Quotation Sheet */}
        <article
          id="public-quote-card"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_4px_24px_rgba(15,23,42,0.05)]"
        >
          {/* Obsidian Top Banner */}
          <div className="border-b border-slate-200 bg-slate-950 px-6 py-6 text-white sm:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/15 px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-blue-300 uppercase">
                  ใบเสนอราคาอย่างเป็นทางการ · Official Quotation
                </div>
                <h1 className="mt-2.5 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  {proposal.seller_company}
                </h1>
                <p className="mt-1 text-xs text-slate-300">
                  {proposal.title}
                </p>
              </div>

              <div className="shrink-0 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left sm:text-right">
                <p className="text-[10.5px] font-medium tracking-wider text-slate-400 uppercase">
                  Quote Number
                </p>
                <p className="mt-0.5 text-base font-semibold text-white tabular-nums">
                  {proposal.quote_no}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-300 tabular-nums">
                  วันที่ออก: {formatThaiDate(proposal.created_at)}
                </p>
                {proposal.valid_until ? (
                  <p className="mt-0.5 text-[11px] text-blue-300 tabular-nums">
                    ใช้ได้ถึง (Valid Until): {formatThaiDate(proposal.valid_until)}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          {/* Client & Package Meta Strip */}
          <div className="grid grid-cols-1 gap-4 border-b border-slate-200 bg-slate-50/60 px-6 py-5 sm:grid-cols-3 sm:px-8">
            <div className="min-w-0 sm:col-span-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <Building2 className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
                เสนอต่อลูกค้า (Prepared For)
              </p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">
                {proposal.company}
              </p>
              {proposal.contact_name ? (
                <p className="mt-0.5 text-xs text-slate-600">
                  เรียน / Attn: {proposal.contact_name}
                </p>
              ) : null}
            </div>

            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <Calendar className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
                แพ็กเกจที่เสนอ (Selected Tier)
              </p>
              <div className="mt-1.5 inline-flex items-center rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                {proposal.tier_label}
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="px-6 py-6 sm:px-8">
            <h2 className="text-xs font-semibold tracking-wider text-slate-900 uppercase">
              รายละเอียดรายการและขอบเขตงาน (Line Items)
            </h2>

            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="px-4 py-3">รายการ / Description</th>
                    <th className="px-3 py-3 text-right">จำนวน (Qty)</th>
                    <th className="px-3 py-3 text-right">ราคาต่อหน่วย</th>
                    <th className="px-4 py-3 text-right">รวม (THB)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {proposal.line_items.length > 0 ? (
                    proposal.line_items.map((item, idx) => (
                      <tr key={`${item.name}-${idx}`} className="align-top">
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900">{item.name}</p>
                          {item.description ? (
                            <p className="mt-1 whitespace-pre-line text-[11.5px] leading-relaxed text-slate-600">
                              {item.description}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3.5 text-right font-medium text-slate-700 tabular-nums">
                          {formatNumber(item.quantity, 2)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-medium text-slate-700 tabular-nums">
                          {formatThb(item.unitPrice)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                          {formatThb(item.amount)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">{proposal.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          แพ็กเกจ: {proposal.tier_label}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 text-right text-slate-700 tabular-nums">1</td>
                      <td className="px-3 py-3.5 text-right text-slate-700 tabular-nums">
                        {formatThb(proposal.subtotal)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                        {formatThb(proposal.subtotal)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Totals & Notes Grid */}
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-6">
                {proposal.notes ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="text-[11px] font-semibold tracking-wide text-slate-700 uppercase">
                      เงื่อนไขและหมายเหตุ (Terms & Notes)
                    </p>
                    <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                      {proposal.notes}
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="min-w-0 lg:col-span-6">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                  <dl className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 text-slate-600">
                      <dt>มูลค่าสุทธิก่อนภาษี (Subtotal)</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {formatThb(proposal.subtotal)}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-slate-600">
                      <dt>ภาษีมูลค่าเพิ่ม 7% (VAT 7%)</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {proposal.vat_amount > 0
                          ? formatThb(proposal.vat_amount)
                          : 'ยกเว้น / 0'}
                      </dd>
                    </div>

                    {proposal.wht_amount > 0 ? (
                      <>
                        <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2 text-slate-700">
                          <dt>ยอดรวมภาษีมูลค่าเพิ่ม (Total incl. VAT)</dt>
                          <dd className="font-semibold text-slate-900 tabular-nums">
                            {formatThb(grossWithVat)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-emerald-700">
                          <dt>หัก ณ ที่จ่าย (Withholding Tax)</dt>
                          <dd className="font-semibold tabular-nums">
                            -{formatThb(proposal.wht_amount)}
                          </dd>
                        </div>
                      </>
                    ) : null}

                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
                      <dt className="text-sm font-semibold text-slate-900">
                        ยอดชำระสุทธิ (Net Total)
                      </dt>
                      <dd className="text-lg font-bold tracking-tight text-blue-700 tabular-nums">
                        {formatThb(proposal.net_total)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </div>

          {/* Acceptance Confirmation Section */}
          <div className="border-t border-slate-200 bg-slate-50/50 px-6 py-6 sm:px-8">
            {isAccepted ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <FileCheck2 className="h-5 w-5" strokeWidth={1.75} />
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                        ลูกค้ายืนยันใบเสนอราคาแล้ว · Quotation Confirmed
                      </span>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">
                        อนุมัติโดย: {proposal.accepted_by_name || proposal.contact_name || 'ลูกค้า'}
                      </p>
                      <p className="mt-0.5 text-xs text-emerald-800 tabular-nums">
                        วันที่ยืนยัน:{' '}
                        {formatThaiDate(proposal.accepted_at, {
                          short: false,
                          includeTime: true,
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-left sm:text-right">
                    <p className="text-[10.5px] font-medium text-slate-500 uppercase">
                      Confirmed Amount
                    </p>
                    <p className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                      {formatThb(proposal.net_total)}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div data-print-hide="true" className="print:hidden">
                <div className="rounded-2xl border border-blue-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck
                      className="mt-0.5 h-5 w-5 shrink-0 text-blue-600"
                      strokeWidth={1.75}
                    />
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        ยืนยันใบเสนอราคาออนไลน์ (Online Acceptance)
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        เมื่อตรวจสอบรายละเอียดและเงื่อนไขครบถ้วนแล้ว กรอกชื่อผู้มีอำนาจอนุมัติและกดปุ่มด้านล่างเพื่อยืนยันใบสั่งซื้อ
                      </p>
                    </div>
                  </div>

                  {acceptError ? (
                    <div
                      role="alert"
                      className="mt-3.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                    >
                      {acceptError}
                    </div>
                  ) : null}

                  <form
                    onSubmit={handleAccept}
                    className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
                  >
                    <label className="block flex-1 space-y-1.5">
                      <span className="text-xs font-medium text-slate-700">
                        ชื่อ-นามสกุลผู้ยืนยัน (Authorized Signer Name)
                      </span>
                      <div className="relative">
                        <UserCheck className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={120}
                          value={signerName}
                          onChange={(e) => setSignerName(e.target.value)}
                          placeholder="เช่น คุณสมชาย ใจดี (กรรมการผู้จัดการ)"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-xs font-medium text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>
                    </label>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                      )}
                      <span>
                        {submitting ? 'กำลังบันทึกการยืนยัน...' : 'ยืนยันใบเสนอราคา'}
                      </span>
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* Print Signature Block (Shown in Print when not accepted, or always as formal footer) */}
            <div className="mt-6 hidden grid-cols-2 gap-6 border-t border-slate-200 pt-6 print:grid">
              <div className="rounded-xl border border-slate-200 p-4 text-center">
                <p className="text-xs font-semibold text-slate-900">
                  ในนามผู้เสนอราคา ({proposal.seller_company})
                </p>
                <div className="mx-auto mt-10 w-44 border-b border-slate-400" />
                <p className="mt-2 text-[11px] text-slate-600">ผู้มีอำนาจลงนาม</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 text-center">
                <p className="text-xs font-semibold text-slate-900">
                  ในนามลูกค้าอนุมัติสั่งซื้อ ({proposal.company})
                </p>
                <div className="mx-auto mt-10 w-44 border-b border-slate-400" />
                <p className="mt-2 text-[11px] text-slate-600">
                  {isAccepted
                    ? `ยืนยันออนไลน์โดย ${proposal.accepted_by_name}`
                    : proposal.contact_name || 'ผู้มีอำนาจลงนาม'}
                </p>
              </div>
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}
