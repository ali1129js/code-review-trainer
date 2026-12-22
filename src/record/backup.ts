import { z } from "zod";
import {
  BACKUP_PREFIX,
  RECORD_KEY,
  migrateV1,
  recordV1Schema,
  recordV2Schema,
  type LoadedRecord,
  type WeakSpotRecord,
} from "./record";

export const BACKUP_FORMAT = "code-review-trainer-record" as const;
export const BACKUP_VERSION = 1 as const;

export const recordBackupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.iso.datetime(),
  record: z.union([recordV2Schema, recordV1Schema]),
});

export type RecordBackup = z.infer<typeof recordBackupSchema>;

export function serializeRecordBackup(record: WeakSpotRecord, now: Date = new Date()): string {
  const envelope: RecordBackup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    record,
  };
  return JSON.stringify(envelope, null, 2);
}

export type ParseBackupResult = { ok: true; record: WeakSpotRecord } | { ok: false; error: string };

export function parseRecordBackup(raw: string): ParseBackupResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  const parsed = recordBackupSchema.safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const detail = issue
      ? `${issue.path.join(".") || "root"}: ${issue.message}`
      : "Invalid backup format.";
    return { ok: false, error: `Backup format is not valid (${detail}).` };
  }

  const rec = parsed.data.record;
  const migrated: WeakSpotRecord = rec.version === 1 ? migrateV1(rec) : rec;
  return { ok: true, record: migrated };
}

export type ImportBackupResult =
  { ok: true; record: WeakSpotRecord; backupKey?: string } | { ok: false; error: string };

/**
 * Validates and imports a weak-spot backup JSON string.
 * Never wipes existing data on bad JSON; copies any existing stored record to a
 * timestamped backup key before replacing RECORD_KEY.
 */
export function importRecordBackup(
  loaded: LoadedRecord,
  raw: string,
  storage: Storage = localStorage,
  now: Date = new Date(),
): ImportBackupResult {
  const parsed = parseRecordBackup(raw);
  if (!parsed.ok) return parsed;

  if (loaded.status === "read-only") {
    return {
      ok: false,
      error: "Storage is read-only for this visit; existing record was not changed.",
    };
  }

  let existing: string | null;
  try {
    existing = storage.getItem(RECORD_KEY);
  } catch {
    return { ok: false, error: "Could not read existing record from storage." };
  }

  let backupKey: string | undefined;
  if (existing !== null) {
    backupKey = `${BACKUP_PREFIX}pre-import.${now.toISOString()}`;
    try {
      storage.setItem(backupKey, existing);
    } catch {
      return {
        ok: false,
        error: "Could not back up existing record before importing; nothing was changed.",
      };
    }
  }

  try {
    storage.setItem(RECORD_KEY, JSON.stringify(parsed.record));
  } catch {
    return { ok: false, error: "Could not save imported record to storage." };
  }

  return backupKey
    ? { ok: true, record: parsed.record, backupKey }
    : { ok: true, record: parsed.record };
}

export function downloadRecordBackup(record: WeakSpotRecord, now: Date = new Date()): void {
  const json = serializeRecordBackup(record, now);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const day = now.toISOString().slice(0, 10);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `code-review-trainer-record-${day}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsText(file);
  });
}
