import {
  DARKSKY_FEATURES_ENABLED,
  assertHistoryResponse,
  assertDirectionalResponse,
  assertDirectionBatch
} from './contracts.mjs';

export const DARKSKY_WORKER_URL = 'https://oaj-darksky-proxy.matt-f77.workers.dev';
const MAX_BODY_BYTES = 16 * 1024;

export class DarkSkyClientError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DarkSkyClientError';
    this.code = code;
  }
}

/**
 * Creates a no-credential browser client for the existing same-site Worker.
 * It never sends the provider API key from the browser. The advanced page loads
 * this client only after a visitor enables a feature and requests its result.
 * Restoring preferences or opening the Advanced Tools panel never calls it.
 */
export function createDarkSkyClient({
  enabled = DARKSKY_FEATURES_ENABLED,
  baseUrl = DARKSKY_WORKER_URL,
  fetchImpl = globalThis.fetch
} = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new TypeError('A Fetch implementation is required.');
  }
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:' && base.hostname !== 'localhost') {
    throw new TypeError('DarkSkySites requests require HTTPS.');
  }

  async function post(route, body, validate) {
    if (!enabled) {
      throw new DarkSkyClientError('FEATURE_DISABLED', 'Dark-sky features are not enabled yet.');
    }
    const jsonBody = JSON.stringify(body);
    if (new TextEncoder().encode(jsonBody).byteLength > MAX_BODY_BYTES) {
      throw new DarkSkyClientError('REQUEST_TOO_LARGE', 'The request exceeds the supported size.');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await fetchImpl(new URL(route, base.toString().replace(/\/$/, '') + '/'), {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'error',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: jsonBody,
        signal: controller.signal
      });
      if (!response.ok) {
        let code = response.status === 429 ? 'RATE_LIMITED' : 'SERVICE_UNAVAILABLE';
        try {
          const problem = await response.json();
          const safeCodes = new Set([
            'RATE_LIMITED', 'QUOTA_LIMIT_REACHED', 'QUOTA_GUARD_UNAVAILABLE',
            'FEATURE_DISABLED', 'INVALID_REQUEST'
          ]);
          const providerCode = problem?.error?.code ?? problem?.code;
          if (safeCodes.has(providerCode)) code = providerCode;
        } catch { /* Never expose or depend on a raw upstream error body. */ }
        const messages = {
          RATE_LIMITED: 'Please wait before requesting another modeled result.',
          QUOTA_LIMIT_REACHED: 'The shared safe-usage limit has been reached. Please try again later.',
          QUOTA_GUARD_UNAVAILABLE: 'The service is temporarily unavailable while its usage protection recovers.',
          FEATURE_DISABLED: 'This feature is not currently available.',
          INVALID_REQUEST: 'The request could not be completed. Check the selected location and date range.',
          SERVICE_UNAVAILABLE: 'Dark-sky estimates are temporarily unavailable.'
        };
        throw new DarkSkyClientError(code, messages[code]);
      }
      const envelope = await response.json();
      if (!envelope || envelope.success !== true
          || envelope.attribution !== 'darkskysites.com'
          || envelope.estimateType !== 'modeled'
          || !envelope.data || envelope.data.attribution !== 'darkskysites.com') {
        throw new DarkSkyClientError('INVALID_RESPONSE', 'The service returned incomplete provenance.');
      }
      try {
        return validate(envelope.data);
      } catch {
        throw new DarkSkyClientError('INVALID_RESPONSE', 'The service returned data outside the documented contract.');
      }
    } catch (error) {
      if (error instanceof DarkSkyClientError) throw error;
      if (controller.signal.aborted) {
        throw new DarkSkyClientError('TIMEOUT', 'The dark-sky service did not respond in time.');
      }
      throw new DarkSkyClientError('NETWORK_ERROR', 'The dark-sky service could not be reached.');
    } finally {
      clearTimeout(timeout);
    }
  }

  return Object.freeze({
    history: input => post('/history', input, assertHistoryResponse),
    directional: input => post('/directional', input, assertDirectionalResponse),
    directions: input => post('/directions', input, assertDirectionBatch),
    skyTrack: async input => post('/skytrack', input, data => {
      if (data.schema !== 'skytrack.v1' || typeof data.requestId !== 'string'
          || !Array.isArray(data.timeline) || !Array.isArray(data.targets)
          || data.targets.length !== input.targets.length) {
        throw new TypeError('Invalid SkyTrack response.');
      }
      const times = data.timeline.map(point => Date.parse(point?.utc));
      if (times.length < 1 || times.some((value, index) =>
        !Number.isFinite(value) || (index > 0 && value <= times[index - 1]))) {
        throw new TypeError('Invalid SkyTrack timeline.');
      }
      for (const target of data.targets) {
        if (!input.targets.some(requested => requested.client_id === target.client_id)
            || !Array.isArray(target.samples) || target.samples.length !== times.length
            || target.samples.some((sample, index) => sample.time_index !== index
              || !sample.geometry || !Number.isFinite(sample.geometry.altitude_deg)
              || !Number.isFinite(sample.geometry.azimuth_deg)
              || typeof sample.geometry.above_horizon !== 'boolean'
              || typeof sample.geometry.astronomical_darkness !== 'boolean')) {
          throw new TypeError('Invalid SkyTrack target samples.');
        }
      }
      return data;
    })
  });
}
