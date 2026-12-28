import type { ChosenSection, DayIndex } from './types';

const BYDAY_CODES: Record<DayIndex, string> = {
  0: 'MO',
  1: 'TU',
  2: 'WE',
  3: 'TH',
  4: 'FR',
  5: 'SA',
  6: 'SU',
};

export interface IcsOptions {
  calendarName?: string;
  /** ISO date "YYYY-MM-DD" for the Monday of week 1; defaults to current week's Monday. */
  startDate?: string;
  /** Number of recurring weeks; defaults to 16 (standard semester). */
  weeks?: number;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

function parseIsoDateUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
}

function currentMondayUtc(): Date {
  const now = new Date();
  const utc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = utc.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  utc.setUTCDate(utc.getUTCDate() + diff);
  return utc;
}

function formatDateCompact(d: Date): string {
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
}

function formatTimeCompact(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${pad2(h ?? 0)}${pad2(m ?? 0)}00`;
}

function addDaysUtc(base: Date, days: number): Date {
  const next = new Date(base.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function mondayAligned(d: Date): Date {
  const copy = new Date(d.getTime());
  const weekday = copy.getUTCDay();
  const diff = weekday === 0 ? -6 : 1 - weekday;
  copy.setUTCDate(copy.getUTCDate() + diff);
  return copy;
}

export function buildScheduleIcs(sections: ChosenSection[], options: IcsOptions = {}): string {
  const calName = options.calendarName?.trim() || 'horario-optimo';
  const weeks = Math.max(1, Math.min(52, Math.floor(options.weeks ?? 16)));
  const weekOneMonday = options.startDate ? mondayAligned(parseIsoDateUtc(options.startDate)) : currentMondayUtc();
  const untilDate = addDaysUtc(weekOneMonday, weeks * 7 - 1);
  const until = `${formatDateCompact(untilDate)}T235959Z`;
  const stamp = `${formatDateCompact(weekOneMonday)}T000000Z`;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniSched-Optimizer//Horario Optimo//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
  ];

  for (const chosen of sections) {
    const { subjectCode, subjectName, section } = chosen;
    const descParts = [`Grupo: ${section.id}`];
    if (section.professor) descParts.push(`Profesor: ${section.professor}`);
    const description = escapeIcsText(descParts.join('\n'));
    const summary = escapeIcsText(`${subjectName} (${section.id})`);

    section.blocks.forEach((block, idx) => {
      const eventDate = addDaysUtc(weekOneMonday, block.day);
      const dateStr = formatDateCompact(eventDate);
      const byDay = BYDAY_CODES[block.day] ?? 'MO';
      const uid = `${subjectCode}-${section.id}-${block.day}-${idx}@unisched-optimizer`
        .replace(/[^a-zA-Z0-9.@_-]/g, '-');

      lines.push(
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${dateStr}T${formatTimeCompact(block.start)}`,
        `DTEND:${dateStr}T${formatTimeCompact(block.end)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${byDay};UNTIL=${until}`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${description}`
      );
      if (block.room) {
        lines.push(`LOCATION:${escapeIcsText(block.room)}`);
      }
      lines.push('END:VEVENT');
    });
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function makeIcsFilename(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug ? `horario-${slug}.ics` : 'horario-optimo.ics';
}
