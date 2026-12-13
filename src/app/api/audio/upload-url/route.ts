import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { validateAudioUpload } from '@/lib/audioUpload';
import { guardApiRequest } from '@/lib/server/guard';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

interface UploadUrlBody {
  filename?: string;
  size?: number;
  type?: string;
}

function safeExt(filename: string): string {
  const raw = filename.toLowerCase().split('.').pop() || 'webm';
  return /^[a-z0-9]{2,5}$/.test(raw) ? raw : 'webm';
}

/**
 * Issues a short-lived signed upload URL into the private `audio-temp` bucket
 * under `{tenant_id}/{uuid}.{ext}` so audio up to 25 MB bypasses Vercel's 4.5 MB body cap.
 */
export async function POST(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'audio-upload-url',
    limit: 20,
    windowSec: 60,
    allowByok: false,
  });
  if (!guard.ok) return guard.response;

  if (guard.kind !== 'session' || !guard.tenantId) {
    const msg = 'กรุณาเข้าสู่ระบบก่อนอัปโหลดไฟล์เสียงขนาดใหญ่';
    return NextResponse.json({ ok: false, code: 'UNAUTHORIZED', error: msg, message: msg }, { status: 401 });
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    const msg = 'ยังไม่ได้ตั้งค่า Supabase Storage สำหรับอัปโหลดไฟล์เสียงขนาดใหญ่';
    return NextResponse.json(
      { ok: false, code: 'STORAGE_NOT_CONFIGURED', error: msg, message: msg },
      { status: 503 }
    );
  }

  let body: UploadUrlBody;
  try {
    body = (await req.json()) as UploadUrlBody;
  } catch {
    const msg = 'รูปแบบข้อมูลไม่ถูกต้อง';
    return NextResponse.json({ ok: false, code: 'BAD_JSON', error: msg, message: msg }, { status: 400 });
  }

  const filename = (body.filename || 'recording.webm').trim();
  const size = Number(body.size || 0);
  const type = (body.type || '').trim();

  const check = validateAudioUpload({ name: filename, size, type });
  if (!check.ok) {
    return NextResponse.json(
      { ok: false, code: check.code, error: check.error, message: check.error },
      { status: check.status }
    );
  }

  const path = `${guard.tenantId}/${randomUUID()}.${safeExt(filename)}`;

  const { data, error } = await admin.storage
    .from('audio-temp')
    .createSignedUploadUrl(path);

  if (error || !data?.signedUrl) {
    const msg = 'ไม่สามารถสร้างลิงก์อัปโหลดไฟล์เสียงชั่วคราวได้ กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'SIGNED_URL_FAILED', error: msg, message: msg },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    path,
    token: data.token,
    signedUrl: data.signedUrl,
  });
}
