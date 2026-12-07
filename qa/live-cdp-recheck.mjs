import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'out');
const SHOTS_DIR = path.join(__dirname, 'screenshots');
const BASE_PATH = '/ai-sales-copilot';
const PORT = 18775;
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
  const apiHits = [];
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url || '/', ORIGIN).pathname);
    if (pathname.includes('/api/')) {
      apiHits.push(`${req.method} ${pathname}`);
      res.writeHead(404);
      res.end('no-api');
      return;
    }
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
    server.listen(PORT, '127.0.0.1', () => resolve({ server, apiHits }));
  });
}

class CDPClient {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.nextId = 1; this.pending = new Map(); this.listeners = new Map(); }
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
        } else if (msg.method) {
          const key = `${msg.sessionId || ''}:${msg.method}`;
          for (const fn of this.listeners.get(key) || []) fn(msg.params);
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
  on(method, fn, sessionId) {
    const key = `${sessionId}:${method}`;
    if (!this.listeners.has(key)) this.listeners.set(key, []);
    this.listeners.get(key).push(fn);
  }
  close() { try { this.ws?.close(); } catch {} }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { server, apiHits } = await startStaticServer();
  const ver = await fetch(`${CDP_URL}/json/version`).then((r) => r.json());
  const cdp = new CDPClient(ver.webSocketDebuggerUrl);
  await cdp.connect();

  let targetId = null;
  const out = {
    consoleErrors: [],
    pageErrors: [],
    httpErrors: [],
    apiHits: [],
  };

  try {
    const created = await cdp.send('Target.createTarget', { url: 'about:blank', background: true });
    targetId = created.targetId;
    const sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Log.enable', {}, sessionId);
    await cdp.send('Network.enable', {}, sessionId);

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') out.consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
    }, sessionId);
    cdp.on('Runtime.exceptionThrown', (p) => {
      out.pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception');
    }, sessionId);
    cdp.on('Network.responseReceived', (p) => {
      if (p.response?.status >= 400) out.httpErrors.push({ status: p.response.status, url: p.response.url });
    }, sessionId);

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
        const ok = await evalJS(`return document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 20;`);
        if (ok) break;
      }
      await sleep(500);
    };
    const shot = async (name) => {
      const res = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
      fs.writeFileSync(path.join(SHOTS_DIR, name), Buffer.from(res.data, 'base64'));
    };

    // 1. Dashboard Desktop Recharts instant paint
    await setViewport(1440, 900, false);
    await goto('/');
    await evalJS(`localStorage.clear(); sessionStorage.clear();`);
    await goto('/');
    out.dashboardRecharts = await evalJS(`
      const barPaths = Array.from(document.querySelectorAll('.recharts-bar-rectangle path'));
      const widths = barPaths.map(p => Math.round(p.getBoundingClientRect().width));
      const maxBarWidth = widths.length ? Math.max(...widths) : 0;
      return { barCount: barPaths.length, widths, maxBarWidth };
    `);
    await shot('dashboard-desktop.png');

    // 2. BUG-01: Proposals Print A4 (header visible + signature block + AppShell header hidden)
    await goto('/proposals/');
    await cdp.send('Emulation.setEmulatedMedia', { media: 'print' }, sessionId);
    await sleep(350);
    out.bug01PrintA4 = await evalJS(`
      const appHeader = document.querySelector('header[data-print-hide="true"]');
      const aside = document.querySelector('aside');
      const docHeader = document.querySelector('[aria-label="ส่วนหัวใบเสนอราคา"]');
      const quoteArticle = document.querySelector('#quotation-print-sheet');
      const txt = quoteArticle?.innerText || '';
      const hdrRect = docHeader?.getBoundingClientRect();
      return {
        appHeaderDisplay: appHeader ? getComputedStyle(appHeader).display : null,
        asideDisplay: aside ? getComputedStyle(aside).display : null,
        docHeaderDisplay: docHeader ? getComputedStyle(docHeader).display : null,
        docHeaderHeight: hdrRect ? Math.round(hdrRect.height) : 0,
        hasQuoteNo: /QT-2026-\\d{4}/.test(txt),
        hasCompany: txt.includes('บริษัท'),
        hasValidUntil: txt.includes('ใช้ได้ถึง'),
        hasSignatures: txt.includes('ในนามผู้เสนอราคา') && txt.includes('ในนามลูกค้าอนุมัติสั่งซื้อ'),
      };
    `);
    await shot('proposals-print-a4.png');
    await cdp.send('Emulation.setEmulatedMedia', { media: 'screen' }, sessionId);

    // 3. BUG-03: X-Ray Mobile 390px select clipping check
    await setViewport(390, 844, true);
    await goto('/xray/');
    out.bug03XrayMobile = await evalJS(`
      const sel = document.getElementById('xray-industry-select');
      const card = sel?.closest('section, div.rounded-2xl');
      const selRect = sel?.getBoundingClientRect();
      const cardRect = card?.getBoundingClientRect();
      return {
        iw: window.innerWidth,
        sw: document.documentElement.scrollWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        selRight: selRect ? Math.round(selRect.right) : null,
        cardRight: cardRect ? Math.round(cardRect.right) : null,
        selInsideCard: selRect && cardRect ? selRect.right <= cardRect.right + 1 : false,
      };
    `);
    await shot('xray-mobile.png');

    // 4. BUG-02: CRM Mobile 390px Kanban + DealInspector (fresh tab to avoid any residual state!)
    await cdp.send('Target.closeTarget', { targetId });
    targetId = null;

    const created2 = await cdp.send('Target.createTarget', { url: 'about:blank', background: true });
    targetId = created2.targetId;
    const sid2 = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await cdp.send('Page.enable', {}, sid2);
    await cdp.send('Runtime.enable', {}, sid2);
    await cdp.send('Network.enable', {}, sid2);
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') out.consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
    }, sid2);
    cdp.on('Runtime.exceptionThrown', (p) => {
      out.pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception');
    }, sid2);
    cdp.on('Network.responseReceived', (p) => {
      if (p.response?.status >= 400) out.httpErrors.push({ status: p.response.status, url: p.response.url });
    }, sid2);

    const eval2 = async (expr) => {
      const res = await cdp.send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, returnByValue: true, awaitPromise: true }, sid2);
      if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
      return res.result?.value;
    };

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sid2);
    await cdp.send('Page.navigate', { url: `${ORIGIN}${BASE_PATH}/crm/` }, sid2);
    for (let i = 0; i < 40; i++) {
      await sleep(150);
      const ok = await eval2(`return document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 20;`);
      if (ok) break;
    }
    await sleep(500);

    const beforeKanban = await eval2(`return { iw: window.innerWidth, sw: document.documentElement.scrollWidth, vv: window.visualViewport?.width };`);
    await eval2(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Kanban')?.click();`);
    await sleep(500);
    const afterKanban = await eval2(`
      const nav = document.querySelector('nav[aria-label="เมนูมือถือ"]');
      const nr = nav?.getBoundingClientRect();
      const scroller = document.querySelector('.overflow-x-auto.snap-x');
      return {
        iw: window.innerWidth,
        sw: document.documentElement.scrollWidth,
        vv: window.visualViewport?.width,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        navVisibleAtBottom: nr ? (nr.bottom <= 846 && nr.width === 390) : false,
        navRect: nr ? { top: Math.round(nr.top), bottom: Math.round(nr.bottom), w: Math.round(nr.width) } : null,
        kanbanScrollerScrollable: scroller ? (scroller.scrollWidth > scroller.clientWidth) : false,
      };
    `);
    const shotKanban = await cdp.send('Page.captureScreenshot', { format: 'png' }, sid2);
    fs.writeFileSync(path.join(SHOTS_DIR, 'crm-kanban-mobile-fixed.png'), Buffer.from(shotKanban.data, 'base64'));

    // Open DealInspector from Kanban card at 390px
    await eval2(`document.querySelector('article')?.click();`);
    await sleep(500);
    const afterInspector = await eval2(`
      const d = document.querySelector('[role="dialog"]');
      const r = d?.getBoundingClientRect();
      return {
        opened: Boolean(d),
        iw: window.innerWidth,
        sw: document.documentElement.scrollWidth,
        vv: window.visualViewport?.width,
        dialogRect: r ? { left: Math.round(r.left), width: Math.round(r.width), right: Math.round(r.right) } : null,
      };
    `);
    const shotInsp = await cdp.send('Page.captureScreenshot', { format: 'png' }, sid2);
    fs.writeFileSync(path.join(SHOTS_DIR, 'crm-inspector-fresh-390.png'), Buffer.from(shotInsp.data, 'base64'));

    out.bug02CrmMobileKanban = { beforeKanban, afterKanban, afterInspector };
    out.apiHits = apiHits;
  } finally {
    if (targetId) { try { await cdp.send('Target.closeTarget', { targetId }); } catch {} }
    cdp.close();
    server.close();
  }

  fs.writeFileSync(path.join(__dirname, 'live-cdp-recheck.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => { console.error(err); process.exit(1); });
