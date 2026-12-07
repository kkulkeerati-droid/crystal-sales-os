import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'out');
const SHOTS_DIR = path.join(__dirname, 'screenshots');
const BASE_PATH = '/ai-sales-copilot';
const PORT = 18766;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const CDP_URL = 'http://127.0.0.1:9333';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url || '/', ORIGIN).pathname);
    if (!pathname.startsWith(BASE_PATH)) { res.writeHead(404); res.end('404'); return; }
    let rel = pathname.slice(BASE_PATH.length) || '/';
    if (rel.endsWith('/')) rel += 'index.html';
    let full = path.join(OUT_DIR, rel);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      const idx = path.join(full, 'index.html');
      if (fs.existsSync(idx)) full = idx;
      else { res.writeHead(404); res.end('404'); return; }
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

class CDPClient {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.nextId = 1; this.pending = new Map(); }
  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', reject);
      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(`${msg.error.code}: ${msg.error.message}`));
          else res(msg.result);
        }
      });
    });
  }
  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { res: resolve, rej: reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); } }, 20000);
    });
  }
  close() { try { this.ws?.close(); } catch {} }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = await startStaticServer();
  const ver = await fetch(`${CDP_URL}/json/version`).then((r) => r.json());
  const cdp = new CDPClient(ver.webSocketDebuggerUrl);
  await cdp.connect();

  let targetId = null;
  let sessionId = null;
  const out = {};

  try {
    const created = await cdp.send('Target.createTarget', { url: `${ORIGIN}${BASE_PATH}/`, background: true });
    targetId = created.targetId;
    sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);

    const evalJS = async (expr) => {
      const res = await cdp.send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, returnByValue: true, awaitPromise: true }, sessionId);
      if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
      return res.result?.value;
    };
    const setViewport = async (w, h, mobile) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile }, sessionId);
      await sleep(250);
    };
    const goto = async (route) => {
      await cdp.send('Page.navigate', { url: `${ORIGIN}${BASE_PATH}${route}` }, sessionId);
      for (let i = 0; i < 40; i++) {
        await sleep(150);
        const ok = await evalJS(`return document.readyState === 'complete' && document.body.innerText.trim().length > 20;`);
        if (ok) break;
      }
      await sleep(500);
    };
    const shot = async (name) => {
      const res = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
      fs.writeFileSync(path.join(SHOTS_DIR, name), Buffer.from(res.data, 'base64'));
    };

    // 1. In-App Browser Banner dismiss + clipboard fallback
    await cdp.send('Emulation.setUserAgentOverride', {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Line/13.0.0',
    }, sessionId);
    await setViewport(390, 844, true);
    await goto('/');
    await evalJS(`localStorage.clear(); sessionStorage.clear();`);
    await goto('/');

    out.inApp = await evalJS(`
      const bannerBefore = document.body.innerText.includes('คัดลอกลิงก์ไปเปิดใน Safari / Chrome');
      // Test clipboard fallback by deleting navigator.clipboard
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      const copyBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('คัดลอกลิงก์ไปเปิดใน Safari / Chrome'));
      copyBtn?.click();
      await new Promise(r => setTimeout(r, 250));
      const fallbackInputShown = Boolean(document.querySelector('#inapp-fallback-url[readonly]'));

      // Now click exact dismiss button
      const dismissBtn = document.querySelector('button[aria-label="ปิดแถบแจ้งเตือนเบราว์เซอร์ในแอป"]');
      dismissBtn?.click();
      await new Promise(r => setTimeout(r, 300));
      const bannerAfterDismiss = document.body.innerText.includes('คัดลอกลิงก์ไปเปิดใน Safari / Chrome');
      const sessionVal = sessionStorage.getItem('cso.inapp.banner.dismissed');
      return { bannerBefore, fallbackInputShown, foundDismissBtn: Boolean(dismissBtn), bannerAfterDismiss, sessionVal };
    `);
    await goto('/');
    out.inApp.staysDismissedAfterReload = await evalJS(`return !document.body.innerText.includes('คัดลอกลิงก์ไปเปิดใน Safari / Chrome');`);
    await cdp.send('Emulation.setUserAgentOverride', { userAgent: '' }, sessionId);

    // 2. Proposals exact IDs + @media print audit
    await setViewport(1440, 900, false);
    await goto('/proposals/');
    out.proposals = await evalJS(`
      const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (!el) return false;
        const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        s.call(el, String(val));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      };
      const hasIds = {
        base: Boolean(document.getElementById('proposal-base-value')),
        disc: Boolean(document.getElementById('proposal-discount-pct')),
        floor: Boolean(document.getElementById('proposal-floor-value')),
      };
      setVal('proposal-base-value', '100000');
      setVal('proposal-floor-value', '80000');
      setVal('proposal-discount-pct', '12');
      await new Promise(r => setTimeout(r, 300));
      const warnTxt = document.body.innerText;
      const amberWarnShown = warnTxt.includes('แจ้งเตือนส่วนลดเกินเกณฑ์มาตรฐาน 10%');

      setVal('proposal-discount-pct', '25');
      await new Promise(r => setTimeout(r, 300));
      const dangerTxt = document.body.innerText;
      const redDangerShown = dangerTxt.includes('แจ้งเตือนราคาต่ำกว่าเพดานขั้นต่ำ (Floor)');
      const giveGetShown = dangerTxt.includes('ข้อเสนอแลกเปลี่ยนที่แนะนำ (Give-Get)');

      // Also check signature block presence in DOM
      const hasSignatureBlock = dangerTxt.includes('ลงชื่อผู้เสนอราคา') || dangerTxt.includes('ผู้เสนอราคา') && dangerTxt.includes('ผู้อนุมัติ');
      return { hasIds, amberWarnShown, redDangerShown, giveGetShown, hasSignatureBlock };
    `);
    await shot('proposals-margin-guard-fixed.png');

    // Test @media print live in Chrome!
    await cdp.send('Emulation.setEmulatedMedia', { media: 'print' }, sessionId);
    await sleep(300);
    out.proposalsPrint = await evalJS(`
      const aside = document.querySelector('aside');
      const docHeader = document.querySelector('#quotation-print-sheet > header');
      const quoteArticle = document.querySelector('#quotation-print-sheet');
      return {
        asideDisplay: aside ? getComputedStyle(aside).display : null,
        docHeaderDisplay: docHeader ? getComputedStyle(docHeader).display : null,
        docHeaderTag: docHeader ? docHeader.tagName : null,
        articleDisplay: quoteArticle ? getComputedStyle(quoteArticle).display : null,
      };
    `);
    await shot('proposals-print-a4.png');
    await cdp.send('Emulation.setEmulatedMedia', { media: 'screen' }, sessionId);

    // 3. CRM Direct Mobile Kanban + Inspector open + Activity + Revival + 390px overflow + Esc
    await setViewport(1440, 900, false);
    await goto('/crm/');
    // Seed 9d and 16d deals + set kanban mode in sessionStorage
    await evalJS(`
      const raw = localStorage.getItem('cso.workspace');
      if (raw) {
        const ws = JSON.parse(raw);
        const now = Date.now();
        if (ws.deals[0]) { ws.deals[0].stage = 'proposal'; ws.deals[0].updatedAt = new Date(now - 9 * 86400000).toISOString(); }
        if (ws.deals[1]) { ws.deals[1].stage = 'negotiation'; ws.deals[1].updatedAt = new Date(now - 16 * 86400000).toISOString(); }
        localStorage.setItem('cso.workspace', JSON.stringify(ws));
      }
      sessionStorage.setItem('cso.crm.view', 'kanban');
    `);
    // Load directly at 390x844 mobile!
    await setViewport(390, 844, true);
    await goto('/crm/');
    // Click Kanban button if not already active
    await evalJS(`
      const kb = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Kanban');
      kb?.click();
      await new Promise(r => setTimeout(r, 350));
    `);
    out.crmMobileKanban = await evalJS(`
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    `);
    await shot('crm-kanban-mobile-direct.png');

    // Click an article card to open Deal Inspector!
    out.crmInspector = await evalJS(`
      const card = Array.from(document.querySelectorAll('article')).find(a => a.textContent?.includes('ค้าง 16 วัน')) || document.querySelector('article');
      card?.click();
      await new Promise(r => setTimeout(r, 400));
      const dialog = document.querySelector('[role="dialog"]');
      if (!dialog) return { opened: false };

      const mobileScrollWidth = document.documentElement.scrollWidth;
      const mobileInnerWidth = window.innerWidth;

      // Log activity
      const textareas = Array.from(dialog.querySelectorAll('textarea'));
      const actTa = textareas.find(t => /กิจกรรม|บันทึก|โน้ต|รายละเอียด/.test(t.placeholder || '')) || textareas[textareas.length - 1];
      let activityLogged = false;
      if (actTa) {
        const s = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        s.call(actTa, 'QA ยืนยันโทรติดตามดีลแล้ว');
        actTa.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise(r => setTimeout(r, 150));
        const addBtn = Array.from(dialog.querySelectorAll('button')).find(b => /เพิ่ม|บันทึกกิจกรรม/.test(b.textContent || ''));
        addBtn?.click();
        await new Promise(r => setTimeout(r, 350));
        activityLogged = dialog.innerText.includes('QA ยืนยันโทรติดตามดีลแล้ว');
      }

      // Click Revival copy button
      const copyBtn = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.includes('คัดลอก'));
      copyBtn?.click();
      await new Promise(r => setTimeout(r, 350));
      const ws = JSON.parse(localStorage.getItem('cso.workspace') || '{}');
      const revivalLogged = (ws.deals || []).some(d => (d.activities || []).some(a => a.kind === 'revival_copied'));

      return {
        opened: true,
        mobileScrollWidth,
        mobileInnerWidth,
        mobileOverflow: mobileScrollWidth > mobileInnerWidth,
        activityLogged,
        revivalLogged,
      };
    `);
    await shot('crm-inspector-open-mobile.png');

    // Press Escape to verify Inspector closes
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
    await sleep(300);
    out.crmInspector.closedByEsc = await evalJS(`return !document.querySelector('[role="dialog"]');`);

  } finally {
    if (targetId) { try { await cdp.send('Target.closeTarget', { targetId }); } catch {} }
    cdp.close();
    server.close();
  }

  fs.writeFileSync(path.join(__dirname, 'live-cdp-focused.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => { console.error(err); process.exit(1); });
