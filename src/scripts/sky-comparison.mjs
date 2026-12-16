import { backgroundFluxRatio } from '../lib/darkskysites/contracts.mjs';
import { bearing, monthLabel } from '../lib/darkskysites/night.mjs';
import { el } from './darksky-results.mjs';

const id = key => document.getElementById(key);
const valid = p => Number.isFinite(p?.latitude) && Math.abs(p.latitude) <= 90 &&
  Number.isFinite(p.longitude) && Math.abs(p.longitude) <= 180;
const keyOf = p => [p.latitude, p.longitude].map(x => x.toFixed(5)).join(',');
const normal = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function sampleLabel(origin, point) {
  const rad = Math.PI / 180, a = origin.latitude * rad, b = point.latitude * rad;
  const delta = (point.longitude - origin.longitude) * rad;
  const h = Math.sin((b-a)/2)**2 + Math.cos(a)*Math.cos(b)*Math.sin(delta/2)**2;
  const miles = 7917.52 * Math.asin(Math.min(1, Math.sqrt(h)));
  const angle = Math.atan2(Math.sin(delta)*Math.cos(b),
    Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(delta)) / rad;
  const label = origin.label || 'the search centre';
  if (miles < 0.001) return label;
  return (miles < 0.05 ? 'Under 0.1' : miles.toFixed(1)) + ' mi ' + bearing(angle) + ' of ' + label;
}

export function sharedMonth(left, right) {
  const usable = r => r.status === 'available' && Number.isFinite(r.sqm) &&
    typeof r.dataset?.id === 'string' && r.dataset.id.trim() &&
    (!r.dataset.type || r.dataset.type === 'monthly') &&
    (!r.dataset.period || r.dataset.period === r.month);
  for (const a of [...left].reverse()) {
    if (!usable(a)) continue;
    const b = right.find(r => usable(r) && r.month === a.month && r.dataset.id === a.dataset.id);
    if (b) return [a,b];
  }
  return null;
}

async function matches(query, country) {
  const curated = (window.OAJ_KNOWN_ASTRONOMY_SITES || []).filter(p =>
    (!country || p.countryCode === country) &&
    [p.name,...(p.aliases || [])].some(name => normal(name) === normal(query)));
  if (curated.length) return curated.map(p => ({...p, label:p.name + ', ' + p.region}));
  if (window.looksLikeUkPostcode?.(query,country)) {
    const p = await window.geocodeUkPostcode(query);
    return valid(p) ? [{...p,label:[p.name,p.admin1,p.country].filter(Boolean).join(', ')}] : [];
  }
  if (country && /\d/.test(query) && window.geocodePostalByCountry) {
    const p = await window.geocodePostalByCountry(query,country);
    if (valid(p)) return [{...p,label:[query,p.name,p.admin1,p.country].filter(Boolean).join(', ')}];
  }
  const params = new URLSearchParams({name:query,count:'8',language:'en',format:'json'});
  if (country) params.set('countryCode',country);
  const res = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + params, {signal:AbortSignal.timeout(10000)}).catch(() => null);
  const found = (res?.ok ? (await res.json()).results || [] : []).filter(valid).map(p => ({...p,
    label:[...new Set([p.name,p.admin2,p.admin1,p.country].filter(Boolean))].join(', ')}));
  if (found.length) return found;
  const fallback = new URLSearchParams({format:'jsonv2',limit:'5',q:query});
  if (country) fallback.set('countrycodes',country.toLowerCase());
  const response = await fetch('https://nominatim.openstreetmap.org/search?' + fallback, {signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error('Search unavailable');
  return (await response.json()).map(p => ({label:p.display_name,latitude:Number(p.lat),longitude:Number(p.lon)}))
    .filter(p => valid(p) && p.label);
}

function memo(load, ttl) {
  const entries = new Map();
  return (key, arg) => {
    const hit = entries.get(key);
    if (hit && hit.until > Date.now()) return hit.promise;
    if (entries.size >= 40) entries.delete(entries.keys().next().value);
    const promise = load(arg).catch(error => { entries.delete(key); throw error; });
    entries.set(key, {promise, until:Date.now()+ttl});
    return promise;
  };
}

export function initComparison(client) {
  const submit = id('site-compare'), status = id('site-comparison-status'), output = id('site-results');
  const lookup = memo(([q,c]) => matches(q,c), 600000);
  const history = memo(async input => {
    const result = await client.history(input);
    if (Math.abs(result.latitude-input.latitude)>0.001 || Math.abs(result.longitude-input.longitude)>0.001)
      throw new Error('Location mismatch');
    return result.data.filter(r => r.month >= input.from && r.month <= input.to);
  }, 300000);
  let revision = 0;
  function notify(message, state) {
    status.textContent = message;
    status.dataset.state = state;
  }
  function clear() {
    revision++;
    submit.disabled = false;
    notify('', 'idle');
    output.replaceChildren();
  }
  function field(side) {
    const input = id('place-'+side), find = id('find-'+side), note = id('place-note-'+side);
    const country = id('country-'+side), select = id('site-comparison-'+side);
    const choices = id('matches-'+side);
    const countries = id('darksky-country-select');
    for (const option of countries.options) country.append(new Option(option.text,option.value));
    country.value = '';
    let selected, samples = [], results = [], version = 0;
    function reset() {
      version++;
      clear();
      note.textContent = '';
      selected = null;
      select.value = '';
      choices.hidden = true;
      choices.replaceChildren();
      find.disabled = false;
    }
    function choose(place) {
      reset();
      if (!place) return;
      selected = place;
      input.value = place.label;
      note.textContent = place.label;
    }
    input.oninput = reset;
    input.onchange = () => { if (selected && input.value !== selected.label) reset(); };
    country.onchange = reset;
    select.onchange = () => {
      const index = select.value;
      if (index !== '') choose(samples[Number(index)]);
    };
    choices.onchange = () => {
      if (choices.value !== '') choose(results[Number(choices.value)]);
    };
    async function search() {
      if (find.disabled) return;
      reset();
      const query = input.value.trim(), token = version;
      if (!normal(query)) { note.textContent = 'Enter a place or postcode.'; input.focus(); return; }
      note.textContent = 'Searching…';
      find.disabled = true;
      try {
        const list = await lookup(country.value+'|'+query.toLowerCase(),[query,country.value]);
        if (token !== version) return;
        results = [...new Map(list.map(p => [keyOf(p),p])).values()];
        if (!results.length) { note.textContent = 'No match. Check the spelling or change country.'; return; }
        if (results.length === 1) { choose(results[0]); return; }
        choices.add(new Option('Select a match',''));
        results.forEach((p,i) => choices.add(new Option(p.label, String(i))));
        choices.hidden = false;
        note.textContent = 'Several places match. Choose the right one below.';
        choices.focus();
      } catch {
        if (token === version) note.textContent = 'Place search unavailable. Please try again.';
      } finally { if (token === version) find.disabled = false; }
    }
    find.onclick = search;
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); search(); } };
    return {
      value: () => input.value === selected?.label ? selected : null,
      cancel: () => { if (find.disabled) reset(); },
      update(site,points,changed) {
        if (changed) {
          input.value = '';
          country.value = '';
          choose(side === 'from' && site ? {...site,label:site.label || 'Finder search centre'} : null);
        }
        samples = points.map(p => ({latitude:Number(p.latitude),longitude:Number(p.longitude),
          label:p.name || sampleLabel(site,p)}));
        select.replaceChildren(new Option('Use a Finder result…',''));
        samples.forEach((p,i) => select.add(new Option(p.label,String(i))));
        select.hidden = !samples.length;
      }
    };
  }
  const left = field('from'), right = field('to');
  submit.onclick = async () => {
    if (submit.disabled) return;
    clear();
    const places = [left.value(),right.value()];
    if (!places.every(valid)) return notify('Find and select both locations first.', 'error');
    if (keyOf(places[0]) === keyOf(places[1])) return notify('These are the same location. Choose another place.', 'error');
    const token = revision, now = new Date();
    const to = now.toISOString().slice(0,7);
    const from = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-11,1)).toISOString().slice(0,7);
    submit.disabled = true;
    notify('Checking both skies for a shared month…','loading');
    try {
      const responses = [];
      for (const p of places) {
        responses.push(await history(keyOf(p)+'|'+to,{latitude:p.latitude,longitude:p.longitude,from,to}));
        if (token !== revision) return;
      }
      const pair = sharedMonth(...responses);
      if (!pair) return notify('No shared monthly dataset in the last 12 months. Try another location.', 'empty');
      const [a,b] = pair, dark = a.sqm >= b.sqm ? 0 : 1, light = 1-dark;
      const ratio = backgroundFluxRatio(pair[dark].sqm,pair[light].sqm);
      const percent = (100*(1-ratio)).toFixed(1).replace(/\.0$/,'');
      const headline = ratio === 1 ? 'Both skies have the same modeled brightness.' :
        places[dark].label+' is darker, with '+(percent==='0'?'under 0.1':percent==='100'?'over 99.9':percent)+
        '% less modeled sky-background light than '+places[light].label+' ('+
        (ratio<0.005?'under 0.005':ratio.toFixed(ratio>0.995?4:2))+'×).';
      notify(headline+' This does not predict exposure time, image quality or observing conditions.', 'success');
      output.append(el('strong',monthLabel(a.month)+' · latest shared month'),el('p','Shorter bars mean less sky-background light. Higher SQM means darker skies.'));
      pair.forEach((r,i) => {
        const row = el('div'), bar = el('div'), fill = el('div');
        row.className = 'ds-reading';
        bar.className = 'ds-bar';
        bar.setAttribute('aria-hidden','true');
        fill.style.width = (i===dark ? ratio*100 : 100)+'%';
        bar.append(fill);
        const bortle = Number.isInteger(r.bortleClass) && r.bortleClass>=1 && r.bortleClass<=9
          ? ' · estimated Bortle '+r.bortleClass : '';
        row.append(el('strong',places[i].label),el('div',r.sqm.toFixed(2)+' SQM'+bortle),bar);
        output.append(row);
      });
      const details = el('details');
      details.append(el('summary','Coordinates and dataset'),el('p','DarkSkySites monthly zenith model · '+a.dataset.id+' · SQM in mag/arcsec².'));
      places.forEach(p => details.append(el('p',p.label+' · '+keyOf(p))));
      output.append(details);
    } catch {
      if (token === revision) notify('Could not verify both locations. Wait a moment and try again.', 'error');
    } finally { if (token === revision) submit.disabled = false; }
  };
  return {
    update(site,points,changed) { for (const field of [left,right]) field.update(site,points,changed); },
    cancel() { clear(); left.cancel(); right.cancel(); }
  };
}
