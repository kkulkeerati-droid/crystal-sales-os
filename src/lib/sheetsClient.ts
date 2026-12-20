/**
 * Google Sheets 2-Way Sync client (Direct Browser CORS + Server Fallback).
 * Works seamlessly on Static Exports (e.g. GitHub Pages) and Next.js Server deployments.
 */

import { sanitizePayload, validateAppsScriptUrl } from '@/lib/v4/netSafety';

export const PIPELINE_COLUMNS = [
  'deal_id',
  'company',
  'contact_person',
  'owner',
  'stage',
  'value_thb',
  'probability_pct',
  'lead_temp',
  'days_since_last_activity',
  'has_decision_maker',
  'next_step',
  'next_followup_date',
  'activity_log_summary',
  'updated_at',
  'days_overdue',
] as const;

export const APPS_SCRIPT_TEMPLATE = `/**
 * Sale AITeamMate - Google Sheets CRM (2-Way Sync Web App v2)
 *
 * Setup:
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Paste this entire file and save
 * 3. Click Deploy -> New deployment -> Select type: Web app
 * 4. Execute as: Me | Who has access: Anyone
 * 5. Copy the Web App URL (https://script.google.com/macros/s/.../exec)
 */

var SHEET_NAME = 'Pipeline';
var ARCHIVE_SHEET_NAME = 'Archive_WonLost';
var SERVICE_NAME = 'Sale AITeamMate Google Sheets CRM v2';
var HEADERS = [
  'deal_id',
  'company',
  'contact_person',
  'owner',
  'stage',
  'value_thb',
  'probability_pct',
  'lead_temp',
  'days_since_last_activity',
  'has_decision_maker',
  'next_step',
  'next_followup_date',
  'activity_log_summary',
  'updated_at',
  'days_overdue'
];
var ARCHIVE_HEADERS = HEADERS.concat(['archived_at', 'archived_stage']);

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function getPipelineSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#EFF6FF')
      .setFontColor('#0F172A');
    sheet.setFrozenRows(1);
    applyOverdueFormatting_(sheet);
  } else if (sheet.getLastColumn() < HEADERS.length) {
    sheet.getRange(1, HEADERS.length).setValue('days_overdue').setFontWeight('bold');
    applyOverdueFormatting_(sheet);
  }
  return sheet;
}

function getArchiveSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(ARCHIVE_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(ARCHIVE_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, ARCHIVE_HEADERS.length).setValues([ARCHIVE_HEADERS]);
    sheet.getRange(1, 1, 1, ARCHIVE_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#F1F5F9')
      .setFontColor('#0F172A');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function applyOverdueFormatting_(sheet) {
  try {
    var range = sheet.getRange('A2:O1000');
    var rule = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($L2<>"",IFERROR(DATEVALUE($L2),999999)<TODAY(),$E2<>"won",$E2<>"lost")')
      .setBackground('#FEE2E2')
      .setFontColor('#991B1B')
      .setRanges([range])
      .build();
    var rules = sheet.getConditionalFormatRules();
    rules.push(rule);
    sheet.setConditionalFormatRules(rules);
  } catch (err) {
    // Non-fatal: formatting helper should never block sync
  }
}

function daysOverdueFormula_(rowIndex) {
  var r = Number(rowIndex);
  if (!isFinite(r) || r < 2) return '=IF(L2="","",MAX(0,TODAY()-DATEVALUE(L2)))';
  return '=IF(L' + r + '="","",MAX(0,TODAY()-DATEVALUE(L' + r + ')))';
}

function safeCell_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return isFinite(value) ? value : 0;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  var str = String(value);
  return /^[=+\\-@\\t\\r]/.test(str) ? "'" + str : str;
}

function stageProbability_(stage) {
  var map = { new: 10, discovery: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 };
  return map.hasOwnProperty(stage) ? map[stage] : 10;
}

function summarizeActivities_(deal) {
  if (typeof deal.activity_log_summary === 'string' && deal.activity_log_summary) {
    return deal.activity_log_summary;
  }
  if (Array.isArray(deal.activities) && deal.activities.length > 0) {
    var recent = deal.activities.slice(-3).map(function(a) {
      return a && a.text ? String(a.text) : '';
    }).filter(Boolean);
    if (recent.length > 0) return recent.join(' | ');
  }
  return typeof deal.notes === 'string' ? deal.notes : '';
}

function calcDaysSince_(isoDate) {
  if (!isoDate) return 0;
  var ms = Date.parse(isoDate);
  if (isNaN(ms)) return 0;
  var diff = Math.floor((Date.now() - ms) / 86400000);
  return diff > 0 ? diff : 0;
}

function dealToRow_(deal, nowIso) {
  var dealId = String(deal.deal_id || deal.id || '').trim();
  var stage = String(deal.stage || 'new').trim();
  var valueThb = Number(deal.value_thb !== undefined ? deal.value_thb : (deal.value || 0));
  var probRaw = deal.probability_pct !== undefined ? deal.probability_pct : deal.probability;
  var probPct = probRaw !== undefined && probRaw !== null && probRaw !== ''
    ? Number(probRaw)
    : stageProbability_(stage);
  var hasDm = deal.has_decision_maker !== undefined
    ? deal.has_decision_maker
    : (deal.hasDecisionMaker !== undefined
      ? deal.hasDecisionMaker
      : Boolean(deal.bant && deal.bant.authority));
  var daysRaw = deal.days_since_last_activity !== undefined
    ? deal.days_since_last_activity
    : calcDaysSince_(deal.lastContact || deal.updatedAt);

  return [
    safeCell_(dealId),
    safeCell_(deal.company || ''),
    safeCell_(deal.contact_person || deal.contactName || ''),
    safeCell_(deal.owner || ''),
    safeCell_(stage),
    safeCell_(isFinite(valueThb) ? valueThb : 0),
    safeCell_(isFinite(probPct) ? probPct : 0),
    safeCell_(deal.lead_temp || deal.temp || 'warm'),
    safeCell_(isFinite(Number(daysRaw)) ? Number(daysRaw) : 0),
    safeCell_(hasDm),
    safeCell_(deal.next_step || deal.nextAction || ''),
    safeCell_(deal.next_followup_date || deal.nextFollowUpDate || ''),
    safeCell_(summarizeActivities_(deal)),
    safeCell_(deal.updated_at || deal.updatedAt || nowIso)
  ];
}

function readDeals_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var values = sheet.getRange(1, 1, lastRow, Math.max(sheet.getLastColumn(), HEADERS.length)).getValues();
  var headerRow = values[0].map(function(h) { return String(h || '').trim(); });
  var deals = [];

  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = {};
    for (var c = 0; c < HEADERS.length; c++) {
      var colName = HEADERS[c];
      var idx = headerRow.indexOf(colName);
      obj[colName] = idx >= 0 ? row[idx] : row[c];
    }
    var company = String(obj.company || '').trim();
    if (!company) continue;

    var dealId = String(obj.deal_id || '').trim();
    var valueNum = Number(obj.value_thb || 0);
    var probNum = Number(obj.probability_pct || 0);
    var daysNum = Number(obj.days_since_last_activity || 0);
    var overdueNum = Number(obj.days_overdue || 0);
    var nextStep = String(obj.next_step || '');
    var nextFollow = String(obj.next_followup_date || '');
    var activitySummary = String(obj.activity_log_summary || '');
    var leadTemp = String(obj.lead_temp || 'warm').toLowerCase();
    var stage = String(obj.stage || 'new').toLowerCase();
    var updatedAt = String(obj.updated_at || '');

    deals.push({
      deal_id: dealId,
      id: dealId,
      company: company,
      contact_person: String(obj.contact_person || ''),
      contactName: String(obj.contact_person || ''),
      owner: String(obj.owner || ''),
      stage: stage,
      value_thb: isFinite(valueNum) ? valueNum : 0,
      value: isFinite(valueNum) ? valueNum : 0,
      probability_pct: isFinite(probNum) ? probNum : 0,
      lead_temp: leadTemp,
      temp: leadTemp,
      days_since_last_activity: isFinite(daysNum) ? daysNum : 0,
      days_overdue: isFinite(overdueNum) ? overdueNum : 0,
      has_decision_maker: obj.has_decision_maker === true || String(obj.has_decision_maker).toLowerCase() === 'true',
      next_step: nextStep,
      nextAction: nextStep,
      next_followup_date: nextFollow,
      nextFollowUpDate: nextFollow,
      activity_log_summary: activitySummary,
      notes: activitySummary || nextStep,
      updated_at: updatedAt
    });
  }
  return deals;
}

function archiveRowToWonLost_(sourceSheet, rowNumber, stageValue) {
  var archiveSheet = getArchiveSheet_();
  var rowValues = sourceSheet.getRange(rowNumber, 1, 1, HEADERS.length).getValues()[0];
  var dealId = String(rowValues[0] || '').trim();
  var archivedAt = new Date().toISOString();
  var archiveRecord = [];
  for (var i = 0; i < HEADERS.length; i++) {
    archiveRecord.push(i === 14 ? rowValues[i] : safeCell_(rowValues[i]));
  }
  archiveRecord.push(archivedAt, stageValue);

  var archiveLast = archiveSheet.getLastRow();
  if (dealId && archiveLast > 1) {
    var existing = archiveSheet.getRange(2, 1, archiveLast - 1, 1).getValues();
    for (var j = 0; j < existing.length; j++) {
      if (String(existing[j][0] || '').trim() === dealId) {
        archiveSheet.getRange(j + 2, 1, 1, ARCHIVE_HEADERS.length).setValues([archiveRecord]);
        return;
      }
    }
  }
  archiveSheet.getRange(archiveLast + 1, 1, 1, ARCHIVE_HEADERS.length).setValues([archiveRecord]);
}

function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var sheet = e.range.getSheet();
    if (!sheet || sheet.getName() !== SHEET_NAME) return;
    var row = e.range.getRow();
    var col = e.range.getColumn();
    if (row < 2 || col !== 5) return; // column E = stage

    var newStage = String(e.value !== undefined ? e.value : e.range.getValue()).trim().toLowerCase();
    if (newStage !== 'won' && newStage !== 'lost') return;

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return;
    try {
      archiveRowToWonLost_(sheet, row, newStage);
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    // Keep manual edits safe and uninterrupted
  }
}

function doGet() {
  var sheet = getPipelineSheet_();
  return jsonResponse_({
    status: 'ok',
    service: SERVICE_NAME,
    version: 2,
    sheet: SHEET_NAME,
    rows: Math.max(0, sheet.getLastRow() - 1)
  });
}

function doPost(e) {
  var payload;
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    payload = JSON.parse(raw);
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: 'Invalid JSON payload'
    });
  }

  var action = String(payload.action || 'ping').toLowerCase();
  var sheet = getPipelineSheet_();

  if (action === 'ping') {
    return jsonResponse_({
      status: 'ok',
      action: 'ping',
      service: SERVICE_NAME,
      version: 2,
      sheet: SHEET_NAME,
      rows: Math.max(0, sheet.getLastRow() - 1)
    });
  }

  if (action === 'pull') {
    return jsonResponse_({
      status: 'ok',
      action: 'pull',
      sheet: SHEET_NAME,
      deals: readDeals_(sheet)
    });
  }

  if (action === 'push') {
    var deals = Array.isArray(payload.deals) ? payload.deals.slice(0, 500) : [];
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      return jsonResponse_({
        status: 'error',
        message: 'Sheet is busy processing another sync request'
      });
    }

    try {
      var nowIso = new Date().toISOString();
      var lastRow = sheet.getLastRow();
      var idToRow = {};
      if (lastRow > 1) {
        var existingIds = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (var i = 0; i < existingIds.length; i++) {
          var existingId = String(existingIds[i][0] || '').trim();
          if (existingId) idToRow[existingId] = i + 2;
        }
      }

      var inserted = 0;
      var updated = 0;
      var newRows = [];

      for (var d = 0; d < deals.length; d++) {
        var item = deals[d];
        if (!item || typeof item !== 'object') continue;
        var rowValues = dealToRow_(item, nowIso);
        var key = String(rowValues[0] || '').trim();
        if (key && idToRow[key]) {
          var targetRow = idToRow[key];
          sheet.getRange(targetRow, 1, 1, 14).setValues([rowValues]);
          sheet.getRange(targetRow, 15).setFormula(daysOverdueFormula_(targetRow));
          updated += 1;
        } else {
          newRows.push(rowValues);
          if (key) idToRow[key] = lastRow + newRows.length;
          inserted += 1;
        }
      }

      if (newRows.length > 0) {
        var startRow = lastRow + 1;
        sheet.getRange(startRow, 1, newRows.length, 14).setValues(newRows);
        var formulas = [];
        for (var f = 0; f < newRows.length; f++) {
          formulas.push([daysOverdueFormula_(startRow + f)]);
        }
        sheet.getRange(startRow, 15, newRows.length, 1).setFormulas(formulas);
      }

      applyOverdueFormatting_(sheet);

      return jsonResponse_({
        status: 'ok',
        action: 'push',
        sheet: SHEET_NAME,
        inserted: inserted,
        updated: updated,
        updated_at: nowIso
      });
    } finally {
      lock.releaseLock();
    }
  }

  return jsonResponse_({
    status: 'error',
    message: 'Unknown action: ' + action
  });
}
`;

export interface SheetsSyncResult {
  ok: boolean;
  action: 'push' | 'pull' | 'ping';
  via?: 'server' | 'direct';
  inserted?: number;
  updated?: number;
  remote?: { deals?: Array<Record<string, unknown>> } | null;
  summary: string;
}

const INVALID_URL_SUMMARY =
  'กรุณาระบุ Google Apps Script Web App URL ที่ถูกต้อง (ขึ้นต้นด้วย https://script.google.com/macros/s/.../exec)';

const ACCESS_REQUIRED_SUMMARY =
  'Google Apps Script ต้องการสิทธิ์เข้าถึง — กรุณาตั้งค่า Deploy เป็น Who has access: Anyone (ทุกคน) แล้วคัดลอก URL ใหม่';

function isHtmlOrLoginRedirect(text: string): boolean {
  const trimmed = text.trimStart();
  return (
    trimmed.startsWith('<') ||
    /<!doctype/i.test(text) ||
    text.includes('accounts.google.com')
  );
}

function extractRemoteDeals(
  obj: Record<string, unknown>
): Array<Record<string, unknown>> | undefined {
  if (Array.isArray(obj.deals)) {
    return obj.deals.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object' && !Array.isArray(item)
    );
  }
  if (obj.remote && typeof obj.remote === 'object' && !Array.isArray(obj.remote)) {
    const inner = obj.remote as Record<string, unknown>;
    if (Array.isArray(inner.deals)) {
      return inner.deals.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object' && !Array.isArray(item)
      );
    }
  }
  return undefined;
}

export async function syncGoogleSheets(params: {
  action: 'push' | 'pull' | 'ping';
  webhookUrl: string;
  deals?: unknown[];
  meetings?: unknown[];
}): Promise<SheetsSyncResult> {
  const { action } = params;
  const target = validateAppsScriptUrl(params.webhookUrl);
  if (!target.ok) {
    return {
      ok: false,
      action,
      summary: INVALID_URL_SUMMARY,
    };
  }

  const cappedDeals = Array.isArray(params.deals) ? params.deals.slice(0, 500) : [];
  const cappedMeetings = Array.isArray(params.meetings) ? params.meetings.slice(0, 500) : [];

  const rawPayload =
    action === 'push'
      ? {
          action,
          deals: cappedDeals,
          meetings: cappedMeetings,
          sentAt: new Date().toISOString(),
        }
      : {
          action,
          sentAt: new Date().toISOString(),
        };

  const payload = sanitizePayload(rawPayload) as Record<string, unknown>;

  // Server-first when running on a dynamic Next.js server deployment (not static export, not ping).
  if (process.env.NEXT_PUBLIC_STATIC_EXPORT !== '1' && action !== 'ping') {
    try {
      const serverRes = await fetch('/api/a5/sheets-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          webhookUrl: target.url.toString(),
          deals: action === 'push' ? cappedDeals : undefined,
          meetings: action === 'push' ? cappedMeetings : undefined,
        }),
      });

      if (serverRes.status !== 404 && serverRes.status !== 405) {
        const contentType = serverRes.headers.get('content-type') || '';
        const text = await serverRes.text();
        let parsed: Record<string, unknown> | null = null;
        if (contentType.includes('application/json') || text.trimStart().startsWith('{')) {
          try {
            const candidate = JSON.parse(text) as unknown;
            if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
              parsed = sanitizePayload(candidate) as Record<string, unknown>;
            }
          } catch {
            parsed = null;
          }
        }

        if (parsed) {
          const ok = Boolean(serverRes.ok && parsed.ok !== false && parsed.status !== 'error');
          const inserted = typeof parsed.inserted === 'number' ? parsed.inserted : undefined;
          const updated = typeof parsed.updated === 'number' ? parsed.updated : undefined;
          const remoteDeals = extractRemoteDeals(parsed);
          const remote =
            remoteDeals !== undefined
              ? { deals: remoteDeals }
              : parsed.remote && typeof parsed.remote === 'object' && !Array.isArray(parsed.remote)
                ? (parsed.remote as { deals?: Array<Record<string, unknown>> })
                : null;
          const serverMsg =
            (typeof parsed.summary === 'string' && parsed.summary) ||
            (typeof parsed.message === 'string' && parsed.message) ||
            (typeof parsed.error === 'string' && parsed.error) ||
            (ok
              ? action === 'push'
                ? `ส่งข้อมูลขึ้น Google Sheets สำเร็จ (${cappedDeals.length} ดีล)`
                : `ดึงข้อมูลล่าสุดจาก Google Sheets เรียบร้อยแล้ว (${remoteDeals?.length ?? 0} ดีล)`
              : 'ซิงก์ Google Sheets ผ่านเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ Apps Script (Anyone)');

          return {
            ok,
            action,
            via: 'server',
            inserted,
            updated,
            remote,
            summary: serverMsg,
          };
        }
      }
    } catch {
      // Fall through to direct browser mode.
    }
  }

  // Direct Browser Mode (CORS simple request, zero preflight).
  try {
    const res =
      action === 'ping'
        ? await fetch(target.url.toString(), {
            method: 'GET',
            redirect: 'follow',
          })
        : await fetch(target.url.toString(), {
            method: 'POST',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload),
          });

    const text = await res.text();
    if (isHtmlOrLoginRedirect(text)) {
      return {
        ok: false,
        action,
        via: 'direct',
        summary: ACCESS_REQUIRED_SUMMARY,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        action,
        via: 'direct',
        summary: `Google Apps Script ตอบกลับผิดพลาด (HTTP ${res.status}) กรุณาตรวจสอบการ Deploy และสิทธิ์ Who has access: Anyone`,
      };
    }

    let rawParsed: unknown;
    try {
      rawParsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        action,
        via: 'direct',
        summary:
          'Google Apps Script ไม่ได้ตอบกลับเป็น JSON — กรุณาตรวจสอบโค้ด doGet/doPost และตั้งค่า Deploy เป็น Anyone',
      };
    }

    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      return {
        ok: false,
        action,
        via: 'direct',
        summary: 'รูปแบบข้อมูลที่ได้รับจาก Google Apps Script ไม่ถูกต้อง',
      };
    }

    const sanitized = sanitizePayload(rawParsed) as Record<string, unknown>;
    if (sanitized.status === 'error' || sanitized.ok === false) {
      const errMsg =
        typeof sanitized.message === 'string' && sanitized.message
          ? `Google Apps Script แจ้งข้อผิดพลาด: ${sanitized.message}`
          : 'Google Apps Script ตอบกลับสถานะ error กรุณาตรวจสอบโค้ดและชื่อแท็บ Pipeline';
      return {
        ok: false,
        action,
        via: 'direct',
        summary: errMsg,
      };
    }

    const inserted = typeof sanitized.inserted === 'number' ? sanitized.inserted : undefined;
    const updated = typeof sanitized.updated === 'number' ? sanitized.updated : undefined;
    const remoteDeals = extractRemoteDeals(sanitized);
    const remote = remoteDeals !== undefined ? { deals: remoteDeals } : null;

    let summary: string;
    if (action === 'ping') {
      const rows = typeof sanitized.rows === 'number' ? sanitized.rows : null;
      summary =
        rows !== null
          ? `เชื่อมต่อ Google Sheets สำเร็จ (พร้อมซิงก์แท็บ Pipeline · ${rows} แถว)`
          : 'เชื่อมต่อ Google Sheets สำเร็จ (พร้อมซิงก์แท็บ Pipeline)';
    } else if (action === 'push') {
      if (inserted !== undefined || updated !== undefined) {
        summary = `ส่งข้อมูลขึ้น Google Sheets สำเร็จ (เพิ่มใหม่ ${inserted ?? 0} · อัปเดต ${updated ?? 0} ดีล)`;
      } else {
        summary = `ส่งข้อมูลขึ้น Google Sheets สำเร็จ (${cappedDeals.length} ดีล)`;
      }
    } else {
      summary = `ดึงข้อมูลจาก Google Sheets สำเร็จ (${remoteDeals?.length ?? 0} ดีล)`;
    }

    return {
      ok: true,
      action,
      via: 'direct',
      inserted,
      updated,
      remote,
      summary,
    };
  } catch {
    return {
      ok: false,
      action,
      via: 'direct',
      summary:
        'ไม่สามารถเชื่อมต่อ Google Apps Script จากเบราว์เซอร์ได้ — กรุณาตรวจสอบอินเทอร์เน็ต, URL ลงท้ายด้วย /exec และตั้งค่า Deploy เป็น Who has access: Anyone (ทุกคน)',
    };
  }
}
