import { describe, expect, it } from 'vitest';
import { solve } from './solver';
import { blocksOverlap, computeGapMinutes, maxDailyGapMinutes } from './time';
import type { ScheduleDataset, Subject } from './types';
import fixture from '../../fixtures/fes-cuautitlan-3er-semestre.json';

const dataset = fixture as ScheduleDataset;
const coreSubjects: Subject[] = dataset.subjects.filter((s) => s.code !== '8001');

function assertNoInternalOverlap(option: ReturnType<typeof solve>[number]) {
  const blocks = option.sections.flatMap((c) => c.section.blocks);
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      expect(blocksOverlap(blocks[i]!, blocks[j]!)).toBe(false);
    }
  }
}

describe('solve', () => {
  it('returns only conflict-free combinations', () => {
    const options = solve(coreSubjects, { maxResults: 20 });
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) assertNoInternalOverlap(option);
  });

  it('covers every required subject exactly once per option', () => {
    const options = solve(coreSubjects, { maxResults: 5 });
    for (const option of options) {
      const codes = option.sections.map((s) => s.subjectCode).sort();
      expect(codes).toEqual(['300', '301', '302', '303', '304', '305']);
    }
  });

  it('finds the pure-morning combo (all sections from grupo 1301) as a valid option', () => {
    const options = solve(coreSubjects, { latestEnd: '15:00', maxResults: 50 });
    const pure1301 = options.find((o) => o.sections.every((s) => s.section.id === '1301'));
    expect(pure1301).toBeDefined();
  });

  it('returns no options when a hard filter makes every section of some subject infeasible', () => {
    const options = solve(coreSubjects, { earliestStart: '15:00', maxResults: 50 });
    expect(options).toEqual([]);
  });

  it('respects a hard daysOff constraint (no Saturday)', () => {
    const options = solve(coreSubjects, { daysOff: [5], maxResults: 50 });
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      const usesSaturday = option.sections.some((s) => s.section.blocks.some((b) => b.day === 5));
      expect(usesSaturday).toBe(false);
    }
  });

  it('mixes sections from different groups when that is the only way to satisfy the constraints', () => {
    const options = solve(coreSubjects, { daysOff: [5], maxResults: 50 });
    const crossGroup = options.find((o) => new Set(o.sections.map((s) => s.section.id)).size > 1);
    expect(crossGroup).toBeDefined();
  });

  it('returns an empty array when a required subject has no offered sections', () => {
    const broken: Subject[] = [
      ...coreSubjects,
      { code: '999', name: 'Materia inexistente', sections: [] },
    ];
    const options = solve(broken, { requiredSubjectCodes: [...broken.map((s) => s.code)] });
    expect(options).toEqual([]);
  });

  it('ranks tighter, more compact schedules above ones with bigger gaps', () => {
    const options = solve(coreSubjects, { maxResults: 50 });
    for (let i = 1; i < options.length; i++) {
      expect(options[i - 1]!.score).toBeGreaterThanOrEqual(options[i]!.score);
    }
  });

  it('can include the optional 0-credit activity without breaking anything', () => {
    const withActivity = [...coreSubjects, dataset.subjects.find((s) => s.code === '8001')!];
    const options = solve(withActivity, { maxResults: 10 });
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) assertNoInternalOverlap(option);
  });

  it('allows back-to-back classes without them conflicting', () => {
    const edgeCaseSubjects: Subject[] = [
      {
        code: 'A',
        name: 'A',
        sections: [{ id: '1', blocks: [{ day: 1, start: '10:00', end: '11:00' }] }],
      },
      {
        code: 'B',
        name: 'B',
        sections: [{ id: '1', blocks: [{ day: 1, start: '11:00', end: '12:00' }] }],
      },
    ];
    const options = solve(edgeCaseSubjects);
    expect(options.length).toBe(1);
    expect(options[0]!.sections.length).toBe(2);
  });

  it('detects full containment overlaps as conflicts', () => {
    const edgeCaseSubjects: Subject[] = [
      {
        code: 'A',
        name: 'A',
        sections: [{ id: '1', blocks: [{ day: 1, start: '09:00', end: '12:00' }] }],
      },
      {
        code: 'B',
        name: 'B',
        sections: [{ id: '1', blocks: [{ day: 1, start: '10:00', end: '11:00' }] }],
      },
    ];
    const options = solve(edgeCaseSubjects);
    expect(options.length).toBe(0);
  });

  it('prunes sections with internal conflicts early', () => {
    const edgeCaseSubjects: Subject[] = [
      {
        code: 'A',
        name: 'A',
        sections: [
          {
            id: '1',
            blocks: [
              { day: 1, start: '09:00', end: '11:00' },
              { day: 1, start: '10:00', end: '12:00' },
            ],
          },
        ],
      },
    ];
    const options = solve(edgeCaseSubjects);
    expect(options.length).toBe(0);
  });

  it('allows identical times on different days', () => {
    const edgeCaseSubjects: Subject[] = [
      {
        code: 'A',
        name: 'A',
        sections: [{ id: '1', blocks: [{ day: 1, start: '10:00', end: '11:00' }] }],
      },
      {
        code: 'B',
        name: 'B',
        sections: [{ id: '1', blocks: [{ day: 2, start: '10:00', end: '11:00' }] }],
      },
    ];
    const options = solve(edgeCaseSubjects);
    expect(options.length).toBe(1);
    expect(options[0]!.sections.length).toBe(2);
  });

  it('returns empty array when given no subjects or empty required filter', () => {
    expect(solve([])).toEqual([]);
    expect(solve(coreSubjects, { requiredSubjectCodes: [] })).toEqual([]);
  });

  it('tracks running max end time when computing gaps with overlapping blocks', () => {
    const gap = computeGapMinutes([
      { day: 1, start: '09:00', end: '12:00' },
      { day: 1, start: '10:00', end: '11:00' },
      { day: 1, start: '13:00', end: '14:00' },
    ]);
    expect(gap).toBe(60);
    expect(
      maxDailyGapMinutes([
        { day: 1, start: '09:00', end: '12:00' },
        { day: 1, start: '10:00', end: '11:00' },
        { day: 1, start: '13:00', end: '14:00' },
        { day: 2, start: '08:00', end: '10:00' },
        { day: 2, start: '12:00', end: '14:00' },
      ])
    ).toBe(120);
  });

  it('enforces maxGapMinutes as a hard filter', () => {
    const gappedSubjects: Subject[] = [
      {
        code: 'A',
        name: 'A',
        sections: [{ id: '1', blocks: [{ day: 0, start: '07:00', end: '09:00' }] }],
      },
      {
        code: 'B',
        name: 'B',
        sections: [
          { id: '1', blocks: [{ day: 0, start: '09:00', end: '11:00' }] },
          { id: '2', blocks: [{ day: 0, start: '11:00', end: '13:00' }] },
        ],
      },
    ];
    const tight = solve(gappedSubjects, { maxGapMinutes: 60 });
    expect(tight).toHaveLength(1);
    expect(tight[0]!.sections.find((s) => s.subjectCode === 'B')?.section.id).toBe('1');

    const zeroGap = solve(gappedSubjects, { maxGapMinutes: 0 });
    expect(zeroGap).toHaveLength(1);

    const impossible: Subject[] = [
      gappedSubjects[0]!,
      {
        code: 'B',
        name: 'B',
        sections: [{ id: '2', blocks: [{ day: 0, start: '11:00', end: '13:00' }] }],
      },
    ];
    expect(solve(impossible, { maxGapMinutes: 60 })).toEqual([]);
  });

  it('supports deduplicated requiredSubjectCodes and sortBy fewer-days vs compact', () => {
    const subjects: Subject[] = [
      {
        code: 'A',
        name: 'A',
        sections: [{ id: '1', blocks: [{ day: 0, start: '07:00', end: '09:00' }] }],
      },
      {
        code: 'B',
        name: 'B',
        sections: [
          { id: 'spread', blocks: [{ day: 1, start: '07:00', end: '09:00' }] }, // 2 days, 0 gap
          { id: 'same-day', blocks: [{ day: 0, start: '10:30', end: '12:30' }] }, // 1 day, 90 min gap
        ],
      },
    ];

    const dedup = solve(subjects, { requiredSubjectCodes: ['A', 'A', 'B'] });
    expect(dedup[0]!.sections).toHaveLength(2);

    const fewerDays = solve(subjects, { sortBy: 'fewer-days' });
    expect(fewerDays[0]!.sections.find((s) => s.subjectCode === 'B')?.section.id).toBe('same-day');

    const compact = solve(subjects, { sortBy: 'compact' });
    expect(compact[0]!.sections.find((s) => s.subjectCode === 'B')?.section.id).toBe('spread');
  });
});
