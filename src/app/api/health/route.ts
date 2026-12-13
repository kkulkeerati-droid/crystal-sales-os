import { NextResponse } from 'next/server';
import { getProviderAvailability } from '@/lib/server/providers';
import { isSupabaseServerConfigured } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET() {
  const providers = getProviderAvailability();
  const supabaseConfigured = isSupabaseServerConfigured();

  return NextResponse.json({
    ok: true,
    engine: 'Sale AITeamMate v4.2 (Next.js 15)',
    aiConfigured: providers.aiConfigured,
    kieEnvConfigured: providers.aiConfigured,
    whisperConfigured: providers.whisperConfigured,
    supabaseConfigured,
    providers: {
      gemini: providers.gemini,
      kie: providers.kie,
      openai: providers.openai,
    },
  });
}
