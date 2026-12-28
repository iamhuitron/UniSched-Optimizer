import { describe, expect, it } from 'vitest';
import {
  clearManualState,
  clearSession,
  datasetStorageKey,
  loadManualState,
  loadSession,
  saveManualState,
  saveSession,
  type StorageLike,
} from './storage';
import type { ScheduleDataset, Subject } from './types';

function makeMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

const sampleDataset: ScheduleDataset = {
  institution: 'UNAM FES Cuautitlan',
  program: 'Informatica',
  term: '2026-1',
  subjects: [
    {
      code: '301',
      name: 'Calculo',
      sections: [{ id: '1301', blocks: [{ day: 0, start: '07:00', end: '09:00' }] }],
    },
  ],
};

const customSubject: Subject = {
  code: 'CUSTOM-1',
  name: 'Ingles',
  sections: [{ id: 'A1', blocks: [{ day: 2, start: '10:00', end: '12:00' }] }],
};

describe('storage', () => {
  it('saves, loads, and clears manual builder state per dataset key', () => {
    const storage = makeMemoryStorage();
    const keyA = datasetStorageKey(sampleDataset);
    const keyB = datasetStorageKey({ ...sampleDataset, term: '2026-2' });

    expect(keyA).not.toBe(keyB);
    saveManualState(storage, keyA, { picks: { '301': '1301' }, customSubjects: [customSubject] });

    expect(loadManualState(storage, keyA)).toEqual({
      picks: { '301': '1301' },
      customSubjects: [customSubject],
    });
    expect(loadManualState(storage, keyB)).toEqual({ picks: {}, customSubjects: [] });

    clearManualState(storage, keyA);
    expect(loadManualState(storage, keyA)).toEqual({ picks: {}, customSubjects: [] });
  });

  it('returns empty defaults for corrupt JSON or invalid shapes', () => {
    const storage = makeMemoryStorage();
    const key = datasetStorageKey(sampleDataset);
    storage.setItem(key, '{not-json');
    expect(loadManualState(storage, key)).toEqual({ picks: {}, customSubjects: [] });

    storage.setItem(key, JSON.stringify({ picks: { '301': 123 }, customSubjects: ['bad'] }));
    expect(loadManualState(storage, key)).toEqual({ picks: {}, customSubjects: [] });
  });

  it('saves, loads, and clears active session safely', () => {
    const storage = makeMemoryStorage();
    saveSession(storage, { dataset: sampleDataset, mode: 'manual' });
    expect(loadSession(storage)).toEqual({ dataset: sampleDataset, mode: 'manual' });

    clearSession(storage);
    expect(loadSession(storage)).toBeNull();
  });

  it('swallows storage exceptions without throwing', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };

    expect(() => saveManualState(broken, 'k', { picks: {}, customSubjects: [] })).not.toThrow();
    expect(loadManualState(broken, 'k')).toEqual({ picks: {}, customSubjects: [] });
    expect(() => saveSession(broken, { dataset: sampleDataset, mode: 'auto' })).not.toThrow();
    expect(loadSession(broken)).toBeNull();
  });

  it('skips persisting oversized sessions', () => {
    const storage = makeMemoryStorage();
    const huge: ScheduleDataset = {
      ...sampleDataset,
      institution: 'X'.repeat(600_000),
    };
    saveSession(storage, { dataset: huge, mode: 'auto' });
    expect(loadSession(storage)).toBeNull();
  });
});
