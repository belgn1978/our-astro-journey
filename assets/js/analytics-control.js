(function () {
  'use strict';

  var MEASUREMENT_ID = 'G-J4NC85BT9H';
  var OWNER_KEY = 'oaj_analytics_owner';
  var TEST_KEY = 'oaj_analytics_test';
  var CONSENT_KEY = 'oaj_cookie_consent_v1';
  var CF_KEY = 'oaj_cloudflare_consent_v1';
  var cloudflareLoaded = false;
  var CHOICE = 'oaj_analytics_choice_v2';
  var MAX_AGE = 180 * 86400000;
  var analyticsLoaded = false;

  function safeStorage(storageName, action, key, value) {
    try {
      // Accessing the storage property itself can throw in restricted browsers.
      var storage = window[storageName];
      if (action === 'get') return storage.getItem(key);
      if (action === 'set') storage.setItem(key, value);
      if (action === 'remove') storage.removeItem(key);
    } catch (e) {
      return null;
    }
    return null;
  }

  function disableAnalytics() {
    window['ga-disable-' + MEASUREMENT_ID] = true;
    window.__OAJ_ANALYTICS_DISABLED__ = true;
  }

  function loadAnalytics() {
    if (analyticsLoaded) return;
    analyticsLoaded = true;
    window['ga-disable-' + MEASUREMENT_ID] = false;
    window.__OAJ_ANALYTICS_DISABLED__ = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, { cookie_expires: MAX_AGE / 1000, cookie_update: false, allow_google_signals: false, allow_ad_personalization_signals: false });

    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(MEASUREMENT_ID);
    document.head.appendChild(script);
  }

  function loadCloudflare() {
    if (cloudflareLoaded || disabled || window.location.hostname !== 'ourastrojourney.co.uk') return;
    if (document.querySelector('script[data-cf-beacon]')) return;
    cloudflareLoaded = true;
    var beacon = document.createElement('script');
    beacon.type = 'module';
    beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    beacon.setAttribute('data-cf-beacon', JSON.stringify({ token: 'a46286aa316d4bc8a07c53780694588d' }));
    document.head.appendChild(beacon);
  }

  function removeBanner() {
    var current = document.getElementById('oaj-cookie-banner');
    if (current) current.remove();
  }

  function readChoice() {
    var raw = safeStorage('localStorage', 'get', CHOICE);
    if (!raw) return null;
    try {
      var value = JSON.parse(raw);
      if (value && typeof value.google === 'boolean' && typeof value.cloudflare === 'boolean' &&
          Number.isFinite(value.time) && value.time <= Date.now() && Date.now() - value.time < MAX_AGE) return value;
    } catch (e) { /* Invalid preferences must never grant consent. */ }
    safeStorage('localStorage', 'remove', CHOICE);
    return null;
  }

  function clearGoogleCookies() {
    ['_ga', '_ga_' + MEASUREMENT_ID.slice(2)].forEach(function (name) {
      var expired = name + '=; Max-Age=0; Path=/; SameSite=Lax';
      try {
        document.cookie = expired;
        document.cookie = expired + '; Domain=ourastrojourney.co.uk';
      } catch (e) { /* Browser blocks cookies. */ }
    });
  }

  function setConsent(google, cloudflare) {
    var raw = JSON.stringify({ google: google, cloudflare: cloudflare, time: Date.now() });
    safeStorage('localStorage', 'set', CHOICE, raw);
    var saved = safeStorage('localStorage', 'get', CHOICE) === raw;
    if (!saved) {
      safeStorage('localStorage', 'remove', CHOICE);
      google = cloudflare = false;
    }
    if (!google) {
      disableAnalytics();
      clearGoogleCookies();
    }
    removeBanner();
    if ((!google && analyticsLoaded) || (!cloudflare && cloudflareLoaded)) {
      window.location.reload();
      return;
    }
    if (cloudflare) loadCloudflare();
    if (google) loadAnalytics();
    if (!saved) {
      var note = document.createElement('div');
      note.className = 'cookie-banner';
      note.setAttribute('role', 'status');
      note.textContent = 'Unable to save settings. Optional analytics are off on this page.';
      document.body.appendChild(note);
      window.setTimeout(function () { note.remove(); }, 6000);
    }
  }

  function showConsentBanner() {
    if (!document.body) return;
    removeBanner();
    var choice = readChoice();
    var banner = document.createElement('aside');
    banner.style.cssText = 'max-height:85vh;overflow:auto;flex-direction:column;align-items:stretch;width:min(640px,calc(100% - 24px));box-sizing:border-box';
    banner.id = 'oaj-cookie-banner';
    banner.className = 'cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Privacy and cookie settings');
    banner.innerHTML =
      '<div class="cookie-banner-copy">' +
        '<strong>Essential services · Always on</strong>' +
        '<p>Cloudflare delivers and protects this site. We store your choices on this device. Cloudflare also provides network traffic reports even if you reject optional analytics.</p>' +
        '<strong>Optional browser analytics</strong>' +
        '<label style="display:block;padding:6px 0"><input type="checkbox" name="cf"> Cloudflare Web Analytics measures page views and speed without cookies.</label>' +
        '<label style="display:block;padding:6px 0"><input type="checkbox" name="ga"> Google Analytics uses cookies to measure visits, referrals and link clicks.</label>' +
        '<p>Change your choices in Cookie settings. <a href="/privacy.html">Privacy policy</a></p>' +
      '</div>' +
      '<div class="cookie-banner-actions" style="display:flex;flex-wrap:wrap;flex-shrink:0">' +
        '<button type="button" class="cookie-reject">Reject optional</button>' +
        '<button type="button" class="cookie-reject cookie-save">Save choices</button>' +
        '<button type="button" class="cookie-reject cookie-accept">Allow both</button>' +
      '</div>';
    var ga = banner.querySelector('[name=ga]');
    var cf = banner.querySelector('[name=cf]');
    ga.checked = !!(choice && choice.google);
    cf.checked = !!(choice && choice.cloudflare);
    banner.querySelectorAll('button').forEach(function (button) {
      button.style.cssText = 'flex:1 0 auto;background:#193454;color:white;border:1px solid #91b1d4';
    });
    banner.querySelector('.cookie-reject').onclick = function () { setConsent(false, false); };
    banner.querySelector('.cookie-save').onclick = function () { setConsent(ga.checked, cf.checked); };
    banner.querySelector('.cookie-accept').onclick = function () { setConsent(true, true); };
    document.body.appendChild(banner);
  }

  var params = new URLSearchParams(window.location.search);
  var ownerParam = params.get('oaj_owner');
  var testParam = params.get('oaj_test');

  if (ownerParam === '1') {
    safeStorage('localStorage', 'set', OWNER_KEY, '1');
  } else if (ownerParam === '0') {
    safeStorage('localStorage', 'remove', OWNER_KEY);
  }

  if (testParam === '1') {
    safeStorage('sessionStorage', 'set', TEST_KEY, '1');
  } else if (testParam === '0') {
    safeStorage('sessionStorage', 'remove', TEST_KEY);
  }

  var isOwner = ownerParam === '1' || safeStorage('localStorage', 'get', OWNER_KEY) === '1';
  var isTestSession = testParam === '1' || safeStorage('sessionStorage', 'get', TEST_KEY) === '1';
  var isAutomatedBrowser = navigator.webdriver === true;
  var disabled = isOwner || isTestSession || isAutomatedBrowser;


  window.OAJCookiePreferences = {
    show: function () {
      if (disabled) return;
      if (document.body) {
        showConsentBanner();
        if (document.activeElement && document.activeElement.hasAttribute('data-cookie-settings')) {
          document.querySelector('#oaj-cookie-banner input').focus();
        }
      } else {
        document.addEventListener('DOMContentLoaded', showConsentBanner, { once: true });
      }
    },
    get: function () {
      var current = readChoice();
      return current ? (current.google ? 'granted' : 'denied') : null;
    }
  };

  // Keep earlier refusals. Ask again before using any older grant.
  var choice = readChoice();
  if (!disabled) {
    if (!choice && safeStorage('localStorage', 'get', CONSENT_KEY) === 'denied' &&
        safeStorage('localStorage', 'get', CF_KEY) !== 'granted') {
      safeStorage('localStorage', 'set', CHOICE, JSON.stringify({ google: false, cloudflare: false, time: Date.now() }));
      choice = readChoice();
    }
    safeStorage('localStorage', 'remove', CONSENT_KEY);
    safeStorage('localStorage', 'remove', CF_KEY);
    if (choice && choice.cloudflare) loadCloudflare();
    if (choice && choice.google) loadAnalytics();
    else disableAnalytics();
    if (!choice) window.OAJCookiePreferences.show();

    function checkWithdrawal() {
      var current = readChoice();
      if ((analyticsLoaded && !(current && current.google)) || (cloudflareLoaded && !(current && current.cloudflare))) {
        disableAnalytics();
        window.location.reload();
      }
    }
    window.addEventListener('storage', function (event) {
      if (!event.key || event.key === CHOICE) checkWithdrawal();
    });
    window.addEventListener('pageshow', checkWithdrawal);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) checkWithdrawal();
    });
  } else {
    disableAnalytics();
  }

  if (ownerParam !== null || testParam !== null) {
    params.delete('oaj_owner');
    params.delete('oaj_test');

    var cleanUrl = window.location.pathname;
    var remainingQuery = params.toString();
    if (remainingQuery) cleanUrl += '?' + remainingQuery;
    cleanUrl += window.location.hash;

    try {
      window.history.replaceState({}, document.title, cleanUrl);
    } catch (e) {
      // URL cleanup is optional; analytics control still works.
    }
  }
})();