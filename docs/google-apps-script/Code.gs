/**
 * Google Apps Script — Live 2-Way Google Sheet API (Form Responses 1)
 * Columns A–W  (1–23):  Original Google Form fields
 * Columns X–AG (24–33): PR-1..PR-5 Stage & Date of Seen
 * Column AH    (34):    Site Stage
 *
 * SETUP:
 * 1. Open Google Sheet -> Extensions -> Apps Script
 * 2. Replace all code with this file and press Ctrl+S (Save).
 * 3. Click Deploy -> Manage deployments -> Edit (pencil) -> Version: New version -> Deploy.
 *    (Or Deploy -> New deployment -> Web app -> Execute as: Me, Who has access: Anyone)
 */

const SPREADSHEET_ID = '1hUPohxe7bjz6o00DdZaML_nulPWveUoVxKZoweioQs8';
const SHEET_NAME = 'Form Responses 1';
const API_TOKEN = ''; // Optional: set a secret key and enter the same token in Dashboard Settings

const EXTRA_HEADERS = [
  'PR-1 Stage', 'PR-1 Date of Seen',
  'PR-2 Stage', 'PR-2 Date of Seen',
  'PR-3 Stage', 'PR-3 Date of Seen',
  'PR-4 Stage', 'PR-4 Date of Seen',
  'PR-5 Stage', 'PR-5 Date of Seen',
  'Site Stage'
];

function checkToken(token) {
  if (!API_TOKEN) return true;
  return token === API_TOKEN;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getTargetSheet() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Sheet not found: ' + SHEET_NAME);
  return sh;
}

function ensureExtraColumnsAndHeaders(sh) {
  const needCols = 23 + EXTRA_HEADERS.length; // 34 columns (A–AH)
  const maxCols = sh.getMaxColumns();
  if (maxCols < needCols) {
    sh.insertColumnsAfter(maxCols, needCols - maxCols);
  }
  const existing = sh.getRange(1, 24, 1, EXTRA_HEADERS.length).getValues()[0];
  const updated = existing.map((v, i) => String(v || '').trim() ? v : EXTRA_HEADERS[i]);
  sh.getRange(1, 24, 1, EXTRA_HEADERS.length).setValues([updated]);
}

function readAllRows(sh) {
  const vals = sh.getDataRange().getDisplayValues();
  if (!vals.length) return { headers: [], rows: [] };
  const headers = vals[0];
  const rows = [];
  for (let i = 1; i < vals.length; i++) {
    if (vals[i].some(c => String(c).trim() !== '')) {
      rows.push({ sheetRow: i + 1, values: vals[i] });
    }
  }
  return { headers, rows };
}

function recordToResponseRow(rec) {
  const checks = Array.isArray(rec.progressChecks) ? rec.progressChecks : [];
  const pCols = [];
  for (let i = 0; i < 5; i++) {
    const item = checks[i] || {};
    pCols.push(item.stage || '', item.date || '');
  }
  return [
    rec.timestamp || new Date().toLocaleString('en-IN'),
    rec.dateOfEntry || '',
    rec.fileNumber || '',
    rec.inwardNumber || '',
    rec.inwardDate || '',
    rec.caseNumber || '',
    rec.rajachithhiNumber || '',
    rec.rajachithhiIssuedDate || '',
    rec.tpSchemeNumber || '',
    rec.finalPlotNumber || '',
    rec.subPlotNumber || '',
    rec.blockNumber || '',
    rec.address || '',
    rec.archEnggName || '',
    rec.archEnggLicense || '',
    rec.structuralDesignerName || '',
    rec.structuralDesignerLicense || '',
    rec.cowName || '',
    rec.cowLicense || '',
    rec.developerName || '',
    rec.developerLicense || '',
    rec.pdfUrl || '',
    rec.remarks || '',
    ...pCols,
    rec.siteStage || ''
  ];
}

function doGet(e) {
  try {
    const params = e.parameter || {};
    if (!checkToken(params.token)) return jsonOut({ ok: false, error: 'Invalid API token' });

    const action = params.action || 'all';
    if (action === 'ping') {
      const sh = getTargetSheet();
      return jsonOut({
        ok: true,
        message: 'Connected to Google Sheet',
        sheetId: SPREADSHEET_ID,
        sheetName: SHEET_NAME,
        columns: sh.getMaxColumns()
      });
    }
    const sh = getTargetSheet();
    return jsonOut({
      ok: true,
      syncedAt: new Date().toISOString(),
      responses: readAllRows(sh)
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (!checkToken(body.token)) return jsonOut({ ok: false, error: 'Invalid API token' });

    const sh = getTargetSheet();
    const rec = body.record || {};

    if (body.action === 'update') {
      const rowNum = Number(rec.sheetRow);
      if (!rowNum || rowNum < 2) {
        return jsonOut({ ok: false, error: 'Invalid sheetRow for update' });
      }
      ensureExtraColumnsAndHeaders(sh);
      const rowValues = recordToResponseRow(rec);
      sh.getRange(rowNum, 1, 1, rowValues.length).setValues([rowValues]);
      return jsonOut({ ok: true, action: 'update', sheetRow: rowNum, colsWritten: rowValues.length });
    }

    if (body.action === 'append') {
      ensureExtraColumnsAndHeaders(sh);
      const rowValues = recordToResponseRow(rec);
      sh.appendRow(rowValues);
      return jsonOut({ ok: true, action: 'append', sheetRow: sh.getLastRow(), colsWritten: rowValues.length });
    }

    if (body.action === 'delete') {
      const rowNum = Number(rec.sheetRow);
      if (!rowNum || rowNum < 2) {
        return jsonOut({ ok: false, error: 'Invalid sheetRow for delete' });
      }
      sh.deleteRow(rowNum);
      return jsonOut({ ok: true, action: 'delete', sheetRow: rowNum });
    }

    return jsonOut({ ok: false, error: 'Unknown action: ' + body.action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err.message || err) });
  }
}
