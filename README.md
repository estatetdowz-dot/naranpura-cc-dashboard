# Naranpura Ward — Ongoing Sites & CC Register Dashboard

A clean, editable web dashboard for managing ongoing construction sites in **Naranpura Ward**, powered by your Google Sheet responses and linked directly to your local **RERA DOCUMENTS** folders.

## How to Start

Double-click **[`START-DASHBOARD.bat`](START-DASHBOARD.bat)** inside this folder (or run `node server.js` in terminal).

It will open **http://localhost:3456** in your browser automatically.

## What's Included

- **Ongoing Sites (`EDIT AS ON 19.08`)** — 48 active sites enriched with Architect/Engg., Structural Designer, C.O.W., and Remarks from `Form Responses 1`
- **All CC Responses (`Form Responses 1`)** — all 249 Google Form entries with Google Drive Rajachitthi PDF links
- **Excel Master (`Ongoing Sites in Naranpura.xlsx`)** — 51 rows from your local workbook
- **RERA Documents (`D:\M.P.S\RUNNING CONTRUCTION SITE\RERA DOCUMENTS`)** — all 39 site folders & 114 PDFs, auto-matched where site names align, with in-app PDF preview and manual folder linking inside every site card

## Key Features

- **Filterable Search (`Ctrl+K`)**: Search across any column (File No., FP No., Case No., Rajachithhi No., Site Address, Developer, Architect, RERA No., Remarks). Press **`Enter`** to pop open the first matched row as a card immediately!
- **Card-Style Detail Popup**: Click **any cell or row** to view the entire row in a clean, organized card popup with highlighted matched field, `Prev` / `Next` keyboard navigation (`←` / `→`), Copy Summary, and Print.
- **Inline Edit & Add Entry**: Edit any field directly inside the card popup or add new records with `+ Add Entry`.
- **Table ↔ Card Grid Toggle**, **Clickable KPI Filter Cards**, **CSV Export**, and **Dark / Light Mode**.

## Connect Live 2-Way Online Google Sheet Editing (2 Minutes)

Right now, edits save immediately to [`data/db.json`](data/db.json). To have every edit/addition **sync live straight back to your Google Sheet** from any time/session:

1. Open your Google Sheet: [CC REGISTER (Responses)](https://docs.google.com/spreadsheets/d/1hUPohxe7bjz6o00DdZaML_nulPWveUoVxKZoweioQs8/edit)
2. Go to **Extensions → Apps Script**.
3. Copy everything from [`google-apps-script/Code.gs`](google-apps-script/Code.gs) (or click **Settings → Copy Code.gs Script** inside the dashboard) and paste it into the editor.
4. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
5. Copy the generated Web App URL.
6. In the dashboard, click **Settings**, paste the URL into **Apps Script Web App URL**, click **Save Settings**, and test!

## Next Upgrades (whenever you're ready)

- Online hosting / cloud deployment for mobile & multi-user access
- Site progress tracking (stage checklist, photos, inspection dates, violation/notice logs)
- Role-based login / editor permissions
- Map view of Naranpura plots (TP 29 & TP 19)
