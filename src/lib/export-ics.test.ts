import { describe, expect, it } from 'vitest';
import { buildScheduleIcs, makeIcsFilename } from './export-ics';
import type { ChosenSection } from './types';

const sampleSections: ChosenSection[] = [
  {
    subjectCode: '301',
    subjectName: 'Estructuras, Datos; y Algoritmos',
    section: {
      id: '1301',
      professor: 'Perez\\Lopez',
      blocks: [
        { day: 0, start: '07:00', end: '09:00', room: 'A-101, Lab' },
        { day: 2, start: '07:00', end: '09:00', room: 'A-101' },
      ],
    },
  },
  {
    subjectCode: '302',
    subjectName: 'Redes I',
    section: {
      id: '1302',
      blocks: [{ day: 5, start: '10:30', end: '12:30' }],
    },
  },
];

describe('buildScheduleIcs', () => {
  it('produces valid RFC 5545 calendar structure with CRLF line endings', () => {
    const ics = buildScheduleIcs(sampleSections, {
      calendarName: 'Horario UNAM',
      startDate: '2026-08-10', // Monday
      weeks: 16,
    });

    expect(ics.endsWith('\r\n')).toBe(true);
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines).toContain('PRODID:-//UniSched-Optimizer//Horario Optimo//ES');
    expect(lines).toContain('X-WR-CALNAME:Horario UNAM');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics.match(/END:VEVENT/g)).toHaveLength(3);
  });

  it('escapes RFC 5545 special characters and maps weekdays/times accurately', () => {
    const ics = buildScheduleIcs(sampleSections, {
      startDate: '2026-08-10', // Monday
      weeks: 16,
    });

    expect(ics).toContain('SUMMARY:Estructuras\\, Datos\\; y Algoritmos (1301)');
    expect(ics).toContain('LOCATION:A-101\\, Lab');
    expect(ics).toContain('DESCRIPTION:Grupo: 1301\\nProfesor: Perez\\\\Lopez');
    expect(ics).toContain('DTSTART:20260810T070000');
    expect(ics).toContain('DTEND:20260810T090000');
    expect(ics).toContain('BYDAY=MO');
    expect(ics).toContain('DTSTART:20260812T070000');
    expect(ics).toContain('BYDAY=WE');
    expect(ics).toContain('DTSTART:20260815T103000');
    expect(ics).toContain('BYDAY=SA');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20261129T235959Z');
  });

  it('returns a valid empty calendar when given no sections', () => {
    const ics = buildScheduleIcs([]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).not.toContain('BEGIN:VEVENT');
  });

  it('sanitizes calendar name into a safe .ics filename', () => {
    expect(makeIcsFilename('FES Cuautitlán / 3er Semestre')).toBe('horario-fes-cuautitlan-3er-semestre.ics');
    expect(makeIcsFilename('   ')).toBe('horario-optimo.ics');
  });
});
