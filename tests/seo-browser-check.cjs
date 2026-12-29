const { chromium, webkit } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve('dist');
const base = process.env.OAJ_TEST_BASE || 'http://127.0.0.1:4173';
const browserEngine = process.env.OAJ_BROWSER_ENGINE === 'webkit' ? webkit : chromium;
function htmlFiles(directory = root) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? htmlFiles(file) : entry.isFile() && entry.name.endsWith('.html') ? [file] : [];
  });
}
const urls = [...new Set(htmlFiles().flatMap((file) => {
  const rel = path.relative(root, file).split(path.sep).join('/');
  if (rel === 'index.html') return ['/', '/index.html'];
  if (rel.endsWith('/index.html')) {
    const directory = rel.slice(0, -'index.html'.length);
    return [`/${directory}`, `/${rel}`];
  }
  return [`/${rel}`];
}))];

(async () => {
  const launchOptions = { headless: true };
  if (browserEngine === chromium) {
    launchOptions.executablePath = process.env.CHROME_BIN || undefined;
    launchOptions.args = ['--no-sandbox'];
  }
  const browser = await browserEngine.launch(launchOptions);
  const failures = [];
  for (const viewport of [
    { name: 'mobile', width: 390, height: 844 },
    { name: 'tablet', width: 768, height: 1024 },
    { name: 'desktop', width: 1365, height: 900 },
  ]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    const page = await context.newPage();
    // Keep legacy absolute same-site redirects inside the isolated local test server.
    await page.route('https://ourastrojourney.co.uk/**', route => {
      const destination = new URL(route.request().url());
      const localUrl = `${base}${destination.pathname}${destination.search}`;
      return route.fulfill({ status: 302, headers: { location: localUrl }, body: '' });
    });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    for (const url of urls) {
      // Wait for the destination before starting another navigation in WebKit.
      const legalRedirect = /^\/reviews\/entries\/(privacy|terms)\.html$/.exec(url);
      const redirectTarget = legalRedirect ? '/' + legalRedirect[1] + '.html' : /^\/reviews\/(?:index\.html)?$/.test(url) ? '/reviews.html' : null;
      const response = await page.goto(`${base}${url}`, { waitUntil: redirectTarget ? 'commit' : 'domcontentloaded' });
      if (redirectTarget) {
        await page.waitForURL(base + redirectTarget, {waitUntil: 'domcontentloaded'});
      }
      if (!response || response.status() !== 200) failures.push(`${viewport.name} ${url}: response ${response && response.status()}`);
      await page.locator('h1').first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      const state = await page.evaluate(async () => {
        const images = [...document.images];
        return {
          title: document.title,
          heading: document.querySelector('h1')?.textContent?.trim() || '',
          viewport: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          imagesMissingAlt: images.filter((image) => !image.hasAttribute('alt')).length,
          brokenImages: images.filter((image) => image.complete && image.naturalWidth === 0).map((image) => image.currentSrc || image.src),
        };
      });
      if (!state.title) failures.push(`${viewport.name} ${url}: title missing`);
      if (!state.heading && !url.startsWith('/target.html')) failures.push(`${viewport.name} ${url}: visible H1 missing`);
      if (state.documentWidth > state.viewport + 1) failures.push(`${viewport.name} ${url}: horizontal overflow ${state.documentWidth}px > ${state.viewport}px`);
      if (state.imagesMissingAlt) failures.push(`${viewport.name} ${url}: ${state.imagesMissingAlt} image(s) missing alt`);
      if (state.brokenImages.length) failures.push(`${viewport.name} ${url}: broken images ${state.brokenImages.join(', ')}`);

      if (url.startsWith('/targets/')) {
        const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
        if (canonical !== 'https://ourastrojourney.co.uk' + url.replace(/index\.html$/, '')) failures.push(url + ' canonical mismatch');
        if (!await page.locator('#fov-assessment strong').count() || !await page.locator('#target-plan button').count()) failures.push(url + ' missing live planner');
      }
      if (url === '/reviews/entries/') {
        const miniLink = page.locator('a[data-affiliate="dwarflab"]');
        const miniHref = await miniLink.getAttribute('href');
        const miniText = await page.locator('main').innerText();
        if (!miniHref?.includes('clickref=oaj_mini_review') || !miniHref.includes('www.dwarflab.com%2Fdiscount%2FOAJ5%3Faff%3D510')) failures.push(`${viewport.name} DWARF Mini tracked discount destination changed`);
        if (!miniText.includes('automatic 5% discount') || !miniText.includes('No manual code entry is required')) failures.push(`${viewport.name} DWARF Mini automatic redemption instructions missing`);
      }
      if (url === '/reviews/entries/draco-first-look.html') {
        const link = page.locator('a[data-affiliate="dwarflab"]');
        const href = await link.getAttribute('href');
        const body = await page.locator('main').innerText();
        if (!href?.includes('clickref=oaj_draco_firstlook') || !href.includes('www.dwarflab.com%2F%3Faff%3D510')) failures.push(`${viewport.name} DRACO tracked destination changed`);
        if (!body.includes('DRACO and accessories are excluded')) failures.push(`${viewport.name} DRACO OAJ5 exclusion missing`);
      }
      if (url === '/affiliate-links.html') {
        if (!state.title.includes('Discount Codes')) failures.push(`${viewport.name} affiliate page title does not match discount-code intent`);
        const offer = page.locator('.affiliate-offer-card').filter({ hasText: 'DWARFLAB' }).first();
        const text = await offer.innerText();
        const link = offer.locator('a[data-affiliate="dwarflab"]');
        const href = await link.getAttribute('href');
        if (!text.includes('OAJ5') || !text.includes('automatically applied') || !text.includes('no manual code entry')) failures.push(`${viewport.name} DWARFLAB automatic redemption instructions missing`);
        if (await page.locator('#dwarflab-code, [data-copy-target="dwarflab-code"], .copy-code-button').count()) failures.push(`${viewport.name} DWARFLAB copy-code control should be absent`);
        if ((await link.innerText()).trim() !== 'Get 5% off at DWARFLAB') failures.push(`${viewport.name} DWARFLAB offer button text changed`);
        if (!href?.includes('clickref=oaj_discounts') || !href.includes('www.dwarflab.com%2Fdiscount%2FOAJ5%3Faff%3D510')) failures.push(`${viewport.name} DWARFLAB discount tracking destination changed`);
        if (!(await page.locator('a[data-affiliate="move-shoot-move"]').getAttribute('href'))?.includes('aff=735')) failures.push(`${viewport.name} Move Shoot Move affiliate tracking changed`);
        if (!(await page.locator('a[data-affiliate="zwo"]').getAttribute('href'))?.includes('lnk.rise-ai.com/bhh7JkFpRyk61gs')) failures.push(`${viewport.name} Seestar referral destination changed`);
        const cliftonHref = await page.locator('a[data-affiliate="clifton-cameras"]').getAttribute('href');
        if (!cliftonHref?.includes('awinmid=25687') || !cliftonHref.includes('clickref=oaj_partners_clifton') || !cliftonHref.includes('www.cliftoncameras.co.uk')) failures.push(`${viewport.name} Clifton Cameras tracked destination changed`);
        const unistellarHref = await page.locator('a[data-affiliate="unistellar"]').getAttribute('href');
        if (!unistellarHref?.includes('awinmid=62307') || !unistellarHref.includes('clickref=oaj_click') || !unistellarHref.includes('www.unistellar.com')) failures.push(`${viewport.name} Unistellar tracked destination changed`);
        if (await page.locator('a[href="https://ko-fi.com/urastrojourney"]').count() !== 1) failures.push(`${viewport.name} Ko-fi donation link changed`);
      }
      if (url === '/reviews/entries/seestar-s30-plus-first-look.html') {
        if (await page.locator('a[href*="referralCode=FAKAdzqii1d"]').count() !== 1) failures.push(`${viewport.name} Seestar S30 Plus referral link changed`);
      }
    }

    if (viewport.name === 'mobile') {
      for (const [id, slug] of [['ngc891','ngc-891'], ['m63','m-63'], ['m109','m-109'], ['ngc253','ngc-253'], ['ngc7662','ngc-7662']]) {
        await page.goto(`${base}/target.html?id=${id}&utm_source=test#page-main`, {waitUntil: 'commit'});
        await page.waitForURL(`${base}/targets/${slug}/?utm_source=test#page-main`, {waitUntil: 'domcontentloaded'});
        if (await page.locator('#target-detail').getAttribute('data-target-id') !== id) failures.push('Wrong legacy guide for ' + id);
      }
      await page.locator('#target-plan button').click();
      if (!await page.locator('#location-dialog').isVisible()) failures.push('Target location dialog did not open');
      await page.keyboard.press('Escape');
      await page.locator('#fov-rotate').click();
      if (await page.locator('#fov-rotate').getAttribute('aria-pressed') !== 'true') failures.push('Guide rotation failed');
      for (const legal of ['privacy', 'terms']) {
        await page.goto(base + '/reviews/entries/' + legal + '.html', {waitUntil: 'commit'});
        await page.waitForURL(base + '/' + legal + '.html', {waitUntil: 'domcontentloaded'});
      }
      await page.goto(`${base}/reviews.html`, { waitUntil: 'domcontentloaded' });
      await page.locator('#mobile-menu-button').click();
      if (await page.locator('#mobile-menu-button').getAttribute('aria-expanded') !== 'true') failures.push('mobile navigation did not open');
      if (await page.locator('#mobile-navigation-main').getAttribute('aria-hidden') !== 'false') failures.push('mobile navigation aria-hidden state did not update');
      await page.goto(`${base}/iss-transit-planner.html`, { waitUntil: 'domcontentloaded' });
      if (!(await page.locator('#iss-location-input').count()) || !(await page.locator('#iss-search-btn').count())) failures.push('ISS transit planner location controls missing');
      await page.goto(`${base}/dark-skies.html`, { waitUntil: 'domcontentloaded' });
      if (!(await page.locator('#darksky-location-input').count()) || !(await page.locator('#darksky-search-btn').count())) failures.push('Dark Skies Finder location controls missing');
      const consent = await context.newPage();
      const rejectedAnalyticsRequests = [];
      consent.on('request', request => {
        if (/googletagmanager\.com|google-analytics\.com/.test(request.url())) rejectedAnalyticsRequests.push(request.url());
      });
      await consent.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => false });
        localStorage.removeItem('oaj_analytics_owner');
        localStorage.removeItem('oaj_cookie_consent_v1');
        sessionStorage.removeItem('oaj_analytics_test');
      });
      await consent.goto(`${base}/reviews.html`, { waitUntil: 'domcontentloaded' });
      await consent.locator('#oaj-cookie-banner').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      if (!(await consent.locator('#oaj-cookie-banner').isVisible().catch(() => false))) failures.push('cookie consent banner did not appear for a new visitor');
      else {
        const beforeChoice = await consent.evaluate(() => ({
          disabled: window.__OAJ_ANALYTICS_DISABLED__,
          configureCalls: Array.from(window.dataLayer || []).filter(call => call[0] === 'config').length,
          analyticsScripts: Array.from(document.scripts).filter(script => /googletagmanager\.com/.test(script.src)).length,
        }));
        if (beforeChoice.disabled !== true || beforeChoice.configureCalls !== 0 || beforeChoice.analyticsScripts !== 0) failures.push('analytics initialized before the visitor made a consent choice');
        await consent.locator('.cookie-reject').click();
        if (await consent.locator('#oaj-cookie-banner').count()) failures.push('cookie consent banner did not close after rejecting analytics');
        if (await consent.evaluate(() => localStorage.getItem('oaj_cookie_consent_v1')) !== 'denied') failures.push('cookie rejection was not saved');
        if (rejectedAnalyticsRequests.length) failures.push(`analytics network requests ran without consent: ${rejectedAnalyticsRequests.join(', ')}`);
      }
      await consent.close();

      // Accept consent in a clean browser context and verify that both the
      // GA configuration and one affiliate click are recorded exactly once.
      const acceptedContext = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
      const accepted = await acceptedContext.newPage();
      const acceptedAnalyticsRequests = [];
      accepted.on('request', request => {
        if (/googletagmanager\.com|google-analytics\.com/.test(request.url())) acceptedAnalyticsRequests.push(request.url());
      });
      await accepted.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => false });
        document.addEventListener('click', event => {
          if (event.target.closest('a[data-affiliate], a[data-destination]')) {
            // Prevent outbound navigation while allowing the page's own tracked click handler to run.
            event.preventDefault();
          }
        }, true);
      });
      await accepted.route('https://www.googletagmanager.com/gtag/js**', route =>
        route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
      await accepted.goto(`${base}/reviews/entries/`, { waitUntil: 'domcontentloaded' });
      const acceptedBeforeChoice = await accepted.evaluate(() => ({ disabled: window.__OAJ_ANALYTICS_DISABLED__, configureCalls: Array.from(window.dataLayer || []).filter(call => call[0] === 'config').length }));
      if (acceptedBeforeChoice.disabled !== true || acceptedBeforeChoice.configureCalls !== 0 || acceptedAnalyticsRequests.length) failures.push('analytics ran before acceptance on the consented test page');
      await accepted.locator('.cookie-accept').click();
      const configureCount = await accepted.evaluate(() => Array.from(window.dataLayer || [])
        .filter(call => call[0] === 'config' && call[1] === 'G-J4NC85BT9H').length);
      if (configureCount !== 1) failures.push(`GA4 configuration ran ${configureCount} times after consent; expected once`);
      if (acceptedAnalyticsRequests.length !== 1) failures.push(`expected one GA tag request after acceptance, received ${acceptedAnalyticsRequests.length}`);
      await accepted.locator('a[data-affiliate="dwarflab"]').first().click();
      const affiliateEventCount = await accepted.evaluate(() => Array.from(window.dataLayer || [])
        .filter(call => call[0] === 'event' && call[1] === 'affiliate_click').length);
      if (affiliateEventCount !== 1) failures.push(`Affiliate click generated ${affiliateEventCount} GA4 events; expected once`);
      await accepted.goto(`${base}/scan.html?utm_source=qr-fixture`, { waitUntil: 'domcontentloaded' });
      // scan.html is a standalone landing page and does not load GA itself.
      // Stub the consented site's gtag boundary so this checks the page's
      // event payload and UTM handling without sending data to Google.
      await accepted.evaluate(() => {
        if (window.__OAJ_ANALYTICS_DISABLED__ !== false) throw new Error('QR test did not retain accepted analytics consent');
        window.dataLayer = [];
        window.gtag = (...args) => window.dataLayer.push(args);
      });
      await accepted.locator('a[data-destination]').first().click();
      const qrEvent = await accepted.evaluate(() => {
        const events = Array.from(window.dataLayer || []).filter(call => call[0] === 'event' && call[1] === 'qr_landing_click');
        return { count: events.length, source: events[0]?.[2]?.qr_source };
      });
      if (qrEvent.count !== 1 || qrEvent.source !== 'qr-fixture') failures.push('QR landing click tracking did not record its UTM source exactly once');
      await acceptedContext.close();
    }
    if (pageErrors.length) failures.push(`${viewport.name} uncaught page errors: ${pageErrors.join(' | ')}`);
    await context.close();
  }
  await browser.close();
  if (failures.length) {
    console.error(failures.map((failure) => `FAIL ${failure}`).join('\n'));
    process.exit(1);
  }
  console.log(`PASS: ${urls.length} public URL variants at mobile, tablet and desktop widths; titles, headings, layout overflow, images, affiliate destinations, responsive navigation, cookie consent, ISS planner and Dark Skies controls.`);
})().catch((error) => { console.error(error); process.exit(1); });
