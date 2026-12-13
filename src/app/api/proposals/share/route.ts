import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { guardApiRequest } from '@/lib/server/guard';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

export interface SafeLineItem {
  name: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

const SAFE_SELECT_COLUMNS = [
  'token',
  'deal_id',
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

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanAmount(value: unknown, allowNegative = false): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  const rounded = Math.round(num * 100) / 100;
  if (!allowNegative && rounded < 0) return 0;
  return rounded;
}

function sanitizeLineItems(raw: unknown): SafeLineItem[] {
  if (!Array.isArray(raw)) return [];
  const items: SafeLineItem[] = [];
  for (const entry of raw.slice(0, 50)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const name = cleanString(obj.name, 200);
    if (!name) continue;
    const description = cleanString(obj.description, 500);
    const qtyRaw = Number(obj.quantity);
    const quantity =
      Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.min(10000, Math.round(qtyRaw * 100) / 100) : 1;
    const unitPrice = cleanAmount(obj.unitPrice ?? obj.unit_price, true);
    const amount =
      obj.amount !== undefined
        ? cleanAmount(obj.amount, true)
        : Math.round(quantity * unitPrice * 100) / 100;

    // Strict whitelist: never copy cost, floor, margin, or internal fields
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

function resolveTenantId(
  guard: Extract<Awaited<ReturnType<typeof guardApiRequest>>, { ok: true }>,
  bodyTenantId?: unknown
): string {
  if (guard.tenantId) return guard.tenantId;
  if (guard.kind === 'secret' && typeof bodyTenantId === 'string') {
    return bodyTenantId.trim();
  }
  return '';
}

export async function GET(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'proposals-share-list',
    limit: 60,
    windowSec: 60,
    allowByok: false,
  });
  if (!guard.ok) return guard.response;

  const tenantId = resolveTenantId(guard, req.nextUrl.searchParams.get('tenantId'));
  if (!tenantId) {
    const msg = 'ไม่พบข้อมูล Workspace ของบัญชีนี้ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'TENANT_REQUIRED', error: msg, message: msg },
      { status: 403 }
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    const msg = 'ยังไม่ได้ตั้งค่าระบบฐานข้อมูล Supabase บนเซิร์ฟเวอร์';
    return NextResponse.json(
      { ok: false, code: 'SUPABASE_NOT_CONFIGURED', error: msg, message: msg },
      { status: 503 }
    );
  }

  const { data, error } = await admin
    .from('shared_proposals')
    .select(SAFE_SELECT_COLUMNS)
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(25);

  if (error) {
    const msg = 'ไม่สามารถดึงรายการลิงก์ใบเสนอราคาได้ในขณะนี้';
    return NextResponse.json(
      { ok: false, code: 'QUERY_FAILED', error: msg, message: msg },
      { status: 500 }
    );
  }

  const proposals = Array.isArray(data) ? data : [];
  return NextResponse.json({
    ok: true,
    proposals,
    summary:
      proposals.length > 0
        ? `พบลิงก์ใบเสนอราคาที่แชร์ไว้ ${proposals.length} รายการ`
        : 'ยังไม่มีลิงก์ใบเสนอราคาที่สร้างไว้',
  });
}

export async function POST(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'proposals-share-create',
    limit: 30,
    windowSec: 60,
    allowByok: false,
  });
  if (!guard.ok) return guard.response;

  const admin = getSupabaseAdminClient();
  if (!admin) {
    const msg = 'ยังไม่ได้ตั้งค่าระบบฐานข้อมูล Supabase บนเซิร์ฟเวอร์';
    return NextResponse.json(
      { ok: false, code: 'SUPABASE_NOT_CONFIGURED', error: msg, message: msg },
      { status: 503 }
    );
  }

  let rawBody: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('INVALID_OBJECT');
    }
    rawBody = parsed as Record<string, unknown>;
  } catch {
    const msg = 'รูปแบบข้อมูลใบเสนอราคา (JSON) ไม่ถูกต้อง';
    return NextResponse.json(
      { ok: false, code: 'BAD_JSON', error: msg, message: msg },
      { status: 400 }
    );
  }

  const tenantId = resolveTenantId(guard, rawBody.tenantId);
  if (!tenantId) {
    const msg = 'ไม่พบข้อมูล Workspace ของบัญชีนี้ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'TENANT_REQUIRED', error: msg, message: msg },
      { status: 403 }
    );
  }

  const quoteNo = cleanString(rawBody.quoteNo ?? rawBody.quote_no, 80);
  const company = cleanString(rawBody.company, 180);
  const title = cleanString(rawBody.title, 240);

  if (!quoteNo || !company || !title) {
    const msg = 'กรุณาระบุเลขที่ใบเสนอราคา ชื่อบริษัทลูกค้า และหัวข้อข้อเสนอให้ครบถ้วน';
    return NextResponse.json(
      { ok: false, code: 'MISSING_REQUIRED_FIELDS', error: msg, message: msg },
      { status: 400 }
    );
  }

  const dealId = cleanString(rawBody.dealId ?? rawBody.deal_id, 120) || null;
  const contactName = cleanString(rawBody.contactName ?? rawBody.contact_name, 160) || null;
  const tierLabel = cleanString(rawBody.tierLabel ?? rawBody.tier_label, 120) || 'Recommended';
  const sellerCompany =
    cleanString(rawBody.sellerCompany ?? rawBody.seller_company, 180) || 'Sale AITeamMate Partner';
  const lineItems = sanitizeLineItems(rawBody.lineItems ?? rawBody.line_items);

  const subtotal = cleanAmount(rawBody.subtotal);
  const vatAmount = cleanAmount(rawBody.vatAmount ?? rawBody.vat_amount);
  const whtAmount = cleanAmount(rawBody.whtAmount ?? rawBody.wht_amount);
  const rawNet = rawBody.netTotal ?? rawBody.net_total;
  const computedDefaultNet = Math.max(0, Math.round((subtotal + vatAmount - whtAmount) * 100) / 100);
  const netTotal = rawNet !== undefined ? cleanAmount(rawNet) : computedDefaultNet;

  const validUntilRaw = cleanString(rawBody.validUntil ?? rawBody.valid_until, 20);
  const validUntil = /^\d{4}-\d{2}-\d{2}$/.test(validUntilRaw) ? validUntilRaw : null;
  const notes = cleanString(rawBody.notes, 2000) || null;

  const token = randomBytes(24).toString('base64url');

  // Strict customer-safe insert payload (never persists cost, floor, or margin)
  const insertPayload = {
    tenant_id: tenantId,
    token,
    deal_id: dealId,
    quote_no: quoteNo,
    company,
    contact_name: contactName,
    title,
    tier_label: tierLabel,
    seller_company: sellerCompany,
    line_items: lineItems,
    subtotal,
    vat_amount: vatAmount,
    wht_amount: whtAmount,
    net_total: netTotal,
    valid_until: validUntil,
    notes,
    status: 'sent' as const,
    view_count: 0,
    created_by: guard.userId,
  };

  const { data: inserted, error } = await admin
    .from('shared_proposals')
    .insert(insertPayload)
    .select(SAFE_SELECT_COLUMNS)
    .single();

  if (error || !inserted) {
    const msg = 'ไม่สามารถบันทึกลิงก์ใบเสนอราคาลงฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'INSERT_FAILED', error: msg, message: msg },
      { status: 500 }
    );
  }

  const origin = req.nextUrl.origin.replace(/\/+$/, '');
  const shareUrl = `${origin}/q/${token}`;

  return NextResponse.json(
    {
      ok: true,
      token,
      shareUrl,
      proposal: inserted,
      summary: `สร้างลิงก์แชร์ใบเสนอราคา ${quoteNo} สำหรับ ${company} เรียบร้อยแล้ว`,
    },
    { status: 201 }
  );
}
