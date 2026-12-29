/* Naranpura Ongoing Sites & CC Register Dashboard */
const state = {
  meta: {},
  datasets: { responses: [] },
  reraFolders: [],
  reraRootExists: false,
  staticMode: false,
  activeTab: 'responses', // responses | rera
  viewMode: 'table',      // table | grid
  search: '',
  filterField: 'all',
  filterTp: '',
  filterDocs: '',
  filterYear: '',
  sortCol: 'fileNumber',
  sortAsc: false,
  page: 1,
  pageSize: 30,
  filtered: [],
  activeCard: null,       // { dataset, record, index, isNew, isEditing, matchedField }
  quickKpi: ''
};

const STORAGE_KEYS = {
  settings: 'naranpura_dash_settings_v1',
  responses: 'naranpura_dash_responses_v1'
};

const PROGRESS_STAGES = [
  '1. Lower Basement',
  '2. Plinth Level',
  '3. Ground Floor',
  '4. Middle Story',
  '5. Last Story'
];

const SITE_STAGES = [
  '1. Under Construction',
  '2. Finishing Stage',
  '3. BU Permission Given'
];

function stageSelectClass(val) {
  if (val === '1. Under Construction') return 'stage-1';
  if (val === '2. Finishing Stage') return 'stage-2';
  if (val === '3. BU Permission Given') return 'stage-3';
  return '';
}

function renderSiteStageSelect(val, dataAttr) {
  return `<select class="stage-select ${stageSelectClass(val)}" ${dataAttr} aria-label="Site Stage">
    <option value="">— Select Stage —</option>
    ${SITE_STAGES.map(s => `<option value="${esc(s)}" ${val === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
  </select>`;
}

function normalizeProgressChecks(raw) {
  const arr = Array.isArray(raw) ? raw : [];
  const out = [];
  for (let i = 0; i < 5; i++) {
    const item = arr[i] || {};
    out.push({
      stage: String(item.stage || '').trim(),
      date: String(item.date || '').trim()
    });
  }
  return out;
}

function getProgressSummary(rec) {
  const checks = normalizeProgressChecks(rec.progressChecks);
  const filled = checks.filter(c => c.stage || c.date);
  const last = filled.length ? filled[filled.length - 1] : null;
  return { count: filled.length, checks, filled, last };
}

function renderProgressSectionHtml(rec, mode = 'quick') {
  const { count, checks } = getProgressSummary(rec);
  const pct = Math.round((count / 5) * 100);
  return `
    <div class="detail-section">
      <div class="detail-section-head">
        <span>Site Progress Report (5 Progressive Checks)</span>
        <span class="pill ${count ? 'pill-rera' : 'pill-pending'}" id="progressCountBadge">${count} / 5 Checked</span>
      </div>
      <div class="progress-panel">
        <div class="progress-bar-track" aria-hidden="true">
          <div class="progress-bar-fill" id="progressBarFill" style="width:${pct}%"></div>
        </div>
        <div class="progress-rows">
          ${checks.map((c, idx) => `
            <div class="progress-row ${(c.stage || c.date) ? 'filled' : ''}" data-progress-row="${idx}">
              <span class="progress-idx">#${idx + 1}</span>
              <select class="select-input" data-progress-stage="${idx}" aria-label="Check ${idx + 1} Progress Report Type">
                <option value="">— Select Progress Report Type —</option>
                ${PROGRESS_STAGES.map(st => `<option value="${esc(st)}" ${c.stage === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
              </select>
              <input type="date" class="text-input mono" data-progress-date="${idx}" value="${esc(c.date)}" aria-label="Check ${idx + 1} Date of Seen" title="Date of Seen" />
              <button type="button" class="progress-clear-btn" data-progress-clear="${idx}" title="Clear check #${idx + 1}" aria-label="Clear check ${idx + 1}">&times;</button>
            </div>
          `).join('')}
        </div>
        ${mode === 'quick' ? `
          <div class="progress-actions">
            <span class="progress-hint">Select stage &amp; <strong>Date of Seen</strong>, then click Save Progress (syncs to Google Sheet cols X–AG · Site Stage in col AH).</span>
            <button type="button" class="btn btn-primary btn-sm" id="saveProgressBtn">Save Progress</button>
          </div>
        ` : `<div class="progress-hint">Included automatically when you click <strong>Save Changes</strong> below.</div>`}
      </div>
    </div>
  `;
}

function readProgressFromModal() {
  const checks = [];
  for (let i = 0; i < 5; i++) {
    const stageEl = $('cardModalBody').querySelector(`[data-progress-stage="${i}"]`);
    const dateEl = $('cardModalBody').querySelector(`[data-progress-date="${i}"]`);
    checks.push({
      stage: stageEl ? stageEl.value.trim() : '',
      date: dateEl ? dateEl.value.trim() : ''
    });
  }
  return checks;
}

function wireProgressInteractions(rec, isQuickMode) {
  const body = $('cardModalBody');
  const refreshBar = () => {
    const checks = readProgressFromModal();
    let count = 0;
    checks.forEach((c, idx) => {
      const has = Boolean(c.stage || c.date);
      if (has) count++;
      const row = body.querySelector(`[data-progress-row="${idx}"]`);
      if (row) row.classList.toggle('filled', has);
    });
    const fill = $('progressBarFill');
    if (fill) fill.style.width = `${Math.round((count / 5) * 100)}%`;
    const badge = $('progressCountBadge');
    if (badge) {
      badge.textContent = `${count} / 5 Checked`;
      badge.className = `pill ${count ? 'pill-rera' : 'pill-pending'}`;
    }
  };
  body.querySelectorAll('[data-progress-stage], [data-progress-date]').forEach(el => {
    el.addEventListener('change', refreshBar);
  });
  body.querySelectorAll('[data-progress-clear]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = btn.dataset.progressClear;
      const st = body.querySelector(`[data-progress-stage="${i}"]`);
      const dt = body.querySelector(`[data-progress-date="${i}"]`);
      if (st) st.value = '';
      if (dt) dt.value = '';
      refreshBar();
    });
  });
  if (isQuickMode) {
    $('saveProgressBtn')?.addEventListener('click', async () => {
      const progressChecks = readProgressFromModal();
      await saveRecordUpdate({ ...rec, progressChecks }, false);
    });
  }
}

const COLUMNS_CONFIG = {
  responses: [
    { key: 'fileNumber', label: 'File No.', badge: 'file' },
    { key: 'dateOfEntry', label: 'Entry Date', mono: true },
    { key: 'address', label: 'Site Name / Address', wide: true },
    { key: 'tpSchemeNumber', label: 'T.P. Scheme', badge: 'tp' },
    { key: 'finalPlotNumber', label: 'FP No.', mono: true },
    { key: 'caseNumber', label: 'Case No.', mono: true },
    { key: 'rajachithhiNumber', label: 'Rajachithhi No.', mono: true },
    { key: 'developerName', label: 'Developer' },
    { key: 'archEnggName', label: 'Arch./Engg.' },
    { key: 'siteStage', label: 'Site Stage', noSort: false },
    { key: '_docs', label: 'Docs & Edit', noSort: true }
  ]
};

const SEARCHABLE_KEYS = [
  'sr', 'fileNumber', 'dateOfEntry', 'inwardNumber', 'inwardDate',
  'caseNumber', 'rajachithhiNumber', 'rajachithhiIssuedDate',
  'tpSchemeNumber', 'finalPlotNumber', 'subPlotNumber', 'blockNumber',
  'address', 'developerName', 'developerLicense',
  'archEnggName', 'archEnggLicense',
  'structuralDesignerName', 'structuralDesignerLicense',
  'cowName', 'cowLicense', 'reraNumber', 'reraFolder', 'siteStage', 'remarks'
];

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toastStack').appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function extractYear(dateStr) {
  if (!dateStr) return '';
  const m = String(dateStr).match(/\b(20\d{2})\b/);
  return m ? m[1] : '';
}

function highlightText(text, query) {
  const safe = esc(text);
  if (!query || !query.trim()) return safe;
  const q = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try {
    return safe.replace(new RegExp(`(${q})`, 'gi'), '<mark class="highlight-mark">$1</mark>');
  } catch {
    return safe;
  }
}

function findMatchedField(rec, query, fieldScope = 'all') {
  if (!query || !query.trim()) return '';
  const q = query.trim().toLowerCase();
  if (fieldScope !== 'all') {
    return String(rec[fieldScope] || '').toLowerCase().includes(q) ? fieldScope : '';
  }
  for (const key of SEARCHABLE_KEYS) {
    if (String(rec[key] || '').toLowerCase().includes(q)) return key;
  }
  return '';
}

function getReraFolderObj(folderName) {
  if (!folderName) return null;
  return state.reraFolders.find(f => f.folder === folderName) || null;
}

function buildReraFileUrl(folder, relPath) {
  return `/api/rera-file?folder=${encodeURIComponent(folder)}&file=${encodeURIComponent(relPath)}`;
}

/* ==================== STATIC (GITHUB PAGES) HELPERS ==================== */
function getStoredSettings() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || '{}'); } catch { return {}; }
}
function setStoredSettings(obj) {
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(obj));
}
function parseCsvLineClient(line) {
  const out = []; let cur = ''; let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ',') { out.push(cur); cur = ''; }
      else cur += ch;
    }
  }
  out.push(cur);
  return out;
}
function parseCsvClient(text) {
  const rows = []; let cur = ''; let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') { inQ = !inQ; cur += ch; }
    else if ((ch === '\n' || ch === '\r') && !inQ) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      if (cur.trim()) rows.push(parseCsvLineClient(cur));
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) rows.push(parseCsvLineClient(cur));
  return rows;
}
function mapResponseClient(vals, sheetRow, existingByKey) {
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
    reraNumber: '', reraLink: '', reraFolder: '',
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
      rec.progressChecks = normalizeProgressChecks(prev.progressChecks);
    }
  }
  return rec;
}
async function pushStaticAppsScript(action, record) {
  const url = (state.meta.appsScriptUrl || '').trim();
  if (!url) return { synced: false, reason: 'no_url' };
  try {
    const token = getStoredSettings().appsScriptToken || '';
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, dataset: 'responses', record, token }),
      redirect: 'follow'
    });
    const text = await resp.text();
    let json = {};
    try { json = JSON.parse(text); } catch { json = { ok: false, raw: text.slice(0, 200) }; }
    if (!json.ok) return { synced: false, error: json.error || 'Apps Script error' };
    return { synced: true, sheetRow: json.sheetRow };
  } catch (err) {
    return { synced: false, error: String(err.message || err) };
  }
}

/* ==================== INIT & DATA LOAD ==================== */
async function loadData() {
  // Support ?api=<apps-script-url> quick share link
  const qp = new URLSearchParams(window.location.search);
  const apiParam = qp.get('api');
  if (apiParam) {
    const saved = getStoredSettings();
    saved.appsScriptUrl = apiParam.trim();
    setStoredSettings(saved);
  }

  // Try local Node.js backend first
  try {
    const res = await fetch('/api/data', { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) throw new Error('not local api');
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Failed to load data');
    state.staticMode = false;
    state.meta = data.meta || {};
    state.datasets = { responses: data.datasets?.responses || [] };
    state.reraFolders = data.reraFolders || [];
    state.reraRootExists = Boolean(data.reraRootExists);
    updateHeaderAndBadges();
    populateYearFilter();
    render();
    return;
  } catch {
    // Fallback to online GitHub Pages static mode
    state.staticMode = true;
  }

  try {
    const res = await fetch('./data/db.json', { cache: 'no-store' });
    const seed = await res.json();
    const savedSettings = getStoredSettings();
    state.meta = {
      ...(seed.meta || {}),
      appsScriptUrl: savedSettings.appsScriptUrl || seed.meta?.appsScriptUrl || '',
      spreadsheetId: savedSettings.spreadsheetId || seed.meta?.spreadsheetId || '',
      hasToken: Boolean(savedSettings.appsScriptToken)
    };
    state.reraFolders = seed.reraFolders || [];
    state.reraRootExists = false;

    const cached = localStorage.getItem(STORAGE_KEYS.responses);
    if (cached) {
      try { state.datasets.responses = JSON.parse(cached); }
      catch { state.datasets.responses = seed.datasets?.responses || []; }
    } else {
      state.datasets.responses = seed.datasets?.responses || [];
    }

    updateHeaderAndBadges();
    populateYearFilter();
    render();

    // Auto-refresh live if Apps Script Web App URL is configured
    if (state.meta.appsScriptUrl) {
      pullFromGoogleSheet(true);
    }
  } catch (err) {
    toast('Error loading dashboard data: ' + err.message, 'error');
  }
}

function updateHeaderAndBadges() {
  $('badgeResponses').textContent = state.datasets.responses.length;
  $('badgeRera').textContent = state.reraFolders.length;

  const isLive = Boolean(state.meta.appsScriptUrl);
  const dot = $('syncDot');
  const txt = $('syncStatusText');
  if (isLive) {
    dot.classList.add('connected');
    txt.textContent = state.staticMode ? 'Online · Live Google Sheet Sync' : 'Live 2-Way Google Sheet Sync Active';
  } else {
    dot.classList.remove('connected');
    const ts = state.meta.lastSyncedAt ? new Date(state.meta.lastSyncedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    txt.textContent = state.staticMode ? `Online Mode · Connect Apps Script to Sync` : `Local Editable Mode · Snapshot ${ts}`;
  }
  if (state.meta.spreadsheetUrl) {
    $('openGoogleSheetLink').href = state.meta.spreadsheetUrl;
  }
}

function populateYearFilter() {
  const ds = state.datasets[state.activeTab] || [];
  const years = new Set();
  for (const r of ds) {
    const y = extractYear(r.rajachithhiIssuedDate) || extractYear(r.dateOfEntry);
    if (y) years.add(y);
  }
  const sorted = [...years].sort((a, b) => b.localeCompare(a));
  const sel = $('filterYear');
  const cur = state.filterYear;
  sel.innerHTML = `<option value="">All Years</option>` + sorted.map(y => `<option value="${y}">${y}</option>`).join('');
  sel.value = sorted.includes(cur) ? cur : '';
  state.filterYear = sel.value;
}

/* ==================== FILTERING & SORTING ==================== */
function getFilteredRecords() {
  const list = state.datasets[state.activeTab] || [];
  const q = state.search.trim().toLowerCase();

  let out = list.filter(rec => {
    if (state.filterTp && rec.tpSchemeNumber !== state.filterTp) return false;
    if (state.filterYear) {
      const y1 = extractYear(rec.rajachithhiIssuedDate);
      const y2 = extractYear(rec.dateOfEntry);
      if (y1 !== state.filterYear && y2 !== state.filterYear) return false;
    }
    if (state.filterDocs === 'has_rera_folder' && !rec.reraFolder) return false;
    if (state.filterDocs === 'has_rera_no' && !rec.reraNumber) return false;
    if (state.filterDocs === 'missing_rera_no' && rec.reraNumber) return false;
    if (state.filterDocs === 'has_pdf' && !rec.pdfUrl) return false;
    if (state.filterDocs === 'has_remarks' && !rec.remarks) return false;

    if (q) {
      if (state.filterField !== 'all') {
        const val = String(rec[state.filterField] || '').toLowerCase();
        if (!val.includes(q)) return false;
      } else {
        const hit = SEARCHABLE_KEYS.some(k => String(rec[k] || '').toLowerCase().includes(q));
        if (!hit) return false;
      }
    }
    return true;
  });

  // Sort
  const col = state.sortCol;
  const dir = state.sortAsc ? 1 : -1;
  out.sort((a, b) => {
    const va = String(a[col] || '').trim();
    const vb = String(b[col] || '').trim();
    if (col === 'sr') {
      return ((Number(va) || 0) - (Number(vb) || 0)) * dir;
    }
    if (col === 'fileNumber') {
      const na = parseInt(va.replace(/\D/g, ''), 10) || 0;
      const nb = parseInt(vb.replace(/\D/g, ''), 10) || 0;
      return (na - nb) * dir;
    }
    return va.localeCompare(vb, undefined, { numeric: true, sensitivity: 'base' }) * dir;
  });

  return out;
}

/* ==================== RENDERING ==================== */
function render() {
  const isRera = state.activeTab === 'rera';
  $('recordsView').classList.toggle('hidden', isRera);
  $('reraView').classList.toggle('hidden', !isRera);

  renderKpis();

  if (isRera) {
    renderReraFolders();
    return;
  }

  state.filtered = getFilteredRecords();
  $('resultCount').textContent = `${state.filtered.length} record${state.filtered.length === 1 ? '' : 's'}`;

  const hasFilters = Boolean(state.search || state.filterTp || state.filterDocs || state.filterYear || state.filterField !== 'all');
  $('resetFiltersBtn').classList.toggle('hidden', !hasFilters);
  renderFilterChips();

  $('tableContainer').classList.toggle('hidden', state.viewMode !== 'table');
  $('cardGridContainer').classList.toggle('hidden', state.viewMode !== 'grid');

  if (state.viewMode === 'table') {
    renderTable();
  } else {
    renderGrid();
  }
}

function renderKpis() {
  if (state.activeTab === 'rera') {
    const totalFiles = state.reraFolders.reduce((s, f) => s + f.fileCount, 0);
    const linkedResp = state.datasets.responses.filter(o => o.reraFolder).length;
    $('kpiStrip').innerHTML = `
      <div class="kpi-card">
        <span class="kpi-label">RERA Folders</span>
        <span class="kpi-value">${state.reraFolders.length}</span>
        <span class="kpi-sub">Site-wise directories</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Total PDF Files</span>
        <span class="kpi-value">${totalFiles}</span>
        <span class="kpi-sub">${state.staticMode ? 'Available on office PC' : 'Preview directly in app'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Linked to CC Entries</span>
        <span class="kpi-value">${linkedResp}</span>
        <span class="kpi-sub">Auto-matched entries</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Folder Status</span>
        <span class="kpi-value" style="font-size:18px;color:${state.reraRootExists ? 'var(--emerald)' : 'var(--amber)'}">${state.reraRootExists ? 'Connected' : (state.staticMode ? 'Local PC Only' : 'Offline')}</span>
        <span class="kpi-sub">${state.reraRootExists ? 'Shortcut path live' : (state.staticMode ? 'Indexed list visible online' : 'Check path in Settings')}</span>
      </div>
    `;
    return;
  }

  const list = state.datasets[state.activeTab] || [];
  const tp29 = list.filter(r => r.tpSchemeNumber.includes('29')).length;
  const tp19 = list.filter(r => r.tpSchemeNumber.includes('19')).length;
  const withReraNo = list.filter(r => r.reraNumber).length;
  const withReraFolder = list.filter(r => r.reraFolder).length;
  const withPdf = list.filter(r => r.pdfUrl).length;

  const cards = [
    { key: '', label: 'Total Records', value: list.length, sub: 'Google Form CC entries' },
    { key: 'tp29', label: 'TP 29 (Naranpura)', value: tp29, sub: `${Math.round((tp29 / (list.length || 1)) * 100)}% of records` },
    { key: 'tp19', label: 'TP 19 (Memnagar)', value: tp19, sub: `${Math.round((tp19 / (list.length || 1)) * 100)}% of records` },
    { key: 'rera_no', label: 'RERA Registered', value: withReraNo, sub: `${list.length - withReraNo} without RERA no.` },
    { key: 'rera_folder', label: 'Local RERA PDFs', value: withReraFolder, sub: 'Click to filter matched' },
    { key: 'pdf', label: 'Rajachitthi PDFs', value: withPdf, sub: 'Google Drive links' }
  ];

  $('kpiStrip').innerHTML = cards.map(c => `
    <button type="button" class="kpi-card ${state.quickKpi === c.key && c.key ? 'active' : ''}" data-kpi="${c.key}">
      <span class="kpi-label">${esc(c.label)}</span>
      <span class="kpi-value">${c.value}</span>
      <span class="kpi-sub">${esc(c.sub)}</span>
    </button>
  `).join('');

  $('kpiStrip').querySelectorAll('.kpi-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.kpi;
      state.quickKpi = state.quickKpi === k ? '' : k;
      state.filterTp = '';
      state.filterDocs = '';
      if (state.quickKpi === 'tp29') state.filterTp = '29 (NARANPURA)';
      if (state.quickKpi === 'tp19') state.filterTp = '19 (MEMNAGAR)';
      if (state.quickKpi === 'rera_no') state.filterDocs = 'has_rera_no';
      if (state.quickKpi === 'rera_folder') state.filterDocs = 'has_rera_folder';
      if (state.quickKpi === 'pdf') state.filterDocs = 'has_pdf';
      $('filterTp').value = state.filterTp;
      $('filterDocs').value = state.filterDocs;
      state.page = 1;
      render();
    });
  });
}

function renderFilterChips() {
  const chips = [];
  if (state.search) chips.push({ label: `Search: "${state.search}"`, clear: () => { state.search = ''; $('globalSearch').value = ''; $('clearSearchBtn').classList.add('hidden'); } });
  if (state.filterField !== 'all') chips.push({ label: `Column: ${state.filterField}`, clear: () => { state.filterField = 'all'; $('filterField').value = 'all'; } });
  if (state.filterTp) chips.push({ label: `TP: ${state.filterTp}`, clear: () => { state.filterTp = ''; $('filterTp').value = ''; state.quickKpi = ''; } });
  if (state.filterDocs) chips.push({ label: `Docs: ${state.filterDocs.replace(/_/g, ' ')}`, clear: () => { state.filterDocs = ''; $('filterDocs').value = ''; state.quickKpi = ''; } });
  if (state.filterYear) chips.push({ label: `Year: ${state.filterYear}`, clear: () => { state.filterYear = ''; $('filterYear').value = ''; } });

  const row = $('activeFilterChips');
  if (!chips.length) { row.classList.add('hidden'); return; }
  row.classList.remove('hidden');
  row.innerHTML = chips.map((c, i) => `<span class="filter-chip">${esc(c.label)} <button data-chip="${i}" aria-label="Remove">&times;</button></span>`).join('');
  row.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => { chips[Number(btn.dataset.chip)].clear(); state.page = 1; render(); });
  });
}

function renderTable() {
  const cols = COLUMNS_CONFIG[state.activeTab];
  $('tableHeadRow').innerHTML = cols.map(c => {
    if (c.noSort) return `<th>${esc(c.label)}</th>`;
    const sorted = state.sortCol === c.key;
    const arrow = sorted ? (state.sortAsc ? ' ↑' : ' ↓') : '';
    return `<th class="${sorted ? 'sorted' : ''}" data-sort="${c.key}">${esc(c.label)}${arrow}</th>`;
  }).join('');

  $('tableHeadRow').querySelectorAll('th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const k = th.dataset.sort;
      if (state.sortCol === k) state.sortAsc = !state.sortAsc;
      else { state.sortCol = k; state.sortAsc = true; }
      render();
    });
  });

  const empty = state.filtered.length === 0;
  $('emptyState').classList.toggle('hidden', !empty);
  $('paginationBar').classList.toggle('hidden', empty);
  if (empty) { $('tableBody').innerHTML = ''; return; }

  const totalPages = Math.max(1, Math.ceil(state.filtered.length / state.pageSize));
  if (state.page > totalPages) state.page = totalPages;
  const start = (state.page - 1) * state.pageSize;
  const pageItems = state.filtered.slice(start, start + state.pageSize);

  $('tableBody').innerHTML = pageItems.map((rec, relIdx) => {
    const absIdx = start + relIdx;
    const cells = cols.map(c => {
      const val = String(rec[c.key] || '').trim();
      if (c.key === 'siteStage') {
        return `<td onclick="event.stopPropagation()">${renderSiteStageSelect(val, `data-stage-idx="${absIdx}"`)}</td>`;
      }
      if (c.key === '_docs') {
        const folderObj = getReraFolderObj(rec.reraFolder);
        return `<td><div class="row-actions">
          ${rec.pdfUrl ? `<a class="pill pill-doc" href="${esc(rec.pdfUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="Open Rajachitthi PDF">PDF</a>` : ''}
          ${folderObj ? `<span class="pill pill-rera" title="${esc(folderObj.folder)}">${folderObj.fileCount} RERA</span>` : ''}
          <button type="button" class="btn-edit-row" data-edit-idx="${absIdx}" title="Edit this entry & sync to Google Sheet">Edit</button>
        </div></td>`;
      }
      if (c.badge === 'file') {
        return `<td><span class="pill pill-file cell-click" data-field="${c.key}">${highlightText(val || '—', state.search)}</span></td>`;
      }
      if (c.badge === 'tp') {
        const cls = val.includes('29') ? 'pill-tp29' : val.includes('19') ? 'pill-tp19' : '';
        const shortLabel = val.includes('29') ? 'TP 29' : val.includes('19') ? 'TP 19' : (val || '—');
        return `<td><span class="pill ${cls} cell-click" title="${esc(val)}" data-field="${c.key}">${esc(shortLabel)}</span></td>`;
      }
      if (c.badge === 'rera') {
        return `<td>${val
          ? `<span class="pill pill-rera cell-click" title="${esc(val)}" data-field="${c.key}">Registered</span>`
          : `<span class="pill pill-pending cell-click" data-field="${c.key}">Pending</span>`}</td>`;
      }
      if (c.wide) {
        const ps = getProgressSummary(rec);
        const pBadge = ps.count
          ? `<div class="cell-sub"><span class="pill pill-progress">Progress ${ps.count}/5${ps.last?.stage ? ' · ' + esc(ps.last.stage) : ''}${ps.last?.date ? ' · ' + esc(ps.last.date) : ''}</span></div>`
          : '';
        return `<td>
          <div class="cell-addr cell-click" data-field="${c.key}">${highlightText(val || 'Untitled Site', state.search)}</div>
          ${pBadge}
          ${rec.remarks ? `<div class="cell-sub">Note: ${highlightText(rec.remarks, state.search)}</div>` : ''}
        </td>`;
      }
      const cls = c.mono ? 'mono' : '';
      return `<td><span class="cell-click ${cls}" data-field="${c.key}" style="font-size:${c.mono ? '11.8px' : '12.6px'}">${highlightText(val || '—', state.search)}</span></td>`;
    }).join('');
    return `<tr data-idx="${absIdx}">${cells}</tr>`;
  }).join('');

  $('tableBody').querySelectorAll('select[data-stage-idx]').forEach(sel => {
    sel.addEventListener('click', (e) => e.stopPropagation());
    sel.addEventListener('change', async (e) => {
      e.stopPropagation();
      const idx = Number(sel.dataset.stageIdx);
      const rec = state.filtered[idx];
      const val = sel.value;
      sel.className = `stage-select ${stageSelectClass(val)}`;
      await saveRecordInline({ ...rec, siteStage: val });
    });
  });

  $('tableBody').querySelectorAll('button[data-edit-idx]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.editIdx);
      openCardModal(state.activeTab, state.filtered[idx], idx, '', false, true);
    });
  });

  $('tableBody').querySelectorAll('tr').forEach(tr => {
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button[data-edit-idx]') || e.target.closest('select[data-stage-idx]')) return;
      const idx = Number(tr.dataset.idx);
      const cellEl = e.target.closest('.cell-click');
      const clickedField = cellEl ? cellEl.dataset.field : findMatchedField(state.filtered[idx], state.search, state.filterField);
      openCardModal(state.activeTab, state.filtered[idx], idx, clickedField, false, false);
    });
  });

  // Pagination bar
  const end = Math.min(state.filtered.length, start + pageItems.length);
  $('paginationBar').innerHTML = `
    <span>Showing <strong>${start + 1}–${end}</strong> of <strong>${state.filtered.length}</strong></span>
    <div class="page-btns">
      <button class="btn btn-outline btn-sm" id="pgPrev" ${state.page <= 1 ? 'disabled' : ''}>Prev</button>
      <span style="padding:0 6px;font-weight:600">Page ${state.page} / ${totalPages}</span>
      <button class="btn btn-outline btn-sm" id="pgNext" ${state.page >= totalPages ? 'disabled' : ''}>Next</button>
    </div>
  `;
  $('pgPrev').onclick = () => { state.page--; renderTable(); };
  $('pgNext').onclick = () => { state.page++; renderTable(); };
}

function renderGrid() {
  const container = $('cardGridContainer');
  if (!state.filtered.length) {
    container.innerHTML = `<div class="table-card empty-state" style="grid-column:1/-1"><div class="empty-icon">⌕</div><h3>No matching sites</h3><p>Try clearing search filters.</p></div>`;
    return;
  }
  const slice = state.filtered.slice(0, 120);
  container.innerHTML = slice.map((rec, idx) => {
    const folderObj = getReraFolderObj(rec.reraFolder);
    const tpCls = rec.tpSchemeNumber.includes('29') ? 'pill-tp29' : 'pill-tp19';
    const tpShort = rec.tpSchemeNumber.includes('29') ? 'TP 29' : rec.tpSchemeNumber.includes('19') ? 'TP 19' : rec.tpSchemeNumber;
    return `
      <article class="site-card" data-idx="${idx}">
        <div class="site-card-top">
          <span class="pill pill-file">${highlightText(rec.fileNumber || 'N/A', state.search)}</span>
          <span class="pill ${tpCls}">${esc(tpShort || '—')}</span>
        </div>
        <h3 class="site-card-title">${highlightText(rec.address || 'Untitled Site', state.search)}</h3>
        <div class="site-card-meta">
          <div class="meta-item"><span>Final Plot</span><strong class="mono">${highlightText(rec.finalPlotNumber || '—', state.search)}</strong></div>
          <div class="meta-item"><span>Issued Date</span><strong class="mono">${esc(rec.rajachithhiIssuedDate || '—')}</strong></div>
          <div class="meta-item"><span>Developer</span><strong>${highlightText(rec.developerName || '—', state.search)}</strong></div>
          <div class="meta-item"><span>Block / Sub Plot</span><strong class="mono">${esc(rec.blockNumber || rec.subPlotNumber || '—')}</strong></div>
        </div>
        <div class="site-card-foot">
          ${(() => {
            const ps = getProgressSummary(rec);
            if (ps.count) return `<span class="pill pill-rera">Progress ${ps.count}/5</span>`;
            return rec.reraNumber ? `<span class="pill pill-rera">RERA Reg.</span>` : `<span class="pill pill-pending">CC Entry</span>`;
          })()}
          <div class="row-actions">
            ${rec.pdfUrl ? `<a class="pill pill-doc" href="${esc(rec.pdfUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">PDF</a>` : ''}
            ${folderObj ? `<span class="pill pill-rera">${folderObj.fileCount} Docs</span>` : ''}
            <button type="button" class="btn-edit-row" data-grid-edit-idx="${idx}">Edit</button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  container.querySelectorAll('button[data-grid-edit-idx]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.gridEditIdx);
      openCardModal(state.activeTab, state.filtered[idx], idx, '', false, true);
    });
  });

  container.querySelectorAll('.site-card').forEach(card => {
    card.addEventListener('click', () => {
      const idx = Number(card.dataset.idx);
      openCardModal(state.activeTab, state.filtered[idx], idx, findMatchedField(state.filtered[idx], state.search, state.filterField));
    });
  });
}

function renderReraFolders() {
  const q = state.search.trim().toLowerCase();
  const list = state.reraFolders.filter(f => {
    if (!q) return true;
    return f.folder.toLowerCase().includes(q) || f.files.some(file => file.name.toLowerCase().includes(q));
  });
  $('reraCountLabel').textContent = `${list.length} of ${state.reraFolders.length} site folders`;

  if (!list.length) {
    $('reraFoldersGrid').innerHTML = `<div class="table-card empty-state" style="grid-column:1/-1"><h3>No RERA folders match</h3><p>${state.reraRootExists ? 'Try a different search term.' : 'Check RERA folder path in Settings.'}</p></div>`;
    return;
  }

  $('reraFoldersGrid').innerHTML = list.map(f => {
    const linked = state.datasets.responses.find(o => o.reraFolder === f.folder);
    return `
      <div class="rera-folder-card">
        <div class="rera-folder-head">
          <div>
            <div class="rera-folder-name">${highlightText(f.folder, state.search)}</div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:3px">
              ${linked ? `Linked to <strong>${esc(linked.fileNumber)}</strong>` : 'Unlinked folder'}
            </div>
          </div>
          <span class="pill pill-rera">${f.fileCount} PDF${f.fileCount === 1 ? '' : 's'}</span>
        </div>
        <div class="rera-file-list">
          ${f.files.map(file => `
            <div class="rera-file-item">
              <span class="rera-file-name" title="${esc(file.name)}">${highlightText(file.name, state.search)}</span>
              <span class="rera-file-meta">${formatBytes(file.size)}</span>
              <button class="btn btn-outline btn-sm" style="height:26px;padding:0 8px;font-size:11px"
                data-preview-folder="${esc(f.folder)}" data-preview-file="${esc(file.relPath)}" data-preview-name="${esc(file.name)}">View</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');

  $('reraFoldersGrid').querySelectorAll('button[data-preview-folder]').forEach(btn => {
    btn.addEventListener('click', () => {
      openPdfPreview(btn.dataset.previewFolder, btn.dataset.previewFile, btn.dataset.previewName);
    });
  });
}

/* ==================== CARD POPUP MODAL ==================== */
function openCardModal(dataset, record, index = -1, matchedField = '', isNew = false, startEditing = false) {
  state.activeCard = {
    dataset,
    record: { ...record },
    index,
    isNew,
    isEditing: isNew || startEditing,
    matchedField: matchedField || ''
  };
  renderCardModal();
  $('cardModalBackdrop').classList.remove('hidden');
  const bodyEl = $('cardModalBody');
  if (bodyEl) bodyEl.scrollTop = 0;
}

function closeCardModal() {
  $('cardModalBackdrop').classList.add('hidden');
  state.activeCard = null;
}

function detailCell(label, value, fieldKey, span2 = false, isMono = false) {
  const matched = state.activeCard.matchedField === fieldKey && fieldKey;
  const valStr = String(value || '').trim();
  return `
    <div class="detail-cell ${span2 ? 'span-2' : ''} ${matched ? 'matched' : ''}">
      <span class="detail-label">
        <span>${esc(label)}${matched ? ' · Matched' : ''}</span>
        ${valStr ? `<button class="copy-mini" data-copy="${esc(valStr)}" title="Copy value">Copy</button>` : ''}
      </span>
      <span class="detail-value ${valStr ? '' : 'empty'} ${isMono && valStr ? 'mono' : ''}" style="${isMono && valStr ? 'font-size:12.4px' : ''}">
        ${valStr ? highlightText(valStr, state.search) : 'Not recorded'}
      </span>
    </div>
  `;
}

function editInput(label, fieldKey, value, opts = {}) {
  const cls = opts.full ? 'span-full' : '';
  const mono = opts.mono ? 'mono' : '';
  if (opts.textarea) {
    return `<label class="field-label ${cls}"><span>${esc(label)}</span><textarea class="text-area ${mono}" data-edit-field="${fieldKey}">${esc(value || '')}</textarea></label>`;
  }
  return `<label class="field-label ${cls}"><span>${esc(label)}</span><input type="text" class="text-input ${mono}" data-edit-field="${fieldKey}" value="${esc(value || '')}" /></label>`;
}

function renderCardModal() {
  const ac = state.activeCard;
  if (!ac) return;
  const rec = ac.record;
  const folderObj = getReraFolderObj(rec.reraFolder);

  // Header
  const badges = [];
  if (rec.fileNumber) badges.push(`<span class="pill pill-file">${esc(rec.fileNumber)}</span>`);
  if (rec.tpSchemeNumber) {
    const cls = rec.tpSchemeNumber.includes('29') ? 'pill-tp29' : 'pill-tp19';
    badges.push(`<span class="pill ${cls}">${esc(rec.tpSchemeNumber)}</span>`);
  }
  if (rec.finalPlotNumber) badges.push(`<span class="pill pill-file">FP ${esc(rec.finalPlotNumber)}</span>`);
  if (rec.reraNumber) badges.push(`<span class="pill pill-rera">RERA Registered</span>`);
  else if (!ac.isNew) badges.push(`<span class="pill pill-pending">RERA No. Pending</span>`);
  if (rec.sheetRow) badges.push(`<span class="pill" style="background:var(--surface-hover);color:var(--text-muted)">Sheet Row ${rec.sheetRow}</span>`);

  $('cardModalBadges').innerHTML = badges.join('');
  $('cardModalTitle').textContent = ac.isNew ? 'Add New Site / CC Entry' : (rec.address || 'Untitled Site Record');
  $('cardModalSubtitle').textContent = ac.isNew
    ? 'Saving into: Form Responses 1 (CC Register)'
    : `${rec.developerName ? rec.developerName + ' · ' : ''}Case: ${rec.caseNumber || 'N/A'}`;

  // Navigation visibility
  const showNav = !ac.isNew && !ac.isEditing && ac.index >= 0 && state.filtered.length > 1;
  $('cardNavPair').classList.toggle('hidden', !showNav);
  if (showNav) {
    $('cardNavPos').textContent = `${ac.index + 1} / ${state.filtered.length}`;
    $('prevCardBtn').disabled = ac.index <= 0;
    $('nextCardBtn').disabled = ac.index >= state.filtered.length - 1;
  }

  $('editCardToggleBtn').classList.toggle('hidden', ac.isEditing);
  $('copyCardBtn').classList.toggle('hidden', ac.isEditing);
  $('printCardBtn').classList.toggle('hidden', ac.isEditing);
  $('cardEditFooter').classList.toggle('hidden', !ac.isEditing);
  $('deleteCardBtn').classList.toggle('hidden', ac.isNew);
  $('saveCardBtn').textContent = ac.isNew ? 'Add Record' : 'Save Changes';

  if (ac.isEditing) {
    $('cardModalBody').innerHTML = `
      <div class="detail-section">
        <div class="detail-section-head"><span>Site &amp; Location</span></div>
        <div class="edit-grid">
          ${editInput('Site Name / Full Address', 'address', rec.address, { full: true, textarea: true })}
          ${editInput('File Number', 'fileNumber', rec.fileNumber, { mono: true })}
          ${editInput('T.P. Scheme Number', 'tpSchemeNumber', rec.tpSchemeNumber)}
          ${editInput('Final Plot Number', 'finalPlotNumber', rec.finalPlotNumber, { mono: true })}
          ${editInput('Sub Plot / Tena Number', 'subPlotNumber', rec.subPlotNumber, { mono: true })}
          ${editInput('Block Number', 'blockNumber', rec.blockNumber, { mono: true })}
          <label class="field-label">
            <span>Site Stage</span>
            <select class="select-input" data-edit-field="siteStage">
              <option value="">— Select Stage —</option>
              ${SITE_STAGES.map(s => `<option value="${esc(s)}" ${rec.siteStage === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
          </label>
          ${editInput('Status', 'status', rec.status || 'Ongoing')}
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-head"><span>Approvals &amp; Identifiers</span></div>
        <div class="edit-grid">
          ${editInput('Case Number', 'caseNumber', rec.caseNumber, { mono: true })}
          ${editInput('Rajachithhi Number', 'rajachithhiNumber', rec.rajachithhiNumber, { mono: true })}
          ${editInput('Rajachithhi Issued Date', 'rajachithhiIssuedDate', rec.rajachithhiIssuedDate, { mono: true })}
          ${editInput('Inward Number', 'inwardNumber', rec.inwardNumber, { mono: true })}
          ${editInput('Inward Date', 'inwardDate', rec.inwardDate, { mono: true })}
          ${editInput('Date of Entry', 'dateOfEntry', rec.dateOfEntry, { mono: true })}
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-head"><span>Team &amp; Licenses</span></div>
        <div class="edit-grid">
          ${editInput('Developer Name', 'developerName', rec.developerName)}
          ${editInput('Developer License No.', 'developerLicense', rec.developerLicense, { mono: true })}
          ${editInput('Arch./Engg. Name', 'archEnggName', rec.archEnggName)}
          ${editInput('Arch./Engg. License No.', 'archEnggLicense', rec.archEnggLicense, { mono: true })}
          ${editInput('Structural Designer Name', 'structuralDesignerName', rec.structuralDesignerName)}
          ${editInput('Structural Designer License No.', 'structuralDesignerLicense', rec.structuralDesignerLicense, { mono: true })}
          ${editInput('C.O.W. Name', 'cowName', rec.cowName)}
          ${editInput('C.O.W. License No.', 'cowLicense', rec.cowLicense, { mono: true })}
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-head"><span>RERA, Links &amp; Remarks</span></div>
        <div class="edit-grid">
          ${editInput('RERA Registration Number', 'reraNumber', rec.reraNumber, { mono: true, full: true })}
          ${editInput('RERA Portal Link', 'reraLink', rec.reraLink, { mono: true, full: true })}
          ${editInput('Rajachitthi PDF URL (Google Drive)', 'pdfUrl', rec.pdfUrl, { mono: true, full: true })}
          <label class="field-label span-full">
            <span>Linked Local RERA Folder</span>
            <select class="select-input" data-edit-field="reraFolder">
              <option value="">— Not linked —</option>
              ${state.reraFolders.map(f => `<option value="${esc(f.folder)}" ${rec.reraFolder === f.folder ? 'selected' : ''}>${esc(f.folder)} (${f.fileCount} files)</option>`).join('')}
            </select>
          </label>
          ${editInput('Remarks', 'remarks', rec.remarks, { full: true, textarea: true })}
        </div>
      </div>

      ${renderProgressSectionHtml(rec, 'edit')}
    `;
    wireProgressInteractions(rec, false);
    return;
  }

  // Read-only Card View
  $('cardModalBody').innerHTML = `
    ${renderProgressSectionHtml(rec, 'quick')}

    <div class="detail-section">
      <div class="detail-section-head"><span>Approvals &amp; Identifiers</span></div>
      <div class="detail-grid">
        ${detailCell('File Number', rec.fileNumber, 'fileNumber', false, true)}
        ${detailCell('Inward Number', rec.inwardNumber, 'inwardNumber', false, true)}
        ${detailCell('Inward Date', rec.inwardDate, 'inwardDate', false, true)}
        ${detailCell('Date of Entry', rec.dateOfEntry, 'dateOfEntry', false, true)}
        ${detailCell('Case Number', rec.caseNumber, 'caseNumber', true, true)}
        ${detailCell('Rajachithhi Number', rec.rajachithhiNumber, 'rajachithhiNumber', true, true)}
        ${detailCell('Rajachithhi Issued Date', rec.rajachithhiIssuedDate, 'rajachithhiIssuedDate', false, true)}
        ${detailCell('T.P. Scheme', rec.tpSchemeNumber, 'tpSchemeNumber')}
        ${detailCell('Final Plot Number', rec.finalPlotNumber, 'finalPlotNumber', false, true)}
        ${detailCell('Sub Plot / Tena No.', rec.subPlotNumber, 'subPlotNumber', false, true)}
        ${detailCell('Block Number', rec.blockNumber, 'blockNumber', false, true)}
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-head"><span>Project Team &amp; Licenses</span></div>
      <div class="detail-grid">
        ${detailCell('Developer Name', rec.developerName, 'developerName')}
        ${detailCell('Developer License No.', rec.developerLicense, 'developerLicense', false, true)}
        ${detailCell('Arch. / Engg. Name', rec.archEnggName, 'archEnggName')}
        ${detailCell('Arch. / Engg. License', rec.archEnggLicense, 'archEnggLicense', false, true)}
        ${detailCell('Structural Designer', rec.structuralDesignerName, 'structuralDesignerName')}
        ${detailCell('Structural License', rec.structuralDesignerLicense, 'structuralDesignerLicense', false, true)}
        ${detailCell('C.O.W. Name', rec.cowName, 'cowName')}
        ${detailCell('C.O.W. License', rec.cowLicense, 'cowLicense', false, true)}
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-head">
        <span>RERA &amp; Documents</span>
        ${folderObj ? `<span class="pill pill-rera">${folderObj.fileCount} Local PDF${folderObj.fileCount === 1 ? '' : 's'}</span>` : ''}
      </div>
      <div class="doc-panel">
        <div class="detail-grid" style="border:1px solid var(--border);border-radius:8px;overflow:hidden">
          ${detailCell('RERA Registration Number', rec.reraNumber, 'reraNumber', true, true)}
          ${detailCell('Remarks', rec.remarks, 'remarks', true)}
        </div>
        <div class="doc-links-row" style="align-items:center">
          ${rec.pdfUrl ? `<a class="btn btn-primary btn-sm" href="${esc(rec.pdfUrl)}" target="_blank" rel="noopener">Open Rajachitthi PDF (Drive)</a>` : `<span class="btn btn-outline btn-sm" style="opacity:0.55;cursor:default">No Rajachitthi Link</span>`}
          ${rec.reraLink ? `<a class="btn btn-outline btn-sm" href="${esc(rec.reraLink)}" target="_blank" rel="noopener">Open GujRERA Portal</a>` : ''}
          ${renderSiteStageSelect(rec.siteStage || '', 'id="quickSiteStageSelect"')}
        </div>
        ${folderObj ? `
          <div class="rera-file-list">
            ${folderObj.files.map(file => `
              <div class="rera-file-item">
                <span class="rera-file-name" title="${esc(file.name)}">${esc(file.name)}</span>
                <span class="rera-file-meta">${formatBytes(file.size)} · ${esc(file.lastModified)}</span>
                <button class="btn btn-outline btn-sm" style="height:27px;padding:0 10px;font-size:11.5px"
                  data-preview-folder="${esc(folderObj.folder)}" data-preview-file="${esc(file.relPath)}" data-preview-name="${esc(file.name)}">Preview PDF</button>
              </div>
            `).join('')}
          </div>
        ` : `<div style="font-size:12.2px;color:var(--text-muted)">No local RERA folder linked yet. Pick one below to attach site PDFs directly to this card:</div>`}
        <div class="rera-linker">
          <strong>Link RERA Folder:</strong>
          <select id="quickLinkReraSelect" class="select-input">
            <option value="">— Select site folder (${state.reraFolders.length} available) —</option>
            ${state.reraFolders.map(f => `<option value="${esc(f.folder)}" ${rec.reraFolder === f.folder ? 'selected' : ''}>${esc(f.folder)} (${f.fileCount} PDFs)</option>`).join('')}
          </select>
          <button class="btn btn-outline btn-sm" id="quickLinkReraBtn">Save Link</button>
        </div>
      </div>
    </div>
  `;

  // Wire copy mini buttons
  $('cardModalBody').querySelectorAll('.copy-mini').forEach(btn => {
    btn.addEventListener('click', () => {
      navigator.clipboard.writeText(btn.dataset.copy || '').then(() => toast('Copied to clipboard', 'success'));
    });
  });

  // Wire PDF preview buttons
  $('cardModalBody').querySelectorAll('button[data-preview-folder]').forEach(btn => {
    btn.addEventListener('click', () => {
      openPdfPreview(btn.dataset.previewFolder, btn.dataset.previewFile, btn.dataset.previewName);
    });
  });

  // Wire quick RERA folder linker
  $('quickLinkReraBtn')?.addEventListener('click', async () => {
    const newFolder = $('quickLinkReraSelect').value;
    await saveRecordUpdate({ ...rec, reraFolder: newFolder }, false);
  });

  // Wire quick Site Stage dropdown inside card view
  $('quickSiteStageSelect')?.addEventListener('change', async (e) => {
    const val = e.target.value;
    e.target.className = `stage-select ${stageSelectClass(val)}`;
    await saveRecordUpdate({ ...rec, siteStage: val }, false);
  });

  // Wire 5-stage progressive check interactions
  wireProgressInteractions(rec, true);
}

async function saveRecordInline(updatedRec) {
  try {
    if (state.staticMode) {
      const list = state.datasets.responses;
      const saved = { ...updatedRec, updatedAt: new Date().toISOString() };
      const idx = list.findIndex(r => r.id === saved.id);
      if (idx !== -1) list[idx] = saved;
      localStorage.setItem(STORAGE_KEYS.responses, JSON.stringify(list));
      const sync = await pushStaticAppsScript('update', saved);
      if (sync?.synced) toast(`Site Stage saved & synced to Google Sheet (col AH)!`, 'success');
      else if (sync?.error) toast(`Saved on device. Google Sheet sync error: ${sync.error}`, 'error');
      else toast('Site Stage saved! Connect updated Apps Script URL in Settings to sync to Sheet.', 'info');
      return;
    }
    const res = await fetch('/api/record', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataset: 'responses', record: updatedRec })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Save failed');
    const idx = state.datasets.responses.findIndex(r => r.id === data.record.id);
    if (idx !== -1) state.datasets.responses[idx] = data.record;
    if (data.sync && data.sync.synced) toast('Site Stage saved & synced live to Google Sheet (col AH)!', 'success');
    else if (data.sync && data.sync.error) toast(`Saved locally. Sheet sync error: ${data.sync.error}`, 'error');
    else toast('Site Stage saved locally!', 'success');
  } catch (err) {
    toast('Failed to save Site Stage: ' + err.message, 'error');
  }
}

async function saveRecordUpdate(updatedRec, closeAfterEdit = true) {
  try {
    const ac = state.activeCard;
    const isNew = ac.isNew;

    if (state.staticMode) {
      const list = state.datasets.responses;
      let saved = { ...updatedRec, updatedAt: new Date().toISOString() };
      let sync;
      if (isNew) {
        saved.id = `resp-${Date.now()}`;
        saved.dateOfEntry = saved.dateOfEntry || new Date().toLocaleDateString('en-US');
        sync = await pushStaticAppsScript('append', saved);
        if (sync.sheetRow) saved.sheetRow = sync.sheetRow;
        list.unshift(saved);
      } else {
        const idx = list.findIndex(r => r.id === saved.id);
        if (idx !== -1) list[idx] = saved;
        sync = await pushStaticAppsScript('update', saved);
      }
      localStorage.setItem(STORAGE_KEYS.responses, JSON.stringify(list));
      state.activeCard.record = { ...saved };
      state.activeCard.isNew = false;
      state.activeCard.isEditing = closeAfterEdit ? false : state.activeCard.isEditing;
      updateHeaderAndBadges();
      render();
      renderCardModal();
      if (sync?.synced) toast('Saved & synced live to Google Sheet!', 'success');
      else if (sync?.error) toast(`Saved on device. Google Sheet error: ${sync.error}`, 'error');
      else toast('Saved in browser! Connect Apps Script URL in Settings to sync to Google Sheet.', 'info');
      return;
    }

    const res = await fetch('/api/record', {
      method: isNew ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataset: ac.dataset, record: updatedRec })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Save failed');

    const list = state.datasets[ac.dataset];
    if (isNew) {
      list.unshift(data.record);
    } else {
      const idx = list.findIndex(r => r.id === data.record.id);
      if (idx !== -1) list[idx] = data.record;
    }

    state.activeCard.record = { ...data.record };
    state.activeCard.isNew = false;
    state.activeCard.isEditing = closeAfterEdit ? false : state.activeCard.isEditing;

    updateHeaderAndBadges();
    render();
    renderCardModal();

    if (data.sync && data.sync.synced) {
      toast('Saved locally & synced live to Google Sheet!', 'success');
    } else if (data.sync && data.sync.error) {
      toast(`Saved locally. Google Sheet sync warning: ${data.sync.error}`, 'error');
    } else {
      toast('Saved to dashboard database!', 'success');
    }
  } catch (err) {
    toast('Failed to save: ' + err.message, 'error');
  }
}

async function deleteActiveRecord() {
  const ac = state.activeCard;
  if (!ac || ac.isNew) return;
  if (!confirm(`Delete "${ac.record.fileNumber || ''} — ${ac.record.address || 'this entry'}"?`)) return;
  try {
    if (state.staticMode) {
      const sync = await pushStaticAppsScript('delete', ac.record);
      state.datasets.responses = state.datasets.responses.filter(r => r.id !== ac.record.id);
      localStorage.setItem(STORAGE_KEYS.responses, JSON.stringify(state.datasets.responses));
      closeCardModal();
      updateHeaderAndBadges();
      render();
      toast(sync?.synced ? 'Deleted & synced to Google Sheet!' : 'Deleted from browser cache', 'success');
      return;
    }
    const res = await fetch('/api/record', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataset: ac.dataset, id: ac.record.id })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Delete failed');
    state.datasets[ac.dataset] = state.datasets[ac.dataset].filter(r => r.id !== ac.record.id);
    closeCardModal();
    updateHeaderAndBadges();
    render();
    toast('Entry deleted', 'success');
  } catch (err) {
    toast('Delete failed: ' + err.message, 'error');
  }
}

/* ==================== PDF PREVIEW ==================== */
function openPdfPreview(folder, relPath, title) {
  if (state.staticMode) {
    toast(`Local PDF "${title || relPath}" is stored on office PC in folder "${folder}". Open dashboard via START-DASHBOARD.bat to preview local PDFs.`, 'info');
    return;
  }
  const url = buildReraFileUrl(folder, relPath);
  $('pdfModalTitle').textContent = title || relPath;
  $('pdfModalSubtitle').textContent = `Folder: ${folder}`;
  $('pdfOpenNewTabBtn').href = url;
  $('pdfPreviewFrame').src = url;
  $('pdfModalBackdrop').classList.remove('hidden');
}

function closePdfPreview() {
  $('pdfModalBackdrop').classList.add('hidden');
  $('pdfPreviewFrame').src = 'about:blank';
}

/* ==================== SETTINGS & SYNC ==================== */
function openSettingsModal() {
  $('setSpreadsheetId').value = state.meta.spreadsheetId || '';
  $('setAppsScriptUrl').value = state.meta.appsScriptUrl || '';
  $('setAppsScriptToken').value = state.meta.hasToken ? '***keep***' : '';
  $('setReraPath').value = state.meta.reraRootPath || '';
  $('syncMetaInfo').innerHTML = `
    <div class="sync-meta-item"><span>Last Synced</span><strong>${state.meta.lastSyncedAt ? new Date(state.meta.lastSyncedAt).toLocaleString('en-IN') : '—'}</strong></div>
    <div class="sync-meta-item"><span>Source</span><strong>${esc(state.meta.syncSource || 'Local Snapshot')}</strong></div>
    <div class="sync-meta-item"><span>RERA Folder</span><strong style="color:${state.reraRootExists ? 'var(--emerald)' : 'var(--amber)'}">${state.reraRootExists ? `Connected (${state.reraFolders.length} folders)` : 'Not found'}</strong></div>
  `;
  $('settingsModalBackdrop').classList.remove('hidden');
}

function closeSettingsModal() {
  $('settingsModalBackdrop').classList.add('hidden');
}

async function saveSettings() {
  try {
    const payload = {
      spreadsheetId: $('setSpreadsheetId').value.trim(),
      appsScriptUrl: $('setAppsScriptUrl').value.trim(),
      appsScriptToken: $('setAppsScriptToken').value,
      reraRootPath: $('setReraPath').value.trim()
    };
    if (state.staticMode) {
      const cur = getStoredSettings();
      const next = {
        spreadsheetId: payload.spreadsheetId || cur.spreadsheetId || '',
        appsScriptUrl: payload.appsScriptUrl,
        appsScriptToken: payload.appsScriptToken === '***keep***' ? (cur.appsScriptToken || '') : payload.appsScriptToken.trim()
      };
      setStoredSettings(next);
      state.meta.spreadsheetId = next.spreadsheetId || state.meta.spreadsheetId;
      state.meta.spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${state.meta.spreadsheetId}/edit`;
      state.meta.appsScriptUrl = next.appsScriptUrl;
      state.meta.hasToken = Boolean(next.appsScriptToken);
      closeSettingsModal();
      updateHeaderAndBadges();
      toast('Settings saved in browser!', 'success');
      if (next.appsScriptUrl) pullFromGoogleSheet();
      return;
    }
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Failed to save settings');
    state.meta = data.meta;
    closeSettingsModal();
    await loadData();
    toast('Settings saved!', 'success');
  } catch (err) {
    toast('Error saving settings: ' + err.message, 'error');
  }
}

async function pullFromGoogleSheet(silent = false) {
  const btn = $('syncPullBtn');
  btn.disabled = true;
  if (!silent) toast('Syncing from Google Sheet...', 'info');
  try {
    if (state.staticMode) {
      const prevMap = new Map(state.datasets.responses.map(r => [(r.caseNumber || r.fileNumber).toUpperCase().replace(/[^A-Z0-9]/g, ''), r]));
      let newRows = [];
      let source = '';
      if (state.meta.appsScriptUrl) {
        const token = getStoredSettings().appsScriptToken || '';
        const pullUrl = `${state.meta.appsScriptUrl}${state.meta.appsScriptUrl.includes('?') ? '&' : '?'}action=all&token=${encodeURIComponent(token)}`;
        const resp = await fetch(pullUrl, { redirect: 'follow' });
        const json = await resp.json();
        if (!json.ok) throw new Error(json.error || 'Apps Script sync failed');
        newRows = (json.responses?.rows || []).map(r => mapResponseClient(r.values, r.sheetRow, prevMap));
        source = 'Google Apps Script (Live)';
      } else {
        const id = state.meta.spreadsheetId;
        const csvUrl = `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&sheet=${encodeURIComponent('Form Responses 1')}`;
        const resp = await fetch(csvUrl, { redirect: 'follow' });
        if (!resp.ok) throw new Error('Connect Apps Script URL in Settings or make the Google Sheet view-shared.');
        const rows = parseCsvClient(await resp.text());
        newRows = rows.slice(1).map((vals, i) => mapResponseClient(vals, i + 2, prevMap));
        source = 'Google Sheet (CSV)';
      }
      state.datasets.responses = newRows;
      state.meta.lastSyncedAt = new Date().toISOString();
      state.meta.syncSource = source;
      localStorage.setItem(STORAGE_KEYS.responses, JSON.stringify(newRows));
      updateHeaderAndBadges();
      populateYearFilter();
      render();
      if (!silent) toast(`Synced ${newRows.length} CC entries (${source})!`, 'success');
      return;
    }
    const res = await fetch('/api/sync-pull', { method: 'POST' });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Sync failed');
    await loadData();
    if (!silent) toast(`Synced ${data.counts.responses} CC responses!`, 'success');
  } catch (err) {
    if (!silent) toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

/* ==================== EVENT LISTENERS ==================== */
function bindEvents() {
  // Tabs
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      state.activeTab = tab.dataset.tab;
      state.page = 1;
      state.quickKpi = '';
      state.sortCol = state.activeTab === 'responses' ? 'fileNumber' : 'sr';
      state.sortAsc = state.activeTab !== 'responses';
      populateYearFilter();
      render();
    });
  });

  // Search with Enter-to-open-card!
  const searchInput = $('globalSearch');
  let debounce;
  searchInput.addEventListener('input', () => {
    $('clearSearchBtn').classList.toggle('hidden', !searchInput.value);
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      state.search = searchInput.value;
      state.page = 1;
      render();
    }, 140);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && state.activeTab !== 'rera') {
      state.search = searchInput.value;
      state.filtered = getFilteredRecords();
      if (state.filtered.length > 0) {
        const first = state.filtered[0];
        openCardModal(state.activeTab, first, 0, findMatchedField(first, state.search, state.filterField));
      } else {
        toast('No matching record to open', 'info');
      }
    }
  });

  $('clearSearchBtn').addEventListener('click', () => {
    searchInput.value = '';
    state.search = '';
    $('clearSearchBtn').classList.add('hidden');
    state.page = 1;
    render();
    searchInput.focus();
  });

  // Filters
  $('filterTp').addEventListener('change', (e) => { state.filterTp = e.target.value; state.quickKpi = ''; state.page = 1; render(); });
  $('filterDocs').addEventListener('change', (e) => { state.filterDocs = e.target.value; state.quickKpi = ''; state.page = 1; render(); });
  $('filterYear').addEventListener('change', (e) => { state.filterYear = e.target.value; state.page = 1; render(); });
  $('filterField').addEventListener('change', (e) => { state.filterField = e.target.value; state.page = 1; render(); });

  const resetAll = () => {
    state.search = '';
    state.filterTp = '';
    state.filterDocs = '';
    state.filterYear = '';
    state.filterField = 'all';
    state.quickKpi = '';
    searchInput.value = '';
    $('clearSearchBtn').classList.add('hidden');
    $('filterTp').value = '';
    $('filterDocs').value = '';
    $('filterYear').value = '';
    $('filterField').value = 'all';
    state.page = 1;
    render();
  };
  $('resetFiltersBtn').addEventListener('click', resetAll);
  $('emptyResetBtn').addEventListener('click', resetAll);

  // View Mode
  $('viewTableBtn').addEventListener('click', () => {
    state.viewMode = 'table';
    $('viewTableBtn').classList.add('active');
    $('viewGridBtn').classList.remove('active');
    render();
  });
  $('viewGridBtn').addEventListener('click', () => {
    state.viewMode = 'grid';
    $('viewGridBtn').classList.add('active');
    $('viewTableBtn').classList.remove('active');
    render();
  });

  // Export CSV
  $('exportCsvBtn').addEventListener('click', () => {
    if (!state.staticMode) {
      window.location.href = `/api/export/csv?dataset=responses`;
      return;
    }
    const headers = [
      'File Number', 'Date of Entry', 'Inward Number', 'Inward Date',
      'Case Number', 'Rajachithhi Number', 'Rajachithhi Issued Date',
      'T.P Scheme Number', 'Final Plot Number', 'Sub Plot / Tena Number', 'Block Number',
      'Address', 'Developer Name', 'Developer License',
      'Arch./Engg. Name', 'Arch./Engg. License',
      'Structural Designer Name', 'Structural Designer License',
      'C.O.W. Name', 'C.O.W. License',
      'RERA Number', 'RERA Link', 'Rajachitthi PDF URL', 'RERA Folder', 'Remarks'
    ];
    const keys = [
      'fileNumber', 'dateOfEntry', 'inwardNumber', 'inwardDate',
      'caseNumber', 'rajachithhiNumber', 'rajachithhiIssuedDate',
      'tpSchemeNumber', 'finalPlotNumber', 'subPlotNumber', 'blockNumber',
      'address', 'developerName', 'developerLicense',
      'archEnggName', 'archEnggLicense',
      'structuralDesignerName', 'structuralDesignerLicense',
      'cowName', 'cowLicense',
      'reraNumber', 'reraLink', 'pdfUrl', 'reraFolder', 'remarks'
    ];
    const pHeaders = [1, 2, 3, 4, 5].flatMap(n => [`PR-${n} Stage`, `PR-${n} Date of Seen`]);
    const escCsv = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [[...headers, ...pHeaders, 'Site Stage'].map(escCsv).join(',')];
    for (const r of state.filtered) {
      const checks = normalizeProgressChecks(r.progressChecks);
      const pVals = checks.flatMap(c => [c.stage, c.date]);
      lines.push([...keys.map(k => r[k] || ''), ...pVals, r.siteStage || ''].map(escCsv).join(','));
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'naranpura-cc-responses.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // Add Entry
  $('addEntryBtn').addEventListener('click', () => {
    openCardModal('responses', {
      fileNumber: '', address: '', tpSchemeNumber: '29 (NARANPURA)',
      finalPlotNumber: '', subPlotNumber: '', blockNumber: '',
      caseNumber: '', rajachithhiNumber: '', rajachithhiIssuedDate: '',
      inwardNumber: '', inwardDate: '', dateOfEntry: new Date().toLocaleDateString('en-US'),
      developerName: '', developerLicense: '', archEnggName: '', archEnggLicense: '',
      structuralDesignerName: '', structuralDesignerLicense: '', cowName: '', cowLicense: '',
      reraNumber: '', reraLink: '', pdfUrl: '', reraFolder: '', remarks: '', status: 'Ongoing'
    }, -1, '', true);
  });

  // Sync & Settings
  $('syncPullBtn').addEventListener('click', () => pullFromGoogleSheet(false));
  $('settingsBtn').addEventListener('click', openSettingsModal);
  $('closeSettingsModalBtn').addEventListener('click', closeSettingsModal);
  $('cancelSettingsBtn').addEventListener('click', closeSettingsModal);
  $('saveSettingsBtn').addEventListener('click', saveSettings);
  $('settingsModalBackdrop').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSettingsModal(); });

  $('testSyncBtn').addEventListener('click', async () => {
    try {
      const url = $('setAppsScriptUrl').value.trim();
      const rawToken = $('setAppsScriptToken').value;
      if (state.staticMode) {
        if (!url) return toast('Enter an Apps Script Web App URL first.', 'error');
        const token = rawToken === '***keep***' ? (getStoredSettings().appsScriptToken || '') : rawToken.trim();
        const pingUrl = `${url}${url.includes('?') ? '&' : '?'}action=ping&token=${encodeURIComponent(token)}`;
        const resp = await fetch(pingUrl, { redirect: 'follow' });
        const json = await resp.json();
        if (json.ok) toast('Google Apps Script connection verified!', 'success');
        else toast('Connection failed: ' + (json.error || 'Unknown error'), 'error');
        return;
      }
      const res = await fetch('/api/test-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appsScriptUrl: url, appsScriptToken: rawToken })
      });
      const data = await res.json();
      if (data.ok) toast('Google Apps Script connection verified!', 'success');
      else toast('Connection failed: ' + (data.error || 'Unknown error'), 'error');
    } catch (err) {
      toast('Connection error: ' + err.message, 'error');
    }
  });

  $('copyAppsScriptBtn').addEventListener('click', async () => {
    const res = await fetch((state.staticMode ? './google-apps-script/Code.gs' : '/api/apps-script-code') + '?t=' + Date.now(), { cache: 'no-store' });
    const code = await res.text();
    await navigator.clipboard.writeText(code);
    toast('Code.gs copied! Paste into Extensions → Apps Script.', 'success');
  });

  // Rescan RERA folders
  $('rescanReraBtn').addEventListener('click', async () => {
    if (state.staticMode) {
      toast('Rescan works when running locally via START-DASHBOARD.bat on your PC.', 'info');
      return;
    }
    const res = await fetch('/api/rera-rescan', { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      state.reraFolders = data.reraFolders;
      updateHeaderAndBadges();
      render();
      toast(`Rescanned ${state.reraFolders.length} RERA folders`, 'success');
    } else {
      toast(data.error || 'Rescan failed', 'error');
    }
  });

  // Card modal actions
  $('closeCardModalBtn').addEventListener('click', closeCardModal);
  $('cardModalBackdrop').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeCardModal(); });

  $('editCardToggleBtn').addEventListener('click', () => {
    state.activeCard.isEditing = true;
    renderCardModal();
  });

  $('cancelEditBtn').addEventListener('click', () => {
    if (state.activeCard.isNew) { closeCardModal(); return; }
    state.activeCard.isEditing = false;
    renderCardModal();
  });

  $('saveCardBtn').addEventListener('click', () => {
    const updated = { ...state.activeCard.record };
    $('cardModalBody').querySelectorAll('[data-edit-field]').forEach(el => {
      updated[el.dataset.editField] = el.value.trim();
    });
    updated.progressChecks = readProgressFromModal();
    saveRecordUpdate(updated, true);
  });

  $('deleteCardBtn').addEventListener('click', deleteActiveRecord);

  $('prevCardBtn').addEventListener('click', () => {
    const ac = state.activeCard;
    if (ac && ac.index > 0) {
      const idx = ac.index - 1;
      const rec = state.filtered[idx];
      openCardModal(ac.dataset, rec, idx, findMatchedField(rec, state.search, state.filterField));
    }
  });

  $('nextCardBtn').addEventListener('click', () => {
    const ac = state.activeCard;
    if (ac && ac.index < state.filtered.length - 1) {
      const idx = ac.index + 1;
      const rec = state.filtered[idx];
      openCardModal(ac.dataset, rec, idx, findMatchedField(rec, state.search, state.filterField));
    }
  });

  $('copyCardBtn').addEventListener('click', () => {
    const r = state.activeCard?.record;
    if (!r) return;
    const summary = [
      `Site: ${r.address || 'N/A'}`,
      `File No.: ${r.fileNumber || 'N/A'} | FP: ${r.finalPlotNumber || 'N/A'} | TP: ${r.tpSchemeNumber || 'N/A'}`,
      `Case No.: ${r.caseNumber || 'N/A'}`,
      `Rajachithhi: ${r.rajachithhiNumber || 'N/A'} (Issued: ${r.rajachithhiIssuedDate || 'N/A'})`,
      `Developer: ${r.developerName || 'N/A'}`,
      `Arch/Engg: ${r.archEnggName || 'N/A'}`,
      `RERA No.: ${r.reraNumber || 'Pending'}`,
      r.pdfUrl ? `Rajachitthi PDF: ${r.pdfUrl}` : ''
    ].filter(Boolean).join('\n');
    navigator.clipboard.writeText(summary).then(() => toast('Card summary copied!', 'success'));
  });

  $('printCardBtn').addEventListener('click', () => window.print());

  // PDF Preview modal
  $('closePdfModalBtn').addEventListener('click', closePdfPreview);
  $('pdfModalBackdrop').addEventListener('click', (e) => { if (e.target === e.currentTarget) closePdfPreview(); });

  // Theme Toggle
  const savedTheme = localStorage.getItem('naranpura_theme');
  if (savedTheme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  $('themeToggleBtn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    if (cur === 'dark') {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('naranpura_theme', 'light');
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('naranpura_theme', 'dark');
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('pdfModalBackdrop').classList.contains('hidden')) closePdfPreview();
      else if (!$('settingsModalBackdrop').classList.contains('hidden')) closeSettingsModal();
      else if (!$('cardModalBackdrop').classList.contains('hidden')) closeCardModal();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
    if (!$('cardModalBackdrop').classList.contains('hidden') && state.activeCard && !state.activeCard.isEditing) {
      if (e.key === 'ArrowLeft') $('prevCardBtn').click();
      if (e.key === 'ArrowRight') $('nextCardBtn').click();
    }
  });
}

bindEvents();
loadData();
