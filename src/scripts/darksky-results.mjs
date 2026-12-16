import { bearing, monthLabel, sampledPeriods } from '../lib/darkskysites/night.mjs';

export function el(tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}
const byId = (id) => document.getElementById(id);
function svg(tag, attrs = {}, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text != null) node.textContent = text;
  return node;
}
function chart(title, width, height) {
  const root = svg('svg', { viewBox: '0 0 ' + width + ' ' + height, role: 'img', 'aria-label': title });
  root.append(svg('title', {}, title));
  return root;
}
function caption(host, graphic, description) {
  const text = el('p', description);
  text.className = 'ds-caption';
  host.replaceChildren(graphic, text);
}
function records(id, title, columns, rows) {
  const host = byId(id),
    details = host.closest('details');
  details.hidden = false;
  const wrap = el('div'),
    table = el('table');
  wrap.className = 'ds-table-scroll';
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', title);
  table.className = 'darksky-advanced-table';
  table.createCaption().textContent = title;
  const head = table.createTHead().insertRow();
  for (const title of columns) {
    const th = el('th', title);
    th.scope = 'col';
    head.append(th);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    values.forEach((v, i) => {
      const cell = el(i === 0 ? 'th' : 'td', v);
      if (i === 0) cell.scope = 'row';
      row.append(cell);
    });
  }
  wrap.append(table);
  host.replaceChildren(wrap);
  if (columns.length >= 4) {
    const hint = el('small', 'Scroll sideways if needed. Use the arrow keys with the table focused.');
    hint.className = 'ds-scroll-hint';
    hint.id = id + '-hint';
    wrap.setAttribute('aria-describedby', hint.id);
    host.prepend(hint);
  }
}
const line = (x1, y1, x2, y2, color) => svg('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': 1 });
const label = (x, y, text, anchor = 'middle') => svg('text', { x, y, 'text-anchor': anchor }, text);
function horizontalPlot(title, min, max, points, ticks, axisLabels, gap, unit) {
  const W = 360,
    H = 172,
    L = 47,
    R = 337,
    T = 22,
    B = 131;
  const root = chart(title, W, H);
  const x = (time) => L + ((time - points[0].time) / (points.at(-1).time - points[0].time || 1)) * (R - L);
  const y = (val) => B - ((val - min) / (max - min || 1)) * (B - T);
  root.append(label(4, 13, unit, 'start'));
  for (const tick of ticks) {
    root.append(
      line(L, y(tick), R, y(tick), '#657a92'),
      label(L - 5, y(tick) + 4, Number(tick.toFixed(1)), 'end')
    );
  }
  let last;
  const path = [];
  for (const p of points) {
    if (p.value == null) {
      root.append(
        svg('path', {
          d: 'M' + (x(p.time) - 3) + ' ' + (B + 4) + 'l6 6m-6 0l6 -6',
          fill: 'none',
          stroke: '#ffd58a',
          'stroke-width': 2
        })
      );
      last = undefined;
      continue;
    }
    path.push((last && p.time - last.time <= gap ? 'L' : 'M') + x(p.time) + ',' + y(p.value));
    root.append(svg('circle', { cx: x(p.time), cy: y(p.value), r: 2.8, fill: '#9adeff' }));
    last = p;
  }
  root.append(svg('path', { d: path.join(' '), fill: 'none', stroke: '#9adeff', 'stroke-width': 2 }));
  for (const [time, text, anchor] of axisLabels) root.append(label(x(time), H - 9, text, anchor));
  return root;
}
function axisTicks(points, format) {
  return [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])].map((i) => [
    points[i].time,
    format(points[i]),
    i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'
  ]);
}
export function renderHistory(response) {
  const entries = response.data,
    values = entries.filter((r) => r.status === 'available');
  records(
    'history-table',
    'Monthly zenith brightness',
    ['Month', 'Modeled SQM', 'Record'],
    entries.map((r) => [
      monthLabel(r.month),
      r.status === 'available' ? r.sqm.toFixed(2) : '—',
      r.status === 'available' ? 'Published' : 'Unavailable'
    ])
  );
  if (!values.length) return 'No published monthly records are available for this range.';
  const low = Math.floor(Math.min(...values.map((r) => r.sqm)) * 2) / 2 - 0.25;
  const high = Math.ceil(Math.max(...values.map((r) => r.sqm)) * 2) / 2 + 0.25;
  const points = entries.map((r) => ({
    time: Number(r.month.slice(0, 4)) * 12 + Number(r.month.slice(5)),
    month: r.month,
    value: r.status === 'available' ? r.sqm : null
  }));
  const ticks = [low, (low + high) / 2, high];
  const graphic = horizontalPlot(
    'Monthly modeled zenith brightness',
    low,
    high,
    points,
    ticks,
    axisTicks(points, (p) => monthLabel(p.month)),
    1,
    'SQM'
  );
  const missing = entries.filter((r) => r.status !== 'available');
  caption(
    byId('history-chart'),
    graphic,
    'Higher SQM means darker sky.' +
      (missing.length ? ' × = unavailable: ' + missing.map((r) => monthLabel(r.month)).join(', ') + '.' : '')
  );
  return values.length + ' of ' + entries.length + ' months have published modeled records.';
}

export function directionLabel(sample) {
  return bearing(sample.az) + ' ' + Math.round(sample.az) + '°';
}

export function renderDirections(data, alt) {
  const samples = data.results;
  if (!samples.length) return 'No compass readings were available.';
  const sorted = [...samples].sort((a, b) => a.sqm - b.sqm),
    bright = sorted[0],
    dark = sorted.at(-1);
  const chartRoot = chart('APEX modeled brightness by bearing', 236, 232),
    c = 118;
  for (const r of [21.25, 42.5, 63.75, 85])
    chartRoot.append(svg('circle', { cx: c, cy: c, r, fill: 'none', stroke: '#687d94' }));
  for (const [name, a] of [
    ['N', 0],
    ['E', 90],
    ['S', 180],
    ['W', 270]
  ]) {
    const rad = (a * Math.PI) / 180;
    chartRoot.append(label(c + Math.sin(rad) * 105, c - Math.cos(rad) * 104 + 4, name));
  }
  for (const p of samples) {
    const rad = (p.az * Math.PI) / 180,
      r = 85 * 10 ** (0.4 * (bright.sqm - p.sqm));
    const x = c + Math.sin(rad) * r,
      y = c - Math.cos(rad) * r;
    chartRoot.append(line(c, c, x, y, '#9adeff'), svg('circle', { cx: x, cy: y, r: 3, fill: '#ffd58a' }));
  }
  caption(
    byId('directions-chart'),
    chartRoot,
    'Longer spokes mean more sky light at ' + alt + '° altitude. Rings show 25%, 50%, 75% and 100% of the brightest modeled direction. ' +
      'The darkest has ' + (100 * (1 - 10 ** (0.4 * (bright.sqm - dark.sqm)))).toFixed(1) +
      '% less background light. Terrain and obstructions are excluded.'
  );
  records(
    'directions-table',
    'APEX samples at ' + alt + '° altitude',
    ['Bearing', 'SQM', 'Bortle'],
    samples.map((p) => [directionLabel(p), p.sqm.toFixed(2), p.bortleClass])
  );
  return bright.sqm === dark.sqm
    ? 'Brightest modeled sample and darkest sample are equal at ' + bright.sqm.toFixed(2) + ' SQM.'
    : 'Brightest modeled sample: ' +
        directionLabel(bright) +
        ' (' +
        bright.sqm.toFixed(2) +
        ' SQM). Darkest: ' +
        directionLabel(dark) +
        ' (' +
        dark.sqm.toFixed(2) +
        ' SQM).';
}
function metrics(host, entries) {
  const list = el('dl');
  list.className = 'ds-metrics';
  for (const [name, value] of entries) {
    const group = el('div');
    group.append(el('dt', name), el('dd', value));
    list.append(group);
  }
  host.replaceChildren(el('p', similar
    ? 'The top ' + close.length + ' hours differ by less than 1% in modeled sky light. Treat them as equally good for darkness. A higher target may be easier to see.'
    : 'The first hour has the lowest average modeled sky light.'), list);
}
export function renderTrack(rows, clock) {
  const peak = rows.reduce((best, p) => (best.alt > p.alt ? best : p));
  const span = (flag) =>
    sampledPeriods(rows, flag)
      .map((p) => (p.start === p.end ? clock.stamp(p.start) : clock.range(p.start, p.end)))
      .join(' / ') || 'None in this track';
  metrics(byId('skytrack-summary'), [
    [
      'Highest sampled altitude',
      peak.alt.toFixed(1) + '° ' + bearing(peak.az) + ' · ' + clock.stamp(peak.utc)
    ],
    ['Above the geometric horizon', span('visible')],
    ['Astronomical darkness', span('dark')]
  ]);
  const points = rows.map((r) => ({ time: Date.parse(r.utc), value: r.alt }));
  const min = Math.min(0, Math.floor(Math.min(...rows.map((p) => p.alt)) / 15) * 15),
    max = Math.max(15, Math.ceil(peak.alt / 15) * 15);
  const ticks = [...new Set([min, 0, max])];
  if (ticks.length === 2) ticks.splice(1, 0, (min + max) / 2);
  const fig = horizontalPlot(
    'Sampled target altitude over the observing night',
    min,
    max,
    points,
    ticks,
    axisTicks(points, (p) => clock.hour(new Date(p.time))),
    1800000,
    'Altitude °'
  );
  caption(
    byId('skytrack-chart'),
    fig,
    'Local clock times in ' +
      clock.zone +
      '. The path joins half-hour samples. A clear geometric horizon is 0°.'
  );
  records(
    'skytrack-table',
    'Target positions · ' + clock.zone,
    ['Local time', 'Altitude', 'Bearing', 'Dark sky'],
    rows.map((r) => [clock.stamp(r.utc), r.alt.toFixed(1) + '°', directionLabel(r), r.dark ? 'Yes' : 'No'])
  );
}
export function renderPlan(rows, windows, clock) {
  records(
    'planner-table',
    'Eligible samples · ' + clock.zone,
    ['Local time', 'Altitude', 'Bearing', 'SQM', 'Bortle'],
    rows.map((r) => [
      clock.stamp(r.utc),
      r.alt.toFixed(1) + '°',
      directionLabel(r),
      r.sqm.toFixed(2),
      r.bortle
    ])
  );
  if (!windows.length) return;
  const list = el('ol');
  const close = windows.filter(w => w.ratio / windows[0].ratio < 1.01);
  const similar = close.length > 1;
  list.className = 'ds-windows';
  windows.forEach((w, i) => {
    const item = el('li');
    item.dataset.startUtc = w.start;
    item.dataset.endUtc = w.end;
    item.append(
      el('small', similar && i < close.length ? 'Similar sky brightness' : i ? 'Alternative ' + i : 'Best-ranked window'),
      el('strong', clock.range(w.start, w.end)),
      el('span', w.duration + ' min · midpoint ' + w.mid.alt.toFixed(1) + '° ' + bearing(w.mid.az)),
      el(
        'span',
        w.ratio.toFixed(3) +
          '× the darkest sampled background.'
      )
    );
    list.append(item);
  });
  const host = byId('planner-windows');
  host.replaceChildren(el('p', similar
    ? 'The top ' + close.length + ' hours differ by less than 1% in modeled sky light. Treat them as equally good for darkness. A higher target may be easier to see.'
    : 'The first hour has the lowest average modeled sky light.'), list);
  const overlap = windows.some((w, i) =>
    windows
      .slice(0, i)
      .some((v) => Date.parse(w.start) < Date.parse(v.end) && Date.parse(v.start) < Date.parse(w.end))
  );
  if (overlap)
    host.append(
      el('p', 'Some windows overlap because the planner scores a new 60-minute window every half-hour.')
    );
}
