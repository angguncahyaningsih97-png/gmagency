import React, { useId, useState } from 'react';
import { Check, LoaderCircle, Pencil, X } from 'lucide-react';
import { dbSaveSheetAssignment, SheetAssignmentConflict } from '../lib/supabase';
import { toast } from '../utils/toast';

const workerOptions = ['branden', 'rehhh', 'Rembo|| GM', 'Dana', 'bunga', 'Romo'];

interface Props {
  orderId: string;
  field: 'worker_id' | 'work_order';
  value?: string;
  disabled?: boolean;
  onSaved: (value: string) => void;
}

export function SheetAssignmentField({ orderId, field, value, disabled, onSaved }: Props) {
  const listId = useId();
  const current = value?.trim() || '';
  const actual = /^(?:[-–—]+|null|none|undefined|n\/a|menunggu take)$/i.test(current) ? '' : current;
  const isNumber = field === 'work_order';
  const label = isNumber ? 'No Order' : 'Worker';
  const editable = !disabled;
  const [draft, setDraft] = useState<string | null>(null);
  const [original, setOriginal] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [syncNote, setSyncNote] = useState('');
  const [conflictingValue, setConflictingValue] = useState<string | null>(null);
  const canSave = Boolean(draft?.trim());

  async function save(event?: React.FormEvent, expectedSheetValue?: string) {
    event?.preventDefault();
    if (saving || !draft || !canSave) return;
    setSaving(true);
    setError('');
    setSyncNote('');
    setConflictingValue(null);
    try {
      const result = await dbSaveSheetAssignment(orderId, field, draft.trim(), original, expectedSheetValue);
      onSaved(result.value);
      if (result.syncedToSheet) {
        toast.success(`${label} berhasil disimpan di web dan Google Sheets.`);
      } else {
        const note = result.sheetNote || 'Tersimpan di web, sinkronisasi Sheet belum dikonfirmasi.';
        setSyncNote(note);
        toast.warn(note);
      }
      setDraft(null);
    } catch (err) {
      if (err instanceof SheetAssignmentConflict) {
        setConflictingValue(err.sheetValue);
      } else {
        const message = err instanceof Error ? err.message : 'Gagal menyimpan perubahan.';
        setError(message);
        toast.error(message);
      }
    } finally {
      setSaving(false);
    }
  }

  if (draft !== null && editable) {
    return (
      <form onSubmit={event => void save(event)} aria-busy={saving} className="space-y-1 text-left">
        <div className="flex items-center gap-1">
          {isNumber ? (
            <input autoFocus aria-label={label} value={draft} onChange={e => { setDraft(e.target.value); setConflictingValue(null); }}
              disabled={saving} maxLength={100} required placeholder="Isi No Order"
              className="w-24 rounded border border-indigo-300 bg-white px-1.5 py-1 text-[10px] text-slate-900 placeholder:text-slate-400"/>
          ) : (
            <>
              <input autoFocus list={listId} aria-label={label} value={draft} onChange={e => { setDraft(e.target.value); setConflictingValue(null); }}
                disabled={saving} maxLength={100} required placeholder="Pilih / ketik"
                className="w-28 min-w-0 rounded border border-indigo-300 bg-white px-1.5 py-1 text-[10px] text-slate-900 placeholder:text-slate-400"/>
              <datalist id={listId}>
                {workerOptions.map(worker => <option key={worker} value={worker} />)}
              </datalist>
            </>
          )}
          <button aria-label={`Simpan ${label}`} type="submit" disabled={saving || !canSave} className="p-1 text-emerald-700 disabled:opacity-50 cursor-pointer">
            {saving ? <LoaderCircle className="h-3.5 w-3.5 animate-spin"/> : <Check className="h-3.5 w-3.5"/>}
          </button>
          <button aria-label="Batal" type="button" disabled={saving} onClick={() => setDraft(null)} className="p-1 text-slate-500 cursor-pointer">
            <X className="h-3.5 w-3.5"/>
          </button>
        </div>
        {saving && <p role="status" className="text-[10px] text-slate-500">Menyimpan ke Sheet…</p>}
        {error && <p role="alert" className="max-w-40 whitespace-normal text-[10px] text-red-700">{error}</p>}
        {conflictingValue !== null && (
          <div role="alert" className="max-w-48 space-y-1 text-[10px] text-amber-800">
            <p>Sheet saat ini berisi “{conflictingValue || 'kosong'}”. Ganti dengan “{draft.trim()}”?</p>
            <button type="button" disabled={saving} onClick={() => void save(undefined, conflictingValue)}
              className="rounded bg-amber-100 px-2 py-1 font-semibold">
              Ganti di Sheet
            </button>
          </div>
        )}
      </form>
    );
  }

  const display = actual || (isNumber ? 'Isi No Order' : 'Menunggu Take');
  const style = `inline-flex max-w-40 items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold cursor-pointer ${
    actual ? 'border-slate-200 bg-slate-50 text-slate-800' : 'border-amber-200 bg-amber-50 text-amber-800'
  }`;
  return editable ? (
    <div className="inline-flex flex-col items-start gap-0.5">
      <button type="button" className={style} aria-label={`Edit ${label}`}
        onClick={() => { setError(''); setSyncNote(''); setOriginal(actual); setDraft(actual); }}>
        <span className="truncate">{display}</span><Pencil className="h-2.5 w-2.5 shrink-0"/>
      </button>
      {syncNote && (
        <span title={syncNote} className="max-w-40 truncate text-[9px] text-slate-500">
          Tersimpan di web
        </span>
      )}
    </div>
  ) : <span className={style}>{actual || (isNumber ? 'Belum tersinkron' : 'Menunggu Take')}</span>;
}
