export const MAX_AUDIO_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB Whisper API limit

const ALLOWED_AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.m4a',
  '.wav',
  '.webm',
  '.ogg',
  '.mp4',
  '.mpeg',
  '.mpga',
]);

const ALLOWED_AUDIO_MIME_EXACT = new Set([
  'video/webm',
  'video/mp4',
  'application/ogg',
]);

export type AudioUploadValidation =
  | { ok: true }
  | { ok: false; status: 413 | 415; code: string; error: string };

function getExtension(filename: string): string {
  const lower = filename.trim().toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  return dotIdx >= 0 ? lower.slice(dotIdx) : '';
}

export function validateAudioUpload(file: {
  name: string;
  size: number;
  type?: string;
}): AudioUploadValidation {
  if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      status: 413,
      code: 'AUDIO_FILE_TOO_LARGE',
      error: `ไฟล์เสียงมีขนาดใหญ่เกินกำหนด (${mb} MB / สูงสุด 25 MB) กรุณาย่อไฟล์หรือใช้แท็บวางข้อความแทน`,
    };
  }

  const mime = (file.type || '').trim().toLowerCase().split(';')[0];
  const ext = getExtension(file.name);
  const hasAllowedExt = ext !== '' && ALLOWED_AUDIO_EXTENSIONS.has(ext);
  const hasAllowedMime =
    mime.startsWith('audio/') || ALLOWED_AUDIO_MIME_EXACT.has(mime);

  // Reject only when MIME is explicitly non-audio AND extension is not a supported audio format
  const isGenericBinaryMime =
    mime === '' || mime === 'application/octet-stream';

  if (hasAllowedMime && (hasAllowedExt || ext === '')) {
    return { ok: true };
  }
  if (isGenericBinaryMime && hasAllowedExt) {
    return { ok: true };
  }

  return {
    ok: false,
    status: 415,
    code: 'UNSUPPORTED_AUDIO_TYPE',
    error:
      'รูปแบบไฟล์ไม่รองรับ รองรับเฉพาะไฟล์เสียง .mp3, .m4a, .wav, .webm, .ogg หรือ .mp4 เท่านั้น',
  };
}
