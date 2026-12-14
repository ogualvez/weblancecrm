/**
 * WEBLANCE CRM V2 — Google Sheets como banco oficial.
 * Cole este arquivo no Apps Script vinculado à planilha e publique uma nova versão.
 */
const TABLES = {
  leads: { sheet: 'LEADS', headers: ['id','name','company','phone','email','status','service','plan','projectValue','payment','subscription','subStatus','subStart','subEnd','followup','date','notes'] },
  trades: { sheet: 'TRADES', headers: ['id','date','asset','usd','brl','strategy','note'] }
};

function doGet() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const leads = readTable_(ss, 'leads');
    const trades = readTable_(ss, 'trades');
    return json_({ ok: true, service: 'Weblance CRM V2', leads: leads, trades: trades });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = payload.action;
    if (action === 'upsertLead') upsert_('leads', payload.record);
    else if (action === 'deleteLead') delete_('leads', payload.id);
    else if (action === 'upsertTrade') upsert_('trades', payload.record);
    else if (action === 'deleteTrade') delete_('trades', payload.id);
    else if (action === 'health') return json_({ ok: true, service: 'Weblance CRM V2' });
    else throw new Error('Ação não reconhecida: ' + action);
    return json_({ ok: true, action: action, id: payload.id || (payload.record && payload.record.id) || null });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function getSheet_(tableKey) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = TABLES[tableKey];
  let sheet = ss.getSheetByName(config.sheet);
  if (!sheet) sheet = ss.insertSheet(config.sheet);
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, config.headers.length).setValues([config.headers]);
  else {
    const existing = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), config.headers.length)).getValues()[0];
    if (String(existing[0]) !== config.headers[0]) sheet.getRange(1, 1, 1, config.headers.length).setValues([config.headers]);
  }
  return sheet;
}

function readTable_(ss, tableKey) {
  const config = TABLES[tableKey];
  let sheet = ss.getSheetByName(config.sheet);
  if (!sheet || sheet.getLastRow() < 2) {
    if (!sheet) { sheet = ss.insertSheet(config.sheet); sheet.getRange(1, 1, 1, config.headers.length).setValues([config.headers]); }
    return [];
  }
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  return values.map(row => {
    const obj = {};
    headers.forEach((header, i) => { if (header) obj[header] = serialize_(row[i]); });
    return obj;
  }).filter(row => row.id !== undefined && row.id !== '');
}

function upsert_(tableKey, record) {
  if (!record || !record.id) throw new Error('Registro sem ID.');
  const config = TABLES[tableKey], sheet = getSheet_(tableKey);
  const lastRow = sheet.getLastRow();
  let rowNumber = 0;
  if (lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat();
    const index = ids.findIndex(id => String(id) === String(record.id));
    if (index >= 0) rowNumber = index + 2;
  }
  const values = config.headers.map(key => record[key] === undefined || record[key] === null ? '' : record[key]);
  if (rowNumber) sheet.getRange(rowNumber, 1, 1, values.length).setValues([values]);
  else sheet.getRange(sheet.getLastRow() + 1, 1, 1, values.length).setValues([values]);
}

function delete_(tableKey, id) {
  if (!id) throw new Error('ID não informado para exclusão.');
  const sheet = getSheet_(tableKey), lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i]) === String(id)) sheet.deleteRow(i + 2);
  }
}

function serialize_(value) {
  if (value instanceof Date) return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return value;
}
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
