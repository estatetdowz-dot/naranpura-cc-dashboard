const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = Number(process.env.PORT) || 3456;
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DB_PATH = path.join(ROOT_DIR, 'data', 'db.json');
const APPS_SCRIPT_PATH = path.join(ROOT_DIR, 'google-apps-script', 'Code.gs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon',
  '.gs': 'text/plain; charset=utf-8'
};

function loadDb() {
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function saveDb(db) {
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 10 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function safeStat(p) {
  try {
    return fs.statSync(p);
  } catch {
    return null;
  }
}

function scanReraFolders(rootPath) {
  const rootStat = rootPath ? safeStat(rootPath) : null;
  if (!rootStat || !rootStat.isDirectory()) return [];
  const entries = fs.readdirSync(rootPath, { withFileTypes: true })
    .filter(e => e.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const walk = (dir, base) => {
    const out = [];
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) {
        out.push(...walk(full, base));
      } else {
        const stat = fs.statSync(full);
        out.push({
          name: item.name,
          relPath: path.relative(base, full),
          size: stat.size,
          ext: path.extname(item.name).toLowerCase(),
          lastModified: stat.mtime.toISOString().slice(0, 10)
        });
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };

  return entries.map(dir => {
    const fullDir = path.join(rootPath, dir.name);
    const files = walk(fullDir, fullDir);
    return {
      folder: dir.name,
      fileCount: files.length,
      files
    };
  });
}

async function pushToAppsScript(db, action, dataset, record) {
  const url = (db.meta.appsScriptUrl || '').trim();
  if (!url) return { synced: false, reason: 'no_url' };
  if (dataset === 'xlsx') return { synced: false, reason: 'xlsx_local_only' };

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action,
        dataset,
        record,
        token: db.meta.appsScriptToken || ''
      }),
      redirect: 'follow'
    });
    const text = await resp.text();
    let json = {};
    try { json = JSON.parse(text); } catch { json = { ok: false, raw: text.slice(0, 300) }; }
    if (!json.ok) {
      return { synced: false, error: json.error || 'Apps Script returned error' };
    }
    return { synced: true, sheetRow: json.sheetRow };
  } catch (err) {
    return { synced: false, error: String(err.message || err) };
  }
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
  }
  out.push(cur);
  return out;
}

function parseCsv(text) {
  const rows = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      cur += ch;
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      if (cur.trim()) rows.push(parseCsvLine(cur));
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) rows.push(parseCsvLine(cur));
  return rows;
}

function mapResponseValues(vals, sheetRow, existingByKey) {
  const clean = v => String(v || '').trim();
  const rec = {
    id: `resp-${sheetRow - 1}`,
    sheetRow,
    timestamp: clean(vals[0]),
    dateOfEntry: clean(vals[1]),
    fileNumber: clean(vals[2]),
    inwardNumber: clean(vals[3]),
    inwardDate: clean(vals[4]),
    caseNumber: clean(vals[5]),
    rajachithhiNumber: clean(vals[6]),
    rajachithhiIssuedDate: clean(vals[7]),
    tpSchemeNumber: clean(vals[8]),
    finalPlotNumber: clean(vals[9]),
    subPlotNumber: clean(vals[10]),
    blockNumber: clean(vals[11]),
    address: clean(vals[12]),
    archEnggName: clean(vals[13]),
    archEnggLicense: clean(vals[14]),
    structuralDesignerName: clean(vals[15]),
    structuralDesignerLicense: clean(vals[16]),
    cowName: clean(vals[17]),
    cowLicense: clean(vals[18]),
    developerName: clean(vals[19]),
    developerLicense: clean(vals[20]),
    pdfUrl: clean(vals[21]),
    remarks: clean(vals[22]),
    reraNumber: '',
    reraLink: '',
    reraFolder: '',
    progressChecks: [0, 1, 2, 3, 4].map(i => ({
      stage: clean(vals[23 + i * 2]),
      date: clean(vals[24 + i * 2])
    })),
    siteStage: clean(vals[33])
  };
  const key = (rec.caseNumber || rec.fileNumber).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const prev = existingByKey.get(key);
  if (prev) {
    rec.reraFolder = prev.reraFolder || '';
    rec.reraNumber = prev.reraNumber || '';
    rec.reraLink = prev.reraLink || '';
    if (!rec.siteStage && prev.siteStage) rec.siteStage = prev.siteStage;
    if (!rec.progressChecks.some(c => c.stage || c.date) && Array.isArray(prev.progressChecks)) {
      rec.progressChecks = prev.progressChecks;
    }
  }
  return rec;
}

function mapOngoingValues(vals, sheetRow, existingByKey, responses) {
  const clean = v => String(v || '').trim();
  const rec = {
    id: `ong-${sheetRow - 1}`,
    sheetRow,
    sr: clean(vals[0]) || String(sheetRow - 1),
    dateOfEntry: clean(vals[1]),
    fileNumber: clean(vals[2]),
    inwardNumber: clean(vals[3]),
    inwardDate: clean(vals[4]),
    caseNumber: clean(vals[5]),
    rajachithhiNumber: clean(vals[6]),
    rajachithhiIssuedDate: clean(vals[7]),
    tpSchemeNumber: clean(vals[8]),
    finalPlotNumber: clean(vals[9]),
    subPlotNumber: clean(vals[10]),
    blockNumber: clean(vals[11]),
    address: clean(vals[12]),
    developerName: clean(vals[13]),
    developerLicense: clean(vals[14]),
    pdfUrl: clean(vals[15]),
    reraNumber: clean(vals[16]),
    reraLink: clean(vals[17]),
    archEnggName: '',
    archEnggLicense: '',
    structuralDesignerName: '',
    structuralDesignerLicense: '',
    cowName: '',
    cowLicense: '',
    remarks: '',
    reraFolder: '',
    status: 'Ongoing'
  };
  const key = (rec.caseNumber || rec.fileNumber).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const prev = existingByKey.get(key);
  if (prev) {
    rec.reraFolder = prev.reraFolder || '';
    rec.status = prev.status || 'Ongoing';
    if (!rec.reraLink && prev.reraLink) rec.reraLink = prev.reraLink;
  }
  const cKey = rec.caseNumber.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const matchResp = responses.find(r => cKey && r.caseNumber.toUpperCase().replace(/[^A-Z0-9]/g, '') === cKey);
  if (matchResp) {
    rec.archEnggName = matchResp.archEnggName;
    rec.archEnggLicense = matchResp.archEnggLicense;
    rec.structuralDesignerName = matchResp.structuralDesignerName;
    rec.structuralDesignerLicense = matchResp.structuralDesignerLicense;
    rec.cowName = matchResp.cowName;
    rec.cowLicense = matchResp.cowLicense;
    rec.remarks = matchResp.remarks;
    rec.linkedResponseId = matchResp.id;
  }
  return rec;
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

const server = http.createServer(async (req, res) => {
  try {
    const parsed = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = decodeURIComponent(parsed.pathname);

    // API: Get all dashboard data
    if (req.method === 'GET' && pathname === '/api/data') {
      const db = loadDb();
      const safeMeta = { ...db.meta, hasToken: Boolean(db.meta.appsScriptToken) };
      delete safeMeta.appsScriptToken;
      const rootStat = safeStat(db.meta.reraRootPath || '');
      return sendJson(res, 200, {
        ok: true,
        meta: safeMeta,
        datasets: db.datasets,
        reraFolders: db.reraFolders,
        reraRootExists: Boolean(rootStat && rootStat.isDirectory())
      });
    }

    // API: Update record
    if (req.method === 'PUT' && pathname === '/api/record') {
      const body = await readBody(req);
      const { dataset, record } = body;
      if (!dataset || !record || !record.id) {
        return sendJson(res, 400, { ok: false, error: 'Missing dataset or record.id' });
      }
      const db = loadDb();
      const list = db.datasets[dataset];
      if (!Array.isArray(list)) return sendJson(res, 400, { ok: false, error: 'Invalid dataset' });

      const idx = list.findIndex(item => item.id === record.id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Record not found' });

      const updated = { ...list[idx], ...record, updatedAt: new Date().toISOString() };
      list[idx] = updated;
      saveDb(db);

      const sync = await pushToAppsScript(db, 'update', dataset, updated);
      return sendJson(res, 200, { ok: true, record: updated, sync });
    }

    // API: Add new record
    if (req.method === 'POST' && pathname === '/api/record') {
      const body = await readBody(req);
      const { dataset = 'ongoing', record } = body;
      if (!record) return sendJson(res, 400, { ok: false, error: 'Missing record' });

      const db = loadDb();
      const list = db.datasets[dataset];
      if (!Array.isArray(list)) return sendJson(res, 400, { ok: false, error: 'Invalid dataset' });

      const prefix = dataset === 'ongoing' ? 'ong' : dataset === 'responses' ? 'resp' : 'xls';
      const newRec = {
        ...record,
        id: `${prefix}-${Date.now()}`,
        sr: record.sr || String(list.length + 1),
        dateOfEntry: record.dateOfEntry || new Date().toLocaleDateString('en-US'),
        createdAt: new Date().toISOString(),
        status: record.status || 'Ongoing'
      };

      const sync = await pushToAppsScript(db, 'append', dataset, newRec);
      if (sync.sheetRow) newRec.sheetRow = sync.sheetRow;

      list.unshift(newRec);
      saveDb(db);
      return sendJson(res, 201, { ok: true, record: newRec, sync });
    }

    // API: Delete record
    if (req.method === 'DELETE' && pathname === '/api/record') {
      const body = await readBody(req);
      const { dataset, id } = body;
      const db = loadDb();
      const list = db.datasets[dataset];
      if (!Array.isArray(list)) return sendJson(res, 400, { ok: false, error: 'Invalid dataset' });

      const idx = list.findIndex(item => item.id === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Record not found' });

      const removed = list.splice(idx, 1)[0];
      saveDb(db);

      const sync = await pushToAppsScript(db, 'delete', dataset, removed);
      return sendJson(res, 200, { ok: true, removedId: id, sync });
    }

    // API: Save settings
    if (req.method === 'PUT' && pathname === '/api/settings') {
      const body = await readBody(req);
      const db = loadDb();
      if (typeof body.appsScriptUrl === 'string') db.meta.appsScriptUrl = body.appsScriptUrl.trim();
      if (typeof body.appsScriptToken === 'string' && body.appsScriptToken !== '***keep***') {
        db.meta.appsScriptToken = body.appsScriptToken.trim();
      }
      if (typeof body.spreadsheetId === 'string' && body.spreadsheetId.trim()) {
        db.meta.spreadsheetId = body.spreadsheetId.trim();
        db.meta.spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${db.meta.spreadsheetId}/edit`;
      }
      if (typeof body.reraRootPath === 'string' && body.reraRootPath.trim()) {
        db.meta.reraRootPath = body.reraRootPath.trim();
        if (fs.existsSync(db.meta.reraRootPath)) {
          db.reraFolders = scanReraFolders(db.meta.reraRootPath);
        }
      }
      saveDb(db);
      const safeMeta = { ...db.meta, hasToken: Boolean(db.meta.appsScriptToken) };
      delete safeMeta.appsScriptToken;
      return sendJson(res, 200, { ok: true, meta: safeMeta, reraFolderCount: db.reraFolders.length });
    }

    // API: Test Apps Script connection
    if (req.method === 'POST' && pathname === '/api/test-sync') {
      const db = loadDb();
      const body = await readBody(req);
      const url = (body.appsScriptUrl || db.meta.appsScriptUrl || '').trim();
      const token = (body.appsScriptToken && body.appsScriptToken !== '***keep***')
        ? body.appsScriptToken.trim()
        : (db.meta.appsScriptToken || '');
      if (!url) return sendJson(res, 400, { ok: false, error: 'Please provide an Apps Script Web App URL first.' });
      try {
        const pingUrl = `${url}${url.includes('?') ? '&' : '?'}action=ping&token=${encodeURIComponent(token)}`;
        const resp = await fetch(pingUrl, { redirect: 'follow' });
        const json = await resp.json();
        return sendJson(res, 200, { ok: Boolean(json.ok), result: json });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: String(err.message || err) });
      }
    }

    // API: Pull latest data from Google Sheet (Apps Script first, else public CSV export)
    if (req.method === 'POST' && pathname === '/api/sync-pull') {
      const db = loadDb();
      const prevRespMap = new Map((db.datasets.responses || []).map(r => [(r.caseNumber || r.fileNumber).toUpperCase().replace(/[^A-Z0-9]/g, ''), r]));

      let source = '';
      let newResponses = null;

      if (db.meta.appsScriptUrl) {
        const pullUrl = `${db.meta.appsScriptUrl}${db.meta.appsScriptUrl.includes('?') ? '&' : '?'}action=all&token=${encodeURIComponent(db.meta.appsScriptToken || '')}`;
        const resp = await fetch(pullUrl, { redirect: 'follow' });
        const json = await resp.json();
        if (!json.ok) return sendJson(res, 500, { ok: false, error: json.error || 'Apps Script sync failed' });
        newResponses = (json.responses?.rows || []).map(r => mapResponseValues(r.values, r.sheetRow, prevRespMap));
        source = 'Google Apps Script (Live 2-Way Sync)';
      } else {
        const id = db.meta.spreadsheetId;
        const respCsvUrl = `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&sheet=${encodeURIComponent(db.meta.sheetNames.responses)}`;
        const r1 = await fetch(respCsvUrl, { redirect: 'follow' });
        if (!r1.ok) {
          return sendJson(res, 502, {
            ok: false,
            error: 'Could not pull CSV directly. Make sure the Google Sheet sharing is set to "Anyone with the link can view", or connect the Apps Script Web App URL in Settings.'
          });
        }
        const rows1 = parseCsv(await r1.text());
        newResponses = rows1.slice(1).map((vals, i) => mapResponseValues(vals, i + 2, prevRespMap));
        source = 'Google Sheet (Public CSV Export)';
      }

      db.datasets = { responses: newResponses };
      db.meta.lastSyncedAt = new Date().toISOString();
      db.meta.syncSource = source;
      saveDb(db);

      return sendJson(res, 200, {
        ok: true,
        source,
        counts: { responses: newResponses.length },
        lastSyncedAt: db.meta.lastSyncedAt
      });
    }

    // API: Rescan local RERA folders
    if (req.method === 'POST' && pathname === '/api/rera-rescan') {
      const db = loadDb();
      const rs = safeStat(db.meta.reraRootPath);
      if (!rs || !rs.isDirectory()) {
        return sendJson(res, 404, { ok: false, error: 'RERA folder not accessible: ' + db.meta.reraRootPath });
      }
      db.reraFolders = scanReraFolders(db.meta.reraRootPath);
      saveDb(db);
      return sendJson(res, 200, { ok: true, reraFolders: db.reraFolders });
    }

    // API: Serve local RERA PDF/document safely
    if (req.method === 'GET' && pathname === '/api/rera-file') {
      const db = loadDb();
      const folder = parsed.searchParams.get('folder') || '';
      const rel = parsed.searchParams.get('file') || '';
      if (!folder || !rel) return sendJson(res, 400, { ok: false, error: 'Missing folder or file parameter' });

      const rootResolved = path.resolve(db.meta.reraRootPath);
      const targetPath = path.resolve(rootResolved, folder, rel);

      if (!targetPath.startsWith(rootResolved + path.sep)) {
        return sendJson(res, 403, { ok: false, error: 'Access denied' });
      }
      const targetStat = safeStat(targetPath);
      if (!targetStat || !targetStat.isFile()) {
        return sendJson(res, 404, { ok: false, error: 'File not found' });
      }
      const ext = path.extname(targetPath).toLowerCase();
      const stream = fs.createReadStream(targetPath);
      stream.on('error', (err) => {
        if (!res.headersSent) {
          sendJson(res, err.code === 'EPERM' || err.code === 'EACCES' ? 403 : 500, {
            ok: false,
            error: `Cannot read file (${err.code || 'ERROR'}): ${err.message}`
          });
        } else {
          res.destroy(err);
        }
      });
      stream.once('open', () => {
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Content-Length': targetStat.size,
          'Content-Disposition': `inline; filename="${path.basename(targetPath).replace(/"/g, '')}"`
        });
        stream.pipe(res);
      });
      return;
    }

    // API: Export CSV
    if (req.method === 'GET' && pathname === '/api/export/csv') {
      const dataset = parsed.searchParams.get('dataset') || 'ongoing';
      const db = loadDb();
      const rows = db.datasets[dataset] || [];
      const headers = [
        'SR', 'File Number', 'Date of Entry', 'Inward Number', 'Inward Date',
        'Case Number', 'Rajachithhi Number', 'Rajachithhi Issued Date',
        'T.P Scheme Number', 'Final Plot Number', 'Sub Plot / Tena Number', 'Block Number',
        'Address', 'Developer Name', 'Developer License',
        'Arch./Engg. Name', 'Arch./Engg. License',
        'Structural Designer Name', 'Structural Designer License',
        'C.O.W. Name', 'C.O.W. License',
        'RERA Number', 'RERA Link', 'Rajachitthi PDF URL', 'RERA Folder', 'Status', 'Remarks'
      ];
      const keys = [
        'sr', 'fileNumber', 'dateOfEntry', 'inwardNumber', 'inwardDate',
        'caseNumber', 'rajachithhiNumber', 'rajachithhiIssuedDate',
        'tpSchemeNumber', 'finalPlotNumber', 'subPlotNumber', 'blockNumber',
        'address', 'developerName', 'developerLicense',
        'archEnggName', 'archEnggLicense',
        'structuralDesignerName', 'structuralDesignerLicense',
        'cowName', 'cowLicense',
        'reraNumber', 'reraLink', 'pdfUrl', 'reraFolder', 'status', 'remarks'
      ];
      const csvLines = [headers.map(csvEscape).join(',')];
      for (const r of rows) {
        csvLines.push(keys.map(k => csvEscape(r[k] || '')).join(','));
      }
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="naranpura-${dataset}.csv"`
      });
      res.end('\uFEFF' + csvLines.join('\r\n'));
      return;
    }

    // API: Download Code.gs
    if (req.method === 'GET' && pathname === '/api/apps-script-code') {
      const code = fs.readFileSync(APPS_SCRIPT_PATH, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(code);
      return;
    }

    // Static files from public/
    const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(PUBLIC_DIR, safeRel);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    // SPA fallback
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(path.join(PUBLIC_DIR, 'index.html')).pipe(res);
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, 500, { ok: false, error: String(err.message || err) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('==============================================================');
  console.log('  Naranpura Ongoing Sites & CC Register Dashboard');
  console.log(`  Local URL:  http://localhost:${PORT}`);
  console.log('==============================================================');
  console.log('');
});
