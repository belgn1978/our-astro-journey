// Synthetic contract fixture. Values are invented for UI and parser tests;
// they are not measurements or responses from the DarkSkySites API.
export const fixture = Object.freeze({
  label: 'SYNTHETIC TEST FIXTURE — NOT LIVE DATA',
  finderResults: [
    { label: 'Example North site', distanceKm: 12.4, sqm: 20.2, bortleClass: 5, dataset: 'annual_2025', quality: 'screened' },
    { label: 'Example South site', distanceKm: 18.1, sqm: 19.4, bortleClass: 6, dataset: 'annual_2025', quality: 'screened' }
  ],
  historical: [
    { month: '2025-01', status: 'available', sqm: 19.8, baseSqm: 19.6, dataset: 'monthly_2025_01' },
    { month: '2025-02', status: 'unavailable', sqm: null, dataset: null },
    { month: '2025-03', status: 'available', sqm: 20.1, baseSqm: 19.9, dataset: 'monthly_2025_03' }
  ],
  directions: [
    { az: 0, alt: 25, sqm: 20.2, bortleClass: 5 },
    { az: 90, alt: 25, sqm: 19.7, bortleClass: 6 },
    { az: 180, alt: 25, sqm: 18.9, bortleClass: 7 },
    { az: 270, alt: 25, sqm: 20.0, bortleClass: 5 }
  ],
  siteComparison: [
    { label: 'Example suburban site', sqm: 19.0 },
    { label: 'Example darker site', sqm: 21.0 }
  ],
  target: { id: 'M31', label: 'Andromeda Galaxy', raDegrees: 10.6847, decDegrees: 41.2690 },
  planner: {
    status: 'Disabled until the existing Worker is reviewed and authenticated live API tests pass.',
    date: '2026-12-02',
    timezone: 'Europe/London'
  }
});
