import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getSupabaseServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get('code');
  const nextRaw = searchParams.get('next') || '/';
  // Prevent open redirects
  const nextPath = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/';

  const supabase = await getSupabaseServerClient();
  if (supabase && code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const admin = getSupabaseAdminClient();
      if (user && admin) {
        try {
          await admin.rpc('bootstrap_tenant', {
            p_user_id: user.id,
            p_email: user.email ?? '',
            p_full_name:
              typeof user.user_metadata?.full_name === 'string'
                ? user.user_metadata.full_name
                : '',
            p_workspace_name:
              typeof user.user_metadata?.workspace_name === 'string'
                ? user.user_metadata.workspace_name
                : '',
          });
        } catch {
          // Non-fatal: client store also calls /api/auth/bootstrap on load
        }
      }
      return NextResponse.redirect(`${origin}${nextPath}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
