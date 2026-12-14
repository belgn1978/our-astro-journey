import { createDarkSkyClient, DarkSkyClientError } from '../lib/darkskysites/client.mjs';
import { selectSkyTrackTargets, backgroundFluxRatio } from '../lib/darkskysites/contracts.mjs';

import { bearing, monthLabel, nightClock, rankWindows } from '../lib/darkskysites/night.mjs';
import {
  el,
  renderHistory,
  renderDirections,
  directionLabel,
  renderTrack,
  renderPlan
} from './darksky-results.mjs';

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
  return {
    explanations: true,
    features: Object.fromEntries(FEATURES.map((key) => [key, false])),
    help: {},
    panels: {}
  };
}

function readPrefs() {
  try {
    const stored = JSON.parse(localStorage.getItem(PREF_KEY));
    const result = defaults();
    if (stored && typeof stored.explanations === 'boolean') result.explanations = stored.explanations;
    for (const key of FEATURES) {
      if (typeof stored?.panels?.[key] === 'boolean') result.panels[key] = stored.panels[key];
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
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch {
    /* Preferences are optional. */
  }
}

function apiErrorMessage(error) {
  if (error instanceof DarkSkyClientError) {
    if (error.code === 'QUOTA_LIMIT_REACHED')
      return 'The shared safe-usage limit has been reached. Please try again later.';
    if (error.code === 'RATE_LIMITED') return 'Please wait a moment before requesting another result.';
    if (error.code === 'QUOTA_GUARD_UNAVAILABLE')
      return 'The service is temporarily unavailable while its usage protection recovers.';
    if (error.code === 'TIMEOUT') return 'The service took too long to respond. Try again later.';
    if (error.code === 'FEATURE_DISABLED') return 'This feature is not enabled.';
  }
  return 'We could not load this modeled result. Check your connection and try again later.';
}

async function ensureCatalogue(select) {
  if (!window.OAJ_TARGET_CATALOGUE?.targets?.length) {
    for (const src of CATALOGUE_SCRIPTS) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.async = false;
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
  placeholder.value = '';
  placeholder.textContent = 'Choose a fixed deep-sky target';
  select.append(placeholder);
  targets
    .filter((target) => target.ra && Number.isFinite(target.dec) && target.dec >= -90 && target.dec <= 90)
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((target) => {
      const option = document.createElement('option');
      option.value = target.id;
      option.textContent = target.name + ' (' + (target.catalogue || target.id) + ')';
      select.append(option);
    });
}

const byId = (id) => document.getElementById(id);
const panel = (key) => document.querySelector('[data-feature-panel="' + key + '"]');
const action = {
  history: 'history-load',
  directions: 'directions-load',
  skytrack: 'skytrack-load',
  planner: 'planner-build'
};
const outputs = {
  history: ['history-chart', 'history-table'],
  directions: ['directions-chart', 'directions-table', 'direction-compare-status'],
  comparison: [],
  skytrack: ['skytrack-summary', 'skytrack-chart', 'skytrack-table'],
  planner: ['planner-windows', 'planner-table']
};
const statusId = (key) => (key === 'comparison' ? 'site-comparison-status' : key + '-status');
function status(id, text, state = 'ready') {
  const node = byId(id);
  node.textContent = text;
  node.dataset.state = state;
}
function selectOptions(node, items) {
  node.replaceChildren(
    ...items.map((text, index) => {
      const option = el('option', text);
      option.value = String(index);
      return option;
    })
  );
}
function pointName(point) {
  if (point.name) return point.name;
  const lat = Number(point.latitude),
    lon = Number(point.longitude);
  return lat.toFixed(3) + '°, ' + lon.toFixed(3) + '°';
}
function siteName(site) {
  const coords = pointName({ latitude: site.latitude, longitude: site.longitude });
  return site.label ? site.label + ' (' + coords + ')' : coords;
}
function compare(id, a, b, first, second, warning) {
  const ratio = backgroundFluxRatio(a, b),
    percent = Math.round(Math.abs(1 - ratio) * 100);
  const words = percent
    ? 'approximately ' + percent + '% ' + (ratio < 1 ? 'less' : 'more')
    : 'approximately the same amount of';
  const relation = percent ? ' than ' : ' as ';
  status(id, first + ' has ' + words + ' modeled sky-background light' + relation + second + '.');
  const node = byId(id);
  const note = el('small', ' ' + ratio.toFixed(2) + '× the modeled sky-background flux. ' + warning);
  note.className = 'ds-caption';
  node.append(note);
}
function sameSite(response, site) {
  if (
    Math.abs(response.latitude - site.latitude) > 0.001 ||
    Math.abs(response.longitude - site.longitude) > 0.001
  ) {
    throw new Error('The returned coordinates do not match the selected site.');
  }
}
function bringIntoView(id) {
  const node = byId(id);
  const headers = [...document.querySelectorAll('#header-main,.oaj-staging-notice')];
  const offset = Math.max(
    0,
    ...headers
      .filter((header) => ['sticky', 'fixed'].includes(getComputedStyle(header).position))
      .map((header) => header.getBoundingClientRect().bottom)
  );
  node.focus({ preventScroll: true });
  const top = node.getBoundingClientRect().top;
  if (top < offset + 12 || top > window.innerHeight * 0.66)
    window.scrollBy({ top: top - offset - 16, behavior: 'instant' });
}

export function initDarkSkyAdvancedTools() {
  const advanced = byId('darksky-advanced-tools');
  if (!advanced || initialized) return;
  initialized = true;
  const prefs = readPrefs(),
    revisions = Object.fromEntries(FEATURES.map((key) => [key, 0]));
  const client = createDarkSkyClient({ enabled: true });
  const active = new Map();
  const nightKeys = ['skytrack', 'planner'];
  const targetSelect = byId('target-select');
  const dateInput = byId('planner-date');
  let previousTarget = targetSelect.value, previousDate = dateInput.value;
  let site = null,
    points = [],
    directions = [],
    geometryCache = null;
  function missingNightInput() {
    if (!site) return 'Search in the Finder to choose an observing location.';
    if (!targetSelect.value) return targetSelect.options.length > 1
      ? 'Choose a catalogue target.' : 'Load the target catalogue and choose a target.';
    if (!dateInput.value || !dateInput.validity.valid) return 'Choose an observing date.';
    return '';
  }
  function syncAction(key) {
    if (!action[key]) return;
    const isNight = nightKeys.includes(key);
    const missing = isNight ? missingNightInput() : '';
    const ready = Boolean(site && prefs.features[key] && !active.has(key) && !missing);
    byId(action[key]).disabled = !ready;
    if (isNight && byId(statusId(key)).dataset.state === 'idle') {
      const prompt = key === 'skytrack' ? 'Ready to show the target path.' : 'Ready to find a modeled imaging window.';
      status(statusId(key), missing || prompt, 'idle');
    }
    return ready;
  }
  const reset = (key, message = '') => {
    revisions[key]++;
    active.delete(key);
    for (const id of outputs[key]) {
      const node = byId(id);
      node.replaceChildren();
      const records = node.closest('.ds-records');
      if (records) {
        records.hidden = true;
        records.open = false;
      }
    }
    if (key === 'directions') {
      directions = [];
      byId('direction-comparison').hidden = true;
    }
    status(statusId(key), message, 'idle');
    syncAction(key);
  };
  const sync = (key) => {
    const enabled = prefs.features[key],
      node = panel(key);
    byId('feature-' + key).checked = enabled;
    node.hidden = !enabled;
    node.open = enabled && (prefs.panels[key] ?? true);
    for (const button of document.querySelectorAll('[data-feature-control="' + key + '"]'))
      button.hidden = !enabled;
    const targets = prefs.features.skytrack || prefs.features.planner;
    byId('target-tools-panel').hidden = !targets;
    byId('shared-target-controls').hidden = !targets;
    syncAction(key);
  };
  for (const key of FEATURES) {
    sync(key);
    byId('feature-' + key).addEventListener('change', (event) => {
      prefs.features[key] = event.currentTarget.checked;
      if (!prefs.features[key]) reset(key);
      sync(key);
      safeSave(prefs);
    });
    panel(key)
      .querySelector('summary')
      .addEventListener('click', () => {
        prefs.panels[key] = !panel(key).open;
        safeSave(prefs);
      });
  }
  const helps = [...advanced.querySelectorAll('.darksky-advanced-explanation')];
  const syncHelp = () => {
    const button = byId('explanations-toggle');
    button.setAttribute('aria-pressed', String(prefs.explanations));
    button.textContent = prefs.explanations ? 'Hide explanations' : 'Show explanations';
    for (const help of helps) {
      help.hidden = !prefs.explanations;
      help.open = prefs.help[help.dataset.helpKey] === true;
    }
  };
  for (const help of helps)
    help.querySelector('summary').addEventListener('click', () => {
      prefs.help[help.dataset.helpKey] = !help.open;
      safeSave(prefs);
    });
  byId('explanations-toggle').addEventListener('click', () => {
    prefs.explanations = !prefs.explanations;
    syncHelp();
    safeSave(prefs);
  });
  syncHelp();
  function useSite(detail) {
    const next = detail && Number.isFinite(detail.latitude) && Number.isFinite(detail.longitude) ? detail : null;
    const changed = !site || !next || next.latitude !== site.latitude || next.longitude !== site.longitude ||
      next.label !== site.label || next.timezone !== site.timezone;
    site = next;
    points = site
      ? (site.points || []).filter(
          (p) =>
            Number.isFinite(Number(p.sqm)) &&
            p.sqm != null &&
            Number.isFinite(Number(p.latitude)) &&
            Number.isFinite(Number(p.longitude))
        )
      : [];
    if (changed) {
      geometryCache = null;
      for (const key of FEATURES) reset(key);
    } else {
      // Sampling a location can finish while its target path is already on screen.
      reset('comparison');
    }
    const labels = points.map((p) => pointName(p) + ' · ' + Number(p.sqm).toFixed(2) + ' SQM');
    selectOptions(byId('site-comparison-from'), labels);
    selectOptions(byId('site-comparison-to'), labels);
    if (points.length > 1) byId('site-comparison-to').selectedIndex = 1;
    byId('site-compare').disabled = points.length < 2;
    status(
      'advanced-location-status',
      site ? 'Observing location: ' + siteName(site) : 'Search in the Finder to set your observing location.'
    );
  }
  window.addEventListener('oaj:darksky-search-start', () => useSite(null));
  window.addEventListener('oaj:darksky-location', (e) => useSite(e.detail));
  window.addEventListener('oaj:darksky-search-results', (e) => useSite(e.detail));
  const finderSite = () => window.oajGetDarkSkyResult?.() || window.oajGetDarkSkyLocation?.();
  useSite(finderSite());
  function syncNightSelection() {
    const restored = !site && finderSite();
    if (restored) useSite(restored);
    if (targetSelect.value !== previousTarget || dateInput.value !== previousDate) {
      previousTarget = targetSelect.value;
      previousDate = dateInput.value;
      geometryCache = null;
      for (const key of nightKeys) reset(key);
    } else {
      for (const key of nightKeys) syncAction(key);
    }
  }
  const historyFrom = byId('history-from');
  const historyTo = byId('history-to');
  const now = new Date();
  historyTo.value = now.toISOString().slice(0, 7);
  historyFrom.value = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1))
    .toISOString()
    .slice(0, 7);
  let previousFrom = historyFrom.value, previousTo = historyTo.value;
  function syncHistoryRange() {
    if (historyFrom.value === previousFrom && historyTo.value === previousTo) return;
    previousFrom = historyFrom.value;
    previousTo = historyTo.value;
    reset('history', 'Date range changed. Load the selected months.');
  }
  for (const field of [historyFrom, historyTo]) {
    field.addEventListener('input', syncHistoryRange);
    field.addEventListener('change', syncHistoryRange);
  }
  byId('directions-altitude').addEventListener('change', () =>
    reset('directions', 'Altitude changed. Load the compass for this altitude.')
  );
  for (const field of [targetSelect, dateInput]) {
    field.addEventListener('input', syncNightSelection);
    field.addEventListener('change', syncNightSelection);
  }
  function syncPickers() {
    syncNightSelection();
    syncHistoryRange();
  }
  window.addEventListener('pageshow', syncPickers);
  window.addEventListener('focus', syncPickers);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncPickers();
  });
  for (const id of ['comparison-from', 'comparison-to'])
    byId(id).addEventListener('change', () => status('direction-compare-status', ''));
  for (const id of ['site-comparison-from', 'site-comparison-to'])
    byId(id).addEventListener('change', () => status('site-comparison-status', ''));
  async function run(key, loading, work) {
    if (nightKeys.includes(key)) syncNightSelection();
    if (key === 'history') syncHistoryRange();
    if (!syncAction(key)) return;
    reset(key);
    const revision = revisions[key],
      current = () => {
        // A picker can update its value before delivering an event or returning focus.
        if (key === 'history' && revisions[key] === revision) syncHistoryRange();
        return revisions[key] === revision;
      };
    active.set(key, revision);
    const id = statusId(key);
    const guide = nightKeys.includes(key);
    panel(key).open = true;
    syncAction(key);
    status(id, loading, 'loading');
    if (guide) bringIntoView(id);
    try {
      const result = await work(current);
      if (current() && result) status(id, result.text, result.state || 'success');
    } catch (error) {
      if (current())
        status(id, error instanceof DarkSkyClientError ? apiErrorMessage(error) : error.message, 'error');
    } finally {
      if (current()) {
        active.delete(key);
        syncAction(key);
      }
    }
  }
  byId('history-load').onclick = () =>
    run('history', 'Loading monthly records…', async (current) => {
      const from = historyFrom.value, to = historyTo.value;
      if (!from || !to || from > to) throw new Error('Choose a start month on or before the end month.');
      const loc = site,
        data = await client.history({ latitude: loc.latitude, longitude: loc.longitude, from, to });
      if (!current()) return;
      sameSite(data, loc);
      const available = data.data.some((r) => r.status === 'available');
      return {
        text:
          renderHistory(data) + ' ' + siteName(loc) + ' · ' + monthLabel(from) + ' – ' + monthLabel(to) + '.',
        state: available ? 'success' : 'empty'
      };
    });
  byId('directions-load').onclick = () =>
    run('directions', 'Loading compass readings…', async (current) => {
      const loc = site,
        alt = Number(byId('directions-altitude').value);
      const data = await client.directions({
        latitude: loc.latitude,
        longitude: loc.longitude,
        profile: { type: 'horizon', azimuthStep: 30, altitudes: [alt] }
      });
      if (!current()) return;
      sameSite(data, loc);
      directions = data.results;
      const text = renderDirections(data, alt);
      if (directions.length) {
        const labels = directions.map((p) => directionLabel(p) + ' · ' + p.sqm.toFixed(2) + ' SQM');
        selectOptions(byId('comparison-from'), labels);
        selectOptions(byId('comparison-to'), labels);
        if (labels.length > 1) byId('comparison-to').selectedIndex = 1;
        byId('direction-comparison').hidden = labels.length < 2;
      }
      return {
        text: text + ' ' + siteName(loc) + ' · ' + alt + '° altitude.',
        state: directions.length ? 'success' : 'empty'
      };
    });
  byId('direction-compare').onclick = () => {
    const a = directions[byId('comparison-from').selectedIndex],
      b = directions[byId('comparison-to').selectedIndex];
    if (!a || !b || a === b)
      return status('direction-compare-status', 'Choose two different bearings.', 'error');
    compare(
      'direction-compare-status',
      a.sqm,
      b.sqm,
      directionLabel(a),
      directionLabel(b),
      'This is not a guaranteed exposure-time change.'
    );
  };
  byId('site-compare').onclick = () => {
    const a = points[byId('site-comparison-from').selectedIndex],
      b = points[byId('site-comparison-to').selectedIndex];
    if (!a || !b || a === b)
      return status('site-comparison-status', 'Choose two different Finder locations.', 'error');
    compare(
      'site-comparison-status',
      Number(a.sqm),
      Number(b.sqm),
      pointName(a),
      pointName(b),
      'This does not predict exposure time or image quality.'
    );
  };
  byId('catalogue-load').onclick = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    status('target-status', 'Loading the target catalogue…', 'loading');
    try {
      await ensureCatalogue(targetSelect);
      syncNightSelection();
      byId('planner-actions').hidden = false;
      status(
        'target-status',
        byId('target-select').options.length - 1 + ' fixed deep-sky targets are ready.'
      );
    } catch {
      button.disabled = false;
      status('target-status', 'The catalogue could not load. Try again.', 'error');
    }
  };
  function night() {
    const date = byId('planner-date').value,
      id = byId('target-select').value;
    const target = window.OAJ_TARGET_CATALOGUE?.targets?.find((t) => t.id === id);
    if (!date || !target) throw new Error('Choose a catalogue target and observing date.');
    const input = {
      site: { latitude_deg: site.latitude, longitude_deg: site.longitude },
      period: { mode: 'local_night', date },
      targets: selectSkyTrackTargets([target], [id]),
      sampling: { step_seconds: 1800 }
    };
    const key = JSON.stringify(input);
    if (geometryCache?.key !== key) {
      const promise = client.skyTrack(input);
      geometryCache = { key, promise };
      promise.catch(() => {
        if (geometryCache?.promise === promise) geometryCache = null;
      });
    }
    return { data: geometryCache.promise, target, date, loc: site };
  }
  function track(data, selection) {
    const target = data.targets.find((t) => t.client_id === selection.target.id);
    const clock = nightClock(data.period?.time_zone, selection.loc.timezone);
    const rows = data.timeline.map((p, i) => {
      const g = target.samples[i].geometry;
      return {
        utc: p.utc,
        alt: g.altitude_deg,
        az: g.azimuth_deg,
        visible: g.above_horizon,
        dark: g.astronomical_darkness
      };
    });
    const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(
      new Date(selection.date + 'T12:00:00Z')
    );
    const identity =
      selection.target.name + ' · ' + siteName(selection.loc) + ' · night of ' + date + ' · ' + clock.zone;
    return { rows, clock, identity };
  }
  byId('skytrack-load').onclick = () =>
    run('skytrack', 'Loading the target path…', async (current) => {
      const selection = night(),
        data = await selection.data;
      if (!current()) return;
      const { rows, clock, identity } = track(data, selection);
      renderTrack(rows, clock);
      const visible = rows.some((r) => r.visible);
      return {
        text:
          identity +
          '. ' +
          (visible ? 'Sampled modeled target geometry.' : 'Target below the horizon at every sampled time.'),
        state: visible ? 'success' : 'empty'
      };
    });
  byId('planner-build').onclick = () =>
    run('planner', 'Finding dark, above-horizon windows…', async (current) => {
      const selection = night(),
        data = await selection.data;
      if (!current()) return;
      const { rows, clock, identity } = track(data, selection);
      const usable = rows.filter((p) => p.visible && p.dark);
      if (!usable.length)
        return {
          text: identity + '. No dark, above-horizon samples for this target and night.',
          state: 'empty'
        };
      if (usable.length > 72) throw new Error('Too many samples for a single supported compass request.');
      const result = await client.directions({
        latitude: selection.loc.latitude,
        longitude: selection.loc.longitude,
        directions: usable.map((p) => ({ alt: p.alt, az: p.az }))
      });
      if (!current()) return;
      sameSite(result, selection.loc);
      if (result.results.length !== usable.length)
        throw new Error('The directional samples are incomplete. Try again.');
      const samples = usable.map((p, i) => {
        const reading = result.results[i],
          delta = Math.abs(reading.az - p.az) % 360;
        if (Math.abs(reading.alt - p.alt) > 0.02 || Math.min(delta, 360 - delta) > 0.02)
          throw new Error('The returned directions do not match this target path.');
        return { ...p, sqm: reading.sqm, bortle: reading.bortleClass };
      });
      const windows = rankWindows(samples);
      renderPlan(samples, windows, clock);
      return {
        text:
          identity +
          '. ' +
          (windows.length
            ? 'Ranked windows with the target above the horizon in astronomical darkness. Check the weather and your view.'
            : 'Not enough contiguous modeled data to rank a 60-minute window.'),
        state: windows.length ? 'success' : 'empty'
      };
    });
}
