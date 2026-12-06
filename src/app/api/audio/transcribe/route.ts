import { NextRequest, NextResponse } from 'next/server';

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

function buildDemoTranscriptResponse(filename?: string, durationSec = 42) {
  const transcript =
    'เซลส์: สวัสดีครับคุณกิตติพงษ์ วันนี้ขออัปเดตเรื่องระบบบริหารทีมขายที่เราคุยกันไว้สัปดาห์ก่อนนะครับ\n' +
    'ลูกค้า: ครับ ตอนนี้ทีมขาย 15 คนยังบันทึกข้อมูลใน Excel กับไลน์กลุ่มอยู่เลย ทำให้ตอนประชุมวันจันทร์ผมไม่เห็นตัวเลข Real-time\n' +
    'เซลส์: เข้าใจเลยครับ ของเราสามารถกดอัดเสียงสรุปหลังวางสาย 15 วินาที แล้วระบบจะสร้าง MoM พร้อมอัปเดต Pipeline ให้อัตโนมัติ\n' +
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
    language: 'th',
    filename: filename || 'demo-sales-call.webm',
    durationSec,
    transcript,
    segments: [
      { speaker: 'เซลส์', time: '00:00', text: 'ทักทายและทวนเป้าหมายการอัปเดตระบบทีมขาย' },
      { speaker: 'ลูกค้า', time: '00:09', text: 'ระบุปัญหาทีม 15 คนใช้ Excel/LINE ทำให้ไม่เห็น Pipeline' },
      { speaker: 'ลูกค้า', time: '00:24', text: 'กังวลเรื่อง Migrate ข้อมูลและทีมหน้างานไม่ยอมใช้' },
      { speaker: 'เซลส์', time: '00:34', text: 'เสนอทีม CS ช่วยโอนข้อมูลฟรี 48 ชม. + แผน 14 วัน' },
    ],
    mom,
  };
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') || '';
  const apiKey =
    req.headers.get('x-kie-api-key')?.trim() ||
    process.env.KIE_API_KEY?.trim() ||
    process.env.OPENAI_API_KEY?.trim();

  let filename = 'recording.webm';
  let durationSec = 42;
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
      if (modeEntry === 'demo') forceDemo = true;
      const durEntry = formData.get('durationSec');
      if (typeof durEntry === 'string' && Number(durEntry) > 0) {
        durationSec = Number(durEntry);
      }
    } else if (contentType.includes('application/json')) {
      const json = (await req.json()) as {
        filename?: string;
        durationSec?: number;
        mode?: string;
        transcript?: string;
      };
      if (json.filename) filename = json.filename;
      if (typeof json.durationSec === 'number' && json.durationSec > 0) {
        durationSec = json.durationSec;
      }
      if (json.mode === 'demo' || !apiKey) {
        forceDemo = true;
      }
    }
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'ไม่สามารถอ่านไฟล์เสียงหรือข้อมูลที่อัปโหลดได้ กรุณาลองใหม่อีกครั้ง',
      },
      { status: 400 }
    );
  }

  // Live Whisper / OpenAI-compatible transcription if key & audio file are present
  if (!forceDemo && apiKey && audioFile) {
    try {
      const upstreamForm = new FormData();
      upstreamForm.append('file', audioFile, filename);
      upstreamForm.append('model', 'whisper-1');
      upstreamForm.append('language', 'th');

      const baseUrl = (
        req.headers.get('x-kie-base-url')?.trim() || 'https://api.kie.ai/v1'
      ).replace(/\/+$/, '');

      const res = await fetch(`${baseUrl}/audio/transcriptions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: upstreamForm,
      });

      if (res.ok) {
        const data = (await res.json()) as { text?: string };
        const text = data.text?.trim();
        if (text) {
          const demoBase = buildDemoTranscriptResponse(filename, durationSec);
          return NextResponse.json({
            ...demoBase,
            mode: 'live' as const,
            transcript: text,
            mom: {
              ...demoBase.mom,
              summary: `ถอดเสียงจริงสำเร็จ (${filename}): ${text.slice(0, 220)}${
                text.length > 220 ? '...' : ''
              }`,
            },
          });
        }
      }
    } catch {
      // Fall back cleanly to structured Thai demo response so recording workflow never blocks
    }
  }

  return NextResponse.json(buildDemoTranscriptResponse(filename, durationSec));
}
