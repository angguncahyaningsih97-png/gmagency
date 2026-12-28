import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { findAssignmentRow, readPrivateWorkerSheets, SheetValueConflict, WorkerSheetConflict, writePrivateAssignment } from '../server/privateWorkerSheets';
import type { ExistingOrderRecord } from '../server/reportSosmedImport';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.GOOGLE_SERVICE_ACCOUNT_KEY = JSON.stringify({
  client_email: 'test@example.org',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
});
process.env.WORKER_BOT_SOSMED_SHEET_ID = 'test-sheet';
delete process.env.WORKER_BOT_WA_SHEET_ID;

const order: ExistingOrderRecord = {
  id: 'test-order', order_type: 'REPORT_ALL_SOSMED', store_name: 'NA', buyer_name: 'Chris3',
  service_type: 'Example', quantity: 334, target_link: 'https://example.org/a',
  formatted_text: '', created_at: '2026-12-27T12:00:00+07:00',
  worker_id: 'branden', work_order: 'NA498',
};
const headers = ['Tanggal', 'No Order', 'Nama Toko', 'Nama Klien', 'Link Target', 'Jasa', 'Order', 'Worker'];
const row = ['2026-12-27', 'NA498', 'NA', 'Chris3', 'https://example.org/a', 'Example', '334', 'branden'];

function mockSheets(options: { fallback?: boolean; changed?: boolean; denied?: boolean } = {}) {
  const calls: Array<{ url: string; method: string }> = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = decodeURIComponent(String(input));
    const method = init?.method || 'GET';
    calls.push({ url, method });
    if (url.includes('oauth2.googleapis.com')) return Response.json({ access_token: 'test-token', expires_in: 3600 });
    if (method === 'PUT') {
      if (options.denied) return Response.json({}, { status: 403 });
      return Response.json({ updatedData: { values: [[JSON.parse(String(init?.body)).values[0][0]]] } });
    }
    if (options.fallback && url.includes("'KELOLADATA'")) return Response.json({}, { status: 400 });
    if (url.includes('A2:Z2')) {
      const live = [...row];
      if (options.changed) live[7] = 'Dana';
      return Response.json({ values: [live] });
    }
    return Response.json({ values: [headers, row] });
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = original; } };
}

test('writes the matched worker cell on the actual fallback tab', async () => {
  const mock = mockSheets({ fallback: true });
  try {
    await writePrivateAssignment(order, [order], 'worker_id', 'Romo');
    const put = mock.calls.find(call => call.method === 'PUT');
    assert.ok(put?.url.includes("'REPORT ALL SOSMED'!H2"));
  } finally { mock.restore(); }
});

test('requires explicit confirmation when the sheet differs from the web', async () => {
  const mock = mockSheets();
  const webOrder = { ...order, worker_id: 'Romo' };
  try {
    await assert.rejects(writePrivateAssignment(webOrder, [webOrder], 'worker_id', 'Romo'),
      error => error instanceof SheetValueConflict && error.currentValue === 'branden');
    assert.equal(mock.calls.filter(call => call.method === 'PUT').length, 0);
    await writePrivateAssignment(webOrder, [webOrder], 'worker_id', 'Romo', 'branden');
    assert.equal(mock.calls.filter(call => call.method === 'PUT').length, 1);
  } finally { mock.restore(); }
});

test('does not overwrite a row changed during the write', async () => {
  const mock = mockSheets({ changed: true });
  try {
    await assert.rejects(writePrivateAssignment(order, [order], 'worker_id', 'Romo'), WorkerSheetConflict);
    assert.equal(mock.calls.filter(call => call.method === 'PUT').length, 0);
  } finally { mock.restore(); }
});

test('reports Google write permission failures', async () => {
  const mock = mockSheets({ denied: true });
  try {
    await assert.rejects(writePrivateAssignment(order, [order], 'worker_id', 'Romo'), /Akses tulis Google Sheets ditolak/);
  } finally { mock.restore(); }
});

test('uses the physical monthly row when KELOLADATA contains a broken reference', async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; method: string }> = [];
  const monthlyHeaders = [...headers];
  const monthlyRow = [...row];
  [monthlyHeaders[6], monthlyHeaders[7]] = [monthlyHeaders[7], monthlyHeaders[6]];
  [monthlyRow[6], monthlyRow[7]] = [monthlyRow[7], monthlyRow[6]];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = decodeURIComponent(String(input));
    const method = init?.method || 'GET';
    calls.push({ url, method });
    if (url.includes('oauth2.googleapis.com')) return Response.json({ access_token: 'test-token', expires_in: 3600 });
    if (method === 'PUT') return Response.json({ updatedData: { values: [['Romo']] } });
    if (url.includes('?fields=sheets')) return Response.json({ sheets: [{ properties: { title: 'Desember' } }] });
    if (url.includes("'KELOLADATA'")) return Response.json({ values: [headers, ['#REF!']] });
    if (url.includes("'Desember'!A2:Z2")) return Response.json({ values: [monthlyRow] });
    if (url.includes("'Desember'!")) return Response.json({ values: [monthlyHeaders, monthlyRow] });
    throw new Error('Unexpected request');
  }) as typeof fetch;
  try {
    const [tab] = await readPrivateWorkerSheets(order.order_type);
    assert.equal(tab.rows[0].sourceSheet, 'Desember');
    await writePrivateAssignment(order, [order], 'worker_id', 'Romo');
    assert.ok(calls.some(call => call.method === 'PUT' && call.url.includes("'Desember'!G2")));
  } finally { globalThis.fetch = original; }
});

test('matches a unique order number with corroborating details despite a date discrepancy', () => {
  const tab = { tabName: 'REPORT ALL SOSMED', headers, rows: [{ rowNumber: 459, cells: [...row] }] };
  tab.rows[0].cells[0] = '2026-12-25';
  assert.equal(findAssignmentRow(tab, order, [order]).rowNumber, 459);
  const duplicate = { ...tab, rows: [...tab.rows, { rowNumber: 460, cells: [...tab.rows[0].cells] }] };
  assert.throws(() => findAssignmentRow(duplicate, order, [order]), WorkerSheetConflict);
});

test('reads and writes the Database master when monthly and aggregate tabs lag', async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; method: string }> = [];
  const masterRows = [headers, ...Array.from({ length: 4287 }, () => []), row];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = decodeURIComponent(String(input));
    const method = init?.method || 'GET';
    calls.push({ url, method });
    if (url.includes('oauth2.googleapis.com')) return Response.json({ access_token: 'test-token', expires_in: 3600 });
    if (url.includes('?fields=sheets')) return Response.json({ sheets: ['Database', 'Desember', 'KELOLADATA'].map(title => ({ properties: { title } })) });
    if (method === 'PUT') return Response.json({ updatedData: { values: [['Romo']] } });
    if (url.includes("'Database'!A4289:Z4289")) return Response.json({ values: [row] });
    if (url.includes("'Database'!A1:Z")) return Response.json({ values: masterRows });
    throw new Error('Unexpected request: ' + url);
  }) as typeof fetch;
  try {
    const [tab] = await readPrivateWorkerSheets(order.order_type);
    assert.equal(tab.rows.at(-1)?.sourceSheet, 'Database');
    await writePrivateAssignment(order, [order], 'worker_id', 'Romo');
    assert.ok(calls.some(call => call.method === 'PUT' && call.url.includes("'Database'!H4289")));
  } finally { globalThis.fetch = original; }
});
