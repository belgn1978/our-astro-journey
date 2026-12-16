import { timeWeightedBackground } from './contracts.mjs';

export function bearing(azimuth) {
  const labels = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW'
  ];
  return labels[Math.round((((azimuth % 360) + 360) % 360) / 22.5) % 16];
}

export function monthLabel(month) {
  return new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(month + '-01T12:00:00Z')
  );
}

export function nightClock(providerZone, finderZone) {
  let zone = 'UTC';
  for (const candidate of [providerZone, finderZone]) {
    if (!candidate) continue;
    try {
      zone = new Intl.DateTimeFormat('en-GB', { timeZone: candidate }).resolvedOptions().timeZone;
      break;
    } catch {
      /* Use the next known zone or explicitly display UTC. */
    }
  }
  const make = (options) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...options }).format;
  const day = make({ day: 'numeric', month: 'short' });
  const zoneName = new Intl.DateTimeFormat('en-GB', { timeZone:zone, timeZoneName:'shortOffset' });
  const suffix = d => {
    const offset = zoneName.formatToParts(d).find(p => p.type === 'timeZoneName').value.replace(/^GMT[+]0$/, 'GMT');
    if (zone === 'Europe/London' && offset === 'GMT+1') return 'BST';
    return zone === 'UTC' ? 'UTC' : offset;
  };
  const clock = d => hour(d) + ' ' + suffix(d);
  const hour = make({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const stamp = (value) => day(new Date(value)) + ' · ' + clock(new Date(value));
  const range = (start, end) => {
    const a = new Date(start),
      b = new Date(end);
    const startLabel = suffix(a) === suffix(b) ? day(a) + ' · ' + hour(a) : stamp(a);
    return startLabel + ' – ' + (day(a) === day(b) ? clock(b) : stamp(b));
  };
  return { zone, stamp, range, hour, day };
}

// A half-hour grid is sampled evidence. Never bridge a missing sample or claim an exact rise/set.
export function sampledPeriods(rows, flag) {
  const periods = [];
  let current;
  for (const row of rows) {
    if (!row[flag]) {
      current = undefined;
      continue;
    }
    if (!current || Date.parse(row.utc) - Date.parse(current.end) > 1800000) {
      current = { start: row.utc, end: row.utc };
      periods.push(current);
    } else current.end = row.utc;
  }
  return periods;
}

export function rankWindows(rows) {
  if (!rows.length) return [];
  const sorted = [...rows].sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc));
  const reference = Math.max(...sorted.map((row) => row.sqm));
  const windows = [];
  for (let index = 0; index + 2 < sorted.length; index++) {
    const three = sorted.slice(index, index + 3);
    const weighted = timeWeightedBackground(three, reference, 1800);
    if (weighted.coveredSeconds !== 3600 || weighted.meanBackgroundFluxRatio == null) continue;
    windows.push({
      start: three[0].utc,
      end: three[2].utc,
      ratio: weighted.meanBackgroundFluxRatio,
      reference,
      mid: three[1],
      duration: weighted.coveredSeconds / 60
    });
  }
  return windows.sort((a, b) => a.ratio - b.ratio || (b.mid.alt ?? 0) - (a.mid.alt ?? 0)).slice(0, 3);
}
