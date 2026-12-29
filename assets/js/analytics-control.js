(function () {
  'use strict';

  var MEASUREMENT_ID = 'G-J4NC85BT9H';
  var OWNER_KEY = 'oaj_analytics_owner';
  var TEST_KEY = 'oaj_analytics_test';
  var CONSENT_KEY = 'oaj_cookie_consent_v1';
  var CF_KEY = 'oaj_cloudflare_consent_v1';
  var cloudflareLoaded = false;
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
    window.gtag('config', MEASUREMENT_ID);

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

  function setConsent(google, cloudflare) {
    safeStorage('localStorage', 'set', CONSENT_KEY, google ? 'granted' : 'denied');
    safeStorage('localStorage', 'set', CF_KEY, cloudflare ? 'granted' : 'denied');
    removeBanner();
    if (!google) disableAnalytics();
    // Unload any running third-party listeners after a withdrawal.
    if ((!google && analyticsLoaded) || (!cloudflare && cloudflareLoaded)) {
      window.location.reload();
      return;
    }
    if (cloudflare) loadCloudflare();
    if (google) loadAnalytics();
  }

  function showConsentBanner() {
    if (!document.body) return;
    removeBanner();

    var banner = document.createElement('aside');
    banner.style.maxHeight = '85vh';
    banner.style.overflowY = 'auto';
    banner.id = 'oaj-cookie-banner';
    banner.className = 'cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-modal', 'false');
    banner.setAttribute('aria-label', 'Analytics cookie choice');
    banner.innerHTML =
      '<div class="cookie-banner-copy">' +
        '<strong>Optional analytics</strong>' +
        '<p>Cloudflare counts page views and measures speed without cookies. Google Analytics uses cookies to show how visitors find and use the site. Both are optional.</p>' +
        '<a href="/privacy.html">Privacy policy</a>' +
      '</div>' +
      '<div class="cookie-banner-actions" style="flex-wrap:wrap;flex-shrink:1">' +
        '<button type="button" class="cookie-reject">Reject optional</button>' +
        '<button type="button" class="cookie-reject cookie-cloudflare">Cloudflare only</button>' +
        '<button type="button" class="cookie-accept">Allow both</button>' +
      '</div>';

    banner.querySelector('.cookie-reject').addEventListener('click', function () {
      setConsent(false, false);
    });
    banner.querySelector('.cookie-cloudflare').addEventListener('click', function () {
      setConsent(false, true);
    });
    banner.querySelector('.cookie-accept').addEventListener('click', function () {
      setConsent(true, true);
    });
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
  var consent = safeStorage('localStorage', 'get', CONSENT_KEY);

  window.OAJCookiePreferences = {
    show: function () {
      if (disabled) return;
      if (document.body) {
        showConsentBanner();
      } else {
        document.addEventListener('DOMContentLoaded', showConsentBanner, { once: true });
      }
    },
    get: function () {
      return safeStorage('localStorage', 'get', CONSENT_KEY);
    }
  };

  // An existing Google choice never grants Cloudflare permission.
  if (!disabled && safeStorage('localStorage', 'get', CF_KEY) === 'granted') loadCloudflare();
  if (disabled) {
    disableAnalytics();
  } else if (consent === 'granted') {
    loadAnalytics();
  } else {
    disableAnalytics();
    if (consent !== 'denied') {
      if (document.body) {
        showConsentBanner();
      } else {
        document.addEventListener('DOMContentLoaded', showConsentBanner, { once: true });
      }
    }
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