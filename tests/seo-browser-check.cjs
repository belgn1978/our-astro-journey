const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const urls = [
    '/reviews.html',
    '/reviews/entries/draco-first-look.html',
    '/reviews/entries/seestar-s30-plus-first-look.html',
    '/reviews/entries/death-valley-observatories-interview.html',
    '/iss-transit-planner.html',
    '/solar-eclipse-guide.html',
  ];
  const failures = [];
  for (const viewport of [{ name: 'mobile', width: 390, height: 844 }, { name: 'desktop', width: 1365, height: 900 }]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    for (const path of urls) {
      const response = await page.goto(`http://127.0.0.1:4173${path}`, { waitUntil: 'domcontentloaded' });
      if (!response || response.status() !== 200) failures.push(`${viewport.name} ${path}: response ${response && response.status()}`);
      await page.locator('main h1').first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      const state = await page.evaluate(() => ({
        title: document.title,
        heading: document.querySelector('main h1')?.textContent?.trim() || '',
        viewport: innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        imagesMissingAlt: [...document.images].filter(image => !image.hasAttribute('alt')).length,
        brokenImages: [...document.images].filter(image => image.complete && image.naturalWidth === 0).map(image => image.currentSrc || image.src),
      }));
      if (!state.title) failures.push(`${viewport.name} ${path}: title missing`);
      if (!state.heading) failures.push(`${viewport.name} ${path}: visible H1 missing`);
      if (state.documentWidth > state.viewport + 1) failures.push(`${viewport.name} ${path}: horizontal overflow ${state.documentWidth}px > ${state.viewport}px`);
      if (state.imagesMissingAlt) failures.push(`${viewport.name} ${path}: ${state.imagesMissingAlt} image(s) missing alt`);
      if (state.brokenImages.length) failures.push(`${viewport.name} ${path}: broken images ${state.brokenImages.join(', ')}`);
    }
    if (viewport.name === 'mobile') {
      await page.goto('http://127.0.0.1:4173/reviews.html', { waitUntil: 'domcontentloaded' });
      await page.locator('#mobile-menu-button').click();
      const expanded = await page.locator('#mobile-menu-button').getAttribute('aria-expanded');
      const hidden = await page.locator('#mobile-navigation-main').getAttribute('aria-hidden');
      if (expanded !== 'true' || hidden !== 'false') failures.push(`mobile navigation did not open accessibly: expanded=${expanded}, hidden=${hidden}`);
      const consent = await context.newPage();
      // The production analytics control intentionally suppresses consent UI for webdriver sessions.
      // Present this local page as an ordinary first-time visitor to exercise the real consent flow.
      await consent.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => false });
        localStorage.removeItem('oaj_analytics_owner');
        localStorage.removeItem('oaj_cookie_consent_v1');
        sessionStorage.removeItem('oaj_analytics_test');
      });
      await consent.goto('http://127.0.0.1:4173/reviews.html', { waitUntil: 'domcontentloaded' });
      await consent.locator('#oaj-cookie-banner').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      if (!(await consent.locator('#oaj-cookie-banner').isVisible().catch(() => false))) failures.push('cookie consent banner did not appear for a new visitor');
      else {
        await consent.locator('.cookie-reject').click();
        if (await consent.locator('#oaj-cookie-banner').count()) failures.push('cookie consent banner did not close after rejecting analytics');
        const consentValue = await consent.evaluate(() => localStorage.getItem('oaj_cookie_consent_v1'));
        if (consentValue !== 'denied') failures.push(`cookie rejection state was not retained: ${consentValue}`);
      }
      await consent.close();
    }
    if (pageErrors.length) failures.push(`${viewport.name} uncaught page errors: ${pageErrors.join(' | ')}`);
    await context.close();
  }

  // Check the server-rendered internal links without JavaScript, plus first-look and affiliate disclosures.
  const noJs = await browser.newPage({ javaScriptEnabled: false });
  await noJs.goto('http://127.0.0.1:4173/reviews.html', { waitUntil: 'domcontentloaded' });
  for (const path of ['draco-first-look.html', 'seestar-s30-plus-first-look.html']) {
    if (!(await noJs.locator(`#reviews-list a[href*="${path}"]`).count())) failures.push(`server-rendered review hub link missing without JavaScript: ${path}`);
  }
  await noJs.goto('http://127.0.0.1:4173/reviews/entries/seestar-s30-plus-first-look.html', { waitUntil: 'domcontentloaded' });
  const referral = noJs.locator('a[href="https://www.seestar.com?referralCode=FAKAdzqii1d"]');
  if (!(await referral.count())) failures.push('Seestar referral URL changed or missing');
  if (!(await referral.getAttribute('rel') || '').includes('sponsored')) failures.push('Seestar referral rel=sponsored missing');
  await browser.close();
  if (failures.length) {
    console.error(failures.map(x => `FAIL ${x}`).join('\n'));
    process.exit(1);
  }
  console.log(`PASS: ${urls.length} pages at mobile and desktop widths; menu, cookie rejection, server-rendered links, referral disclosure and image accessibility.`);
})().catch(error => { console.error(error); process.exit(1); });
