import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'out');
const SHOTS_DIR = path.join(__dirname, 'screenshots', '10agents');
const BASE_PATH = '/ai-sales-copilot';
const PORT = 18779;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const CDP_URL = 'http://127.0.0.1:9333';

fs.mkdirSync(SHOTS_DIR, { recursive: true });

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
    if (!pathname.startsWith(BASE_PATH)) {
      res.writeHead(404);
      res.end('404');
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
        res.end('404');
        return;
      }
    }
    res.writeHead(200, {
      'Content-Type':
        MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
    });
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
    const payload = sessionId
      ? { id, method, params, sessionId }
      : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { res: resolve, rej: reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 25000);
    });
  }
  on(method, fn, sessionId) {
    const key = `${sessionId}:${method}`;
    if (!this.listeners.has(key)) this.listeners.set(key, []);
    this.listeners.get(key).push(fn);
  }
  close() {
    try {
      this.ws?.close();
    } catch {}
  }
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
    routesChecked: {},
    flows: {},
    apiHits: [],
  };

  try {
    // Always open background tab so user focus/tabs are untouched
    const created = await cdp.send('Target.createTarget', {
      url: 'about:blank',
      background: true,
    });
    targetId = created.targetId;
    const sessionId = (
      await cdp.send('Target.attachToTarget', { targetId, flatten: true })
    ).sessionId;

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Log.enable', {}, sessionId);
    await cdp.send('Network.enable', {}, sessionId);

    cdp.on(
      'Runtime.consoleAPICalled',
      (p) => {
        if (p.type === 'error') {
          out.consoleErrors.push(
            (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')
          );
        }
      },
      sessionId
    );
    cdp.on(
      'Runtime.exceptionThrown',
      (p) => {
        out.pageErrors.push(
          p.exceptionDetails?.exception?.description ||
            p.exceptionDetails?.text ||
            'exception'
        );
      },
      sessionId
    );
    cdp.on(
      'Network.responseReceived',
      (p) => {
        if (
          p.response?.status >= 400 &&
          !p.response.url.includes('/api/')
        ) {
          out.httpErrors.push({
            status: p.response.status,
            url: p.response.url,
          });
        }
      },
      sessionId
    );

    const evalJS = async (expr) => {
      const res = await cdp.send(
        'Runtime.evaluate',
        {
          expression: `(async () => { ${expr} })()`,
          returnByValue: true,
          awaitPromise: true,
        },
        sessionId
      );
      if (res.exceptionDetails) {
        throw new Error(
          res.exceptionDetails.exception?.description ||
            res.exceptionDetails.text
        );
      }
      return res.result?.value;
    };

    const setViewport = async (w, h, mobile) => {
      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile },
        sessionId
      );
      await sleep(250);
    };

    const goto = async (route) => {
      await cdp.send(
        'Page.navigate',
        { url: `${ORIGIN}${BASE_PATH}${route}` },
        sessionId
      );
      for (let i = 0; i < 45; i++) {
        await sleep(150);
        const ok = await evalJS(
          `return document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 20;`
        );
        if (ok) break;
      }
      await sleep(550);
    };

    const shot = async (name) => {
      const res = await cdp.send(
        'Page.captureScreenshot',
        { format: 'png' },
        sessionId
      );
      fs.writeFileSync(
        path.join(SHOTS_DIR, name),
        Buffer.from(res.data, 'base64')
      );
    };

    const checkOverflow = async () =>
      evalJS(`return {
        iw: window.innerWidth,
        sw: document.documentElement.scrollWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };`);

    const setInput = async (selector, value) =>
      evalJS(`
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(el, ${JSON.stringify(value)});
        else el.value = ${JSON.stringify(value)};
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
        return true;
      `);

    const clickByText = async (text, tagSelector = 'button') =>
      evalJS(`
        const btns = Array.from(document.querySelectorAll(${JSON.stringify(tagSelector)}));
        const match = btns.find(b => (b.textContent || '').includes(${JSON.stringify(text)}) && !b.disabled);
        if (!match) return false;
        match.click();
        return true;
      `);

    // 1. Fresh boot on / -> OnboardingWizard auto-opens
    await setViewport(1440, 900, false);
    await goto('/');
    await evalJS(`localStorage.clear(); sessionStorage.clear();`);
    await goto('/');
    await sleep(400);

    const wizardVisible = await evalJS(
      `return Boolean(document.querySelector('[role="dialog"][aria-label*="Knowledge Base"]'));`
    );
    await shot('01-onboarding-wizard.png');

    // Complete 3-step Onboarding Wizard
    let step2Ok = false;
    let step3Ok = false;
    let savedOk = false;
    if (wizardVisible) {
      await clickByText('ถัดไป');
      await sleep(250);
      step2Ok = await evalJS(
        `return (document.body.innerText || '').includes('ขนาดทีมขาย') || (document.body.innerText || '').includes('CRM');`
      );
      await clickByText('มี CRM หรือชีตเดิมอยู่แล้ว');
      await sleep(150);
      await clickByText('ต้องการเชื่อม API ภายหลัง');
      await sleep(150);
      const apiBadgeVisible = await evalJS(
        `return (document.body.innerText || '').includes('เร็วๆ นี้');`
      );
      await clickByText('ถัดไป');
      await sleep(250);
      step3Ok = await evalJS(
        `return (document.body.innerText || '').includes('Website URL');`
      );
      await setInput('#kb-website-url', 'crystalflow.co.th');
      await setInput('input[placeholder*="ชื่อเอกสาร"]', 'CrystalFlow-ERP-Spec.md');
      await setInput(
        'textarea[placeholder*="วางข้อความสเปกสินค้า"]',
        'รองรับการเชื่อมต่อ SAP B1 และ ERP อัตโนมัติ พร้อมทีม CS โอนข้อมูล Excel ใน 48 ชั่วโมง'
      );
      await clickByText('เพิ่มเอกสารจากข้อความ');
      await sleep(200);
      await setInput('input[placeholder*="ชื่อลูกค้า / กลุ่มลูกค้า"]', 'บริษัท สยามโลจิสติกส์ กรุ๊ป จำกัด');
      await setInput('input[placeholder*="ปัญหา"]', 'ข้อมูลเซลส์ 18 คนแยกไฟล์ Excel');
      await setInput('input[placeholder*="วิธีแก้"]', 'รวมศูนย์ผ่าน A4 Hub และ Auto-CRM');
      await setInput('input[placeholder*="ผลลัพธ์"]', 'ลดเวลาคีย์ CRM 60% และปิดยอดทันปิดงบ');
      await clickByText('เพิ่ม Case Study');
      await sleep(200);
      savedOk = await clickByText('บันทึกและเริ่มใช้งาน');
      await sleep(500);
      out.flows.onboarding = {
        wizardVisible,
        step2Ok,
        apiBadgeVisible,
        step3Ok,
        savedOk,
      };
    } else {
      out.flows.onboarding = { wizardVisible: false };
    }

    // Verify A1 Dashboard after Onboarding
    await goto('/');
    const dashState = await evalJS(`
      const txt = document.body.innerText || '';
      return {
        hasA1: txt.includes('A1'),
        hasFixes: txt.includes('ควรปรับ'),
        hasTeamSummary: txt.includes('A4'),
        kbEmptyWarningGone: !txt.includes('KB ยังว่าง'),
        barCount: document.querySelectorAll('.recharts-bar-rectangle path').length,
      };
    `);
    out.routesChecked['/'] = { ...(await checkOverflow()), ...dashState };
    await shot('02-a1-dashboard.png');

    // 2. /prep/ (A2 Pre-Meeting Researcher + A3 Matcher)
    await goto('/prep/');
    await setInput('#prep-company-input', 'บริษัท อัลฟ่า เทค จำกัด');
    await setInput('#prep-url-input', 'alphatech.co.th');
    await setInput(
      '#prep-notes-textarea',
      'มีทีมขาย 20 คน ต้องการลดเวลาสรุปประชุมและอยากรู้ว่าเชื่อม SAP B1 ได้ไหม งบประมาณราว 400,000 บาท'
    );
    const prepGenerated = await clickByText('สร้าง Pre-Meeting Brief');
    await sleep(300);
    const prepBound = await clickByText('ผูกกับ Deal ใน CRM');
    await sleep(300);
    const prepText = await evalJS(`return document.body.innerText || '';`);
    await shot('03-a2-prep-research.png');
    const switchedMatch = await clickByText('Match (A3)');
    await sleep(300);
    const matchText = await evalJS(`return document.body.innerText || '';`);
    out.routesChecked['/prep/'] = await checkOverflow();
    out.flows.prepA2A3 = {
      prepGenerated,
      prepBound,
      switchedMatch,
      hasSourceBadge:
        prepText.includes('ข้อความที่วาง') && prepText.includes('ต้องยืนยัน'),
      hasMatchKb: matchText.includes('ERP') || matchText.includes('Case Study'),
    };

    // 3. /record/ (A4 Recorder & Data Hub -> generates MeetingRecord + CrmDraft)
    await goto('/record/');
    const pdpaClicked = await evalJS(`
      const cb = document.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) cb.click();
      return Boolean(cb?.checked);
    `);
    await setInput(
      'textarea',
      'สวัสดีครับจากบริษัท อัลฟ่า เทค จำกัด กังวลเรื่องราคาแพ็กเกจสูงกว่างบเดิม 20% และอยากทราบว่ารองรับเชื่อมต่อ ERP SAP B1 ได้ไหมครับ นัดส่งใบเสนอราคาวันศุกร์นี้ครับ'
    );
    const analyzedMom = await clickByText('วิเคราะห์ข้อความเป็น MoM');
    await sleep(600);
    const savedHub = await clickByText('Save to Data Hub');
    await sleep(450);
    const recordText = await evalJS(`return document.body.innerText || '';`);
    out.routesChecked['/record/'] = await checkOverflow();
    out.flows.recordA4 = {
      pdpaClicked,
      analyzedMom,
      savedHub,
      hubSavedConfirm:
        recordText.includes('Data Hub') || recordText.includes('A5'),
    };
    await shot('04-a4-record-hub.png');

    // 4. /crm/ (A5 Auto-CRM Draft Diff Drawer + Apply)
    await goto('/crm/');
    await sleep(400);
    const openedDraftModal =
      (await clickByText('เปิดร่าง A5')) ||
      (await clickByText('Draft')) ||
      (await evalJS(`
        const row = document.querySelector('tbody tr');
        if (row) { row.click(); return true; }
        return false;
      `));
    await sleep(400);
    await shot('05-a5-crm-draft-diff.png');
    const appliedDraft = await clickByText('Apply');
    await sleep(300);
    const crmText = await evalJS(`return document.body.innerText || '';`);
    out.routesChecked['/crm/'] = await checkOverflow();
    out.flows.crmA5 = {
      openedDraftModal,
      appliedDraft,
      hasDiffOrApplied:
        crmText.includes('Applied') || crmText.includes('A5'),
    };

    // 5. /proposals/ (A3 Proposal Matcher + dynamic year)
    await goto('/proposals/');
    const propText = await evalJS(`return document.body.innerText || '';`);
    const currentYear = String(new Date().getFullYear());
    out.routesChecked['/proposals/'] = await checkOverflow();
    out.flows.proposalsA3 = {
      hasRecommendedStrip:
        propText.includes('A3') && propText.includes('Recommended'),
      hasCurrentYearQuote: propText.includes(`QT-${currentYear}-`),
    };

    // 6. /insights/ (A6 Win/Loss + A8 Business Advisor + n<3 guard + Mark as Actioned)
    await goto('/insights/');
    const a6Text = await evalJS(`return document.body.innerText || '';`);
    const openedEvidence = await clickByText('ดูหลักฐาน');
    await sleep(250);
    const switchedA8 = await clickByText('Business Advisor');
    await sleep(350);
    const actionedClick = await clickByText('Mark as Actioned');
    await sleep(250);
    await shot('06-a6-a8-insights.png');
    // Test n < 3 honesty guard with narrow query
    await setInput('input[type="search"], input[placeholder*="ค้นหา"]', 'zzz-no-match-999');
    await sleep(250);
    const narrowText = await evalJS(`return document.body.innerText || '';`);
    out.routesChecked['/insights/'] = await checkOverflow();
    out.flows.insightsA6A8 = {
      hasWonLost: a6Text.includes('Won') && a6Text.includes('Lost'),
      openedEvidence,
      switchedA8,
      actionedClick,
      honestyGuardTriggered: narrowText.includes('ข้อมูลไม่พอ'),
    };

    // 7. /team/ (A7 Coaching 30-60-90 + A9 Product Quiz from A4 stuckQuestions)
    await goto('/team/');
    const openedCoach = await clickByText('โค้ช 1-on-1');
    await sleep(250);
    const coachText = await evalJS(`return document.body.innerText || '';`);
    await clickByText('ปิด');
    await sleep(150);
    const switchedQuiz = await clickByText('Product Training Quiz');
    await sleep(250);
    const quizText = await evalJS(`return document.body.innerText || '';`);
    await shot('07-a7-a9-team.png');
    out.routesChecked['/team/'] = await checkOverflow();
    out.flows.teamA7A9 = {
      openedCoach,
      has306090: coachText.includes('30') && coachText.includes('60') && coachText.includes('90'),
      switchedQuiz,
      hasA4GapQuestion:
        quizText.includes('A4') || quizText.includes('KB') || quizText.includes('ERP'),
    };

    // 8. /roleplay/ (A10 Role-Play Coach PDPA Anonymized)
    await goto('/roleplay/');
    const roleplayText = await evalJS(`return document.body.innerText || '';`);
    const launchedHubDrill = await clickByText('เริ่มซ้อม');
    await sleep(300);
    await shot('08-a10-roleplay.png');
    out.routesChecked['/roleplay/'] = await checkOverflow();
    out.flows.roleplayA10 = {
      hasAnonymizedSection:
        roleplayText.includes('A10') && roleplayText.includes('PDPA'),
      zeroPiiInRoleplayCards:
        !roleplayText.includes('อัลฟ่า') && !roleplayText.includes('สยามโลจิสติกส์'),
      launchedHubDrill,
    };

    // 9. /xray/ (Live A4 -> A5-A10 Data Flow + ROI)
    await goto('/xray/');
    const xrayText = await evalJS(`return document.body.innerText || '';`);
    await shot('09-xray-flow.png');
    out.routesChecked['/xray/'] = await checkOverflow();
    out.flows.xray = {
      hasLiveHubFlow:
        xrayText.includes('A4') &&
        xrayText.includes('A5') &&
        xrayText.includes('A10'),
      reflectsSavedHubRecords:
        xrayText.includes('6 บันทึก') || xrayText.includes('6 รายการ'),
    };

    // 10. Settings Backup & PDPA Check (open settings modal on /)
    await evalJS(`document.querySelector('button[aria-label*="Kie.ai API"]')?.click();`);
    await sleep(250);
    await clickByText('ข้อมูลและสำรอง');
    await sleep(250);
    const backupText = await evalJS(`return document.body.innerText || '';`);
    out.flows.backupModal = {
      hasStorageQuotaMeter: backupText.includes('MB') || backupText.includes('%'),
      hasPdpaNotice: backupText.includes('อ่อนไหว') || backupText.includes('ลบข้อมูลทั้งหมด'),
      hasExportButton: backupText.includes('ส่งออก') || backupText.includes('Export'),
    };
    await evalJS(`document.querySelector('button[aria-label="ปิดหน้าต่างตั้งค่า"]')?.click();`);
    await sleep(150);

    // 10. Mobile 390px check across key new & upgraded routes
    await setViewport(390, 844, true);
    for (const mRoute of ['/', '/prep/', '/insights/', '/record/', '/crm/']) {
      await goto(mRoute);
      out.routesChecked[`mobile:${mRoute}`] = await checkOverflow();
      if (mRoute === '/insights/') {
        await shot('10-mobile-390-insights.png');
      }
    }

    out.apiHits = apiHits;
  } finally {
    if (targetId) {
      try {
        await cdp.send('Target.closeTarget', { targetId });
      } catch {}
    }
    cdp.close();
    server.close();
  }

  const outPath = path.join(__dirname, 'live-cdp-10agents.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
