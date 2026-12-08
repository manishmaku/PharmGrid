import type { Facility, InventoryBatch, Medicine } from '../types/supply';

export interface ImportResult {
  ok: true;
  batches: InventoryBatch[];
  count: number;
}

export interface ImportError {
  ok: false;
  error: string;
}

export function buildSampleInventoryCsv(): string {
  return [
    'facilityId,medicineId,lotNumber,quantity,daysUntilExpiry',
    'FAC-A,MED-X,EPX-4104,5,68',
    'FAC-B,MED-X,EPX-3901,60,24',
    'FAC-B,MED-X,EPX-4210,40,112',
    'FAC-C,MED-X,EPX-4088,20,82',
    'FAC-A,MED-Y,CEF-8812,50,26',
    'FAC-B,MED-Y,CEF-8921,10,54',
    'FAC-C,MED-Z,INS-1970,70,29',
    'FAC-B,MED-Z,INS-2189,15,48',
  ].join('\n');
}

export function parseInventoryImport(
  rawText: string,
  facilities: Facility[],
  medicines: Medicine[],
): ImportResult | ImportError {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: 'File is empty.' };
  }
  if (trimmed.length > 200_000) {
    return { ok: false, error: 'File exceeds 200 KB limit.' };
  }

  const validFacilityIds = new Set(facilities.map((f) => f.id));
  const validMedicineIds = new Set(medicines.map((m) => m.id));
  const parsed: InventoryBatch[] = [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed) as unknown;
      const rows = Array.isArray(json)
        ? json
        : typeof json === 'object' && json !== null && Array.isArray((json as { batches?: unknown }).batches)
          ? (json as { batches: unknown[] }).batches
          : null;
      if (!rows) {
        return { ok: false, error: 'JSON must be an array or { "batches": [...] }.' };
      }

      for (let i = 0; i < Math.min(rows.length, 200); i += 1) {
        const row = rows[i] as Record<string, unknown>;
        if (!row || typeof row !== 'object') continue;
        const facId = String(row.facilityId ?? '').trim().toUpperCase();
        const medId = String(row.medicineId ?? '').trim().toUpperCase();
        const lot = String(row.lotNumber ?? `LOT-${i + 1}`).trim().slice(0, 24);
        const qty = Number(row.quantity);
        const exp = Number(row.daysUntilExpiry);

        if (!validFacilityIds.has(facId) || !validMedicineIds.has(medId)) continue;
        if (!Number.isFinite(qty) || qty < 0 || qty > 10_000) continue;
        if (!Number.isFinite(exp) || exp < 1 || exp > 1000) continue;

        parsed.push({
          id: `IMP-${i + 1}-${facId}-${medId}`,
          facilityId: facId,
          medicineId: medId,
          lotNumber: lot || `LOT-${i + 1}`,
          quantity: Math.round(qty),
          daysUntilExpiry: Math.round(exp),
        });
      }
    } catch {
      return { ok: false, error: 'Invalid JSON syntax.' };
    }
  } else {
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      return { ok: false, error: 'CSV needs a header row and at least 1 stock row.' };
    }

    const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const idxFac = header.indexOf('facilityid');
    const idxMed = header.indexOf('medicineid');
    const idxLot = header.indexOf('lotnumber');
    const idxQty = header.indexOf('quantity');
    const idxExp = header.indexOf('daysuntilexpiry');

    if (idxFac < 0 || idxMed < 0 || idxQty < 0 || idxExp < 0) {
      return {
        ok: false,
        error: 'CSV header must include facilityId,medicineId,quantity,daysUntilExpiry.',
      };
    }

    for (let i = 1; i < Math.min(lines.length, 201); i += 1) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const facId = (cols[idxFac] ?? '').toUpperCase();
      const medId = (cols[idxMed] ?? '').toUpperCase();
      const lot = (idxLot >= 0 ? cols[idxLot] : `LOT-${i}`) || `LOT-${i}`;
      const qty = Number(cols[idxQty]);
      const exp = Number(cols[idxExp]);

      if (!validFacilityIds.has(facId) || !validMedicineIds.has(medId)) continue;
      if (!Number.isFinite(qty) || qty < 0 || qty > 10_000) continue;
      if (!Number.isFinite(exp) || exp < 1 || exp > 1000) continue;

      parsed.push({
        id: `IMP-${i}-${facId}-${medId}`,
        facilityId: facId,
        medicineId: medId,
        lotNumber: lot.slice(0, 24),
        quantity: Math.round(qty),
        daysUntilExpiry: Math.round(exp),
      });
    }
  }

  if (parsed.length === 0) {
    return {
      ok: false,
      error: 'No valid stock rows matched (check FAC-A/B/C and MED-X/Y/Z/H/M/S/O IDs).',
    };
  }

  return { ok: true, batches: parsed, count: parsed.length };
}
