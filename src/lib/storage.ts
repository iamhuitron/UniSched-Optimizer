import type { ScheduleDataset, Subject } from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ManualSavedState {
  picks: Record<string, string>;
  customSubjects: Subject[];
}

export interface SavedSession {
  dataset: ScheduleDataset;
  mode: 'auto' | 'manual';
}

const SESSION_KEY = 'unisched:session:v1';
const MANUAL_PREFIX = 'unisched:manual:v1:';
const MAX_STORED_CHARS = 500_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidTimeBlock(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value.day === 'number' &&
    Number.isInteger(value.day) &&
    value.day >= 0 &&
    value.day <= 6 &&
    typeof value.start === 'string' &&
    typeof value.end === 'string' &&
    (value.room === undefined || typeof value.room === 'string')
  );
}

function isValidSubject(value: unknown): value is Subject {
  if (!isRecord(value)) return false;
  if (typeof value.code !== 'string' || typeof value.name !== 'string') return false;
  if (!Array.isArray(value.sections)) return false;
  return value.sections.every((sec) => {
    if (!isRecord(sec) || typeof sec.id !== 'string' || !Array.isArray(sec.blocks)) return false;
    if (sec.professor !== undefined && typeof sec.professor !== 'string') return false;
    return sec.blocks.every(isValidTimeBlock);
  });
}

function isValidDataset(value: unknown): value is ScheduleDataset {
  if (!isRecord(value)) return false;
  if (typeof value.institution !== 'string' || !Array.isArray(value.subjects)) return false;
  return value.subjects.every(isValidSubject);
}

export function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function datasetStorageKey(dataset: Pick<ScheduleDataset, 'institution' | 'program' | 'term' | 'sourceFile'>): string {
  const parts = [dataset.institution, dataset.program ?? '', dataset.term ?? '', dataset.sourceFile ?? ''];
  return `${MANUAL_PREFIX}${parts.join('|').toLowerCase()}`;
}

export function loadManualState(storage: StorageLike | null, key: string): ManualSavedState {
  if (!storage) return { picks: {}, customSubjects: [] };
  try {
    const raw = storage.getItem(key);
    if (!raw) return { picks: {}, customSubjects: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { picks: {}, customSubjects: [] };

    const picksValid =
      isRecord(parsed.picks) && Object.values(parsed.picks).every((v) => typeof v === 'string');
    const customValid =
      Array.isArray(parsed.customSubjects) && parsed.customSubjects.every(isValidSubject);

    if (!picksValid || !customValid) return { picks: {}, customSubjects: [] };
    return {
      picks: parsed.picks as Record<string, string>,
      customSubjects: parsed.customSubjects as Subject[],
    };
  } catch {
    return { picks: {}, customSubjects: [] };
  }
}

export function saveManualState(storage: StorageLike | null, key: string, state: ManualSavedState): void {
  if (!storage) return;
  try {
    const serialized = JSON.stringify(state);
    if (serialized.length > MAX_STORED_CHARS) return;
    storage.setItem(key, serialized);
  } catch {
    // Ignore quota or restricted-storage errors so UI state stays usable.
  }
}

export function clearManualState(storage: StorageLike | null, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage removal errors.
  }
}

export function loadSession(storage: StorageLike | null): SavedSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.mode !== 'auto' && parsed.mode !== 'manual') return null;
    if (!isValidDataset(parsed.dataset)) return null;
    return { dataset: parsed.dataset, mode: parsed.mode };
  } catch {
    return null;
  }
}

export function saveSession(storage: StorageLike | null, session: SavedSession): void {
  if (!storage) return;
  try {
    const serialized = JSON.stringify(session);
    if (serialized.length > MAX_STORED_CHARS) return;
    storage.setItem(SESSION_KEY, serialized);
  } catch {
    // Ignore quota or restricted-storage errors.
  }
}

export function clearSession(storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage removal errors.
  }
}
