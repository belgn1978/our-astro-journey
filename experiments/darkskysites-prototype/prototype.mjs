import { fixture } from './fixture.mjs';
import { monthlyChartPoints, backgroundFluxRatio } from '../../src/lib/darkskysites/contracts.mjs';

const response = {
  latitude: 53, longitude: -2, attribution: 'darkskysites.com',
  data: fixture.historical.map(entry => ({
    month: entry.month, status: entry.status,
    ...(entry.status === 'available' ? {
      sqm: entry.sqm, baseSqm: entry.baseSqm,
      dataset: { id: entry.dataset }, quality: { flags: [] }
    } : { sqm: null, dataset: null, reason: 'fixture_gap' })
  }))
};
const history = monthlyChartPoints(response);
const svgElement = name => document.createElementNS('http://www.w3.org/2000/svg', name);

function appendTable(host, caption, headings, rows) {
  const table = document.createElement('table');
  table.className = 'chart-table';
  const title = document.createElement('caption');
  title.textContent = caption;
  table.append(title);
  const head = document.createElement('tr');
  headings.forEach(label => {
    const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; head.append(th);
  });
  const thead = document.createElement('thead'); thead.append(head); table.append(thead);
  const tbody = document.createElement('tbody');
  rows.forEach(row => {
    const tr = document.createElement('tr');
    row.forEach((value, index) => {
      const cell = document.createElement(index === 0 ? 'th' : 'td');
      if (index === 0) cell.scope = 'row';
      cell.textContent = value;
      if (value === 'Unavailable') cell.className = 'gap';
      tr.append(cell);
    });
    tbody.append(tr);
  });
  table.append(tbody); host.replaceChildren(table);
}

function renderHistory() {
  const host = document.getElementById('history-chart');
  const w = 720, h = 250, left = 54, right = 20, top = 24, bottom = 46;
  const vals = history.filter(p => p.sqm !== null).map(p => p.sqm);
  const low = Math.min(...vals) - .15, high = Math.max(...vals) + .15;
  const x = i => left + i * ((w - left - right) / (history.length - 1));
  const y = value => top + (high - value) / (high - low) * (h - top - bottom);
  const svg = svgElement('svg'); svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-labelledby', 'history-title-svg history-desc-svg');
  const title = svgElement('title'); title.id = 'history-title-svg';
  title.textContent = 'Synthetic monthly modeled SQM with a missing February gap';
  const desc = svgElement('desc'); desc.id = 'history-desc-svg';
  desc.textContent = 'January 19.8, February unavailable, March 20.1 mag per square arcsecond. The line breaks at February.';
  svg.append(title, desc);
  const axis = svgElement('path'); axis.setAttribute('d', 'M' + left + ' ' + (h - bottom) + ' H' + (w - right));
  axis.setAttribute('stroke', '#7486a3'); svg.append(axis);
  let segment = [];
  const segments = [];
  history.forEach((p, i) => {
    if (p.sqm === null) { if (segment.length) segments.push(segment); segment = []; }
    else segment.push([x(i), y(p.sqm)]);
  });
  if (segment.length) segments.push(segment);
  segments.forEach(coords => {
    const path = svgElement('path');
    path.setAttribute('d', coords.map((pt, i) => (i ? 'L' : 'M') + pt[0] + ' ' + pt[1]).join(' '));
    path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#8dccff'); path.setAttribute('stroke-width', '4');
    svg.append(path);
  });
  history.forEach((p, i) => {
    const dot = svgElement('circle'); dot.setAttribute('cx', x(i));
    dot.setAttribute('cy', p.sqm === null ? h / 2 : y(p.sqm)); dot.setAttribute('r', p.sqm === null ? '7' : '6');
    dot.setAttribute('fill', p.sqm === null ? '#ffcc66' : '#8dccff'); svg.append(dot);
    const label = svgElement('text'); label.setAttribute('x', x(i)); label.setAttribute('y', h - 12);
    label.setAttribute('text-anchor', 'middle'); label.setAttribute('fill', '#f5f7ff'); label.textContent = p.month;
    svg.append(label);
    if (p.sqm === null) {
      const gap = svgElement('text'); gap.setAttribute('x', x(i)); gap.setAttribute('y', h / 2 - 14);
      gap.setAttribute('text-anchor', 'middle'); gap.setAttribute('fill', '#ffdf9a');
      gap.textContent = 'Unavailable'; svg.append(gap);
    }
  });
  host.replaceChildren(svg);
  appendTable(document.getElementById('history-table'), 'Monthly modeled SQM (synthetic)',
    ['Month', 'Status', 'SQM'], history.map(p => [p.month, p.status === 'available' ? 'Available' : 'Unavailable', p.sqm == null ? '—' : p.sqm.toFixed(2)]));
}

function renderFinder() {
  const host = document.getElementById('finder-results');
  const fragment = document.createDocumentFragment();
  fixture.finderResults.forEach(result => {
    const card = document.createElement('article'); card.className = 'result-card';
    const heading = document.createElement('h3'); heading.textContent = result.label;
    const quality = document.createElement('p');
    quality.textContent = 'Bortle ' + result.bortleClass + ' · ' + result.sqm.toFixed(1) + ' mag/arcsec²';
    const provenance = document.createElement('p');
    provenance.textContent = 'Synthetic fixture · dataset ' + result.dataset + ' · quality ' + result.quality;
    const distance = document.createElement('p'); distance.textContent = result.distanceKm.toFixed(1) + ' km from example centre';
    const credit = document.createElement('p'); credit.className = 'attribution';
    credit.append(document.createTextNode('Modeled sky source: '));
    const link = document.createElement('a'); link.href = 'https://darkskysites.com/'; link.textContent = 'DarkSkySites.com';
    credit.append(link);
    card.append(heading, quality, provenance, distance, credit);
    fragment.append(card);
  });
  host.replaceChildren(fragment);
}

function renderDirections() {
  const host = document.getElementById('direction-chart'), samples = fixture.directions;
  const size = 360, center = size / 2, min = Math.min(...samples.map(p => p.sqm));
  const max = Math.max(...samples.map(p => p.sqm)), svg = svgElement('svg');
  svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-labelledby', 'direction-title-svg direction-desc-svg');
  const title = svgElement('title'); title.id = 'direction-title-svg'; title.textContent = 'Synthetic cardinal directional brightness';
  const desc = svgElement('desc'); desc.id = 'direction-desc-svg';
  desc.textContent = 'North 20.2, East 19.7, South 18.9, West 20.0 mag per square arcsecond; higher SQM is darker.';
  svg.append(title, desc);
  const ring = svgElement('circle'); ring.setAttribute('cx', center); ring.setAttribute('cy', center);
  ring.setAttribute('r', '128'); ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', '#53627c');
  ring.setAttribute('stroke-dasharray', '4 5'); svg.append(ring);
  const names = { 0: 'North', 90: 'East', 180: 'South', 270: 'West' };
  samples.forEach(p => {
    const angle = p.az * Math.PI / 180, radius = 46 + (p.sqm - min) / (max - min || 1) * 54;
    const px = center + Math.sin(angle) * radius, py = center - Math.cos(angle) * radius;
    const line = svgElement('line'); line.setAttribute('x1', center); line.setAttribute('y1', center);
    line.setAttribute('x2', px); line.setAttribute('y2', py); line.setAttribute('stroke', '#8dccff'); line.setAttribute('stroke-width', '4'); svg.append(line);
    const mark = svgElement('circle'); mark.setAttribute('cx', px); mark.setAttribute('cy', py);
    mark.setAttribute('r', '7'); mark.setAttribute('fill', '#ffcc66'); svg.append(mark);
    const label = svgElement('text'); label.setAttribute('x', px); label.setAttribute('y', py - 12);
    label.setAttribute('text-anchor', 'middle'); label.setAttribute('fill', '#f5f7ff');
    label.textContent = names[p.az] + ' · ' + p.sqm.toFixed(1); svg.append(label);
  });
  host.replaceChildren(svg);
  appendTable(document.getElementById('direction-table'), 'Directional samples (synthetic)',
    ['Bearing', 'Altitude', 'SQM', 'Bortle'],
    samples.map(p => [names[p.az], p.alt + '°', p.sqm.toFixed(1), String(p.bortleClass)]));
}

function renderComparison() {
  const pair = fixture.siteComparison;
  const ratio = backgroundFluxRatio(pair[0].sqm, pair[1].sqm);
  document.getElementById('comparison-result').textContent =
    'At the same matched model reference, the example suburban site has about ' +
    ratio.toFixed(2) + '× the modeled sky-background flux of the example darker site.';
  appendTable(document.getElementById('comparison-table'), 'Site comparison (synthetic)',
    ['Example site', 'Modeled SQM', 'Relative background flux vs darker site'],
    pair.map(site => [site.label, site.sqm.toFixed(1), backgroundFluxRatio(site.sqm, pair[1].sqm).toFixed(3) + '×']));
}

renderFinder();
renderHistory();
renderDirections();
renderComparison();
document.getElementById('planner-status').textContent = fixture.planner.status;
