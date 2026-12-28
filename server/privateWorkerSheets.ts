import { createHash, sign } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  cleanWorkerValue, compareLinks, detectColumns, diffCalendarDays, getServerSupabaseConfig,
  isBuyerCompatible, normalizeName, normalizeTargetLink, parseFlexibleWibDate,
  pickBlankTargetAssignmentOrder, readSheetQuantity, toWibDateString,
} from './reportSosmedImport';
import type { ExistingOrderRecord, ParsedSheetTabResult } from './reportSosmedImport';

function sources() {
  return [
    { id: process.env.WORKER_BOT_SOSMED_SHEET_ID, tabName: 'REPORT ALL SOSMED' },
    { id: process.env.WORKER_BOT_WA_SHEET_ID, tabName: 'JASA SPAM WHATSAPP' },
  ].filter((entry): entry is { id: string; tabName: string } => Boolean(entry.id));
}

export function hasPrivateWorkerSheets() {
  return sources().length > 0 && Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
}

let cachedToken: { value: string; expiresAt: number; write: boolean } | undefined;

async function getToken(write = false) {
  if (cachedToken && cachedToken.expiresAt > Date.now() && (!write || cachedToken.write)) return cachedToken.value;
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY || '{}');
  if (!credentials.client_email || !credentials.private_key) throw new Error('Service account Google Sheets belum lengkap.');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = [
    { alg: 'RS256', typ: 'JWT' },
    { iss: credentials.client_email, aud: 'https://oauth2.googleapis.com/token',
      scope: 'https://www.googleapis.com/auth/spreadsheets' + (write ? '' : '.readonly'), iat: now, exp: now + 3600 },
  ].map((value) => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.');
  const signature = sign('RSA-SHA256', Buffer.from(unsigned), credentials.private_key.replace(/\\n/g, '\n')).toString('base64url');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + signature }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json();
  if (!response.ok || typeof data.access_token !== 'string') throw new Error('Autentikasi Google Sheets gagal.');
  cachedToken = { value: data.access_token, write, expiresAt: Date.now() + (Number(data.expires_in || 3600) - 60) * 1000 };
  return cachedToken.value;
}

function colLetter(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result || 'A';
}

let warnedMissingWaSheet = false;

export function getPrivateWorkerSheetConfig() {
  return {
    sosmedConfigured: Boolean(process.env.WORKER_BOT_SOSMED_SHEET_ID),
    waConfigured: Boolean(process.env.WORKER_BOT_WA_SHEET_ID),
    serviceAccountConfigured: Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_KEY),
  };
}

const monthTabs = [
  ['Januari', 'January'], ['Februari', 'February'], ['Maret', 'March'], ['April'],
  ['Mei', 'May'], ['Juni', 'June'], ['Juli', 'July'], ['Agustus', 'August'],
  ['September'], ['Oktober', 'October'], ['November'], ['Desember', 'December'],
];

async function fetchSinglePrivateSheet(id: string, tabName: string, explicitSheet?: string): Promise<ParsedSheetTabResult> {
  if (!/^[\w-]+$/.test(id)) throw new Error(`ID spreadsheet ${tabName} tidak valid.`);
  const runFetch = async (token: string, sheetTabName: string) => {
    const range = encodeURIComponent(`'${sheetTabName}'!A1:Z`);
    return fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${range}`, {
      headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(12000),
    });
  };
  let token = await getToken();
  let sheetName = explicitSheet || 'KELOLADATA';
  let response = await runFetch(token, sheetName);
  if (response.status === 401) {
    cachedToken = undefined;
    token = await getToken();
    response = await runFetch(token, sheetName);
  }
  if (!explicitSheet && response.status === 400 && tabName !== 'KELOLADATA') {
    const fallbackResponse = await runFetch(token, tabName);
    if (fallbackResponse.ok) {
      response = fallbackResponse;
      sheetName = tabName;
    }
  }
  if (!response.ok) throw new Error(`Spreadsheet ${tabName} tidak bisa dibaca (HTTP ${response.status}).`);
  const data = await response.json();
  const [head, ...rows] = (data.values || []) as unknown[][];
  const cells = (row: unknown[]) => row.map((value) => String(value ?? '').replace(/^\uFEFF/, ''));
  const headers = head ? cells(head) : [];
  const probeCols = detectColumns(headers);
  if (!head || (probeCols.noOrderIdx < 0 && !/^no\.?\s*order$/i.test(String(head[1] ?? '').trim()))) {
    throw new Error(`Kolom No Order tidak ditemukan di spreadsheet ${tabName}.`);
  }
  if (!headers[0] || probeCols.dateIdx < 0) {
    headers[0] = 'Tanggal';
  }
  return { tabName, sheetName, headers, rows: rows.map((row, i) => ({ rowNumber: i + 2, cells: cells(row) })) };
}

async function readMonthlySourceTabs(id: string, tabName: string, monthNumbers?: number[]): Promise<ParsedSheetTabResult[]> {
  const token = await getToken();
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets(properties(title))`,
    { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(12000) },
  );
  if (!response.ok) throw new Error(`Daftar tab ${tabName} gagal dibaca (HTTP ${response.status}).`);
  const data = await response.json();
  const titles: string[] = (data.sheets || []).map((sheet: any) => sheet.properties?.title).filter(Boolean);
  const monthly = monthTabs.flatMap((names, index) => {
    if (monthNumbers && !monthNumbers.includes(index + 1)) return [];
    const title = titles.find(t => names.some(name => name.toLowerCase() === t.toLowerCase()));
    return title ? [title] : [];
  });
  return Promise.all(monthly.map(title => fetchSinglePrivateSheet(id, tabName, title)));
}

async function fetchWorkerSource(id: string, tabName: string): Promise<ParsedSheetTabResult> {
  // Monthly tabs and KELOLADATA can lag behind the editable Database tab.
  // Prefer the master when it exists so reads and writes use the same rows.
  const token = await getToken();
  const metadata = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets(properties(title))`, {
    headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(12000),
  });
  if (!metadata.ok) throw new Error(`Daftar tab ${tabName} gagal dibaca (HTTP ${metadata.status}).`);
  const titles: string[] = ((await metadata.json()).sheets || []).map((sheet: any) => sheet.properties?.title).filter(Boolean);
  const database = titles.find(title => title.trim().toLowerCase() === 'database');
  if (database) {
    const master = await fetchSinglePrivateSheet(id, tabName, database);
    const cols = detectColumns(master.headers);
    if (cols.workerIdx < 0 || cols.noOrderIdx < 0 || cols.linkIdx < 0) {
      throw new Error(`Kolom No Order, Worker, atau Target pada ${database} tidak tersedia.`);
    }
    return { ...master, rows: master.rows.map(row => ({
      ...row, sourceSheet: database, sourceRow: row.rowNumber,
    })) };
  }
  const aggregate = await fetchSinglePrivateSheet(id, tabName);
  const cols = detectColumns(aggregate.headers);
  const broken = aggregate.rows.some(({ cells }) => cells.slice(0, 3).some(cell => /^#REF!/.test(cell.trim()))) &&
    !aggregate.rows.some(({ cells }) => cleanWorkerValue(cells[cols.noOrderIdx]));
  if (!broken) return aggregate;

  const monthly = await readMonthlySourceTabs(id, tabName);
  if (!monthly.length) throw new Error(`KELOLADATA mengalami #REF! dan tab bulanan tidak ditemukan di ${tabName}.`);
  const headers = monthly[0].headers;
  const canonicalCols = detectColumns(headers);
  const normalizeHeader = (value: string) => value.toLowerCase().trim().replace(/\s+/g, ' ');
  const rows: ParsedSheetTabResult['rows'] = [];
  for (const tab of monthly) {
    const indices = headers.map(header => tab.headers.findIndex(h => normalizeHeader(h) === normalizeHeader(header)));
    const tabCols = detectColumns(tab.headers);
    if (tabCols.noOrderIdx < 0 || tabCols.workerIdx < 0 ||
        indices[canonicalCols.noOrderIdx] !== tabCols.noOrderIdx || indices[canonicalCols.workerIdx] !== tabCols.workerIdx) {
      throw new Error(`Kolom No Order atau Worker pada tab ${tab.sheetName} tidak sesuai.`);
    }
    for (const row of tab.rows) {
      // Stable synthetic IDs keep snapshot keys distinct across monthly tabs.
      rows.push({
        rowNumber: (monthTabs.findIndex(names => names.some(n => n.toLowerCase() === tab.sheetName?.toLowerCase())) + 1) * 1000000 + row.rowNumber,
        cells: indices.map(index => index < 0 ? '' : row.cells[index] || ''),
        sourceSheet: tab.sheetName, sourceRow: row.rowNumber,
      });
    }
  }
  return { tabName, headers, rows };
}

export async function readPrivateWorkerSheetsResilient(
  orderType?: ExistingOrderRecord['order_type']
): Promise<{ tabs: ParsedSheetTabResult[]; errors: Array<{ tabName: string; message: string }> }> {
  const cfg = getPrivateWorkerSheetConfig();
  if (cfg.sosmedConfigured && !cfg.waConfigured && !warnedMissingWaSheet) {
    warnedMissingWaSheet = true;
    console.warn('WORKER_BOT_WA_SHEET_ID belum dikonfigurasi — auto-sync JASA SPAM WHATSAPP tidak aktif.');
  }
  const selected = sources().filter(({ tabName }) => !orderType || tabName === sourceTab(orderType));
  const settled = await Promise.allSettled(selected.map(({ id, tabName }) => fetchWorkerSource(id, tabName)));
  const tabs: ParsedSheetTabResult[] = [];
  const errors: Array<{ tabName: string; message: string }> = [];
  settled.forEach((entry, idx) => {
    const tabName = selected[idx].tabName;
    if (entry.status === 'fulfilled') {
      tabs.push(entry.value);
    } else {
      errors.push({
        tabName,
        message: entry.reason instanceof Error ? entry.reason.message : `Gagal membaca ${tabName}.`,
      });
    }
  });
  return { tabs, errors };
}

export async function readPrivateWorkerSheets(orderType?: ExistingOrderRecord['order_type']): Promise<ParsedSheetTabResult[]> {
  const { tabs, errors } = await readPrivateWorkerSheetsResilient(orderType);
  if (errors.length > 0) throw new Error(errors[0].message);
  return tabs;
}

function sourceTab(orderType: ExistingOrderRecord['order_type']) {
  return orderType === 'SPAM_WA' ? 'JASA SPAM WHATSAPP' : 'REPORT ALL SOSMED';
}

export type AssignmentField = 'work_order' | 'worker_id';

export class WorkerSheetConflict extends Error {}
export class SheetValueConflict extends WorkerSheetConflict {
  constructor(public readonly currentValue: string) {
    super('Nilai di spreadsheet berbeda. Periksa sebelum menggantinya.');
  }
}

export function findAssignmentRow(
  tab: ParsedSheetTabResult,
  order: ExistingOrderRecord,
  orders: ExistingOrderRecord[],
  options?: { hintNoOrder?: string }
) {
  const cols = detectColumns(tab.headers);
  if (cols.noOrderIdx < 0 || cols.workerIdx < 0) throw new Error('Kolom No Order atau Worker tidak tersedia.');
  const date = toWibDateString(order.created_at);
  const targetInfo = normalizeTargetLink(order.target_link);
  const target = targetInfo.canonicalUrl;
  const store = normalizeName(order.store_name);
  const buyer = normalizeName(order.buyer_name);
  const currentNo = cleanWorkerValue(order.work_order).toUpperCase();
  const hintNo = cleanWorkerValue(options?.hintNoOrder).toUpperCase();

  // A unique order number plus independent matching details survives changes to
  // the displayed date or quantity. Never select an ambiguous order number.
  if (currentNo && !orders.some(other => other.id !== order.id && other.created_by !== '__DELETED__' &&
      cleanWorkerValue(other.work_order).toUpperCase() === currentNo)) {
    const numbered = tab.rows.filter(({ cells }) =>
      cleanWorkerValue(cells[cols.noOrderIdx]).toUpperCase() === currentNo);
    if (numbered.length === 1) {
      const row = numbered[0];
      const sameTarget = Boolean(target && compareLinks(normalizeTargetLink(row.cells[cols.linkIdx] || ''), targetInfo) === 'EXACT');
      const sameStore = Boolean(store && normalizeName(row.cells[cols.storeIdx]) === store);
      const sameBuyer = Boolean(buyer && isBuyerCompatible(row.cells[cols.buyerIdx], order.buyer_name) !== 'NONE');
      if ((sameTarget && (sameStore || sameBuyer)) || (sameStore && sameBuyer &&
          readSheetQuantity(row.cells[cols.qtyIdx]) === Number(order.quantity))) return { ...row, cols };
    }
  }

  const matchingDetails = tab.rows.filter(({ cells }) =>
    date && parseFlexibleWibDate(cells[cols.dateIdx]).wibDate === date &&
    normalizeName(cells[cols.storeIdx]) === store && normalizeName(cells[cols.buyerIdx]) === buyer &&
    readSheetQuantity(cells[cols.qtyIdx]) === Number(order.quantity)
  );
  const candidates = matchingDetails.filter(({ cells }) =>
    normalizeTargetLink(cells[cols.linkIdx] || '').canonicalUrl === target);
  const identified = candidates.filter(({ cells }) =>
    currentNo && cleanWorkerValue(cells[cols.noOrderIdx]).toUpperCase() === currentNo
  );
  const sameDetails = orders.filter(other => other.created_by !== '__DELETED__' &&
    other.order_type === order.order_type && toWibDateString(other.created_at) === date &&
    normalizeName(other.store_name) === store && normalizeName(other.buyer_name) === buyer &&
    Number(other.quantity) === Number(order.quantity));
  const similarOrders = sameDetails.filter(other => other.id !== order.id &&
    normalizeTargetLink(other.target_link).canonicalUrl === target);
  if (target && identified.length === 1 &&
      !similarOrders.some(other => cleanWorkerValue(other.work_order).toUpperCase() === currentNo)) {
    return { ...identified[0], cols };
  }
  if (target && candidates.length === 1 && similarOrders.length === 0) {
    const sheetNumber = cleanWorkerValue(candidates[0].cells[cols.noOrderIdx]).toUpperCase();
    if (!currentNo || !sheetNumber || currentNo === sheetNumber) return { ...candidates[0], cols };
  }
  if (store && buyer && Number(order.quantity) > 0) {
    const exactNumber = matchingDetails.filter(({ cells }) =>
      currentNo && cleanWorkerValue(cells[cols.noOrderIdx]).toUpperCase() === currentNo);
    const possible = exactNumber.length ? exactNumber : matchingDetails;
    if (possible.length === 1 && !normalizeTargetLink(possible[0].cells[cols.linkIdx] || '').canonicalUrl) {
      const row = possible[0];
      const sheetNumber = cleanWorkerValue(row.cells[cols.noOrderIdx]);
      if ((!currentNo || !sheetNumber || sheetNumber.toUpperCase() === currentNo) &&
          pickBlankTargetAssignmentOrder(sameDetails, sheetNumber)?.id === order.id) {
        return { ...row, cols };
      }
    }
  }
  if (matchingDetails.length > 0) {
    throw new WorkerSheetConflict('Ada pesanan serupa atau target berbeda. Baris spreadsheet belum bisa dipastikan.');
  }

  // Tier B fallback: supports H±1 WIB midnight shifts, buyer parenthetical suffixes like "(3)",
  // and unique exact-target+store+qty matches when exact same-day details found zero rows.
  const withinWindow = (rowWibDate: string | null) => {
    const diff = diffCalendarDays(rowWibDate, date);
    return diff !== null && Math.abs(diff) <= 1;
  };
  const compatibleDetails = tab.rows.filter(({ cells }) =>
    date && store && Number(order.quantity) > 0 &&
    withinWindow(parseFlexibleWibDate(cells[cols.dateIdx]).wibDate) &&
    normalizeName(cells[cols.storeIdx]) === store &&
    isBuyerCompatible(cells[cols.buyerIdx], order.buyer_name) !== 'NONE' &&
    readSheetQuantity(cells[cols.qtyIdx]) === Number(order.quantity)
  );
  const relaxedSameDetails = orders.filter(other => other.created_by !== '__DELETED__' &&
    withinWindow(toWibDateString(other.created_at)) &&
    normalizeName(other.store_name) === store &&
    isBuyerCompatible(other.buyer_name, order.buyer_name) !== 'NONE' &&
    Number(other.quantity) === Number(order.quantity));

  if (compatibleDetails.length > 0) {
    const relaxedCandidates = compatibleDetails.filter(({ cells }) =>
      target && compareLinks(normalizeTargetLink(cells[cols.linkIdx] || ''), targetInfo) === 'EXACT'
    );
    const conflictingOrdersForRow = (rowBuyer: string) => orders.filter(other =>
      other.id !== order.id && other.created_by !== '__DELETED__' &&
      withinWindow(toWibDateString(other.created_at)) &&
      normalizeName(other.store_name) === store &&
      Number(other.quantity) === Number(order.quantity) &&
      (isBuyerCompatible(other.buyer_name, order.buyer_name) !== 'NONE' ||
       isBuyerCompatible(other.buyer_name, rowBuyer) !== 'NONE') &&
      compareLinks(normalizeTargetLink(other.target_link), targetInfo) === 'EXACT'
    );
    const relaxedIdentified = relaxedCandidates.filter(({ cells }) =>
      currentNo && cleanWorkerValue(cells[cols.noOrderIdx]).toUpperCase() === currentNo
    );
    if (target && relaxedIdentified.length === 1 &&
        !conflictingOrdersForRow(relaxedIdentified[0].cells[cols.buyerIdx]).some(
          other => cleanWorkerValue(other.work_order).toUpperCase() === currentNo
        )) {
      return { ...relaxedIdentified[0], cols };
    }
    if (target && relaxedCandidates.length === 1 &&
        conflictingOrdersForRow(relaxedCandidates[0].cells[cols.buyerIdx]).length === 0) {
      const sheetNumber = cleanWorkerValue(relaxedCandidates[0].cells[cols.noOrderIdx]).toUpperCase();
      if (!currentNo || !sheetNumber || currentNo === sheetNumber) return { ...relaxedCandidates[0], cols };
    }
    if (target && relaxedCandidates.length > 1 && hintNo &&
        !orders.some(other => other.id !== order.id && other.created_by !== '__DELETED__' &&
          cleanWorkerValue(other.work_order).toUpperCase() === hintNo)) {
      const hinted = relaxedCandidates.filter(({ cells }) =>
        cleanWorkerValue(cells[cols.noOrderIdx]).toUpperCase() === hintNo
      );
      if (hinted.length === 1 && conflictingOrdersForRow(hinted[0].cells[cols.buyerIdx]).length === 0) {
        return { ...hinted[0], cols };
      }
    }
    if (store && buyer && Number(order.quantity) > 0) {
      const exactNumber = compatibleDetails.filter(({ cells }) =>
        currentNo && cleanWorkerValue(cells[cols.noOrderIdx]).toUpperCase() === currentNo);
      const possible = exactNumber.length ? exactNumber : compatibleDetails;
      if (possible.length === 1 && !normalizeTargetLink(possible[0].cells[cols.linkIdx] || '').canonicalUrl) {
        const row = possible[0];
        const sheetNumber = cleanWorkerValue(row.cells[cols.noOrderIdx]);
        if ((!currentNo || !sheetNumber || sheetNumber.toUpperCase() === currentNo) &&
            pickBlankTargetAssignmentOrder(relaxedSameDetails, sheetNumber)?.id === order.id) {
          return { ...row, cols };
        }
      }
    }
    throw new WorkerSheetConflict('Ada pesanan serupa atau target berbeda. Baris spreadsheet belum bisa dipastikan.');
  }

  if (target && store && Number(order.quantity) > 0) {
    const targetMatches = tab.rows.filter(({ cells }) =>
      withinWindow(parseFlexibleWibDate(cells[cols.dateIdx]).wibDate) &&
      normalizeName(cells[cols.storeIdx]) === store &&
      readSheetQuantity(cells[cols.qtyIdx]) === Number(order.quantity) &&
      compareLinks(normalizeTargetLink(cells[cols.linkIdx] || ''), targetInfo) === 'EXACT'
    );
    const sameTargetOrders = orders.filter(other => other.id !== order.id && other.created_by !== '__DELETED__' &&
      withinWindow(toWibDateString(other.created_at)) &&
      normalizeName(other.store_name) === store &&
      Number(other.quantity) === Number(order.quantity) &&
      compareLinks(normalizeTargetLink(other.target_link), targetInfo) === 'EXACT');
    if (targetMatches.length === 1 && sameTargetOrders.length === 0) {
      const sheetNumber = cleanWorkerValue(targetMatches[0].cells[cols.noOrderIdx]).toUpperCase();
      if (!currentNo || !sheetNumber || currentNo === sheetNumber) return { ...targetMatches[0], cols };
    }
    if (targetMatches.length > 0) {
      throw new WorkerSheetConflict('Ada pesanan serupa atau target berbeda. Baris spreadsheet belum bisa dipastikan.');
    }
  }

  if (currentNo && store && Number(order.quantity) > 0 &&
      !orders.some(other => other.id !== order.id && other.created_by !== '__DELETED__' &&
        cleanWorkerValue(other.work_order).toUpperCase() === currentNo)) {
    const byNo = tab.rows.filter(({ cells }) =>
      withinWindow(parseFlexibleWibDate(cells[cols.dateIdx]).wibDate) &&
      normalizeName(cells[cols.storeIdx]) === store &&
      readSheetQuantity(cells[cols.qtyIdx]) === Number(order.quantity) &&
      cleanWorkerValue(cells[cols.noOrderIdx]).toUpperCase() === currentNo
    );
    if (byNo.length === 1) {
      const rowLink = normalizeTargetLink(byNo[0].cells[cols.linkIdx] || '');
      if (target && rowLink.canonicalUrl && compareLinks(rowLink, targetInfo) === 'NONE') {
        throw new WorkerSheetConflict('Ada pesanan serupa atau target berbeda. Baris spreadsheet belum bisa dipastikan.');
      }
      return { ...byNo[0], cols };
    }
  }

  throw new WorkerSheetConflict('Baris pesanan belum ditemukan di spreadsheet.');
}

type AssignmentSnapshot = Map<string, { identity: string; worker: string; number: string }>;
const baselineFile = 'worker/sheet-assignments-v1.json';
const digest = (value: string) => value ? createHash('sha256').update(value).digest('hex') : '';

function baselineStorage() {
  const { url, secretKey } = getServerSupabaseConfig();
  if (!secretKey) throw new Error('Penyimpanan sinkronisasi worker belum dikonfigurasi.');
  return createClient(url, secretKey, { auth: { persistSession: false } }).storage.from('gm-agency-sync');
}

export async function loadAssignmentSnapshot(): Promise<AssignmentSnapshot> {
  const { data, error } = await baselineStorage().download(baselineFile);
  if (error) {
    if (/not found|does not exist/i.test(error.message) && !/bucket/i.test(error.message)) return new Map();
    throw new Error('Snapshot sinkronisasi worker gagal dibaca: ' + error.message);
  }
  return new Map(JSON.parse(await data.text()));
}

export async function saveAssignmentSnapshot(snapshot: AssignmentSnapshot) {
  const { error } = await baselineStorage().upload(baselineFile, Buffer.from(JSON.stringify([...snapshot])), {
    upsert: true, contentType: 'application/json', cacheControl: '0',
  });
  if (error) throw new Error('Snapshot sinkronisasi worker gagal disimpan: ' + error.message);
}

export function snapshotAssignments(tabs: ParsedSheetTabResult[]): AssignmentSnapshot {
  const snapshot: AssignmentSnapshot = new Map();
  for (const tab of tabs) {
    const cols = detectColumns(tab.headers);
    const identityColumns = [cols.dateIdx, cols.storeIdx, cols.buyerIdx, cols.linkIdx, cols.qtyIdx];
    for (const { rowNumber, cells } of tab.rows) {
      snapshot.set(tab.tabName + ':' + rowNumber, {
        identity: digest(JSON.stringify(identityColumns.map(index => cells[index] || ''))),
        worker: digest(cleanWorkerValue(cells[cols.workerIdx])),
        number: digest(cleanWorkerValue(cells[cols.noOrderIdx])),
      });
    }
  }
  return snapshot;
}

export function changedAssignments(previous: AssignmentSnapshot, next: AssignmentSnapshot) {
  const changes = new Map<string, { worker: boolean; number: boolean }>();
  for (const [key, current] of next) {
    const before = previous.get(key);
    if (before?.identity === current.identity || (!before && previous.size > 0)) {
      const worker = Boolean(current.worker && current.worker !== before?.worker);
      const number = Boolean(current.number && current.number !== before?.number);
      if (worker || number) changes.set(key, { worker, number });
    }
  }
  return changes;
}

export async function writePrivateAssignment(
  order: ExistingOrderRecord, orders: ExistingOrderRecord[], field: AssignmentField, value: string,
  expectedSheetValue?: string,
) {
  const primaryTabName = sourceTab(order.order_type);
  let source = sources().find(({ tabName }) => tabName === primaryTabName);
  if (!source) throw new Error('Spreadsheet bot belum dikonfigurasi.');
  let matchedTab: ParsedSheetTabResult | undefined;
  let located: ReturnType<typeof findAssignmentRow> | undefined;
  const checkedMonthly: ParsedSheetTabResult[] = [];
  const describeMissingRow = () => {
    const number = cleanWorkerValue(order.work_order).toUpperCase();
    const target = normalizeTargetLink(order.target_link);
    const details = checkedMonthly.map(tab => {
      const cols = detectColumns(tab.headers);
      const numberMatches = number ? tab.rows.filter(row => cleanWorkerValue(row.cells[cols.noOrderIdx]).toUpperCase() === number).length : 0;
      const targetMatches = target.canonicalUrl ? tab.rows.filter(row =>
        compareLinks(normalizeTargetLink(row.cells[cols.linkIdx] || ''), target) === 'EXACT').length : 0;
      return `${tab.sheetName}: ${tab.rows.length} baris, No Order cocok ${numberMatches}, target cocok ${targetMatches}`;
    }).join('; ') || 'tab bulanan tidak ditemukan';
    return new WorkerSheetConflict(`Baris belum cocok. No Order DB: ${number || 'kosong'}. ${details}. Sumber …${source?.id.slice(-6)}.`);
  };

  // Resolve the editable master before trying legacy monthly tabs.
  const [primaryTab] = await readPrivateWorkerSheets(order.order_type);
  if (primaryTab) {
    try {
      located = findAssignmentRow(primaryTab, order, orders, { hintNoOrder: field === 'work_order' ? cleanWorkerValue(value).toUpperCase() : undefined });
      matchedTab = primaryTab;
    } catch (err) {
      if (!(err instanceof WorkerSheetConflict) ||
          err.message !== 'Baris pesanan belum ditemukan di spreadsheet.') throw err;
    }
  }
  const date = toWibDateString(order.created_at);
  const month = date ? Number(date.slice(5, 7)) : 0;
  const hintNoOrder = field === 'work_order' ? cleanWorkerValue(value).toUpperCase() : undefined;
  if (!located && month) {
    const monthly = await readMonthlySourceTabs(source.id, primaryTabName, [month]);
    checkedMonthly.push(...monthly);
    for (const tab of monthly) {
      const physicalTab = { ...tab, rows: tab.rows.map(row => ({
        ...row, sourceSheet: tab.sheetName, sourceRow: row.rowNumber,
      })) };
      try {
        located = findAssignmentRow(physicalTab, order, orders, { hintNoOrder });
        matchedTab = physicalTab;
        break;
      } catch (err) {
        if (!(err instanceof WorkerSheetConflict) ||
            err.message !== 'Baris pesanan belum ditemukan di spreadsheet.') throw err;
      }
    }
  }
  if (!located || !matchedTab) {
    matchedTab = primaryTab;
  }
  if (!matchedTab || !source) throw new Error('Spreadsheet bot belum dikonfigurasi.');

  try {
    if (!located) located = findAssignmentRow(matchedTab, order, orders, { hintNoOrder });
  } catch (err) {
    const canFallbackCrossTab =
      err instanceof WorkerSheetConflict &&
      err.message === 'Baris pesanan belum ditemukan di spreadsheet.' &&
      sources().length > 1;
    if (!canFallbackCrossTab) {
      if (err instanceof WorkerSheetConflict && err.message === 'Baris pesanan belum ditemukan di spreadsheet.') {
        throw describeMissingRow();
      }
      throw err;
    }

    const allTabs = await readPrivateWorkerSheets();
    for (const candidateTab of allTabs) {
      if (candidateTab.tabName === primaryTabName) continue;
      try {
        located = findAssignmentRow(candidateTab, order, orders, { hintNoOrder });
        matchedTab = candidateTab;
        source = sources().find(({ tabName }) => tabName === candidateTab.tabName);
        break;
      } catch (otherErr) {
        if (otherErr instanceof WorkerSheetConflict && otherErr.message !== 'Baris pesanan belum ditemukan di spreadsheet.') {
          throw otherErr;
        }
      }
    }
    if (!located || !source) throw describeMissingRow();
  }

  const { rowNumber, cells, cols } = located;
  const index = field === 'worker_id' ? cols.workerIdx : cols.noOrderIdx;
  const oldValue = cleanWorkerValue(cells[index]);
  if (oldValue === value) return;
  const expected = cleanWorkerValue(expectedSheetValue ?? order[field]);
  if (oldValue.toLowerCase() !== expected.toLowerCase()) {
    throw new SheetValueConflict(oldValue);
  }
  const token = await getToken(true);
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${source.id}/values/`;
  const sheetName = (located.sourceSheet || matchedTab.sheetName || 'KELOLADATA').replace(/'/g, "''");
  const physicalRow = located.sourceRow || rowNumber;
  let writeIndex = index;
  let physicalIndices: number[] | undefined;
  if (located.sourceSheet) {
    const physical = await fetchSinglePrivateSheet(source.id, primaryTabName, located.sourceSheet);
    const physicalCols = detectColumns(physical.headers);
    writeIndex = field === 'worker_id' ? physicalCols.workerIdx : physicalCols.noOrderIdx;
    if (writeIndex < 0) throw new Error('Kolom tujuan tidak ditemukan pada tab bulanan.');
    const normalizeHeader = (v: string) => v.toLowerCase().trim().replace(/\s+/g, ' ');
    physicalIndices = matchedTab.headers.map(h => physical.headers.findIndex(p => normalizeHeader(p) === normalizeHeader(h)));
  }
  const rowRange = encodeURIComponent(`'${sheetName}'!A${physicalRow}:Z${physicalRow}`);
  const check = await fetch(base + rowRange, { headers, signal: AbortSignal.timeout(12000) });
  if (!check.ok) throw new Error('Baris spreadsheet gagal dibaca ulang.');
  const rawLive: string[] = (await check.json()).values?.[0]?.map(String) || [];
  const live = physicalIndices ? physicalIndices.map(i => i < 0 ? '' : rawLive[i] || '') : rawLive;
  const trackedColumns = [cols.dateIdx, cols.storeIdx, cols.buyerIdx, cols.linkIdx, cols.qtyIdx, cols.workerIdx, cols.noOrderIdx]
    .filter(column => column >= 0);
  if (trackedColumns.some(column => (live[column] || '') !== (cells[column] || ''))) {
    throw new WorkerSheetConflict('Baris spreadsheet baru berubah. Muat ulang sebelum menyimpan.');
  }
  const range = encodeURIComponent(`'${sheetName}'!${colLetter(writeIndex)}${physicalRow}`);
  const response = await fetch(base + range + '?valueInputOption=RAW&includeValuesInResponse=true', {
    method: 'PUT', headers, body: JSON.stringify({ values: [[value]] }), signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(response.status === 403
    ? 'Akses tulis Google Sheets ditolak. Periksa izin Editor dan proteksi sel.'
    : `Spreadsheet menolak penyimpanan (HTTP ${response.status}).`);
  if ((await response.json()).updatedData?.values?.[0]?.[0] !== value) {
    throw new Error('Spreadsheet belum mengonfirmasi perubahan.');
  }
}

