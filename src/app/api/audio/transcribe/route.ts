import { NextRequest, NextResponse } from 'next/server';
import { validateAudioUpload } from '@/lib/audioUpload';
import { resolveTrustedUpstreamUrl } from '@/lib/upstreamUrl';

interface DemoMomPayload {
  summary: string;
  company: string;
  contactName: string;
  painPoints: string[];
  objections: string[];
  nextSteps: string[];
  recommendedTemp: 'hot' | 'warm' | 'cold';
  estimatedValue: number;
  callScore: number;
}

function redactSecret(text: string, secret?: string): string {
  if (!text || !secret || secret.length < 4) return text;
  return text.split(secret).join('[REDACTED]');
}

function buildExplicitDemoResponse(
  filename?: string,
  durationSec: number | null = 15
) {
  const safeDuration =
    typeof durationSec === 'number' &&
    Number.isFinite(durationSec) &&
    durationSec > 0
      ? durationSec
      : 15;
  const transcript =
    'เซลส์: สวัสดีครับคุณกิตติพงษ์ วันนี้ขออัปเดตเรื่องระบบบริหารทีมขายที่เราคุยกันไว้สัปดาห์ก่อนนะครับ\n' +
    'ลูกค้า: ครับ ตอนนี้ทีมขาย 15 คนยังบันทึกข้อมูลใน Excel กับไลน์กลุ่มอยู่เลย ทำให้ตอนประชุมวันจันทร์ผมไม่เห็นตัวเลข Real-time\n' +
    'เซลส์: เข้าใจเลยครับ ของเราสามารถสรุปบันทึกหลังประชุมแล้วอัปเดต Pipeline ให้อัตโนมัติ\n' +
    'ลูกค้า: ฟังดูดีครับ แต่กังวลเรื่องเวลา Migrate ข้อมูลเก่ากับกลัวทีมหน้างานไม่ยอมใช้ อีกอย่างราคาแพ็กเกจรายปีสูงกว่าที่ตั้งงบไว้เล็กน้อย\n' +
    'เซลส์: เรามีทีม Customer Success ช่วยโอนข้อมูล Excel ให้ฟรีภายใน 48 ชั่วโมง และจัด Onboarding 14 วันให้ทีมหน้างานใช้งานเป็นทันทีครับ\n' +
    'ลูกค้า: ถ้ามีทีมช่วยโอนข้อมูลให้ด้วย ก็น่าสนใจมากครับ ส่งใบเสนอราคาพร้อมแผน 14 วันมาให้ผมดูวันศุกร์นี้ได้เลย';

  const mom: DemoMomPayload = {
    summary:
      'ลูกค้าสนใจนำระบบไปแก้ปัญหาทีมขาย 15 คนบันทึกข้อมูลกระจัดกระจายใน Excel/LINE และต้องการเห็น Pipeline Real-time ก่อนประชุมวันจันทร์ โดยขอให้ส่งใบเสนอราคาพร้อมแผน Onboarding 14 วันภายในวันศุกร์นี้',
    company: 'บริษัท สยามโลจิสติกส์ กรุ๊ป จำกัด',
    contactName: 'คุณกิตติพงษ์ วัฒนา',
    painPoints: [
      'ทีมขาย 15 คนยังใช้ Excel และไลน์กลุ่ม ทำให้ข้อมูลกระจัดกระจาย',
      'ผู้บริหารไม่เห็นยอด Pipeline แบบ Real-time ก่อนประชุมประจำสัปดาห์',
    ],
    objections: [
      'กังวลเรื่องเวลา Migrate ข้อมูลเก่าและทีมหน้างานไม่ยอมใช้ระบบใหม่',
      'ราคาแพ็กเกจรายปีสูงกว่างบประมาณตั้งต้นเล็กน้อย',
    ],
    nextSteps: [
      'ส่งใบเสนอราคาพร้อมแผน Onboarding 14 วันภายในวันศุกร์',
      'นัด Kick-off โอนย้ายข้อมูล Excel ทดลองใช้ 48 ชั่วโมง',
    ],
    recommendedTemp: 'hot',
    estimatedValue: 480000,
    callScore: 84,
  };

  return {
    ok: true,
    mode: 'demo' as const,
    isSampleDemo: true,
    aiSource: 'smart-template' as const,
    language: 'th',
    filename: filename || 'sample-demo-call.webm',
    durationSec: safeDuration,
    transcript,
    mom,
  };
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') || '';
  const headerKey = req.headers.get('x-kie-api-key')?.trim();
  const envKieKey = process.env.KIE_API_KEY?.trim();
  const envOpenAiKey = process.env.OPENAI_API_KEY?.trim();
  const apiKey = headerKey || envKieKey || envOpenAiKey;
  const expectedServerHost: 'api.kie.ai' | 'api.openai.com' =
    !headerKey && !envKieKey && envOpenAiKey ? 'api.openai.com' : 'api.kie.ai';

  let filename = 'recording.webm';
  let durationSec: number | null = null;
  let forceDemo = false;
  let audioFile: File | null = null;

  try {
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const fileEntry = formData.get('file') || formData.get('audio');
      if (fileEntry instanceof File) {
        audioFile = fileEntry;
        filename = fileEntry.name || filename;
      }
      const modeEntry = formData.get('mode');
      if (modeEntry === 'demo') {
        forceDemo = true;
      }
      const durEntry = formData.get('durationSec');
      if (typeof durEntry === 'string' && Number(durEntry) > 0) {
        durationSec = Number(durEntry);
      }
    } else if (contentType.includes('application/json')) {
      const json = (await req.json()) as {
        filename?: string;
        durationSec?: number;
        mode?: string;
      };
      if (json.filename) filename = json.filename;
      if (typeof json.durationSec === 'number' && json.durationSec > 0) {
        durationSec = json.durationSec;
      }
      // STRICT HONESTY: ONLY allow demo response when caller explicitly passes mode === 'demo'
      if (json.mode === 'demo') {
        forceDemo = true;
      }
    } else {
      const msg =
        'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาอัปโหลดเป็นไฟล์เสียง (multipart/form-data)';
      return NextResponse.json(
        { ok: false, code: 'INVALID_CONTENT_TYPE', error: msg, message: msg },
        { status: 400 }
      );
    }
  } catch {
    const msg =
      'ไม่สามารถอ่านไฟล์เสียงหรือข้อมูลที่อัปโหลดได้ กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'BAD_REQUEST_PAYLOAD', error: msg, message: msg },
      { status: 400 }
    );
  }

  // Only explicit non-production demo requests receive sample demo data
  if (forceDemo) {
    if (process.env.NODE_ENV === 'production') {
      const msg =
        'โหมดสาธิตสำหรับ Endpoint นี้ถูกปิดใช้งานในสภาพแวดล้อม Production';
      return NextResponse.json(
        { ok: false, code: 'DEMO_MODE_DISABLED', error: msg, message: msg },
        { status: 400 }
      );
    }
    return NextResponse.json(buildExplicitDemoResponse(filename, durationSec));
  }

  // Real audio transcription checks — NEVER fall back to fake demo transcript
  if (!audioFile || audioFile.size === 0) {
    const msg =
      'ไม่พบไฟล์เสียงที่อัปโหลด กรุณาเลือกไฟล์ .mp3, .m4a, .wav หรือ .webm อีกครั้ง หรือใช้แท็บวางข้อความแทน';
    return NextResponse.json(
      { ok: false, code: 'MISSING_AUDIO_FILE', error: msg, message: msg },
      { status: 422 }
    );
  }

  const uploadCheck = validateAudioUpload({
    name: audioFile.name || filename,
    size: audioFile.size,
    type: audioFile.type,
  });
  if (!uploadCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        code: uploadCheck.code,
        error: uploadCheck.error,
        message: uploadCheck.error,
      },
      { status: uploadCheck.status }
    );
  }

  const upstreamCheck = resolveTrustedUpstreamUrl(
    req.headers.get('x-kie-base-url'),
    { usingServerEnvKey: !headerKey, expectedServerHost }
  );
  if (!upstreamCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        code: upstreamCheck.code,
        error: upstreamCheck.error,
        message: upstreamCheck.error,
      },
      { status: upstreamCheck.status }
    );
  }

  if (!apiKey) {
    const msg =
      'ยังไม่ได้ตั้งค่า API Key สำหรับเซิร์ฟเวอร์ถอดเสียง ระบบจะไม่สร้างบันทึกการประชุมจำลองจากไฟล์เสียง กรุณาวางข้อความแชทหรือพิมพ์สรุปในแท็บวางข้อความแทน';
    return NextResponse.json(
      { ok: false, code: 'NO_TRANSCRIPTION_API_KEY', error: msg, message: msg },
      { status: 422 }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const upstreamForm = new FormData();
    upstreamForm.append('file', audioFile, filename);
    upstreamForm.append('model', 'whisper-1');
    upstreamForm.append('language', 'th');

    const res = await fetch(`${upstreamCheck.baseUrl}/audio/transcriptions`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: upstreamForm,
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!res.ok) {
      const statusHint =
        res.status === 401 || res.status === 403
          ? 'API Key ไม่ถูกต้องหรือไม่มีสิทธิ์ใช้งานบริการถอดเสียง'
          : `บริการถอดเสียงต้นทางตอบกลับผิดพลาด (HTTP ${res.status})`;
      const msg = redactSecret(
        `${statusHint} ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาลองใหม่หรือใช้แท็บวางข้อความแทน`,
        apiKey
      );
      return NextResponse.json(
        {
          ok: false,
          code: 'UPSTREAM_WHISPER_ERROR',
          error: msg,
          message: msg,
        },
        { status: 502 }
      );
    }

    const ct = res.headers.get('content-type') || '';
    if (!ct.toLowerCase().includes('application/json')) {
      const msg =
        'บริการถอดเสียงตอบกลับในรูปแบบที่ไม่รองรับ ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาใช้แท็บวางข้อความแทน';
      return NextResponse.json(
        {
          ok: false,
          code: 'UPSTREAM_INVALID_RESPONSE',
          error: msg,
          message: msg,
        },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { text?: string };
    const text = typeof data.text === 'string' ? data.text.trim() : '';

    if (!text) {
      const msg =
        'ไม่พบข้อความเสียงพูดในไฟล์ที่อัปโหลด ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาตรวจสอบไฟล์เสียงหรือใช้แท็บวางข้อความแทน';
      return NextResponse.json(
        {
          ok: false,
          code: 'EMPTY_TRANSCRIPTION',
          error: msg,
          message: msg,
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      ok: true,
      mode: 'live' as const,
      aiSource: 'kie-ai' as const,
      language: 'th',
      filename,
      durationSec,
      transcript: text,
    });
  } catch {
    clearTimeout(timeout);
    const msg =
      'เชื่อมต่อเซิร์ฟเวอร์ถอดเสียงไม่สำเร็จหรือหมดเวลาเชื่อมต่อ ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาลองใหม่หรือวางข้อความในแท็บวางข้อความแทน';
    return NextResponse.json(
      {
        ok: false,
        code: 'UPSTREAM_NETWORK_ERROR',
        error: msg,
        message: msg,
      },
      { status: 502 }
    );
  }
}
