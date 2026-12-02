import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DARKSKY_FEATURES_ENABLED,
  assertZenithResponse,
  assertHistoryResponse,
  assertDirectionalResponse,
  assertDirectionBatch,
  catalogueTargetToSkyTrack,
  selectSkyTrackTargets,
  monthlyChartPoints,
  backgroundFluxRatio,
  timeWeightedBackground
} from '../src/lib/darkskysites/contracts.mjs';

const quality = { status: 'screened', method: 'synthetic', coverageVerified: false, flags: [] };
const dataset = { id: 'synthetic-2026-01', type: 'monthly', period: '2026-01' };

test('new API features remain hard-disabled', () => assert.equal(DARKSKY_FEATURES_ENABLED, false));

test('catalogue coordinates map to exact SkyTrack request fields and J2000 frame', () => {
  const target = catalogueTargetToSkyTrack({
    id: 'm31', name: 'Andromeda Galaxy', catalogue: 'M31 · NGC 224',
    ra: '00:42:44.30', dec: 41.269
  });
  assert.deepEqual(target, { client_id: 'm31', catalog_id: 'M31' });
  const manual = catalogueTargetToSkyTrack({
    id: 'custom', name: 'Custom target', catalogue: 'Unknown alias',
    ra: '12:00:00', dec: 10
  });
  assert.deepEqual(manual, {
    client_id: 'custom',
    coordinates: { ra_deg: 180, dec_deg: 10, frame: 'J2000_MEAN_EQUATORIAL' }
  });
  assert.throws(() => selectSkyTrackTargets([], []), /one and eight/);
  assert.throws(() => catalogueTargetToSkyTrack({ id: 'bad', ra: '25:00:00', dec: 0 }), /valid HH/);
});

test('Zenith contract requires attribution, provenance and finite values', () => {
  assert.equal(assertZenithResponse({
    latitude: 53, longitude: -2, sqm: 20.1, bortleClass: 5,
    dataset, quality, attribution: 'darkskysites.com'
  }).sqm, 20.1);
  assert.throws(() => assertZenithResponse({
    latitude: 53, longitude: -2, sqm: 0, bortleClass: 5, dataset, quality
  }), /provenance/);
});

test('history retains unavailable month as a gap and rejects zero substitution', () => {
  const response = { latitude: 53, longitude: -2, attribution: 'darkskysites.com', data: [
    { month: '2026-01', status: 'available', sqm: 20, baseSqm: 19.8, dataset, quality },
    { month: '2026-02', status: 'unavailable', sqm: null, dataset: null, reason: 'missing_tile' },
    { month: '2026-03', status: 'available', sqm: 20.2, baseSqm: 20, dataset: { ...dataset, period: '2026-03' }, quality }
  ] };
  assert.deepEqual(monthlyChartPoints(assertHistoryResponse(response)).map(x => x.sqm), [20, null, 20.2]);
  assert.throws(() => assertHistoryResponse({ ...response, data: [
    response.data[0], { ...response.data[1], sqm: 0 }, response.data[2]
  ] }), /gaps/);
});

test('directional and batch contracts preserve annual model metadata', () => {
  const base = {
    latitude: 53, longitude: -2, attribution: 'darkskysites.com',
    valueType: 'modeled-sky-brightness', model: { name: 'APEX', version: 'synthetic-v1' },
    dataset: { id: 'synthetic-annual', type: 'annual', period: '2025' }
  };
  const zenithReference = { baseSqm: 20, dataset, quality, llfcApplied: false };
  assert.equal(assertDirectionalResponse({
    ...base, zenithReference, result: { alt: 25, az: 90, sqm: 19.5, bortleClass: 6 }
  }).result.az, 90);
  assert.equal(assertDirectionBatch({
    ...base, sampleCount: 1, results: [{ alt: 25, az: 90, sqm: 19.5, bortleClass: 6 }]
  }).sampleCount, 1);
  assert.throws(() => assertDirectionBatch({ ...base, sampleCount: 2, results: [] }), /sample count/);
});

test('one SQM magnitude corresponds to about 2.512x modeled background flux', () => {
  assert.ok(Math.abs(backgroundFluxRatio(20, 21) - 2.5118864315) < 1e-9);
  assert.equal(backgroundFluxRatio(21, 21), 1);
});

test('time integration uses linear flux, counts coverage and does not bridge large gaps', () => {
  const result = timeWeightedBackground([
    { utc: '2026-01-01T00:00:00Z', sqm: 21 },
    { utc: '2026-01-01T00:10:00Z', sqm: 20 },
    { utc: '2026-01-01T01:00:00Z', sqm: 10 }
  ], 21);
  assert.equal(result.coveredSeconds, 600);
  assert.ok(result.meanBackgroundFluxRatio > 1);
  assert.equal(timeWeightedBackground([{ utc: 'bad', sqm: 20 }], 21).meanBackgroundFluxRatio, null);
});
