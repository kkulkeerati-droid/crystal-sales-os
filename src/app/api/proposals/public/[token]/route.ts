import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { clientIp, rateLimit } from '@/lib/v4/apiGuard';

export const runtime = 'nodejs';

const LINE_PUSH_URL = 'https://api.line.me/v2/bot/message/push';

const PUBLIC_PROPOSAL_COLUMNS = [
  'token',
  'quote_no',
  'company',
  'contact_name',
  'title',
  'tier_label',
  'seller_company',
  'line_items',
  'subtotal',
  'vat_amount',
  'wht_amount',
  'net_total',
  'valid_until',
  'notes',
  'status',
  'view_count',
  'first_viewed_at',
  'last_viewed_at',
  'accepted_at',
  'accepted_by_name',
  'created_at',
].join(', ');

interface PublicProposalRow {
  token: string;
  quote_no: string;
  company: string;
  contact_name: string | null;
  title: string;
  tier_label: string;
  seller_company: string;
  line_items: unknown;
  subtotal: number | string;
  vat_amount: number | string;
  wht_amount: number | string;
  net_total: number | string;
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

interface SafePublicLineItem {
  name: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

function isValidToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{16,128}$/.test(token);
}

function sanitizePublicLineItems(raw: unknown): SafePublicLineItem[] {
  if (!Array.isArray(raw)) return [];
  const items: SafePublicLineItem[] = [];
  for (const entry of raw.slice(0, 50)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) continue;
    const description =
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim()
        : undefined;
    const quantity = Number.isFinite(Number(obj.quantity)) ? Number(obj.quantity) : 1;
    const unitPrice = Number.isFinite(Number(obj.unitPrice)) ? Number(obj.unitPrice) : 0;
    const amount = Number.isFinite(Number(obj.amount)) ? Number(obj.amount) : 0;
    items.push({
      name,
      ...(description ? { description } : {}),
      quantity,
      unitPrice,
      amount,
    });
  }
  return items;
}

function toSafePublicProposal(row: PublicProposalRow) {
  return {
    token: row.token,
    quote_no: row.quote_no,
    company: row.company,
    contact_name: row.contact_name,
    title: row.title,
    tier_label: row.tier_label,
    seller_company: row.seller_company,
    line_items: sanitizePublicLineItems(row.line_items),
    subtotal: Number(row.subtotal) || 0,
    vat_amount: Number(row.vat_amount) || 0,
    wht_amount: Number(row.wht_amount) || 0,
    net_total: Number(row.net_total) || 0,
    valid_until: row.valid_until,
    notes: row.notes,
    status: row.status,
    view_count: Number(row.view_count) || 0,
    first_viewed_at: row.first_viewed_at,
    last_viewed_at: row.last_viewed_at,
    accepted_at: row.accepted_at,
    accepted_by_name: row.accepted_by_name,
    created_at: row.created_at,
  };
}

function formatThbPlain(amount: number): string {
  return new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

async function notifyLineAcceptanceBestEffort(params: {
  quoteNo: string;
  company: string;
  acceptedByName: string;
  netTotal: number;
}): Promise<void> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  const to = process.env.LINE_DEFAULT_TO?.trim();
  if (!token || !to) return;

  const cleanCompany = params.company.replace(/[\r\n]+/g, ' ').slice(0, 100);
  const cleanSigner = params.acceptedByName.replace(/[\r\n]+/g, ' ').slice(0, 80);
  const text = [
    `แจ้งเตือนใบเสนอราคาได้รับการยืนยันแล้ว`,
    `เลขที่: ${params.quoteNo}`,
    `ลูกค้า: ${cleanCompany}`,
    `ผู้ยืนยัน: ${cleanSigner}`,
    `ยอดสุทธิ: ${formatThbPlain(params.netTotal)}`,
  ].join('\n');

  try {
    await fetch(LINE_PUSH_URL, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to,
        messages: [{ type: 'text', text }],
      }),
    });
  } catch {
    // Best-effort notification: never fail customer acceptance
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ip = clientIp(req.headers);
  if (!rateLimit('proposals-public-get', ip, 60, 60_000)) {
    const msg = 'มีการเปิดดูใบเสนอราคาถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'RATE_LIMITED', error: msg, message: msg },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  const { token } = await context.params;
  const cleanToken = (token ?? '').trim();
  if (!isValidToken(cleanToken)) {
    const msg = 'ไม่พบใบเสนอราคาตามลิงก์ที่ระบุ';
    return NextResponse.json(
      { ok: false, code: 'PROPOSAL_NOT_FOUND', error: msg, message: msg },
      { status: 404 }
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    const msg = 'ระบบยังไม่พร้อมแสดงผลใบเสนอราคาออนไลน์ในขณะนี้';
    return NextResponse.json(
      { ok: false, code: 'SUPABASE_NOT_CONFIGURED', error: msg, message: msg },
      { status: 503 }
    );
  }

  let latestRow: PublicProposalRow | null = null;

  // Optimistic CAS retry loop to increment view_count safely under concurrent views
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: current, error: fetchErr } = await admin
      .from('shared_proposals')
      .select(PUBLIC_PROPOSAL_COLUMNS)
      .eq('token', cleanToken)
      .maybeSingle<PublicProposalRow>();

    if (fetchErr) {
      const msg = 'ไม่สามารถโหลดข้อมูลใบเสนอราคาได้ในขณะนี้';
      return NextResponse.json(
        { ok: false, code: 'QUERY_FAILED', error: msg, message: msg },
        { status: 500 }
      );
    }

    if (!current) {
      const msg = 'ไม่พบใบเสนอราคาตามลิงก์ที่ระบุ หรือลิงก์อาจถูกยกเลิกแล้ว';
      return NextResponse.json(
        { ok: false, code: 'PROPOSAL_NOT_FOUND', error: msg, message: msg },
        { status: 404 }
      );
    }

    const nowIso = new Date().toISOString();
    const nextCount = (Number(current.view_count) || 0) + 1;
    const nextStatus = current.status === 'sent' ? 'viewed' : current.status;
    const nextFirstViewedAt = current.first_viewed_at || nowIso;

    const { data: updated, error: updateErr } = await admin
      .from('shared_proposals')
      .update({
        view_count: nextCount,
        status: nextStatus,
        first_viewed_at: nextFirstViewedAt,
        last_viewed_at: nowIso,
      })
      .eq('token', cleanToken)
      .eq('view_count', current.view_count)
      .select(PUBLIC_PROPOSAL_COLUMNS)
      .maybeSingle<PublicProposalRow>();

    if (!updateErr && updated) {
      latestRow = updated;
      break;
    }

    latestRow = {
      ...current,
      view_count: nextCount,
      status: nextStatus,
      first_viewed_at: nextFirstViewedAt,
      last_viewed_at: nowIso,
    };
  }

  if (!latestRow) {
    const msg = 'ไม่พบใบเสนอราคาตามลิงก์ที่ระบุ';
    return NextResponse.json(
      { ok: false, code: 'PROPOSAL_NOT_FOUND', error: msg, message: msg },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    proposal: toSafePublicProposal(latestRow),
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ip = clientIp(req.headers);
  if (!rateLimit('proposals-public-accept', ip, 15, 60_000)) {
    const msg = 'มีการส่งคำขอยืนยันถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'RATE_LIMITED', error: msg, message: msg },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  const { token } = await context.params;
  const cleanToken = (token ?? '').trim();
  if (!isValidToken(cleanToken)) {
    const msg = 'ไม่พบใบเสนอราคาตามลิงก์ที่ระบุ';
    return NextResponse.json(
      { ok: false, code: 'PROPOSAL_NOT_FOUND', error: msg, message: msg },
      { status: 404 }
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    const msg = 'ระบบยังไม่พร้อมบันทึกการยืนยันในขณะนี้';
    return NextResponse.json(
      { ok: false, code: 'SUPABASE_NOT_CONFIGURED', error: msg, message: msg },
      { status: 503 }
    );
  }

  let body: { acceptedByName?: unknown };
  try {
    body = (await req.json()) as { acceptedByName?: unknown };
  } catch {
    const msg = 'รูปแบบข้อมูลไม่ถูกต้อง กรุณากรอกชื่อผู้ยืนยันใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'BAD_JSON', error: msg, message: msg },
      { status: 400 }
    );
  }

  const acceptedByName =
    typeof body.acceptedByName === 'string' ? body.acceptedByName.trim().slice(0, 120) : '';
  if (acceptedByName.length < 2) {
    const msg = 'กรุณาระบุชื่อ-นามสกุลผู้มีอำนาจยืนยันใบเสนอราคา (อย่างน้อย 2 ตัวอักษร)';
    return NextResponse.json(
      { ok: false, code: 'INVALID_SIGNER_NAME', error: msg, message: msg },
      { status: 400 }
    );
  }

  const { data: current, error: fetchErr } = await admin
    .from('shared_proposals')
    .select(PUBLIC_PROPOSAL_COLUMNS)
    .eq('token', cleanToken)
    .maybeSingle<PublicProposalRow>();

  if (fetchErr) {
    const msg = 'ไม่สามารถตรวจสอบสถานะใบเสนอราคาได้ในขณะนี้';
    return NextResponse.json(
      { ok: false, code: 'QUERY_FAILED', error: msg, message: msg },
      { status: 500 }
    );
  }

  if (!current) {
    const msg = 'ไม่พบใบเสนอราคาตามลิงก์ที่ระบุ หรือลิงก์อาจถูกยกเลิกแล้ว';
    return NextResponse.json(
      { ok: false, code: 'PROPOSAL_NOT_FOUND', error: msg, message: msg },
      { status: 404 }
    );
  }

  if (current.status === 'accepted') {
    return NextResponse.json({
      ok: true,
      alreadyAccepted: true,
      proposal: toSafePublicProposal(current),
      summary: `ใบเสนอราคานี้ได้รับการยืนยันแล้วโดย ${current.accepted_by_name || 'ลูกค้า'}`,
    });
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error: updateErr } = await admin
    .from('shared_proposals')
    .update({
      status: 'accepted',
      accepted_at: nowIso,
      accepted_by_name: acceptedByName,
      first_viewed_at: current.first_viewed_at || nowIso,
      last_viewed_at: nowIso,
    })
    .eq('token', cleanToken)
    .neq('status', 'accepted')
    .select(PUBLIC_PROPOSAL_COLUMNS)
    .maybeSingle<PublicProposalRow>();

  if (updateErr) {
    const msg = 'ไม่สามารถบันทึกการยืนยันใบเสนอราคาได้ กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'ACCEPT_FAILED', error: msg, message: msg },
      { status: 500 }
    );
  }

  const finalRow = updated ?? {
    ...current,
    status: 'accepted' as const,
    accepted_at: nowIso,
    accepted_by_name: acceptedByName,
  };

  await notifyLineAcceptanceBestEffort({
    quoteNo: finalRow.quote_no,
    company: finalRow.company,
    acceptedByName,
    netTotal: Number(finalRow.net_total) || 0,
  });

  return NextResponse.json({
    ok: true,
    alreadyAccepted: false,
    proposal: toSafePublicProposal(finalRow),
    summary: `ยืนยันใบเสนอราคา ${finalRow.quote_no} เรียบร้อยแล้ว`,
  });
}
