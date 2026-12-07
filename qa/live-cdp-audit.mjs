import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'out');
const SHOTS_DIR = path.join(__dirname, 'screenshots');
const DUMMY_MP3 = path.join(__dirname, 'dummy.mp3');
const BASE_PATH = '/ai-sales-copilot';
const PORT = 18765;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const CDP_URL = 'http://127.0.0.1:9333';

fs.mkdirSync(SHOTS_DIR, { recursive: true });
// Write tiny non-empty MP3 header bytes
fs.writeFileSync(DUMMY_MP3, Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x21, 0xff, 0xfb, 0x90, 0x00, 0x00, 0x00]));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
};

function startStaticServer() {
  const apiHits = [];
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', ORIGIN);
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname.includes('/api/')) {
      apiHits.push(`${req.method} ${pathname}`);
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'static-export-no-api' }));
      return;
    }

    if (!pathname.startsWith(BASE_PATH)) {
      res.writeHead(404);
      res.end('Not under basePath');
      return;
    }

    let rel = pathname.slice(BASE_PATH.length) || '/';
    if (rel.endsWith('/')) rel += 'index.html';
    let full = path.join(OUT_DIR, rel);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      const idx = path.join(full, 'index.html');
      if (fs.existsSync(idx)) full = idx;
      else {
        res.writeHead(404);
        res.end('Not Found: ' + pathname);
        return;
      }
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve({ server, apiHits }));
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  async connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(err));
      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(`${msg.error.code}: ${msg.error.message}`));
          else res(msg.result);
        } else if (msg.method) {
          const key = `${msg.sessionId || ''}:${msg.method}`;
          const list = this.listeners.get(key) || [];
          for (const fn of list) fn(msg.params, msg.sessionId);
          const anyList = this.listeners.get(`*:${msg.method}`) || [];
          for (const fn of anyList) fn(msg.params, msg.sessionId);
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
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout on ${method}`));
        }
      }, 20000);
    });
  }
  on(method, fn, sessionId = '*') {
    const key = `${sessionId}:${method}`;
    if (!this.listeners.has(key)) this.listeners.set(key, []);
    this.listeners.get(key).push(fn);
  }
  close() {
    try { this.ws?.close(); } catch {}
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { server, apiHits } = await startStaticServer();
  const ver = await fetch(`${CDP_URL}/json/version`).then((r) => r.json());
  const cdp = new CDPClient(ver.webSocketDebuggerUrl);
  await cdp.connect();

  let targetId = null;
  let sessionId = null;
  const report = {
    startedAt: new Date().toISOString(),
    routes: {},
    checks: {},
    apiHits: [],
    consoleErrors: [],
    pageErrors: [],
    httpErrors: [],
  };

  let currentContextLabel = 'init';

  try {
    // Open single background tab (ZERO focus stealing!)
    const created = await cdp.send('Target.createTarget', {
      url: `${ORIGIN}${BASE_PATH}/`,
      background: true,
    });
    targetId = created.targetId;
    const attached = await cdp.send('Target.attachToTarget', {
      targetId,
      flatten: true,
    });
    sessionId = attached.sessionId;

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Log.enable', {}, sessionId);
    await cdp.send('Network.enable', {}, sessionId);
    await cdp.send('DOM.enable', {}, sessionId);

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        const text = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        report.consoleErrors.push({ where: currentContextLabel, text });
      }
    }, sessionId);

    cdp.on('Runtime.exceptionThrown', (p) => {
      const text = p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'Unknown exception';
      report.pageErrors.push({ where: currentContextLabel, text });
    }, sessionId);

    cdp.on('Log.entryAdded', (p) => {
      if (p.entry?.level === 'error') {
        report.consoleErrors.push({ where: currentContextLabel, text: `[Log] ${p.entry.text} (${p.entry.url || ''})` });
      }
    }, sessionId);

    cdp.on('Network.responseReceived', (p) => {
      if (p.response?.status >= 400) {
        report.httpErrors.push({
          where: currentContextLabel,
          status: p.response.status,
          url: p.response.url,
        });
      }
    }, sessionId);

    async function evalJS(expr) {
      const res = await cdp.send('Runtime.evaluate', {
        expression: `(async () => { ${expr} })()`,
        returnByValue: true,
        awaitPromise: true,
      }, sessionId);
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
      }
      return res.result?.value;
    }

    async function setViewport(width, height, mobile = false) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: mobile ? 2 : 1,
        mobile,
      }, sessionId);
      await sleep(250);
    }

    async function goto(routePath) {
      const url = `${ORIGIN}${BASE_PATH}${routePath}`;
      await cdp.send('Page.navigate', { url }, sessionId);
      // Wait for readyState === complete + React hydration
      for (let i = 0; i < 40; i++) {
        await sleep(150);
        const ready = await evalJS(`return document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 20;`);
        if (ready) break;
      }
      await sleep(500);
    }

    async function shot(filename, fullPage = false) {
      const res = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: fullPage,
      }, sessionId);
      const outPath = path.join(SHOTS_DIR, filename);
      fs.writeFileSync(outPath, Buffer.from(res.data, 'base64'));
      return outPath;
    }

    // Clear storage before audit for clean first-run state
    await goto('/');
    await evalJS(`localStorage.clear(); sessionStorage.clear();`);

    // =========================================================================
    // A. ALL 7 ROUTES: Desktop (1440x900) & Mobile (390x844), HelpTip, Overflow
    // =========================================================================
    const routes = [
      { path: '/', slug: 'dashboard' },
      { path: '/crm/', slug: 'crm' },
      { path: '/record/', slug: 'record' },
      { path: '/proposals/', slug: 'proposals' },
      { path: '/xray/', slug: 'xray' },
      { path: '/roleplay/', slug: 'roleplay' },
      { path: '/team/', slug: 'team' },
    ];

    for (const r of routes) {
      currentContextLabel = `route:${r.slug}:desktop`;
      await setViewport(1440, 900, false);
      await goto(r.path);
      const desktopMetrics = await evalJS(`
        const helpTips = Array.from(document.querySelectorAll('button[aria-label^="คำอธิบาย:"]')).map(b => b.getAttribute('aria-label'));
        const aiBadge = Array.from(document.querySelectorAll('span,button')).find(el => /Smart Template|AI \\(Kie\\.ai\\)/.test(el.textContent || ''))?.textContent?.trim() || null;
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          helpTipCount: helpTips.length,
          helpTips,
          aiBadge,
          h1: document.querySelector('h1')?.textContent?.trim() || null,
        };
      `);
      await shot(`${r.slug}-desktop.png`);

      currentContextLabel = `route:${r.slug}:mobile`;
      await setViewport(390, 844, true);
      await sleep(300);
      const mobileMetrics = await evalJS(`
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
        };
      `);
      await shot(`${r.slug}-mobile.png`);

      report.routes[r.slug] = { path: r.path, desktop: desktopMetrics, mobile: mobileMetrics };
    }

    // =========================================================================
    // B. §4.1 HONESTY ON /record/
    // =========================================================================
    currentContextLabel = 'check:record-honesty';
    await setViewport(1440, 900, false);
    await goto('/record/');
    const recordInit = await evalJS(`
      const tabs = Array.from(document.querySelectorAll('button[role="tab"], button')).filter(b => /วางแชท LINE|อัปโหลดเสียง|ไมค์สด/.test(b.textContent || ''));
      const activeTextTab = tabs.find(b => /วางแชท LINE/.test(b.textContent || ''))?.getAttribute('aria-selected') === 'true'
        || Boolean(document.querySelector('textarea'));
      const pdpaTextPresent = document.body.innerText.includes('PDPA');
      const pdpaCheckbox = document.querySelector('input[type="checkbox"]');
      const pdpaInitiallyUnchecked = pdpaCheckbox ? !pdpaCheckbox.checked : null;
      return { activeTextTab, pdpaTextPresent, pdpaInitiallyUnchecked };
    `);

    // Click "อัปโหลดเสียง" tab while PDPA is unchecked
    const uploadBeforePdpa = await evalJS(`
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('อัปโหลดเสียง'));
      btn?.click();
      await new Promise(r => setTimeout(r, 250));
      const fileInput = document.querySelector('input[type="file"]');
      const uploadDisabled = fileInput ? fileInput.disabled : null;
      return { uploadDisabled, hasFileInput: Boolean(fileInput) };
    `);

    // Click "ไมค์สด" tab while PDPA is unchecked
    const micBeforePdpa = await evalJS(`
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('ไมค์สด'));
      btn?.click();
      await new Promise(r => setTimeout(r, 250));
      const micBtn = Array.from(document.querySelectorAll('button')).find(b => /เริ่มบันทึก|บันทึกเสียง|ไมค์/.test(b.textContent || '') && b !== btn);
      return { micBtnText: micBtn?.textContent?.trim() || null, micDisabled: micBtn ? micBtn.disabled : null };
    `);

    // Check PDPA checkbox, switch back to "อัปโหลดเสียง", upload dummy.mp3
    await evalJS(`
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) cb.click();
      await new Promise(r => setTimeout(r, 150));
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('อัปโหลดเสียง'));
      btn?.click();
      await new Promise(r => setTimeout(r, 250));
    `);

    const uploadAfterPdpa = await evalJS(`
      const fileInput = document.querySelector('input[type="file"]');
      return { uploadDisabled: fileInput ? fileInput.disabled : null };
    `);

    // Attach dummy.mp3 via CDP DOM.setFileInputFiles
    const docNode = await cdp.send('DOM.getDocument', { depth: -1 }, sessionId);
    const inputNode = await cdp.send('DOM.querySelector', {
      nodeId: docNode.root.nodeId,
      selector: 'input[type="file"]',
    }, sessionId);
    await cdp.send('DOM.setFileInputFiles', {
      nodeId: inputNode.nodeId,
      files: [DUMMY_MP3],
    }, sessionId);
    await sleep(600);

    const afterDummyMp3 = await evalJS(`
      const bodyText = document.body.innerText;
      const hasHonestCallout = bodyText.includes('โหมดนี้ไม่มีเซิร์ฟเวอร์ถอดเสียง') && bodyText.includes('ระบบจะไม่สร้างบันทึกการประชุมจากไฟล์เสียง');
      const gotoTextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('ไปแท็บวางข้อความ'));
      const momGenerated = bodyText.includes('บันทึกการประชุม (MoM)') || bodyText.includes('บันทึกเข้า CRM');
      return { hasHonestCallout, hasGotoTextBtn: Boolean(gotoTextBtn), momGenerated };
    `);
    await shot('record-upload-honest-guard.png');

    // Click "ไปแท็บวางข้อความ", enter realistic Thai chat, analyze MoM
    const textTabMom = await evalJS(`
      const gotoTextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('ไปแท็บวางข้อความ'));
      gotoTextBtn?.click();
      await new Promise(r => setTimeout(r, 250));
      const ta = document.querySelector('textarea');
      if (!ta) return { error: 'no textarea' };
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      nativeSetter.call(ta, 'ลูกค้า: สวัสดีครับ บริษัท ไทยเทค จำกัด สนใจระบบ CRM สำหรับทีมขาย 20 คน ตอนนี้ใช้ Excel ทำให้ตามยอดไม่ทัน งบประมาณ 350,000 บาท อยากเริ่มเดือนหน้าครับ\\nเซลส์: ได้ครับ เดี๋ยวส่งใบเสนอราคาพร้อมแผน Onboarding 14 วันให้วันศุกร์นี้ครับ');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 200));
      const analyzeBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('วิเคราะห์ข้อความเป็น MoM'));
      analyzeBtn?.click();
      await new Promise(r => setTimeout(r, 800));
      const txt = document.body.innerText;
      return {
        clickedAnalyze: Boolean(analyzeBtn),
        hasSmartTemplateBadge: txt.includes('Smart Template'),
        hasKieBadgeInResult: txt.includes('AI (Kie.ai)'),
        hasSampleTagOnRealText: txt.includes('ข้อมูลตัวอย่าง') && txt.includes('ชุดบทสนทนาตัวอย่าง'),
        hasCompanyExtracted: txt.includes('ไทยเทค') || txt.includes('Pain Points') || txt.includes('Next Steps') || txt.includes('สรุปการประชุม'),
      };
    `);

    // Click separate "ดูตัวอย่างการทำงาน" button
    const sampleDemoCheck = await evalJS(`
      const demoBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('ดูตัวอย่างการทำงาน'));
      demoBtn?.click();
      await new Promise(r => setTimeout(r, 800));
      const txt = document.body.innerText;
      return {
        hasDemoBtn: Boolean(demoBtn),
        hasSampleDataTag: txt.includes('ข้อมูลตัวอย่าง'),
        hasSmartTemplateBadge: txt.includes('Smart Template'),
      };
    `);

    report.checks.recordHonesty = {
      recordInit,
      uploadBeforePdpa,
      micBeforePdpa,
      uploadAfterPdpa,
      afterDummyMp3,
      textTabMom,
      sampleDemoCheck,
    };

    // =========================================================================
    // C. §4.2 SECURITY & §4.3 BACKUP/RESTORE
    // =========================================================================
    currentContextLabel = 'check:security-backup';
    await setViewport(1440, 900, false);
    await goto('/');

    const secResult = await evalJS(`
      // Open Settings modal from Topbar
      const openBtn = Array.from(document.querySelectorAll('button')).find(b => /ตั้งค่า AI|Smart Template|AI \\(Kie\\.ai\\)|สำรอง/.test(b.textContent || '') || /ตั้งค่า/.test(b.getAttribute('aria-label') || ''));
      openBtn?.click();
      await new Promise(r => setTimeout(r, 300));
      const pwdInput = document.querySelector('input[type="password"]');
      if (!pwdInput) return { error: 'Settings modal did not open / no password input' };

      const SECRET = 'sk-qa-secret-test-99999';
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(pwdInput, SECRET);
      pwdInput.dispatchEvent(new Event('input', { bubbles: true }));
      pwdInput.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 300));

      const rememberCb = Array.from(document.querySelectorAll('input[type="checkbox"]')).find(c => c.closest('label')?.textContent?.includes('จำคีย์บนอุปกรณ์นี้'));
      const rememberDefaultOff = rememberCb ? !rememberCb.checked : null;

      // Inspect ALL localStorage keys for any substring of SECRET
      let leakedInLocal = false;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (localStorage.getItem(k) || '').includes(SECRET)) leakedInLocal = true;
      }
      const inSession = sessionStorage.getItem('cso.kie.apiKey') === SECRET;
      const statusTextAfterSet = document.body.innerText.includes('เก็บในเซสชันนี้');

      // Click "ลบ API Key"
      const clearBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('ลบ API Key'));
      clearBtn?.click();
      await new Promise(r => setTimeout(r, 300));

      let afterClearLocal = false;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (localStorage.getItem(k) || '').includes(SECRET)) afterClearLocal = true;
      }
      const afterClearSession = sessionStorage.getItem('cso.kie.apiKey');
      const statusAfterClear = document.body.innerText.includes('ยังไม่ได้ตั้งค่า');
      const inputValAfterClear = (document.querySelector('input[type="password"]')?.value || '');

      return {
        rememberDefaultOff,
        leakedInLocal,
        inSession,
        statusTextAfterSet,
        hasClearBtn: Boolean(clearBtn),
        afterClearLocal,
        afterClearSession,
        statusAfterClear,
        inputValAfterClear,
      };
    `);

    // Now set a fresh session API key, switch to "ข้อมูลและสำรอง", capture Export JSON, and test Import with fake apiKey + Confirm Dialog
    const backupResult = await evalJS(`
      const KEEP_KEY = 'sk-qa-keep-me-77777';
      const pwdInput = document.querySelector('input[type="password"]');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(pwdInput, KEEP_KEY);
      pwdInput.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 250));

      // Switch to "ข้อมูลและสำรอง" tab
      const backupTab = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('ข้อมูลและสำรอง'));
      backupTab?.click();
      await new Promise(r => setTimeout(r, 250));

      // Intercept Blob creation to inspect exported JSON directly
      let capturedBlobText = null;
      const origCreate = URL.createObjectURL;
      URL.createObjectURL = (blob) => {
        if (blob instanceof Blob) {
          blob.text().then(t => { capturedBlobText = t; });
        }
        return origCreate.call(URL, blob);
      };
      const exportBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('ส่งออก .json'));
      exportBtn?.click();
      await new Promise(r => setTimeout(r, 400));
      URL.createObjectURL = origCreate;

      const secretRegex = /api.?key|authorization|bearer|token|secret/i;
      const exportZeroSecrets = capturedBlobText ? (!secretRegex.test(capturedBlobText) && !capturedBlobText.includes(KEEP_KEY)) : false;
      let exportedParsed = null;
      try { exportedParsed = JSON.parse(capturedBlobText || 'null'); } catch {}

      return {
        hasBackupTab: Boolean(backupTab),
        hasExportBtn: Boolean(exportBtn),
        capturedExportLength: capturedBlobText?.length || 0,
        exportZeroSecrets,
        exportedApp: exportedParsed?.app || null,
        exportedSchemaVersion: exportedParsed?.schemaVersion || null,
        exportedDealsCount: exportedParsed?.data?.deals?.length ?? null,
      };
    `);

    // Create a poisoned import JSON file and feed it via file input inside SettingsBackupModal
    const POISON_FILE = path.join(__dirname, 'poison-backup.json');
    fs.writeFileSync(POISON_FILE, JSON.stringify({
      app: 'crystal-sales-os',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      apiKey: 'sk-EVIL-TOP-LEVEL',
      data: {
        persona: {
          presetId: 'b2b-saas',
          companyName: 'Imported QA Co Ltd',
          industry: 'B2B SaaS',
          productService: 'QA Engine',
          targetCustomer: 'SME',
          priceRange: '100,000',
          uniqueValue: 'Fast',
          commonObjections: 'Price',
          salesTone: 'Consultative',
          api_key: 'sk-EVIL-NESTED',
        },
        deals: [
          {
            id: 'qa-imp-1',
            company: 'บริษัท นำเข้าทดสอบ จำกัด',
            contactName: 'คุณทดสอบ',
            stage: 'negotiation',
            temp: 'hot',
            value: 777000,
            lastContact: '2026-12-01',
            nextAction: 'ปิดดีล',
            painPoints: ['ทดสอบ'],
            nextBestActions: {},
          },
        ],
        packageTier: 'full',
        coachingChecks: { qa_check: true },
        roleplayHistory: [],
      },
    }, null, 2));

    const docNode2 = await cdp.send('DOM.getDocument', { depth: -1 }, sessionId);
    const jsonInputNode = await cdp.send('DOM.querySelector', {
      nodeId: docNode2.root.nodeId,
      selector: 'input[type="file"][accept*="json"]',
    }, sessionId);
    await cdp.send('DOM.setFileInputFiles', {
      nodeId: jsonInputNode.nodeId,
      files: [POISON_FILE],
    }, sessionId);
    await sleep(500);

    const importConfirmCheck = await evalJS(`
      const txt = document.body.innerText;
      const confirmShown = txt.includes('จะแทนที่ข้อมูลปัจจุบัน') && txt.includes('ดาวน์โหลดสำรองปัจจุบันก่อน');
      // Click Confirm button
      const confirmBtn = Array.from(document.querySelectorAll('button')).find(b => /ยืนยันนำเข้า|นำเข้าข้อมูล/.test(b.textContent || '') && !b.textContent?.includes('.json'));
      confirmBtn?.click();
      await new Promise(r => setTimeout(r, 500));

      const wsRaw = localStorage.getItem('cso.workspace') || '';
      const sessionKeyAfterImport = sessionStorage.getItem('cso.kie.apiKey');
      const dealsRestored = wsRaw.includes('บริษัท นำเข้าทดสอบ จำกัด');
      const personaRestored = wsRaw.includes('Imported QA Co Ltd');
      const evilStripped = !wsRaw.includes('sk-EVIL') && sessionKeyAfterImport === 'sk-qa-keep-me-77777';
      return { confirmShown, clickedConfirm: Boolean(confirmBtn), dealsRestored, personaRestored, evilStripped, sessionKeyAfterImport };
    `);

    // Also test mobile 390px overflow of Settings modal + Esc close
    await setViewport(390, 844, true);
    await sleep(250);
    const settingsMobileOverflow = await evalJS(`
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    `);
    await shot('settings-backup-mobile.png');
    // Press Escape to close Settings modal
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
    await sleep(300);
    const settingsClosedByEsc = await evalJS(`return !document.body.innerText.includes('ข้อมูลและสำรอง');`);

    report.checks.securityBackup = {
      secResult,
      backupResult,
      importConfirmCheck,
      settingsMobileOverflow,
      settingsClosedByEsc,
    };

    // Reset clean workspace so subsequent CRM/Proposal tests use standard sample deals
    await evalJS(`localStorage.clear(); sessionStorage.clear();`);

    // =========================================================================
    // D. §4.4 IN-APP BROWSER GUARD (Line/13.0.0)
    // =========================================================================
    currentContextLabel = 'check:inapp-browser';
    await cdp.send('Emulation.setUserAgentOverride', {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/13.0.0',
    }, sessionId);
    await setViewport(390, 844, true);
    await goto('/');
    const inAppShown = await evalJS(`
      const txt = document.body.innerText;
      const hasBanner = txt.includes('เปิดในแอป LINE') && txt.includes('คัดลอกลิงก์ไปเปิดใน Safari / Chrome');
      const overflow = document.documentElement.scrollWidth > window.innerWidth;
      return { hasBanner, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, overflow };
    `);
    await shot('inapp-banner-mobile.png');

    // Dismiss banner and reload to verify it stays hidden in the same session
    await evalJS(`
      const closeBtn = document.querySelector('div[aria-label="คำแนะนำเปิดลิงก์ในเบราว์เซอร์หลัก"] button[aria-label*="ปิด"]');
      closeBtn?.click();
      await new Promise(r => setTimeout(r, 250));
    `);
    const dismissedImmediately = await evalJS(`return !document.body.innerText.includes('คัดลอกลิงก์ไปเปิดใน Safari / Chrome');`);
    await goto('/');
    const staysDismissedAfterReload = await evalJS(`return !document.body.innerText.includes('คัดลอกลิงก์ไปเปิดใน Safari / Chrome');`);

    // Reset UA override
    await cdp.send('Emulation.setUserAgentOverride', { userAgent: '' }, sessionId);
    report.checks.inAppBrowser = { inAppShown, dismissedImmediately, staysDismissedAfterReload };

    // =========================================================================
    // E. §4.5 QUOTATION & MARGIN GUARD ON /proposals/
    // =========================================================================
    currentContextLabel = 'check:proposals';
    await setViewport(1440, 900, false);
    await goto('/proposals/');
    const proposalsCheck = await evalJS(`
      const curYear = new Date().getFullYear();
      const txt0 = document.body.innerText;
      const quoteMatch = txt0.match(/QT-(\\d{4})-\\d{4}/);
      const quoteNo = quoteMatch ? quoteMatch[0] : null;
      const quoteMatchesCurYear = quoteMatch ? Number(quoteMatch[1]) === curYear : false;

      // Expand Deal Intelligence card if collapsed
      const diToggle = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Deal Intelligence'));
      if (diToggle && diToggle.getAttribute('aria-expanded') === 'false') {
        diToggle.click();
        await new Promise(r => setTimeout(r, 250));
      }

      const numInputs = Array.from(document.querySelectorAll('input[type="number"]'));
      const findInputByLabel = (re) => {
        for (const inp of numInputs) {
          const label = inp.closest('label')?.textContent || inp.parentElement?.parentElement?.textContent || inp.getAttribute('aria-label') || '';
          if (re.test(label)) return inp;
        }
        return null;
      };
      const setVal = (inp, val) => {
        if (!inp) return false;
        const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        s.call(inp, String(val));
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      };

      const valInp = findInputByLabel(/ราคา|มูลค่าดีล|มูลค่า/);
      const discInp = findInputByLabel(/ส่วนลด/);
      const floorInp = findInputByLabel(/ขั้นต่ำ|floor|ต้นทุน/i);
      const coiInp = findInputByLabel(/ความสูญเสียต่อเดือน|Cost of Inaction/i);

      // Test 12% discount -> amber warn
      setVal(valInp, 100000);
      setVal(floorInp, 80000);
      setVal(discInp, 12);
      await new Promise(r => setTimeout(r, 250));
      const warnTxt = document.body.innerText;
      const hasAmberWarn = warnTxt.includes('เกิน 10%') || warnTxt.includes('ส่วนลดสูงกว่า');

      // Test 25% discount (75,000 < floor 80,000) -> red danger + Give-Get
      setVal(discInp, 25);
      setVal(coiInp, 50000);
      await new Promise(r => setTimeout(r, 300));
      const dangerTxt = document.body.innerText;
      const hasRedDanger = dangerTxt.includes('ต่ำกว่าราคาขั้นต่ำ') || dangerTxt.includes('Floor');
      const hasGiveGet = dangerTxt.includes('Give-Get') || dangerTxt.includes('แลก');
      const hasCoi3 = dangerTxt.includes('150,000');
      const hasCoi6 = dangerTxt.includes('300,000');
      const hasCoi12 = dangerTxt.includes('600,000');

      return {
        curYear,
        quoteNo,
        quoteMatchesCurYear,
        foundInputs: { val: Boolean(valInp), disc: Boolean(discInp), floor: Boolean(floorInp), coi: Boolean(coiInp) },
        hasAmberWarn,
        hasRedDanger,
        hasGiveGet,
        coi: { m3: hasCoi3, m6: hasCoi6, m12: hasCoi12 },
      };
    `);
    await shot('proposals-margin-guard.png');
    report.checks.proposals = proposalsCheck;

    // =========================================================================
    // F. §4.6 CRM (Table/Kanban, Loss Reason Modal, Inspector, Activity, Revival, Aging)
    // =========================================================================
    currentContextLabel = 'check:crm';
    await setViewport(1440, 900, false);
    await goto('/crm/');

    // Seed aging timestamps (one 9d old, one 16d old, one won 20d old) in workspace & reload to verify aging pills live
    await evalJS(`
      const raw = localStorage.getItem('cso.workspace');
      if (raw) {
        const ws = JSON.parse(raw);
        const now = Date.now();
        if (ws.deals[0]) { ws.deals[0].stage = 'proposal'; ws.deals[0].updatedAt = new Date(now - 9 * 86400000).toISOString(); }
        if (ws.deals[1]) { ws.deals[1].stage = 'negotiation'; ws.deals[1].updatedAt = new Date(now - 16 * 86400000).toISOString(); }
        if (ws.deals[2]) { ws.deals[2].stage = 'won'; ws.deals[2].updatedAt = new Date(now - 20 * 86400000).toISOString(); }
        localStorage.setItem('cso.workspace', JSON.stringify(ws));
      }
    `);
    await goto('/crm/');

    const crmCheck = await evalJS(`
      const txt0 = document.body.innerText;
      const hasAging9 = txt0.includes('ค้าง 9 วัน');
      const hasAging16 = txt0.includes('ค้าง 16 วัน');
      const hasAging20OnWon = txt0.includes('ค้าง 20 วัน');

      // Toggle Kanban view
      const kanbanBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Kanban');
      kanbanBtn?.click();
      await new Promise(r => setTimeout(r, 300));
      const kanbanSavedInSession = Object.values(sessionStorage).some(v => v === 'kanban');

      // Change first select on Kanban card to 'lost' -> Loss Reason Modal should open
      const stageSelect = Array.from(document.querySelectorAll('select')).find(s => Array.from(s.options).some(o => o.value === 'lost') && s.value !== 'lost');
      const origStage = stageSelect?.value || null;
      if (stageSelect) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
        setter.call(stageSelect, 'lost');
        stageSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await new Promise(r => setTimeout(r, 300));
      const lossModalOpened = document.body.innerText.includes('เหตุผลที่ปิดดีลไม่สำเร็จ') || document.body.innerText.includes('เหตุผลที่แพ้') || Boolean(document.querySelector('[role="dialog"]'));

      // Click Cancel on Loss Reason Modal -> original stage stays
      const cancelBtn = Array.from(document.querySelectorAll('[role="dialog"] button')).find(b => b.textContent?.includes('ยกเลิก'));
      cancelBtn?.click();
      await new Promise(r => setTimeout(r, 300));
      const stageAfterCancel = stageSelect?.value || null;

      // Move to 'lost' again, choose a reason & confirm
      if (stageSelect) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
        setter.call(stageSelect, 'lost');
        stageSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await new Promise(r => setTimeout(r, 300));
      const reasonRadio = document.querySelector('[role="dialog"] input[type="radio"]');
      reasonRadio?.click();
      await new Promise(r => setTimeout(r, 150));
      const confirmLossBtn = Array.from(document.querySelectorAll('[role="dialog"] button')).find(b => /ยืนยัน|บันทึก/.test(b.textContent || ''));
      confirmLossBtn?.click();
      await new Promise(r => setTimeout(r, 400));
      const wsAfterLoss = JSON.parse(localStorage.getItem('cso.workspace') || '{}');
      const lostDealsCount = (wsAfterLoss.deals || []).filter(d => d.stage === 'lost' && d.lossReason).length;

      return {
        hasAging9,
        hasAging16,
        hasAging20OnWon,
        kanbanSavedInSession,
        origStage,
        lossModalOpened,
        stageAfterCancel,
        cancelKeptStage: stageAfterCancel === origStage,
        lostDealsCount,
      };
    `);
    await shot('crm-kanban-desktop.png');

    // Open Deal Inspector on the 16d aging deal (negotiation), test edit + activity + revival copy + 390px overflow
    const inspectorCheck = await evalJS(`
      // Click on a deal card / inspect button
      const dealCardBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('รายละเอียด') || b.textContent?.includes('ค้าง 16 วัน') || b.textContent?.includes('จัดการ'));
      if (dealCardBtn) {
        dealCardBtn.click();
      } else {
        const h = Array.from(document.querySelectorAll('[data-deal-id], tr, article, div')).find(el => el.textContent?.includes('ค้าง 16 วัน'));
        h?.click();
      }
      await new Promise(r => setTimeout(r, 400));
      const dialog = document.querySelector('[role="dialog"]');
      const inspectorOpen = Boolean(dialog);
      let activityLogged = false;
      let revivalCopied = false;
      if (dialog) {
        const actInput = dialog.querySelector('textarea[placeholder*="กิจกรรม"], textarea[placeholder*="บันทึก"], textarea');
        const allTextareas = Array.from(dialog.querySelectorAll('textarea'));
        const targetTa = allTextareas[allTextareas.length - 1];
        if (targetTa) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
          setter.call(targetTa, 'QA ทดสอบโทรติดตามลูกค้าแล้ว');
          targetTa.dispatchEvent(new Event('input', { bubbles: true }));
          await new Promise(r => setTimeout(r, 150));
          const addActBtn = Array.from(dialog.querySelectorAll('button')).find(b => /เพิ่มกิจกรรม|บันทึกกิจกรรม/.test(b.textContent || ''));
          addActBtn?.click();
          await new Promise(r => setTimeout(r, 300));
          activityLogged = dialog.innerText.includes('QA ทดสอบโทรติดตามลูกค้าแล้ว');
        }
        const copyRevivalBtn = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.includes('คัดลอก'));
        copyRevivalBtn?.click();
        await new Promise(r => setTimeout(r, 300));
        const ws = JSON.parse(localStorage.getItem('cso.workspace') || '{}');
        revivalCopied = (ws.deals || []).some(d => (d.activities || []).some(a => a.kind === 'revival_copied'));
      }
      return { inspectorOpen, activityLogged, revivalCopied };
    `);

    await setViewport(390, 844, true);
    await sleep(300);
    const crmInspectorMobileOverflow = await evalJS(`
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    `);
    await shot('crm-inspector-mobile.png');
    report.checks.crm = { crmCheck, inspectorCheck, crmInspectorMobileOverflow };

    // =========================================================================
    // G. /roleplay/ Cheat Sheet at 390px
    // =========================================================================
    currentContextLabel = 'check:roleplay-cheatsheet';
    await setViewport(390, 844, true);
    await goto('/roleplay/');
    const roleplayCheatCheck = await evalJS(`
      const csBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('ตัวช่วยตอบข้อโต้แย้ง'));
      csBtn?.click();
      await new Promise(r => setTimeout(r, 350));
      const sheetOpen = document.body.innerText.includes('ข้อโต้แย้ง') && Boolean(document.querySelector('[role="dialog"]'));
      return {
        hasCheatSheetBtn: Boolean(csBtn),
        sheetOpen,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    `);
    await shot('roleplay-cheatsheet-mobile.png');
    report.checks.roleplayCheatSheet = roleplayCheatCheck;

    report.apiHits = apiHits;
  } finally {
    if (targetId) {
      try {
        await cdp.send('Target.closeTarget', { targetId });
      } catch {}
    }
    cdp.close();
    server.close();
    try { fs.unlinkSync(path.join(__dirname, 'poison-backup.json')); } catch {}
  }

  const outJson = path.join(__dirname, 'live-cdp-results.json');
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2));
  console.log('LIVE_CDP_AUDIT_COMPLETE -> ' + outJson);
  console.log('CONSOLE_ERRORS=' + report.consoleErrors.length);
  console.log('PAGE_ERRORS=' + report.pageErrors.length);
  console.log('HTTP_ERRORS=' + report.httpErrors.length);
  console.log('API_HITS=' + report.apiHits.length);
  console.log(JSON.stringify(report.checks, null, 2));
}

main().catch((err) => {
  console.error('AUDIT_FATAL:', err);
  process.exit(1);
});
