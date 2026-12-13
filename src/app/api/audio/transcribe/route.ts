import { NextRequest, NextResponse } from 'next/server';
import { validateAudioUpload } from '@/lib/audioUpload';
import { guardApiRequest } from '@/lib/server/guard';
import { runServerAudioTranscription } from '@/lib/server/providers';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const maxDuration = 60;

const STORAGE_PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i;

interface TranscribeJsonBody {
  path?: string;
  filename?: string;
  mimeType?: string;
  durationSec?: number;
}

export async function POST(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'audio-transcribe',
    limit: 15,
    windowSec: 60,
    allowByok: true,
  });
  if (!guard.ok) return guard.response;

  const contentType = req.headers.get('content-type') || '';
  const byokKey =
    guard.kind === 'byok'
      ? guard.byokKey
      : (req.headers.get('x-kie-api-key') || req.headers.get('x-user-api-key') || '').trim() ||
        undefined;
  const byokBaseUrl = req.headers.get('x-kie-base-url');

  let buffer: Buffer | null = null;
  let filename = 'recording.webm';
  let mimeType = 'audio/webm';
  let durationSec: number | null = null;
  let storagePathToCleanup: string | null = null;

  try {
    if (contentType.includes('application/json')) {
      const json = (await req.json()) as TranscribeJsonBody;
      const path = (json.path || '').trim();
      if (json.filename) filename = json.filename;
      if (json.mimeType) mimeType = json.mimeType;
      if (typeof json.durationSec === 'number' && json.durationSec > 0) {
        durationSec = json.durationSec;
      }

      if (!path) {
        const msg = 'ไม่พบเส้นทางไฟล์เสียงที่อัปโหลด กรุณาอัปโหลดไฟล์เสียงใหม่อีกครั้ง';
        return NextResponse.json(
          { ok: false, code: 'MISSING_AUDIO_PATH', error: msg, message: msg },
          { status: 422 }
        );
      }

      // Strict tenant-prefix path validation (prevents cross-tenant path traversal)
      if (
        guard.kind !== 'session' ||
        !guard.tenantId ||
        !STORAGE_PATH_RE.test(path) ||
        !path.startsWith(`${guard.tenantId}/`)
      ) {
        const msg = 'ไม่มีสิทธิ์เข้าถึงไฟล์เสียงนี้';
        return NextResponse.json(
          { ok: false, code: 'FORBIDDEN_AUDIO_PATH', error: msg, message: msg },
          { status: 403 }
        );
      }

      const admin = getSupabaseAdminClient();
      if (!admin) {
        const msg = 'ยังไม่ได้ตั้งค่า Supabase Storage บนเซิร์ฟเวอร์';
        return NextResponse.json(
          { ok: false, code: 'STORAGE_NOT_CONFIGURED', error: msg, message: msg },
          { status: 503 }
        );
      }

      storagePathToCleanup = path;
      const { data: blob, error: dlErr } = await admin.storage
        .from('audio-temp')
        .download(path);

      if (dlErr || !blob) {
        const msg = 'ไม่สามารถดึงไฟล์เสียงจากพื้นที่จัดเก็บชั่วคราวได้ กรุณาอัปโหลดใหม่อีกครั้ง';
        return NextResponse.json(
          { ok: false, code: 'STORAGE_DOWNLOAD_FAILED', error: msg, message: msg },
          { status: 404 }
        );
      }

      const arrBuf = await blob.arrayBuffer();
      buffer = Buffer.from(arrBuf);
      mimeType = blob.type || mimeType;
    } else if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const fileEntry = formData.get('file') || formData.get('audio');
      if (!(fileEntry instanceof File) || fileEntry.size === 0) {
        const msg =
          'ไม่พบไฟล์เสียงที่อัปโหลด กรุณาเลือกไฟล์ .mp3, .m4a, .wav หรือ .webm อีกครั้ง หรือใช้แท็บวางข้อความแทน';
        return NextResponse.json(
          { ok: false, code: 'MISSING_AUDIO_FILE', error: msg, message: msg },
          { status: 422 }
        );
      }
      filename = fileEntry.name || filename;
      mimeType = fileEntry.type || mimeType;
      const durEntry = formData.get('durationSec');
      if (typeof durEntry === 'string' && Number(durEntry) > 0) {
        durationSec = Number(durEntry);
      }

      const uploadCheck = validateAudioUpload({
        name: filename,
        size: fileEntry.size,
        type: mimeType,
      });
      if (!uploadCheck.ok) {
        return NextResponse.json(
          { ok: false, code: uploadCheck.code, error: uploadCheck.error, message: uploadCheck.error },
          { status: uploadCheck.status }
        );
      }

      buffer = Buffer.from(await fileEntry.arrayBuffer());
    } else {
      const msg =
        'รูปแบบข้อมูลไม่ถูกต้อง กรุณาอัปโหลดไฟล์เสียง (multipart/form-data หรือ signed storage path)';
      return NextResponse.json(
        { ok: false, code: 'INVALID_CONTENT_TYPE', error: msg, message: msg },
        { status: 400 }
      );
    }

    const sizeCheck = validateAudioUpload({
      name: filename,
      size: buffer.byteLength,
      type: mimeType,
    });
    if (!sizeCheck.ok) {
      return NextResponse.json(
        { ok: false, code: sizeCheck.code, error: sizeCheck.error, message: sizeCheck.error },
        { status: sizeCheck.status }
      );
    }

    const result = await runServerAudioTranscription({
      buffer,
      filename,
      mimeType,
      useServerKeys: guard.useServerKeys,
      byokKey,
      byokBaseUrl,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, code: result.code, error: result.error, message: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      mode: 'live' as const,
      provider: result.provider,
      aiSource: 'kie-ai' as const,
      language: 'th',
      filename,
      durationSec,
      transcript: result.transcript,
      summary: `ถอดเสียงสำเร็จผ่าน ${result.provider === 'gemini' ? 'Gemini 2.5 Flash' : result.provider} (ลบไฟล์เสียงชั่วคราวแล้ว)`,
    });
  } catch {
    const msg = 'ไม่สามารถประมวลผลไฟล์เสียงได้ กรุณาลองใหม่หรือวางข้อความในแท็บวางข้อความแทน';
    return NextResponse.json(
      { ok: false, code: 'TRANSCRIBE_INTERNAL_ERROR', error: msg, message: msg },
      { status: 500 }
    );
  } finally {
    if (storagePathToCleanup) {
      const admin = getSupabaseAdminClient();
      if (admin) {
        await admin.storage
          .from('audio-temp')
          .remove([storagePathToCleanup])
          .catch(() => undefined);
      }
    }
  }
}
