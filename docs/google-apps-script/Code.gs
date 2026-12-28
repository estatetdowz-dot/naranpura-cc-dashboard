/**
 * Google Apps Script — Live 2-Way Backend API for Naranpura Ongoing Sites Dashboard
 *
 * SETUP (takes ~2 minutes):
 * 1. Open your Google Sheet:
 *    https://docs.google.com/spreadsheets/d/1hUPohxe7bjz6o00DdZaML_nulPWveUoVxKZoweioQs8/edit
 * 2. Click Extensions -> Apps Script
 * 3. Delete existing code and paste this entire file.
 * 4. Click Deploy -> New deployment -> Select type: Web app
 *    - Description: Naranpura Dashboard API
 *    - Execute as: Me
 *    - Who has access: Anyone (or Anyone with Google account)
 * 5. Click Deploy, authorize permissions, and copy the Web app URL.
 * 6. Paste that URL into the Dashboard -> Settings & Sync -> Apps Script Web App URL.
 *
 * Optional Security: set API_TOKEN below and enter the same token in Dashboard Settings.
 */

const SPREADSHEET_ID = '1hUPohxe7bjz6o00DdZaML_nulPWveUoVxKZoweioQs8';
const API_TOKEN = ''; // Optional: e.g. 'my-secret-key-123'

const SHEET_MAP = {
  ongoing: 'EDIT AS ON 19.08',
  responses: 'Form Responses 1'
};

function checkToken(token) {
  if (!API_TOKEN) return true;
  return token === API_TOKEN;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSheetData(sheetName) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sh = ss.getSheetByName(sheetName);
  if (!sh) throw new Error('Sheet not found: ' + sheetName);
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

function doGet(e) {
  try {
    const params = e.parameter || {};
    if (!checkToken(params.token)) return jsonOut({ ok: false, error: 'Invalid API token' });

    const action = params.action || 'all';
    if (action === 'ping') {
      return jsonOut({ ok: true, message: 'Connected to Google Sheet', sheetId: SPREADSHEET_ID });
    }
    if (action === 'read' && params.dataset && SHEET_MAP[params.dataset]) {
      return jsonOut({ ok: true, data: getSheetData(SHEET_MAP[params.dataset]) });
    }
    const respData = getSheetData(SHEET_MAP.responses);
    let ongData = { headers: [], rows: [] };
    try { ongData = getSheetData(SHEET_MAP.ongoing); } catch (ignore) {}
    return jsonOut({
      ok: true,
      syncedAt: new Date().toISOString(),
      responses: respData,
      ongoing: ongData
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err.message || err) });
  }
}

function recordToOngoingRow(rec) {
  return [
    rec.sr || '',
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
    rec.developerName || '',
    rec.developerLicense || '',
    rec.pdfUrl || '',
    rec.reraNumber || '',
    rec.reraLink || ''
  ];
}

function recordToResponseRow(rec) {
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
    rec.remarks || ''
  ];
}

function doPost(e) {
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (!checkToken(body.token)) return jsonOut({ ok: false, error: 'Invalid API token' });

    const dataset = body.dataset || 'ongoing';
    const sheetName = SHEET_MAP[dataset];
    if (!sheetName) return jsonOut({ ok: false, error: 'Unsupported dataset: ' + dataset });

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sh = ss.getSheetByName(sheetName);
    if (!sh) return jsonOut({ ok: false, error: 'Sheet not found: ' + sheetName });

    const rec = body.record || {};
    const rowValues = dataset === 'ongoing' ? recordToOngoingRow(rec) : recordToResponseRow(rec);

    if (body.action === 'update') {
      const rowNum = Number(rec.sheetRow);
      if (!rowNum || rowNum < 2) {
        return jsonOut({ ok: false, error: 'Invalid sheetRow for update' });
      }
      sh.getRange(rowNum, 1, 1, rowValues.length).setValues([rowValues]);
      return jsonOut({ ok: true, action: 'update', sheetRow: rowNum });
    }

    if (body.action === 'append') {
      sh.appendRow(rowValues);
      const lastRow = sh.getLastRow();
      return jsonOut({ ok: true, action: 'append', sheetRow: lastRow });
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
