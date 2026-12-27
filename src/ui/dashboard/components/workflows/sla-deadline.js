import { workflowTime } from './schedule-time.js';

const utcDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

// A local hour can occur twice. Show the same instant in UTC as well, with
// its date if it differs from the date in the viewer's or calendar's zone.
export function slaDeadline(value, timeZone) {
    const local = workflowTime(value, timeZone);
    if (!value) return local;

    const instant = new Date(value);
    const localDay = instant.toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: timeZone || undefined });
    const utcDay = utcDate.format(instant);
    // Keep seconds and milliseconds when they distinguish deadlines within a minute.
    const utcTime = instant.toISOString().slice(11, -1).replace(/(:00)?\.000$/, '');
    const utc = localDay === utcDay ? utcTime : `${utcDay}, ${utcTime}`;
    return `${local} (${utc}\u00a0UTC)`;
}
