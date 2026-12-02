import { createDarkSkyClient, DarkSkyClientError } from '../lib/darkskysites/client.mjs';
import {
  catalogueTargetToSkyTrack,
  selectSkyTrackTargets,
  backgroundFluxRatio,
  timeWeightedBackground
} from '../lib/darkskysites/contracts.mjs';

const PREF_KEY = 'oaj-darksky-advanced-v1';
const FEATURES = ['history', 'directions', 'comparison', 'skytrack', 'planner'];
const HELP_KEYS = [...FEATURES, 'catalogue', 'directioncomparison'];
const CATALOGUE_SCRIPTS = [
  '/assets/js/target-data.js?v=20260918-1',
  '/assets/js/target-data-messier.js?v=20260918-1',
  '/assets/js/target-data-messier-extra.js?v=20260918-1',
  '/assets/js/target-data-notable.js?v=20260918-1'
];
let initialized = false;

function defaults() {
  return { explanations: true, features: Object.fromEntries(FEATURES.map(key => [key, false])), help: {} };
}

function readPrefs() {
  try {
    const stored = JSON.parse(localStorage.getItem(PREF_KEY));
    const result = defaults();
    if (stored && typeof stored.explanations === 'boolean') result.explanations = stored.explanations;
    for (const key of FEATURES) {
      if (typeof stored?.features?.[key] === 'boolean') result.features[key] = stored.features[key];
    }
    for (const key of HELP_KEYS) {
      if (typeof stored?.help?.[key] === 'boolean') result.help[key] = stored.help[key];
    }
    return result;
  } catch {
    return defaults();
  }
}

function safeSave(prefs) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* Preferences are optional. */ }
}

function setText(id, text) {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
}

function setStatus(id, text, error = false) {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = text;
  node.dataset.state = error ? 'error' : 'info';
}

function apiErrorMessage(error) {
  if (error instanceof DarkSkyClientError) {
    if (error.code === 'QUOTA_LIMIT_REACHED') return 'The shared safe-usage limit has been reached. Please try again later.';
    if (error.code === 'RATE_LIMITED') return 'Please wait a moment before requesting another result.';
    if (error.code === 'QUOTA_GUARD_UNAVAILABLE') return 'The service is temporarily unavailable while its usage protection recovers.';
    if (error.code === 'TIMEOUT') return 'The service took too long to respond. Try again later.';
    if (error.code === 'FEATURE_DISABLED') return 'This feature is not enabled.';
  }
  return 'We could not load this modeled result. Check your connection and try again later.';
}

function svg(name) {
  return document.createElementNS('http://www.w3.org/2000/svg', name);
}

function appendAccessibleTable(host, caption, columns, rows) {
  const table = document.createElement('table');
  table.className = 'darksky-advanced-table';
  const cap = document.createElement('caption');
  cap.textContent = caption;
  table.append(cap);
  const head = document.createElement('thead'), headRow = document.createElement('tr');
  columns.forEach(label => {
    const th = document.createElement('th');
    th.scope = 'col'; th.textContent = label; headRow.append(th);
  });
  head.append(headRow); table.append(head);
  const body = document.createElement('tbody');
  rows.forEach(row => {
    const tr = document.createElement('tr');
    row.forEach((value, index) => {
      const cell = document.createElement(index === 0 ? 'th' : 'td');
      if (index === 0) cell.scope = 'row';
      cell.textContent = String(value);
      tr.append(cell);
    });
    body.append(tr);
  });
  table.append(body); host.replaceChildren(table);
}

function renderHistory(host, response) {
  const entries = response.data;
  const valid = entries.filter(entry => entry.status === 'available' && Number.isFinite(entry.sqm));
  const chart = svg('svg');
  chart.setAttribute('viewBox', '0 0 720 260');
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-labelledby', 'darksky-history-svg-title darksky-history-svg-desc');
  const title = svg('title'); title.id = 'darksky-history-svg-title';
  title.textContent = 'Historical modeled zenith sky brightness';
  const desc = svg('desc'); desc.id = 'darksky-history-svg-desc';
  desc.textContent = 'Monthly modeled SQM values. Unavailable months are shown as gaps and are not connected.';
  chart.append(title, desc);
  if (!valid.length) {
    setStatus('history-status', 'No published monthly records are available for this date range. Unavailable months are left blank.');
    host.replaceChildren(chart);
    appendAccessibleTable(document.getElementById('history-table'), 'Historical monthly records',
      ['Month', 'Availability', 'Modeled SQM'], entries.map(entry => [entry.month, 'Unavailable', 'Not published']));
    return;
  }
  const min = Math.min(...valid.map(item => item.sqm));
  const max = Math.max(...valid.map(item => item.sqm));
  const low = Math.floor((min - 0.4) * 10) / 10, high = Math.ceil((max + 0.4) * 10) / 10;
  const left = 56, right = 16, top = 20, bottom = 44;
  const x = index => left + index * (720 - left - right) / Math.max(1, entries.length - 1);
  const y = value => top + (high === low ? 0.5 : (high - value) / (high - low)) * (260 - top - bottom);
  const axis = svg('path'); axis.setAttribute('d', 'M56 216 H704');
  axis.setAttribute('stroke', 'currentColor'); axis.setAttribute('opacity', '.55'); chart.append(axis);
  let run = [];
  const runs = [];
  entries.forEach((entry, index) => {
    if (entry.status !== 'available' || !Number.isFinite(entry.sqm)) {
      if (run.length) runs.push(run);
      run = [];
      return;
    }
    run.push([x(index), y(entry.sqm)]);
  });
  if (run.length) runs.push(run);
  runs.forEach(points => {
    const line = svg('path');
    line.setAttribute('d', points.map((point, index) => (index ? 'L' : 'M') + point.join(' ')).join(' '));
    line.setAttribute('fill', 'none'); line.setAttribute('stroke', '#8dccff');
    line.setAttribute('stroke-width', '3'); chart.append(line);
  });
  entries.forEach((entry, index) => {
    const point = svg('circle'); point.setAttribute('cx', x(index));
    point.setAttribute('cy', entry.status === 'available' ? y(entry.sqm) : 120);
    point.setAttribute('r', '5'); point.setAttribute('fill', entry.status === 'available' ? '#8dccff' : '#ffcc66');
    chart.append(point);
    if (entry.status !== 'available') {
      const gap = svg('text'); gap.setAttribute('x', x(index)); gap.setAttribute('y', 109);
      gap.setAttribute('text-anchor', 'middle'); gap.textContent = 'No data'; chart.append(gap);
    }
    const month = svg('text'); month.setAttribute('x', x(index)); month.setAttribute('y', 246);
    month.setAttribute('text-anchor', 'middle'); month.textContent = entry.month.slice(2);
    chart.append(month);
  });
  host.replaceChildren(chart);
  appendAccessibleTable(document.getElementById('history-table'), 'Historical monthly records',
    ['Month', 'Availability', 'Modeled SQM'], entries.map(entry => [
      entry.month,
      entry.status === 'available' ? 'Available' : 'Unavailable',
      entry.status === 'available' ? entry.sqm.toFixed(2) : 'Not published'
    ]));
  setStatus('history-status', valid.length + ' of ' + entries.length + ' months have published modeled records; gaps remain unfilled.');
}

function directionName(azimuth) {
  const normalized = ((azimuth % 360) + 360) % 360;
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(normalized / 45) % 8];
}

function renderDirections(host, response) {
  const samples = response.results;
  const compass = svg('svg');
  compass.setAttribute('viewBox', '0 0 360 360');
  compass.setAttribute('role', 'img');
  compass.setAttribute('aria-labelledby', 'darksky-directions-title darksky-directions-desc');
  const title = svg('title'); title.id = 'darksky-directions-title'; title.textContent = 'Modeled sky brightness by direction';
  const desc = svg('desc'); desc.id = 'darksky-directions-desc';
  desc.textContent = 'Compass showing APEX modeled sky-brightness samples. Higher SQM means a darker modeled sky.';
  compass.append(title, desc);
  const center = 180, min = Math.min(...samples.map(sample => sample.sqm));
  const max = Math.max(...samples.map(sample => sample.sqm));
  const ring = svg('circle'); ring.setAttribute('cx', center); ring.setAttribute('cy', center);
  ring.setAttribute('r', 122); ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', 'currentColor'); ring.setAttribute('opacity', '.5'); compass.append(ring);
  [['N',0],['E',90],['S',180],['W',270]].forEach(([label, az]) => {
    const node = svg('text');
    const angle = az * Math.PI / 180;
    node.setAttribute('x', center + Math.sin(angle) * 148);
    node.setAttribute('y', center - Math.cos(angle) * 148 + 5);
    node.setAttribute('text-anchor', 'middle'); node.textContent = label; compass.append(node);
  });
  samples.forEach(sample => {
    const angle = sample.az * Math.PI / 180;
    const radius = 46 + (sample.sqm - min) / (max - min || 1) * 65;
    const x = center + Math.sin(angle) * radius, y = center - Math.cos(angle) * radius;
    const spoke = svg('line'); spoke.setAttribute('x1', center); spoke.setAttribute('y1', center);
    spoke.setAttribute('x2', x); spoke.setAttribute('y2', y);
    spoke.setAttribute('stroke', '#8dccff'); spoke.setAttribute('stroke-width', '2'); compass.append(spoke);
    const dot = svg('circle'); dot.setAttribute('cx', x); dot.setAttribute('cy', y);
    dot.setAttribute('r', '5'); dot.setAttribute('fill', '#ffcc66'); compass.append(dot);
  });
  host.replaceChildren(compass);
  appendAccessibleTable(document.getElementById('directions-table'), 'APEX directional modeled samples',
    ['Direction', 'Altitude', 'SQM', 'Modeled Bortle'], samples.map(sample => [
      directionName(sample.az), sample.alt + '°', sample.sqm.toFixed(2), sample.bortleClass
    ]));
  const minSample = samples.reduce((a, b) => a.sqm < b.sqm ? a : b);
  const maxSample = samples.reduce((a, b) => a.sqm > b.sqm ? a : b);
  setStatus('directions-status', 'Brightest modeled sample: ' + directionName(minSample.az) + '. Darkest modeled sample: ' +
    directionName(maxSample.az) + '. Higher SQM is darker; this is not a terrain or horizon survey.');
  const from = document.getElementById('comparison-from'), to = document.getElementById('comparison-to');
  for (const select of [from, to]) {
    select.replaceChildren();
    samples.forEach((sample, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = directionName(sample.az) + ' · ' + sample.sqm.toFixed(2) + ' SQM';
      select.append(option);
    });
  }
}

function populateFinderComparison(points) {
  const from = document.getElementById('site-comparison-from');
  const to = document.getElementById('site-comparison-to');
  if (!from || !to) return;
  for (const select of [from, to]) {
    select.replaceChildren();
    points.forEach((point, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = (point.name || 'Sample ' + (index + 1)) + ' · Bortle ' +
        Math.round(point.bortleClass) + ' · ' + Number(point.sqm).toFixed(2) + ' SQM';
      select.append(option);
    });
  }
}

function renderSkyTrack(host, response) {
  const rows = [];
  const samples = response.targets[0]?.samples || [];
  for (let index = 0; index < response.timeline.length; index += 1) {
    const point = response.timeline[index], sample = samples[index];
    rows.push([
      point.utc,
      sample.geometry.above_horizon ? 'Above horizon' : 'Below horizon',
      sample.geometry.astronomical_darkness ? 'Astronomically dark' : 'Not astronomically dark',
      sample.geometry.altitude_deg.toFixed(1) + '°',
      sample.geometry.azimuth_deg.toFixed(1) + '°'
    ]);
  }
  appendAccessibleTable(host, 'SkyTrack target geometry by time', ['UTC', 'Horizon', 'Darkness', 'Altitude', 'Azimuth'], rows);
}

async function ensureCatalogue(select) {
  if (!window.OAJ_TARGET_CATALOGUE?.targets?.length) {
    for (const src of CATALOGUE_SCRIPTS) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src; script.async = false;
        script.onload = resolve;
        script.onerror = () => reject(new Error('catalogue_load_failed'));
        document.head.append(script);
      });
    }
  }
  const targets = window.OAJ_TARGET_CATALOGUE?.targets;
  if (!Array.isArray(targets) || !targets.length) throw new Error('catalogue_unavailable');
  select.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = ''; placeholder.textContent = 'Choose a fixed deep-sky target';
  select.append(placeholder);
  targets.filter(target => target.ra && Number.isFinite(target.dec) && target.dec >= -90 && target.dec <= 90)
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach(target => {
      const option = document.createElement('option');
      option.value = target.id;
      option.textContent = target.name + ' (' + (target.catalogue || target.id) + ')';
      select.append(option);
    });
}

function addFeatureSamples(host, rows) {
  const table = document.createElement('table');
  table.className = 'darksky-advanced-table';
  const caption = document.createElement('caption'); caption.textContent = 'Planner sample times and modeled sky brightness'; table.append(caption);
  const thead = document.createElement('thead'), head = document.createElement('tr');
  ['UTC time', 'Altitude', 'Azimuth', 'Modeled SQM', 'Modeled Bortle'].forEach(name => {
    const th = document.createElement('th'); th.scope = 'col'; th.textContent = name; head.append(th);
  });
  thead.append(head); table.append(thead);
  const tbody = document.createElement('tbody');
  rows.forEach(row => {
    const tr = document.createElement('tr');
    [row.utc, row.alt.toFixed(1) + '°', row.az.toFixed(1) + '°', row.sqm.toFixed(2), String(row.bortle)].forEach((value, index) => {
      const cell = document.createElement(index === 0 ? 'th' : 'td');
      if (index === 0) cell.scope = 'row';
      cell.textContent = value; tr.append(cell);
    });
    tbody.append(tr);
  });
  table.append(tbody); host.replaceChildren(table);
}

function evaluateWindows(rows) {
  const sorted = [...rows].sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc));
  const reference = Math.max(...sorted.map(row => row.sqm));
  const windows = [];
  for (let start = 0; start + 2 < sorted.length; start += 1) {
    const part = sorted.slice(start, start + 3);
    const avg = timeWeightedBackground(part, reference, 1800);
    if (avg.coveredSeconds >= 3540 && avg.meanBackgroundFluxRatio != null) {
      windows.push({ start: part[0].utc, end: part[2].utc, ratio: avg.meanBackgroundFluxRatio, reference });
    }
  }
  return windows.sort((a, b) => a.ratio - b.ratio).slice(0, 3);
}

export function initDarkSkyAdvancedTools() {
  if (initialized) return;
  initialized = true;
  const advanced = document.getElementById('darksky-advanced-tools');
  if (!advanced) return;

  const prefs = readPrefs();
  let client;
  let finderLocation = null;
  let finderPoints = [];

  const getClient = () => client ||= createDarkSkyClient({ enabled: true });
  const syncSharedTargets = () => {
    const active = prefs.features.skytrack || prefs.features.planner;
    const panel = document.getElementById('target-tools-panel');
    const shared = document.getElementById('shared-target-controls');
    if (panel) panel.hidden = !active;
    if (shared) shared.hidden = !active;
  };
  const syncFeature = key => {
    const checkbox = document.getElementById('feature-' + key);
    const panel = document.querySelector('[data-feature-panel="' + key + '"]');
    const enabled = prefs.features[key] === true;
    if (checkbox) checkbox.checked = enabled;
    if (panel) panel.hidden = !enabled;
    document.querySelectorAll('[data-feature-control="' + key + '"]').forEach(control => {
      control.hidden = !enabled;
    });
    syncSharedTargets();
  };
  const persist = () => safeSave(prefs);

  for (const key of FEATURES) {
    syncFeature(key);
    document.getElementById('feature-' + key)?.addEventListener('change', event => {
      prefs.features[key] = event.currentTarget.checked;
      syncFeature(key);
      persist();
    });
  }

  const explanations = [...document.querySelectorAll('.darksky-advanced-explanation')];
  explanations.forEach((details, index) => {
    const key = details.dataset.helpKey || String(index);
    const saveHelpPreference = () => {
      if (!details.hidden) { prefs.help[key] = details.open; persist(); }
    };
    details.addEventListener('toggle', saveHelpPreference);
    // Persist the predicted state during click dispatch; native <details> toggle
    // events are queued, so an immediate reload can otherwise race the save.
    details.querySelector('summary')?.addEventListener('click', () => {
      if (!details.hidden) { prefs.help[key] = !details.open; persist(); }
    });
  });
  const updateExplanations = () => {
    const button = document.getElementById('explanations-toggle');
    if (button) {
      button.setAttribute('aria-pressed', String(prefs.explanations));
      button.textContent = prefs.explanations ? 'Hide explanations' : 'Show explanations';
    }
    explanations.forEach((details, index) => {
      const key = details.dataset.helpKey || String(index);
      details.hidden = !prefs.explanations;
      if (prefs.help[key] !== undefined) details.open = prefs.help[key];
      else if (prefs.explanations) details.open = true;
    });
  };
  updateExplanations();
  document.getElementById('explanations-toggle')?.addEventListener('click', () => {
    prefs.explanations = !prefs.explanations;
    updateExplanations(); persist();
  });

  advanced.addEventListener('toggle', () => {
    if (!advanced.open) return;
    // Opening the panel restores UI preferences only. It never calls the Worker.
    for (const key of FEATURES) syncFeature(key);
  });

  window.addEventListener('oaj:darksky-search-results', event => {
    const detail = event.detail || {};
    if (!Number.isFinite(detail.latitude) || !Number.isFinite(detail.longitude)) return;
    finderLocation = { latitude: detail.latitude, longitude: detail.longitude };
    finderPoints = Array.isArray(detail.points) ? detail.points.filter(point =>
      Number.isFinite(Number(point.sqm)) && Number.isFinite(Number(point.bortleClass))) : [];
    populateFinderComparison(finderPoints);
    const needsLocation = document.querySelectorAll('.darksky-needs-location');
    needsLocation.forEach(node => { node.disabled = false; });
    setStatus('advanced-location-status', 'Ready to use the location from your latest Finder search.');
  });

  document.getElementById('history-load')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    if (!finderLocation) return setStatus('history-status', 'Search for a place in the Finder first.', true);
    const from = document.getElementById('history-from').value;
    const to = document.getElementById('history-to').value;
    button.disabled = true;
    setStatus('history-status', 'Loading monthly modeled records…');
    try {
      const response = await getClient().history({ ...finderLocation, from, to });
      renderHistory(document.getElementById('history-chart'), response);
    } catch (error) { setStatus('history-status', apiErrorMessage(error), true); }
    finally { button.disabled = false; }
  });

  document.getElementById('directions-load')?.addEventListener('click', async event => {
    if (!finderLocation) return setStatus('directions-status', 'Search for a place in the Finder first.', true);
    const button = event.currentTarget, altitude = Number(document.getElementById('directions-altitude').value);
    button.disabled = true;
    setStatus('directions-status', 'Loading annual modeled sky-brightness samples…');
    try {
      const response = await getClient().directions({
        ...finderLocation,
        profile: { type: 'horizon', azimuthStep: 30, altitudes: [altitude] }
      });
      window.__oajDirectionResults = response.results;
      renderDirections(document.getElementById('directions-chart'), response);
      document.getElementById('direction-comparison').hidden = false;
    } catch (error) { setStatus('directions-status', apiErrorMessage(error), true); }
    finally { button.disabled = false; }
  });

  document.getElementById('direction-compare')?.addEventListener('click', () => {
    const from = document.getElementById('comparison-from'), to = document.getElementById('comparison-to');
    const samples = document.querySelectorAll('#directions-table tbody tr');
    if (!from.value || !to.value || from.value === to.value || !samples.length) {
      return setStatus('direction-compare-status', 'Choose two different sampled directions first.', true);
    }
    const current = window.__oajDirectionResults || [];
    const a = current[Number(from.value)], b = current[Number(to.value)];
    if (!a || !b) return setStatus('direction-compare-status', 'Load directional samples first.', true);
    const ratio = backgroundFluxRatio(a.sqm, b.sqm);
    setStatus('direction-compare-status', directionName(a.az) + ' has ' + ratio.toFixed(2) +
      '× the modeled sky-background flux of ' + directionName(b.az) +
      ' at this altitude. This is a relative sky model comparison, not a guaranteed exposure-time change.');
  });

  document.getElementById('site-compare')?.addEventListener('click', () => {
    const from = Number(document.getElementById('site-comparison-from').value);
    const to = Number(document.getElementById('site-comparison-to').value);
    const a = finderPoints[from], b = finderPoints[to];
    if (!a || !b || from === to) return setStatus('site-comparison-status', 'Choose two different locations from a completed Finder search.', true);
    const ratio = backgroundFluxRatio(Number(a.sqm), Number(b.sqm));
    setStatus('site-comparison-status',
      (a.name || 'Location A') + ' has ' + ratio.toFixed(2) + '× the modeled sky-background flux of ' +
      (b.name || 'Location B') + '. This compares modeled background only; it does not predict exposure time or image quality.');
  });

  document.getElementById('catalogue-load')?.addEventListener('click', async event => {
    event.currentTarget.disabled = true;
    setStatus('target-status', 'Loading the existing astronomy target catalogue…');
    try {
      await ensureCatalogue(document.getElementById('target-select'));
      document.getElementById('planner-actions').hidden = false;
      setStatus('target-status', window.OAJ_TARGET_CATALOGUE.targets.length + ' fixed deep-sky targets are ready.');
    } catch {
      setStatus('target-status', 'The target catalogue could not be loaded. Please try again.', true);
      event.currentTarget.disabled = false;
    }
  });

  const skyTrackInput = () => {
    if (!finderLocation) throw new Error('Search for a place in the Finder first.');
    const targetId = document.getElementById('target-select').value;
    const date = document.getElementById('planner-date').value;
    if (!targetId || !date || !window.OAJ_TARGET_CATALOGUE?.targets) throw new Error('Load the catalogue and choose a target and date.');
    const targets = selectSkyTrackTargets(window.OAJ_TARGET_CATALOGUE.targets, [targetId]);
    return {
      site: { latitude_deg: finderLocation.latitude, longitude_deg: finderLocation.longitude },
      period: { mode: 'local_night', date },
      targets,
      sampling: { step_seconds: 1800 }
    };
  };

  document.getElementById('skytrack-load')?.addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true;
    try {
      const data = await getClient().skyTrack(skyTrackInput());
      renderSkyTrack(document.getElementById('skytrack-table'), data);
      setStatus('skytrack-status', 'SkyTrack returned modeled target geometry. It does not include cloud, seeing, transparency or actual sky measurements.');
    } catch (error) { setStatus('skytrack-status', error.message === 'Search for a place in the Finder first.' ? error.message : apiErrorMessage(error), true); }
    finally { button.disabled = false; }
  });

  document.getElementById('planner-build')?.addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true;
    setStatus('planner-status', 'Checking target geometry and modeled sky brightness…');
    try {
      const input = skyTrackInput();
      const geometry = await getClient().skyTrack(input);
      const target = geometry.targets[0];
      const usable = geometry.timeline.map((point, index) => ({
        utc: point.utc, geometry: target.samples[index].geometry
      })).filter(point => point.geometry.above_horizon && point.geometry.astronomical_darkness);
      if (!usable.length) throw new Error('No dark, above-horizon samples were found for this target and date.');
      if (usable.length > 72) throw new Error('The sampled window is larger than the supported APEX batch. Increase the time step and try again.');
      const directional = await getClient().directions({
        ...finderLocation,
        directions: usable.map(point => ({
          alt: point.geometry.altitude_deg, az: point.geometry.azimuth_deg
        }))
      });
      const rows = usable.map((point, index) => ({
        utc: point.utc,
        alt: point.geometry.altitude_deg,
        az: point.geometry.azimuth_deg,
        sqm: directional.results[index].sqm,
        bortle: directional.results[index].bortleClass
      }));
      addFeatureSamples(document.getElementById('planner-table'), rows);
      const windows = evaluateWindows(rows);
      const results = document.getElementById('planner-windows');
      results.replaceChildren();
      if (!windows.length) {
        setStatus('planner-status', 'There is not enough contiguous modeled data to rank a 60-minute window. The sample table is still available.');
      } else {
        const list = document.createElement('ol');
        windows.forEach(windowResult => {
          const item = document.createElement('li');
          item.textContent = windowResult.start + ' to ' + windowResult.end +
            ' — about ' + windowResult.ratio.toFixed(2) +
            '× the modeled background flux of the darkest sampled reference in this plan.';
          list.append(item);
        });
        results.append(list);
        setStatus('planner-status', 'Ranked windows combine modeled target geometry with APEX modeled sky brightness. They are planning estimates, not exposure guarantees.');
      }
    } catch (error) {
      const message = error.message && /Search for a place|Load the catalogue|No dark, above-horizon|larger than the supported/.test(error.message)
        ? error.message : apiErrorMessage(error);
      setStatus('planner-status', message, true);
    } finally { button.disabled = false; }
  });

  // The existing Finder and its modeled attribution remain independent and usable
  // even if storage, advanced scripts, or API calls fail.
  const now = new Date();
  const to = now.toISOString().slice(0, 7);
  const fromDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  document.getElementById('history-to').value = to;
  document.getElementById('history-from').value = fromDate.toISOString().slice(0, 7);
}
