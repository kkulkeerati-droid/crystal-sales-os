# Crystal Sales OS — Master Project Guide for Claude Code Desktop

## 1. Project Overview
- **Product:** **Crystal Sales OS** — B2B Agentic AI Assist Sale Team (11 Digital Employee Agents `A1–A11` + 36 Thai Industry Presets + Google Sheet CRM Template + 1-Click `Marketing Agency` Demo Mode).
- **Live Web App (GitHub Pages):** https://kkulkeerati-droid.github.io/ai-sales-copilot/
- **GitHub Repos:**
  - Full-Stack Source (`Next.js 15` + API): https://github.com/kkulkeerati-droid/crystal-sales-os
  - GitHub Pages Deploy Repo (App + `/funnel/`): https://github.com/kkulkeerati-droid/ai-sales-copilot

## 2. Folder Map
- `crystal-sales-os/` — Production Next.js 15 App Router + TypeScript + Tailwind + Lucide + Recharts
  - 9 Live Routes: `/` (A1 Dashboard), `/prep` (A2 Research + A3 Match), `/crm` (A5 Auto-CRM Draft + A11 Follow-Up), `/record` (A4 Meeting Recorder & Central Data Hub), `/proposals` (A3 3-Tier Proposal + Margin Guardrail + VAT/WHT/200% Tax), `/insights` (A6 Win/Loss + A8 Business Advisor 4 Pillars), `/team` (A7 Coaching 30-60-90 + A9 Product Quiz), `/roleplay` (A10 AI Role-Play + Leader Benchmark Video), `/xray` (Live A4→A5–A11 Flow + ROI)
  - Core Files: `src/lib/types.ts`, `src/lib/agents.ts`, `src/lib/store.tsx`, `src/lib/selectors.ts`, `src/lib/migrations.ts`, `src/lib/backup.ts`, `src/lib/industryPresets.ts`, `src/components/AppShell.tsx`, `src/components/shell/OnboardingWizard.tsx`
- `deploy-site/` — GitHub Pages static build output (`out/*` + `funnel/` preserved)
- `sales-page/` — Source HTML for Editorial Sales Page (`sales-copilot.html`), 10-Slide Pitch Deck (`partner-pitch-deck.html`), 15-Slide Executive Deck (`business-plan-deck.html`), Lead Magnet Quiz, and OTO Upsell
- `playbooks/` — Business strategy, 100 Pain Points, Fable 10-Agent Architecture (`16-fable-10-agent-master-architecture.md`), and 11-Agent v2 Delta Spec (`16b-11-agent-v2-delta-spec.md`)
- `business-plan-slides/` — 15 ChatGPT GPT Image 16:9 PNGs + PDF + clean Apple Keynote `.pptx` + Presenter Notes
- `howto-video/` — HyperFrames 9-scene button-by-button walkthrough MP4 (`crystal-sales-os-howto.mp4`, ElevenLabs `eleven_v3` `Nuttapol B2B`)
- `ad-posters/` — 10 ChatGPT GPT Image commercial ad posters (`ad-01.png`..`ad-10.png`)
- `cloud-deploy/` — Cloudflare Pages / Vercel API routes + Supabase SQL/RLS + Payment/VoIP webhooks
- `skills-pack/` — 19 installable skills + Python analyzers + Google Sheets CRM Apps Script (`crm_webhook_appscript.gs`)

## 3. Build, Test & Deploy Workflow
```bash
# Typecheck & Unit Verification (19/19 checks)
cd crystal-sales-os
npx tsc --noEmit
npx tsx qa/unit-verify.mts

# Static Export for GitHub Pages (MUST stash src/app/api during export & preserve deploy-site/funnel/)
STASH_DIR="/tmp/crystal_api_stash_$$"
trap '[ -d "$STASH_DIR/api" ] && [ ! -d src/app/api ] && mv "$STASH_DIR/api" src/app/api; rm -rf "$STASH_DIR"' EXIT
mkdir -p "$STASH_DIR" && mv src/app/api "$STASH_DIR/api"
rm -rf .next out && STATIC_EXPORT=1 npm run build
mv "$STASH_DIR/api" src/app/api && rmdir "$STASH_DIR" && trap - EXIT
rsync -a --delete --exclude='.git' --exclude='funnel' --exclude='.nojekyll' out/ ../deploy-site/
```
- Commit with `-c user.name="Thanatos66" -c user.email="k.kulkeerati@gmail.com"` and push BOTH `crystal-sales-os` and `deploy-site`.

## 4. Non-Negotiable Rules
- **Zero AI Slop:** Crisp Stripe/Linear Crystal Blue (`#1D4ED8`) & Obsidian (`#09090B`) on White (`#FFFFFF`) / Slate (`#FAFAFA`). **0 emojis across `src/`** (use `lucide-react` only). Always use `tabular-nums` for currency/metrics and include Thai `<HelpTip />` on non-obvious controls.
- **Honesty & Security:** Label `Smart Template` vs `AI (Kie.ai)` clearly; keep BYOK API keys in `sessionStorage` by default (never export keys in JSON backup); block fake MoM/scores on empty `.mp3` transcripts in Local Browser Mode; anonymize PII in Roleplay scenarios.
- **Pricing Ladder (Locked):** Solo `฿6,900` · Pro Team `฿19,900` · Executive Coaching `฿59,000` (200% Tax) · Corporate On-Site `฿89,000–150,000+` (200% Tax).
- **Media Rules:** Audio TTS = ElevenLabs `eleven_v3` ONLY (never `edge-tts`); Ad Posters / Visual Slides = ChatGPT GPT Image via Chrome `Profile 48` (`cdp-share` `http://127.0.0.1:9333` background tabs only).
