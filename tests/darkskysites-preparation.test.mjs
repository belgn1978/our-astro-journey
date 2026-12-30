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
import { createDarkSkyClient, DarkSkyClientError } from '../src/lib/darkskysites/client.mjs';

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


test('live Worker client is disabled by default and never calls the network', async () => {
  let calls = 0;
  const client = createDarkSkyClient({ fetchImpl: async () => { calls += 1; } });
  await assert.rejects(client.history({}), error => error.code === 'FEATURE_DISABLED');
  assert.equal(calls, 0);
});

test('Worker client validates provenance, maps documented endpoints and omits credentials', async () => {
  const bodies = [
    { attribution: 'darkskysites.com', latitude: 51, longitude: 0, range: { from: '2026-01', to: '2026-01' },
      data: [{ month: '2026-01', status: 'unavailable', sqm: null }] },
    { attribution: 'darkskysites.com', latitude: 51, longitude: 0, valueType: 'modeled-sky-brightness',
      dataset: { id: 'annual-example' }, model: { version: 'model-example' },
      zenithReference: { dataset: { id: 'zenith-example' }, quality: { flags: [] } },
      result: { alt: 25, az: 90, sqm: 20, bortleClass: 5 } },
    { attribution: 'darkskysites.com', latitude: 51, longitude: 0, valueType: 'modeled-sky-brightness',
      dataset: { id: 'annual-example' }, model: { version: 'model-example' }, sampleCount: 1,
      zenithReference: { dataset: { id: 'zenith-example' }, quality: { flags: [] } },
      results: [{ alt: 25, az: 90, sqm: 20, bortleClass: 5 }] },
    { attribution: 'darkskysites.com', schema: 'skytrack.v1', requestId: 'example',
      timeline: [{ utc: '2026-12-02T00:00:00Z' }, { utc: '2026-12-02T00:30:00Z' }],
      site: { latitude_deg: 51, longitude_deg: 0 },
      targets: [{ client_id: 'm31', samples: [
        { time_index: 0, geometry: { altitude_deg: 20, azimuth_deg: 90, above_horizon: true, astronomical_darkness: true } },
        { time_index: 1, geometry: { altitude_deg: 25, azimuth_deg: 95, above_horizon: true, astronomical_darkness: true } }
      ] }] }
  ];
  const paths = [];
  const requests = [];
  const client = createDarkSkyClient({
    enabled: true,
    fetchImpl: async (url, init) => {
      paths.push(new URL(url).pathname);
      requests.push(init);
      const data = bodies[paths.length - 1];
      return new Response(JSON.stringify({ success: true, attribution: 'darkskysites.com',
        estimateType: 'modeled', data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  });
  const history = await client.history({ latitude: 51, longitude: 0, from: '2026-01', to: '2026-01' });
  const direction = await client.directional({ latitude: 51, longitude: 0, alt: 25, az: 90 });
  const batch = await client.directions({ latitude: 51, longitude: 0, directions: [{ alt: 25, az: 90 }] });
  const skyTrack = await client.skyTrack({ targets: [{ client_id: 'm31' }] });
  assert.equal(history.data[0].status, 'unavailable');
  assert.equal(direction.result.sqm, 20);
  assert.equal(batch.sampleCount, 1);
  assert.equal(skyTrack.targets[0].samples.length, 2);
  assert.deepEqual(paths, ['/history', '/directional', '/directions', '/skytrack']);
  for (const request of requests) {
    assert.equal(request.method, 'POST');
    assert.equal(request.credentials, 'omit');
    assert.equal(Object.keys(request.headers).some(key => /api.?key|authorization/i.test(key)), false);
  }
});

test('Worker client rejects unprovenanced responses and does not retry provider failures', async () => {
  let calls = 0;
  const client = createDarkSkyClient({
    enabled: true,
    fetchImpl: async () => {
      calls += 1;
      return new Response(JSON.stringify({ success: false, error: { code: 'UPSTREAM_ERROR' } }), { status: 502 });
    }
  });
  await assert.rejects(client.history({}), error => error.code === 'SERVICE_UNAVAILABLE');
  assert.equal(calls, 1);
  const malformed = createDarkSkyClient({
    enabled: true,
    fetchImpl: async () => new Response(JSON.stringify({
      success: true, attribution: 'darkskysites.com', estimateType: 'modeled', data: { attribution: 'wrong' }
    }), { status: 200 })
  });
  await assert.rejects(malformed.history({}), error => error.code === 'INVALID_RESPONSE');
});

test('site clock follows local midnight and both London clock changes, independently of the viewer', async () => {
  const { nightClock } = await import('../src/lib/darkskysites/night.mjs');
  const london = nightClock('Europe/London', 'America/Los_Angeles');
  assert.match(london.range('2026-03-29T00:30:00Z', '2026-03-29T01:30:00Z'), /29 Mar · 00:30 GMT – 02:30 BST/);
  assert.match(london.range('2026-10-25T00:30:00Z', '2026-10-25T01:30:00Z'), /25 Oct · 01:30 BST – 01:30 GMT$/);
  assert.match(london.range('2026-06-05T22:30:00Z', '2026-06-05T23:30:00Z'), /5 Jun · 23:30 .*6 Jun · 00:30/);
  assert.equal(nightClock('bad/zone','America/New_York').zone, 'America/New_York');
  assert.equal(nightClock(undefined, undefined).zone, 'UTC');
});

test('window ranking uses trapezoidal linear flux, preserves overlaps and excludes missing half-hours', async () => {
  const { rankWindows, sampledPeriods } = await import('../src/lib/darkskysites/night.mjs');
  const row = (index, sqm, dark = true) => ({ utc: new Date(Date.UTC(2026,11,5,19,30*index)).toISOString(), sqm, dark });
  const samples = [row(0,20),row(1,21),row(2,20),row(3,21),row(5,21),row(6,21)];
  const windows = rankWindows(samples);
  assert.equal(windows.length,2);
  assert.equal(windows[0].duration,60);
  assert.ok(Math.abs(windows[0].ratio-(1+10**0.4)/2)<1e-12);
  assert.equal(windows[1].start,samples[1].utc);
  assert.equal(windows[0].end,samples[2].utc);
  assert.deepEqual(sampledPeriods([samples[0],row(1,21,false),...samples.slice(2)],'dark'),[
    {start:samples[0].utc,end:samples[0].utc},{start:samples[2].utc,end:samples[3].utc},{start:samples[4].utc,end:samples[5].utc}
  ]);
});


test('comparison requires the same available month and dataset, with descriptive sample bearings', async () => {
  const {sharedMonth,sampleLabel} = await import('../src/scripts/sky-comparison.mjs');
  const row = (month,id) => ({month,status:'available',sqm:19,dataset:{id,period:month,type:'monthly'}});
  const a = row('2026-07','summer'), b = row('2026-08','summer2');
  assert.deepEqual(sharedMonth([a,b],[a,b]),[b,b]);
  assert.deepEqual(sharedMonth([a,b],[a,{...b,status:'unavailable'}]),[a,a]);
  assert.equal(sharedMonth([a],[b]),null);
  assert.equal(sharedMonth([a],[row(a.month,'other')]),null);
  assert.equal(sharedMonth([a],[{...a,dataset:{id:'summer',period:b.month}}]),null);
  assert.match(sampleLabel({label:'Stoke',latitude:53,longitude:-2},{latitude:54,longitude:-2}),/mi N of Stoke/);
});

test('local abbreviations, midnight and altitude tie-breaks', async () => {
  const {nightClock,rankWindows} = await import('../src/lib/darkskysites/night.mjs');
  const uk = nightClock('Europe/London');
  assert.equal(uk.range('2026-12-06T23:30Z','2026-12-07T00:30Z'),'6 Dec · 23:30 – 7 Dec · 00:30 GMT');
  assert.equal(uk.stamp('2026-07-06T10:00Z'),'6 Jul · 11:00 BST');
  assert.match(nightClock('Asia/Kolkata').stamp('2026-12-06T23:00Z'),/7 Dec · 04:30 GMT[+]5:30/);
  const rows = [10,20,35,45].map((alt,i)=>({utc:new Date(Date.UTC(2026,11,6,21,i*30)).toISOString(),alt,sqm:21}));
  assert.equal(rankWindows(rows)[0].mid.alt,35);
  rows[0].sqm = 21.001;
  assert.equal(rankWindows(rows)[0].mid.alt,20);
});
