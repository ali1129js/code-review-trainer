import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  importRecordBackup,
  parseRecordBackup,
  serializeRecordBackup,
} from "../record/backup";
import {
  BACKUP_PREFIX,
  RECORD_KEY,
  emptyRecord,
  type LoadedRecord,
  type WeakSpotRecord,
} from "../record/record";
import { WeakSpots } from "../record/WeakSpots";

const SAMPLE_RECORD: WeakSpotRecord = {
  version: 2,
  categories: {
    security: { attempts: 3, correct: 1, points: 4, max: 9 },
    correctness: { attempts: 2, correct: 2, points: 6, max: 6 },
  },
  seen: { "sec-01": "2026-12-20T10:00:00.000Z" },
  history: [
    {
      id: "sec-01",
      category: "security",
      at: "2026-12-20T10:00:00.000Z",
      ok: false,
    },
  ],
};

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("weak-spot record backup (CRT-15)", () => {
  it("serializes and parses a versioned v2 backup envelope", () => {
    const fixedNow = new Date("2026-12-22T12:00:00.000Z");
    const raw = serializeRecordBackup(SAMPLE_RECORD, fixedNow);
    const parsedObj = JSON.parse(raw) as Record<string, unknown>;
    expect(parsedObj.format).toBe(BACKUP_FORMAT);
    expect(parsedObj.version).toBe(BACKUP_VERSION);
    expect(parsedObj.exportedAt).toBe("2026-12-22T12:00:00.000Z");

    const parsed = parseRecordBackup(raw);
    expect(parsed).toEqual({ ok: true, record: SAMPLE_RECORD });
  });

  it("migrates a v1 record inside a versioned backup envelope", () => {
    const v1Envelope = JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: "2026-12-22T12:00:00.000Z",
      record: {
        version: 1,
        categories: { security: { right: 1, wrong: 2 } },
      },
    });
    const parsed = parseRecordBackup(v1Envelope);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.record.version).toBe(2);
      expect(parsed.record.categories.security).toEqual({
        attempts: 3,
        correct: 1,
        points: 1,
        max: 3,
      });
    }
  });

  it("rejects malformed JSON and invalid envelopes without wiping storage", () => {
    const existing = JSON.stringify(SAMPLE_RECORD);
    localStorage.setItem(RECORD_KEY, existing);
    const loaded: LoadedRecord = { record: SAMPLE_RECORD, status: "ok" };

    const badJson = importRecordBackup(loaded, "{ broken");
    expect(badJson.ok).toBe(false);
    expect(localStorage.getItem(RECORD_KEY)).toBe(existing);

    const badEnvelope = importRecordBackup(loaded, JSON.stringify({ format: "wrong", version: 1 }));
    expect(badEnvelope.ok).toBe(false);
    expect(localStorage.getItem(RECORD_KEY)).toBe(existing);
  });

  it("backs up existing stored record before replacing on import", () => {
    const existing = JSON.stringify(emptyRecord());
    localStorage.setItem(RECORD_KEY, existing);
    const loaded: LoadedRecord = { record: emptyRecord(), status: "ok" };
    const fixedNow = new Date("2026-12-22T15:00:00.000Z");

    const raw = serializeRecordBackup(SAMPLE_RECORD, fixedNow);
    const result = importRecordBackup(loaded, raw, localStorage, fixedNow);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.backupKey).toBe(`${BACKUP_PREFIX}pre-import.2026-12-22T15:00:00.000Z`);
      expect(localStorage.getItem(result.backupKey!)).toBe(existing);
      expect(JSON.parse(localStorage.getItem(RECORD_KEY) ?? "{}")).toEqual(SAMPLE_RECORD);
    }
  });

  it("aborts import and preserves existing data when pre-import backup write fails", () => {
    const existing = JSON.stringify(SAMPLE_RECORD);
    const store = new Map<string, string>([[RECORD_KEY, existing]]);
    const failingStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (k.startsWith(BACKUP_PREFIX)) throw new Error("QuotaExceededError");
        store.set(k, v);
      },
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      length: store.size,
    } as Storage;

    const loaded: LoadedRecord = { record: SAMPLE_RECORD, status: "ok" };
    const raw = serializeRecordBackup(emptyRecord());
    const result = importRecordBackup(loaded, raw, failingStorage);

    expect(result.ok).toBe(false);
    expect(store.get(RECORD_KEY)).toBe(existing);
  });

  it("exports and imports through the WeakSpots UI controls", async () => {
    const user = userEvent.setup();
    const onImport = vi.fn();
    let capturedBlob: Blob | null = null;
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockImplementation((obj) => {
      capturedBlob = obj as Blob;
      return "blob:crt-backup";
    });
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const loaded: LoadedRecord = { record: SAMPLE_RECORD, status: "ok" };
    render(<WeakSpots loaded={loaded} record={SAMPLE_RECORD} onImport={onImport} />);

    await user.click(screen.getByRole("button", { name: "Export JSON" }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:crt-backup");
    expect(screen.getByRole("status")).toHaveTextContent(/backup downloaded/i);
    expect(capturedBlob).not.toBeNull();

    // Import invalid JSON shows alert and does not call onImport
    const fileInput = screen.getByLabelText("Import weak-spot backup JSON");
    const badFile = new File(["not json"], "bad.json", { type: "application/json" });
    await user.upload(fileInput, badFile);
    expect(await screen.findByRole("alert")).toHaveTextContent(/not valid JSON/i);
    expect(onImport).not.toHaveBeenCalled();

    // Import valid JSON calls onImport and shows status
    const validRaw = serializeRecordBackup(SAMPLE_RECORD);
    const validFile = new File([validRaw], "backup.json", { type: "application/json" });
    await user.upload(fileInput, validFile);
    expect(await screen.findByRole("status")).toHaveTextContent(/Backup imported/i);
    expect(onImport).toHaveBeenCalledWith(SAMPLE_RECORD);
  });
});
