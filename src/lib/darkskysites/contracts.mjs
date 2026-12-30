/**
 * DarkSkySites API contract helpers.
 *
 * This module is deliberately not imported by any production page. The live
 * integration remains disabled until the existing Worker has been inspected
 * and securely configured.
 */
export const DARKSKY_FEATURES_ENABLED = false;
export const ATTRIBUTION_URL = 'https://darkskysites.com/';

const finite = value => typeof value === 'number' && Number.isFinite(value);
const validCoordinates = value => value && finite(value.latitude) && finite(value.longitude)
  && value.latitude >= -90 && value.latitude <= 90
  && value.longitude >= -180 && value.longitude <= 180;

export function assertZenithResponse(value) {
  if (!validCoordinates(value) || !finite(value.sqm) || !finite(value.bortleClass)
      || !value.dataset || typeof value.dataset.id !== 'string'
      || !value.quality || !Array.isArray(value.quality.flags)
      || value.attribution !== 'darkskysites.com') {
    throw new TypeError('Invalid DarkSkySites Zenith response or missing provenance.');
  }
  return value;
}

/** Convert this site's existing fixed-target catalogue fields to SkyTrack J2000 coordinates. */
export function catalogueTargetToSkyTrack(target) {
  if (!target || typeof target.id !== 'string' || typeof target.ra !== 'string'
      || !finite(target.dec) || target.dec < -90 || target.dec > 90) {
    throw new TypeError('Target needs an id, sexagesimal RA and valid declination.');
  }
  const parts = target.ra.split(':').map(Number);
  if (parts.length !== 3 || !parts.every(Number.isFinite)
      || parts[0] < 0 || parts[0] >= 24 || parts[1] < 0 || parts[1] >= 60
      || parts[2] < 0 || parts[2] >= 60) {
    throw new TypeError('Target RA must use valid HH:MM:SS J2000 notation.');
  }
  const raDegrees = (parts[0] + parts[1] / 60 + parts[2] / 3600) * 15;
  const canonical = String(target.catalogue || '').split('·')[0].trim();
  const catalogId = canonical.match(/^[A-Z]{1,4}\s?\d+(?:\.\d+)?$/) ? canonical : '';
  return {
    client_id: target.id,
    ...(catalogId ? { catalog_id: catalogId } : {
      coordinates: { ra_deg: raDegrees, dec_deg: target.dec, frame: 'J2000_MEAN_EQUATORIAL' }
    })
  };
}

/** SkyTrack accepts fixed deep-sky targets only and documents a maximum of eight. */
export function selectSkyTrackTargets(catalogue, ids) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 8) {
    throw new RangeError('Choose between one and eight fixed targets.');
  }
  const targets = Array.isArray(catalogue) ? catalogue : [];
  const byId = new Map(targets.map(target => [target.id, target]));
  return ids.map(id => {
    const target = byId.get(id);
    if (!target) throw new TypeError('Selected target is not in the existing catalogue.');
    return catalogueTargetToSkyTrack(target);
  });
}

export function assertHistoryResponse(value) {
  if (!validCoordinates(value) || !Array.isArray(value.data)
      || value.attribution !== 'darkskysites.com') {
    throw new TypeError('Invalid DarkSkySites history response.');
  }
  let previous = '';
  for (const entry of value.data) {
    if (!entry || !/^\d{4}-\d{2}$/.test(entry.month)
        || entry.month <= previous
        || !['available', 'unavailable'].includes(entry.status)) {
      throw new TypeError('History must be ordered and preserve each month status.');
    }
    previous = entry.month;
    if (entry.status === 'available'
        && (!finite(entry.sqm) || !finite(entry.baseSqm) || !entry.dataset?.id
          || !entry.quality || !Array.isArray(entry.quality.flags))) {
      throw new TypeError('Available history entries require values and provenance.');
    }
    if (entry.status === 'unavailable' && entry.sqm != null) {
      throw new TypeError('Unavailable months must remain gaps, never numeric zeroes.');
    }
  }
  return value;
}

export function assertDirectionalResponse(value) {
  if (!validCoordinates(value) || value.valueType !== 'modeled-sky-brightness'
      || !value.dataset?.id || !value.model?.version
      || value.attribution !== 'darkskysites.com'
      || !value.zenithReference?.dataset?.id || !value.zenithReference?.quality
      || !finite(value.result?.alt) || !finite(value.result?.az)
      || !finite(value.result?.sqm) || !finite(value.result?.bortleClass)) {
    throw new TypeError('Invalid APEX directional response or missing provenance.');
  }
  return value;
}

export function assertDirectionBatch(value) {
  if (!validCoordinates(value) || value.valueType !== 'modeled-sky-brightness'
      || !value.dataset?.id || !value.model?.version
      || value.attribution !== 'darkskysites.com'
      || !Array.isArray(value.results) || value.sampleCount !== value.results.length) {
    throw new TypeError('Invalid APEX batch response or sample count.');
  }
  for (const sample of value.results) {
    if (![sample.alt, sample.az, sample.sqm, sample.bortleClass].every(finite)) {
      throw new TypeError('APEX batch contains an invalid sample.');
    }
  }
  return value;
}

/**
 * Compare modeled sky-background brightness at one or more matched samples.
 * Returns a relative flux ratio, not a percentage of light pollution or an
 * imaging-performance guarantee.
 */
export function backgroundFluxRatio(sqm, referenceSqm) {
  if (!finite(sqm) || !finite(referenceSqm)) throw new TypeError('SQM values must be finite numbers.');
  return 10 ** (-0.4 * (sqm - referenceSqm));
}

/**
 * Integrate relative background flux over adjacent valid samples only.
 * Missing samples and intervals over maxGapSeconds remain uncovered.
 */
export function timeWeightedBackground(samples, referenceSqm, maxGapSeconds = 1800) {
  if (!Array.isArray(samples) || !finite(maxGapSeconds) || maxGapSeconds <= 0) {
    throw new TypeError('Samples and a positive maximum gap are required.');
  }
  const ordered = [...samples].sort((a, b) => Date.parse(a.utc) - Date.parse(b.utc));
  let weightedFluxSeconds = 0;
  let coveredSeconds = 0;
  for (let i = 1; i < ordered.length; i++) {
    const left = ordered[i - 1], right = ordered[i];
    const duration = (Date.parse(right.utc) - Date.parse(left.utc)) / 1000;
    if (!Number.isFinite(duration) || duration <= 0 || duration > maxGapSeconds
        || !finite(left.sqm) || !finite(right.sqm)) continue;
    // Trapezoidal integration is performed in linear brightness space.
    weightedFluxSeconds += (backgroundFluxRatio(left.sqm, referenceSqm)
      + backgroundFluxRatio(right.sqm, referenceSqm)) * 0.5 * duration;
    coveredSeconds += duration;
  }
  return {
    meanBackgroundFluxRatio: coveredSeconds ? weightedFluxSeconds / coveredSeconds : null,
    coveredSeconds,
    referenceSqm
  };
}

export function monthlyChartPoints(response) {
  assertHistoryResponse(response);
  return response.data.map(entry => ({
    month: entry.month,
    sqm: entry.status === 'available' ? entry.sqm : null,
    status: entry.status,
    dataset: entry.dataset ?? null,
    quality: entry.quality ?? null
  }));
}
