import { NextRequest, NextResponse } from 'next/server';
import { guardApiRequest } from '@/lib/server/guard';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (safely under Vercel 4.5 MB body cap)
const MAX_EXTRACTED_BYTES = 50 * 1024; // 50 KB UTF-8 text cap
const GEMINI_TIMEOUT_MS = 50_000;

const PDF_EXTRACT_PROMPT = [
  'คุณคือผู้เชี่ยวชาญด้าน Product Knowledge Base สำหรับทีมขาย B2B/B2C ในประเทศไทย',
  'อ่านเอกสาร PDF โบรชัวร์/แคตตาล็อกสินค้าหรือใบราคาที่แนบมา แล้วสกัดข้อมูลเป็นภาษาไทยในรูปแบบ Markdown ที่กระชับ ชัดเจน และพร้อมให้ AI Sales Agents (A2, A3, A8, A10) นำไปใช้อ้างอิงได้ทันที',
  '',
  'จัดโครงสร้างหัวข้อดังนี้ (หากหัวข้อใดไม่ปรากฏในเอกสาร ให้ระบุว่า "ไม่ระบุในเอกสาร" โดยห้ามแต่งข้อมูลเอง):',
  '## 1. ชื่อสินค้า / บริการหลัก',
  '## 2. จุดเด่นและจุดขายสำคัญ (USP)',
  '## 3. ช่วงราคา แพ็กเกจ และเงื่อนไข',
  '## 4. กลุ่มลูกค้าเป้าหมาย (Target Customer / ICP)',
  '## 5. ข้อโต้แย้งที่พบบ่อยและคำตอบมาตรฐาน (Objection Handling)',
  '',
  'กฎสำคัญ: คงตัวเลข ราคา สเปก และเงื่อนไขสำคัญตามเอกสารต้นฉบับอย่างแม่นยำ ไม่ต้องใส่คำเกริ่นหรือคำลงท้ายที่ไม่จำเป็น',
].join('\n');

function redactSecret(text: string, secret?: string): string {
  if (!text || !secret || secret.length < 4) return text;
  return text.split(secret).join('[REDACTED]');
}

function truncateUtf8(input: string, maxBytes: number): string {
  const buf = Buffer.from(input, 'utf8');
  if (buf.byteLength <= maxBytes) return input;
  // Slice safely on UTF-8 character boundary
  let end = maxBytes;
  while (end > 0 && (buf[end] & 0xc0) === 0x80) {
    end -= 1;
  }
  return buf.subarray(0, end).toString('utf8').trimEnd();
}

function detectFileKind(filename: string, mimeType: string): 'pdf' | 'text' | 'unsupported' {
  const lowerName = filename.toLowerCase();
  const lowerMime = mimeType.toLowerCase();

  if (lowerMime === 'application/pdf' || lowerName.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md') ||
    lowerMime === 'text/plain' ||
    lowerMime === 'text/markdown'
  ) {
    return 'text';
  }
  return 'unsupported';
}

function hasPdfHeader(buffer: Buffer): boolean {
  if (buffer.byteLength < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

export async function POST(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'kb-extract',
    limit: 15,
    windowSec: 60,
    allowByok: true,
  });
  if (!guard.ok) return guard.response;

  const contentType = req.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    const msg = 'รูปแบบคำขอไม่ถูกต้อง กรุณาส่งไฟล์ผ่าน multipart/form-data';
    return NextResponse.json(
      { ok: false, code: 'INVALID_CONTENT_TYPE', error: msg, message: msg },
      { status: 400 }
    );
  }

  try {
    const formData = await req.formData();
    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof File) || fileEntry.size === 0) {
      const msg = 'ไม่พบไฟล์เอกสารที่อัปโหลด กรุณาเลือกไฟล์ .pdf, .txt หรือ .md';
      return NextResponse.json(
        { ok: false, code: 'MISSING_FILE', error: msg, message: msg },
        { status: 422 }
      );
    }

    const filename = (fileEntry.name || 'document').trim().slice(0, 180);
    const mimeType = (fileEntry.type || '').trim();

    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      const msg = 'ไฟล์มีขนาดเกิน 4 MB กรุณาย่อขนาดไฟล์หรือแบ่งเฉพาะหน้าสินค้าสำคัญ';
      return NextResponse.json(
        { ok: false, code: 'FILE_TOO_LARGE', error: msg, message: msg },
        { status: 413 }
      );
    }

    const kind = detectFileKind(filename, mimeType);
    if (kind === 'unsupported') {
      const msg = 'รองรับเฉพาะไฟล์ .pdf, .txt และ .md เท่านั้น';
      return NextResponse.json(
        { ok: false, code: 'UNSUPPORTED_FILE_TYPE', error: msg, message: msg },
        { status: 415 }
      );
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_BYTES) {
      const msg = 'ขนาดไฟล์ไม่อยู่ในเกณฑ์ที่รองรับ (1 ไบต์ - 4 MB)';
      return NextResponse.json(
        { ok: false, code: 'INVALID_FILE_SIZE', error: msg, message: msg },
        { status: buffer.byteLength > MAX_UPLOAD_BYTES ? 413 : 422 }
      );
    }

    // Plain text / Markdown path
    if (kind === 'text') {
      const rawText = buffer.toString('utf8').replace(/\0/g, '').trim();
      if (!rawText) {
        const msg = 'ไม่พบข้อความในไฟล์ กรุณาตรวจสอบไฟล์แล้วลองใหม่อีกครั้ง';
        return NextResponse.json(
          { ok: false, code: 'EMPTY_TEXT_FILE', error: msg, message: msg },
          { status: 422 }
        );
      }
      const extractedText = truncateUtf8(rawText, MAX_EXTRACTED_BYTES);
      return NextResponse.json({
        ok: true,
        filename,
        extractedText,
        provider: 'local-text',
        summary: `อ่านไฟล์ข้อความ "${filename}" สำเร็จ (${(
          Buffer.byteLength(extractedText, 'utf8') / 1024
        ).toFixed(1)} KB)`,
      });
    }

    // PDF path via Gemini 3.1 Flash Lite
    if (!hasPdfHeader(buffer)) {
      const msg = 'ไฟล์ที่เลือกไม่ใช่เอกสาร PDF ที่สมบูรณ์ กรุณาตรวจสอบไฟล์แล้วลองใหม่';
      return NextResponse.json(
        { ok: false, code: 'INVALID_PDF_FILE', error: msg, message: msg },
        { status: 422 }
      );
    }

    const byokKey =
      guard.kind === 'byok'
        ? guard.byokKey
        : (req.headers.get('x-kie-api-key') || req.headers.get('x-user-api-key') || '').trim();

    const apiKey = byokKey
      ? byokKey
      : guard.useServerKeys
      ? (process.env.GEMINI_API_KEY || '').trim()
      : '';

    if (!apiKey) {
      const msg =
        'ยังไม่ได้ตั้งค่า Gemini API Key สำหรับสกัดไฟล์ PDF กรุณาเข้าสู่ระบบหรือกรอก Gemini API Key ในหน้าตั้งค่า';
      return NextResponse.json(
        { ok: false, code: 'GEMINI_KEY_MISSING', error: msg, message: msg },
        { status: 503 }
      );
    }

    const model = process.env.GEMINI_KB_MODEL?.trim() || 'gemini-3.1-flash-lite';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const genRes = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                inline_data: {
                  mime_type: 'application/pdf',
                  data: buffer.toString('base64'),
                },
              },
              {
                text: PDF_EXTRACT_PROMPT,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 4096,
        },
      }),
    });

    if (!genRes.ok) {
      const status =
        genRes.status === 429
          ? 429
          : genRes.status === 401 || genRes.status === 403
          ? genRes.status
          : 502;
      const msg =
        genRes.status === 429
          ? 'โควตา Gemini AI เต็มชั่วคราว กรุณารอสักครู่แล้วลองใหม่อีกครั้ง'
          : genRes.status === 400 || genRes.status === 401 || genRes.status === 403
          ? 'Gemini API Key ไม่ถูกต้องหรือไม่มีสิทธิ์ใช้งาน กรุณาตรวจสอบคีย์ในหน้าตั้งค่า'
          : redactSecret(
              `ไม่สามารถสกัดข้อมูล PDF ผ่าน Gemini AI ได้ในขณะนี้ (HTTP ${genRes.status})`,
              apiKey
            );
      return NextResponse.json(
        { ok: false, code: 'GEMINI_EXTRACT_ERROR', error: msg, message: msg },
        { status }
      );
    }

    const data = (await genRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawExtracted = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!rawExtracted) {
      const msg =
        'AI ไม่พบข้อมูลสินค้าในไฟล์ PDF นี้ (อาจเป็นไฟล์สแกนที่อ่านข้อความไม่ได้) กรุณาลองไฟล์อื่นหรือวางข้อความแทน';
      return NextResponse.json(
        { ok: false, code: 'GEMINI_EMPTY_EXTRACT', error: msg, message: msg },
        { status: 422 }
      );
    }

    const extractedText = truncateUtf8(rawExtracted, MAX_EXTRACTED_BYTES);
    const sizeKb = (Buffer.byteLength(extractedText, 'utf8') / 1024).toFixed(1);

    return NextResponse.json({
      ok: true,
      filename,
      extractedText,
      provider: 'gemini',
      summary: `สกัดข้อมูลโบรชัวร์ PDF "${filename}" สำเร็จด้วย ${model} (${sizeKb} KB) พร้อมให้ A2/A3/A8/A10 ใช้งานแล้ว`,
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    const msg = isTimeout
      ? 'การสกัดข้อมูลไฟล์ PDF ใช้เวลานานเกินกำหนด กรุณาลองใช้ไฟล์ที่จำนวนหน้าน้อยลง'
      : 'ไม่สามารถประมวลผลไฟล์เอกสารได้ กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json(
      {
        ok: false,
        code: isTimeout ? 'EXTRACT_TIMEOUT' : 'EXTRACT_INTERNAL_ERROR',
        error: msg,
        message: msg,
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
