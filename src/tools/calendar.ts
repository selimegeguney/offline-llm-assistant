import * as Calendar from 'expo-calendar';

// Calendar tools the LLM can call (OpenAI-style function definitions).
// The model only produces JSON arguments; the app executes them locally.

export const CALENDAR_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_events',
      description: 'Lists the events in the user’s calendar for the given date range.',
      parameters: {
        type: 'object',
        properties: {
          start_date: { type: 'string', description: 'Start date, YYYY-MM-DD' },
          end_date: { type: 'string', description: 'End date (inclusive), YYYY-MM-DD' },
        },
        required: ['start_date', 'end_date'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_event',
      description: 'Adds a new event to the user’s calendar.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Event title' },
          start: { type: 'string', description: 'Start, YYYY-MM-DDTHH:mm (local time)' },
          duration_minutes: { type: 'number', description: 'Duration in minutes, default 60' },
          location: { type: 'string', description: 'Location (optional)' },
        },
        required: ['title', 'start'],
      },
    },
  },
];

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Parses "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" as local time. */
function parseLocal(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s.trim());
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
}

async function ensurePermission() {
  const { status } = await Calendar.requestCalendarPermissions();
  if (status !== 'granted') throw new Error('Calendar permission not granted');
}

export async function listEvents(startDate: string, endDate: string) {
  await ensurePermission();
  const start = parseLocal(startDate);
  const endDay = parseLocal(endDate);
  if (!start || !endDay) throw new Error('Invalid date');
  const end = new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate(), 23, 59, 59);
  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const events = await Calendar.listEvents(calendars, start, end);
  return events
    .map((e) => {
      const s = new Date(e.startDate);
      const en = new Date(e.endDate);
      return { title: e.title, date: ymd(s), start: e.allDay ? 'all day' : hm(s), end: e.allDay ? '' : hm(en), location: e.location ?? '' };
    })
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

export async function createEvent(args: { title: string; start: string; duration_minutes?: number; location?: string }) {
  await ensurePermission();
  const start = parseLocal(args.start);
  if (!start) throw new Error('Invalid start time');
  const end = new Date(start.getTime() + (args.duration_minutes ?? 60) * 60_000);
  const cal = Calendar.getDefaultCalendarSync();
  await cal.createEvent({ title: args.title, startDate: start, endDate: end, location: args.location });
  return { ok: true, title: args.title, date: ymd(start), start: hm(start), end: hm(end) };
}

export async function runCalendarTool(name: string, rawArgs: string): Promise<unknown> {
  let args: any;
  try {
    args = JSON.parse(rawArgs || '{}');
  } catch {
    throw new Error(`Tool arguments are not valid JSON: ${rawArgs}`);
  }
  if (name === 'list_events') return listEvents(args.start_date, args.end_date ?? args.start_date);
  if (name === 'create_event') return createEvent(args);
  throw new Error(`Unknown tool: ${name}`);
}
