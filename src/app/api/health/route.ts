import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    engine: 'Crystal Sales OS (Next.js 15)',
    kieEnvConfigured: Boolean(process.env.KIE_API_KEY),
  });
}
