import { NextRequest } from 'next/server';
import { handleAiChatPost } from '@/lib/server/aiChatHandler';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  return handleAiChatPost(req);
}
