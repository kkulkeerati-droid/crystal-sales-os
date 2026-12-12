import { NextRequest, NextResponse } from 'next/server';
import { lookup } from 'node:dns/promises';
import { isBlockedAddress, validatePublicHttpsUrl } from '@/lib/v4/netSafety';
import { resolveTrustedUpstreamUrl } from '@/lib/upstreamUrl';
import { clientIp, hasValidSecret, rateLimit } from '@/lib/v4/apiGuard';

export const runtime = 'nodejs';

const TIMEOUT_MS = 8000;
const MAX_BYTES = 1_000_000;
const MAX_REDIRECTS = 3;

interface ScrapeBody {
  url?: string;
  summarize?: boolean;
}

async function assertPublicHost(hostname: string): Promise<void> {
  const addrs = await lookup(hostname, { all: true, verbatim: true });
  if (addrs.length === 0 || addrs.some((a) => isBlockedAddress(a.address))) {
    throw new Error('BLOCKED_HOST');
  }
}

async function safeFetch(startUrl: URL, signal: AbortSignal): Promise<{ res: Response; finalUrl: URL }> {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const check = validatePublicHttpsUrl(current.toString());
    if (!check.ok) throw new Error('BLOCKED_HOST');
    await assertPublicHost(current.hostname);
    const res = await fetch(current, {
      redirect: 'manual',
      signal,
      headers: {
        'user-agent': 'SaleAITeamMate-Intel/4.0',
        accept: 'text/html,application/xhtml+xml',
      },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('BAD_REDIRECT');
      current = new URL(loc, current);
      continue;
    }
    return { res, finalUrl: current };
  }
  throw new Error('TOO_MANY_REDIRECTS');
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await reader.cancel().catch(() => undefined);
  return new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(chunks));
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function metaContent(html: string, key: string): string {
  const re = new RegExp(
    `<meta[^>]+(?:name|property)=["']${key}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${key}["']`,
    'i'
  );
  const m = re.exec(html);
  return decodeEntities((m?.[1] ?? m?.[2] ?? '').trim());
}

function extractPage(html: string) {
  const title = decodeEntities((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').trim());
  const description = metaContent(html, 'description') || metaContent(html, 'og:description');
  const text = decodeEntities(
    html
      .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 6000);
  return { title, description, text };
}

const PRICE_RE = /(?:฿|THB|บาท|\$)\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?(?:฿|บาท|THB)/gi;

function heuristicIntel(page: { title: string; description: string; text: string }) {
  const prices = [...new Set(page.text.match(PRICE_RE) ?? [])].slice(0, 6);
  const sentences = page.text.split(/(?<=[.!?])\s+|\s{2,}/).map((s) => s.trim()).filter((s) => s.length > 25);
  return {
    products: page.title ? [page.title.slice(0, 120)] : [],
    price: prices.length ? prices.join(', ') : '',
    usp: page.description ? [page.description.slice(0, 200)] : sentences.slice(0, 2).map((s) => s.slice(0, 200)),
    insights: sentences.slice(2, 5).map((s) => s.slice(0, 200)),
  };
}

async function summarizeWithKie(
  page: { title: string; description: string; text: string },
  apiKey: string
): Promise<ReturnType<typeof heuristicIntel> | null> {
  const upstream = resolveTrustedUpstreamUrl(process.env.KIE_BASE_URL, { usingServerEnvKey: true });
  if (!upstream.ok) return null;
  try {
    const res = await fetch(`${upstream.baseUrl}/chat/completions`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.KIE_MODEL?.trim() || 'gpt-4o-mini',
        temperature: 0.2,
        max_tokens: 700,
        messages: [
          {
            role: 'system',
            content:
              'Extract sales intelligence from website text. Reply with JSON only: {"products":string[],"price":string,"usp":string[],"insights":string[]}. Use only facts in the text. If unknown use empty values.',
          },
          { role: 'user', content: `${page.title}\n${page.description}\n${page.text}`.slice(0, 6000) },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = data.choices?.[0]?.message?.content ?? '';
    const json = /\{[\s\S]*\}/.exec(raw)?.[0];
    if (!json) return null;
    const p = JSON.parse(json) as Partial<ReturnType<typeof heuristicIntel>>;
    const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).slice(0, 8) : []);
    return {
      products: arr(p.products),
      price: typeof p.price === 'string' ? p.price.slice(0, 300) : '',
      usp: arr(p.usp),
      insights: arr(p.insights),
    };
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  if (!rateLimit('a2-scrape', clientIp(req.headers), 20)) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  let body: ScrapeBody;
  try {
    body = (await req.json()) as ScrapeBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const check = validatePublicHttpsUrl(body.url);
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.error }, { status: 400 });
  }

  try {
    const { res, finalUrl } = await safeFetch(check.url, AbortSignal.timeout(TIMEOUT_MS));
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: `Upstream returned ${res.status}` }, { status: 502 });
    }
    const type = res.headers.get('content-type') ?? '';
    if (!/text\/html|application\/xhtml/i.test(type)) {
      return NextResponse.json({ ok: false, error: 'Only HTML pages are supported' }, { status: 415 });
    }
    const page = extractPage(await readCapped(res));
    const apiKey = process.env.KIE_API_KEY?.trim();
    // Server-side KIE quota is only spent for callers presenting the shared secret.
    const secretConfigured = Boolean(process.env.AITEAMMATE_API_SECRET?.trim());
    const mayUseServerKey = secretConfigured && hasValidSecret(req.headers);
    const wantAi = body.summarize !== false && Boolean(apiKey) && mayUseServerKey;
    const ai = wantAi && apiKey ? await summarizeWithKie(page, apiKey) : null;
    const intel = ai ?? heuristicIntel(page);
    return NextResponse.json({
      ok: true,
      source: finalUrl.toString(),
      mode: ai ? 'ai-kie' : 'smart-template',
      title: page.title,
      description: page.description,
      ...intel,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'BLOCKED_HOST') {
      return NextResponse.json({ ok: false, error: 'Private, loopback and metadata addresses are blocked' }, { status: 400 });
    }
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return NextResponse.json({ ok: false, error: 'Fetch timed out after 8 seconds' }, { status: 504 });
    }
    return NextResponse.json({ ok: false, error: 'Could not fetch the page' }, { status: 502 });
  }
}
