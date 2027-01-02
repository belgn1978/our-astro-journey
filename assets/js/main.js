// ============================================
// ASTRONOMY CALENDAR JAVASCRIPT WITH AUTO-UPDATE
// ============================================

// ============================================
// AUTO-UPDATE FEATURE ✨
// ============================================
// 
// This calendar now AUTOMATICALLY fetches real space launch data!
// 
// Data Sources:
// - Launch Library 2 API (TheSpaceDevs) - Completely FREE, no API key needed
// - Tracks ALL space agencies: SpaceX, NASA, Blue Origin, Rocket Lab, ESA, JAXA, etc.
// - Updates every time the page loads with the latest launch schedule
//
// The calendar shows:
// 1. STATIC celestial events (eclipses, meteor showers) - manually defined
// 2. DYNAMIC space launches - automatically fetched from API
//
// No maintenance required! The launch schedule updates itself! 🚀
// ============================================

// API Configuration
const LAUNCH_API_URL = 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=100&mode=detailed';
const YOUTUBE_CHANNELS = {
  'SpaceX': 'https://www.youtube.com/@SpaceX',
  'NASA': 'https://www.youtube.com/nasa',
  'Blue Origin': 'https://www.youtube.com/@blueorigin',
  'Rocket Lab': 'https://www.youtube.com/@RocketLab',
  'ULA': 'https://www.youtube.com/@ulalaunch',
  'ESA': 'https://www.youtube.com/user/ESA',
  'JAXA': 'https://www.youtube.com/user/jaxachannel',
  'Roscosmos': 'https://www.youtube.com/@tvroscosmos',
  'ISRO': 'https://www.youtube.com/@isroofficial',
  'Arianespace': 'https://www.youtube.com/@Arianespace'
};

const CREWED_LAUNCH_PATTERN = /\b(crewed|manned|astronaut|crew[-\s]?\d+|human spaceflight)\b/;
const FLAGSHIP_LAUNCH_KEYWORDS = [
  'artemis', 'starship', 'space station', 'international space station',
  'iss', 'tiangong', 'gateway', 'new glenn', 'dream chaser'
];

// Static observable events. Visibility is filtered by the selected hemisphere.
const celestialEvents = [
  {
    date: '2026-01-03',
    title: 'Quadrantids Meteor Shower Peak',
    type: 'meteor',
    hemispheres: ['north', 'south'],
    description: 'A short, sharp meteor shower that can produce bright meteors. Best after midnight from a dark location, with the radiant higher in northern skies.',
    duration: 'Night'
  },
  {
    date: '2026-02-01',
    title: 'Southern Milky Way Season Begins',
    type: 'deep-sky',
    hemispheres: ['south'],
    description: 'The Milky Way core becomes an early-morning target in southern skies. Look toward Sagittarius and Scorpius from a dark location before dawn.',
    duration: 'Seasonal window'
  },
  {
    date: '2026-03-01',
    title: 'Galaxy Season Begins',
    type: 'deep-sky',
    hemispheres: ['north'],
    description: 'The spring galaxy observing window begins in northern skies, with Virgo and Coma Berenices becoming strong evening targets.',
    duration: 'Seasonal window'
  },
  {
    date: '2026-03-03',
    title: 'Total Lunar Eclipse',
    type: 'eclipse',
    hemispheres: ['north', 'south'],
    description: 'The Moon passes through Earth\'s shadow. Visibility and timing depend on your location; no special equipment is needed.',
    duration: 'Night'
  },
  {
    date: '2026-04-22',
    title: 'Lyrids Meteor Shower Peak',
    type: 'meteor',
    hemispheres: ['north', 'south'],
    description: 'The Lyrids produce about 20 meteors per hour at their peak. Best viewed from a dark location after midnight.',
    duration: 'Night'
  },
  {
    date: '2026-05-05',
    title: 'Eta Aquariids Peak',
    type: 'meteor',
    hemispheres: ['north', 'south'],
    description: 'Produced by dust particles from Comet Halley. Best viewing is in the pre-dawn hours, especially from southern skies.',
    duration: 'Pre-dawn'
  },
  {
    date: '2026-07-30',
    title: 'Delta Aquariids Peak',
    type: 'meteor',
    hemispheres: ['north', 'south'],
    description: 'A medium shower producing about 20 meteors per hour at its peak. Best viewing is from a dark location, especially in southern skies.',
    duration: 'Night'
  },
  {
    date: '2026-08-12',
    title: 'Total Solar Eclipse',
    type: 'eclipse',
    hemispheres: ['north'],
    description: 'Totality crosses Greenland, Iceland, and northern Spain. A partial eclipse is visible across parts of Europe and North America; use proper solar eye protection.',
    duration: '2m 18s totality'
  },
  {
    date: '2026-08-12',
    title: 'Perseids Meteor Shower Peak',
    type: 'meteor',
    hemispheres: ['north'],
    description: 'One of the best annual showers, producing up to 60 meteors per hour. The Perseus radiant is much higher in northern skies.',
    duration: 'Night'
  },
  {
    date: '2026-09-01',
    title: 'Southern Deep-sky Season Begins',
    type: 'deep-sky',
    hemispheres: ['south'],
    description: 'Southern observers get an excellent evening window for the Magellanic Clouds, Omega Centauri, and rich Milky Way fields.',
    duration: 'Seasonal window'
  },
  {
    date: '2026-10-21',
    title: 'Orionids Meteor Shower Peak',
    type: 'meteor',
    hemispheres: ['north', 'south'],
    description: 'Produced by dust grains from Comet Halley. The Orionids produce about 20 meteors per hour at their peak.',
    duration: 'Night'
  },
  {
    date: '2026-11-17',
    title: 'Leonids Meteor Shower Peak',
    type: 'meteor',
    hemispheres: ['north', 'south'],
    description: 'The Leonids can produce bright, fast meteors and occasional storms. Typical years produce around 15 meteors per hour.',
    duration: 'Night'
  },
  {
    date: '2026-12-14',
    title: 'Geminids Meteor Shower Peak',
    type: 'meteor',
    hemispheres: ['north', 'south'],
    description: 'One of the strongest annual showers, with up to 120 meteors per hour under dark skies. Visible from both hemispheres.',
    duration: 'Night'
  },
  {
    date: '2026-12-22',
    title: 'Ursids Meteor Shower Peak',
    type: 'meteor',
    hemispheres: ['north'],
    description: 'A northern-sky shower producing around 10 meteors per hour. Watch near the north celestial pole after midnight.',
    duration: 'Night'
  }
];

// Combined events array (celestial + launches)
let astronomyEvents = [...celestialEvents];

// Calendar State
let currentDate = new Date();
let selectedEvent = null;
let launchesLoaded = false;
let mobileCalendarExpanded = false;
let scrollPosition = 0;
let selectedHemisphere = 'north';
let modalReturnFocus = null;

// ============================================
// API FETCHING - AUTO-UPDATE LAUNCHES
// ============================================

/**
 * Fetch upcoming space launches from Launch Library API
 */
async function fetchSpaceLaunches() {
  try {
    console.log('🚀 Fetching space launches from API...');
    const response = await fetch(LAUNCH_API_URL);
    
    if (!response.ok) {
      throw new Error(`API returned ${response.status}`);
    }
    
    const data = await response.json();
    console.log(`✅ Fetched ${data.results.length} upcoming launches`);
    
    // Convert API data to our event format
    const launchEvents = data.results
      .filter(launch => {
        const launchName = String(launch.name || '').toLowerCase();
        const launchText = `${launchName} ${launch.mission?.description || ''}`.toLowerCase();
        const isCrewed = CREWED_LAUNCH_PATTERN.test(launchText);
        const isFlagship = FLAGSHIP_LAUNCH_KEYWORDS.some(keyword => launchName.includes(keyword));
        return launch.net && new Date(launch.net) > new Date() && (isCrewed || isFlagship);
      })
      .map(launch => {
        const launchDate = new Date(launch.net);
        const agency = launch.launch_service_provider?.name || 'Unknown';
        
        // Determine YouTube channel based on agency
        let youtubeUrl = null;
        for (const [key, url] of Object.entries(YOUTUBE_CHANNELS)) {
          if (agency.includes(key)) {
            youtubeUrl = url;
            break;
          }
        }
        
        // If no specific match, try to find a video URL in the API data
        if (!youtubeUrl && launch.vidURLs && launch.vidURLs.length > 0) {
          const firstVideoUrl = launch.vidURLs[0]?.url;
          if (firstVideoUrl && firstVideoUrl.includes('youtube')) {
            // Extract channel from video URL if possible
            youtubeUrl = firstVideoUrl;
          }
        }
        
        return {
          date: toYMDLocal(launchDate),
          title: launch.name || 'Space Launch',
          type: 'launch',
          hemispheres: ['north', 'south'],
          description: `${agency} - ${launch.mission?.description || 'Launch mission'}`,
          duration: 'Launch window',
          youtubeUrl: youtubeUrl,
          liveStream: true,
          agency: agency,
          location: launch.pad?.location?.name || 'TBD'
        };
      })
      .slice(0, 20); // Keep the calendar focused and readable
    
    // Combine celestial events with launch events
    astronomyEvents = [...celestialEvents, ...launchEvents];
    
    // Sort by date string (YYYY-MM-DD) to avoid timezone parse issues
    astronomyEvents.sort((a, b) => a.date.localeCompare(b.date));
    
    launchesLoaded = true;
    console.log(`📅 Calendar now has ${astronomyEvents.length} total events`);
    
    // Refresh the calendar display
    updateMonth();
    generateEventsList();
    
  } catch (error) {
    console.error('❌ Error fetching space launches:', error);
    console.log('📅 Using static celestial events only');
    // If API fails, we still have our celestial events
    astronomyEvents = [...celestialEvents];
  }
}

// ============================================
// MOON PHASE CALCULATION
// ============================================

/**
 * Calculate moon phase for a given date
 * Returns emoji representing the current moon phase
 */
function getMoonPhase(date) {
  const knownNewMoon = new Date(2026, 0, 7); // Known new moon date
  const daysSinceNew = Math.floor((date - knownNewMoon) / (1000 * 60 * 60 * 24));
  const phase = (daysSinceNew % 29.53) / 29.53;
  
  if (phase < 0.03 || phase > 0.97) return '🌑'; // New Moon
  if (phase < 0.22) return '🌒'; // Waxing Crescent
  if (phase < 0.28) return '🌓'; // First Quarter
  if (phase < 0.47) return '🌔'; // Waxing Gibbous
  if (phase < 0.53) return '🌕'; // Full Moon
  if (phase < 0.72) return '🌖'; // Waning Gibbous
  if (phase < 0.78) return '🌗'; // Last Quarter
  return '🌘'; // Waning Crescent
}

// ============================================
// EVENT MANAGEMENT
// ============================================

/**
 * Get all events for a specific date
 */
function getEventsForDate(date) {
  // Compare using local dates (YYYY-MM-DD) to avoid timezone shifts
  const dateStr = toYMDLocal(date);
  return getVisibleEvents().filter(event => event.date === dateStr);
}

function getVisibleEvents() {
  return astronomyEvents.filter(event => {
    const hemispheres = event.hemispheres || ['north', 'south'];
    return hemispheres.includes(selectedHemisphere);
  });
}

function getHemisphereLabel(event) {
  const hemispheres = event.hemispheres || ['north', 'south'];
  if (hemispheres.length === 2) return 'Both hemispheres';
  return hemispheres[0] === 'north' ? 'Northern Hemisphere' : 'Southern Hemisphere';
}

function getEventTiming(event) {
  return event.duration || 'Check local visibility times';
}

function getEventTooltipText(event) {
  return `${event.description} Best viewing: ${getEventTiming(event)}.`;
}

// Format a Date as local YYYY-MM-DD
function toYMDLocal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Parse a YYYY-MM-DD string to a local Date object
function parseYMD(ymd) {
  const parts = String(ymd).split('-').map(Number);
  if (parts.length < 3) return new Date(ymd);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function isMobileCalendarView() {
  return window.matchMedia('(max-width: 600px)').matches;
}

function scrollToSection(hash) {
  const target = document.querySelector(hash);
  if (!target) return false;

  const offset = 88;
  const top = target.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top, behavior: 'smooth' });

  try {
    history.replaceState(null, '', hash);
  } catch (err) {
    console.warn('Hash update failed:', err);
  }

  return true;
}

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeExternalUrl(value) {
  try {
    const parsed = new URL(String(value), window.location.href);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch (err) {}

  return null;
}

function openExternalUrl(url) {
  const safeUrl = sanitizeExternalUrl(url);
  if (!safeUrl) return;

  const popup = window.open(safeUrl, '_blank', 'noopener,noreferrer');
  if (popup) {
    popup.opener = null;
  }
}

function formatUpdateDateLabel(value) {
  const date = parseYMD(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric'
  });
}

function injectBeginnerNavigationLink() {
  const addLink = (nav, className) => {
    if (!nav || nav.querySelector('a[href="./start-here.html"]')) return;

    const contactLink = nav.querySelector('a[href="./contact.html"]');
    const link = document.createElement('a');
    link.href = './start-here.html';
    link.className = className;
    link.textContent = 'Start Here';

    if (contactLink) {
      nav.insertBefore(link, contactLink);
    } else {
      nav.appendChild(link);
    }
  };

  addLink(document.getElementById('navigation-main'), 'nav-link');
  addLink(document.getElementById('mobile-navigation-main'), 'nav-link mobile-nav-link');
}

function injectIssTransitNavigationLink() {
  const addLink = (nav, className) => {
    if (!nav || nav.querySelector('a[href="./iss-transit-planner.html"]')) return;

    const contactLink = nav.querySelector('a[href="./contact.html"]');
    const link = document.createElement('a');
    link.href = './iss-transit-planner.html';
    link.className = className;
    link.textContent = 'ISS Transits';

    if (contactLink) {
      nav.insertBefore(link, contactLink);
    } else {
      nav.appendChild(link);
    }
  };

  addLink(document.getElementById('navigation-main'), 'nav-link');
  addLink(document.getElementById('mobile-navigation-main'), 'nav-link mobile-nav-link');
}

function renderHomeUpdates() {
  const container = document.getElementById('home-updates-list');
  const updates = Array.isArray(window.siteUpdates) ? [...window.siteUpdates] : [];
  if (!container || !updates.length) return;

  updates.sort((a, b) => {
    if (a.date === b.date) {
      return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    }
    return b.date.localeCompare(a.date);
  });

  const visibleUpdates = updates.slice(0, 3);

  container.innerHTML = visibleUpdates.map((update) => {
    const featuredClass = update.featured ? ' home-update-card-featured' : '';
    const buttonClass = update.featured ? 'button' : 'button button-secondary';
    const meta = `${escapeHTML(update.badge)} · ${escapeHTML(formatUpdateDateLabel(update.date))}`;

    return `
      <article class="feature-card home-update-card${featuredClass}">
        <p class="home-update-meta">${meta}</p>
        <h3>${escapeHTML(update.title)}</h3>
        <p>${escapeHTML(update.summary)}</p>
        <a class="${buttonClass}" href="${escapeHTML(update.url)}">${escapeHTML(update.cta)}</a>
      </article>
    `;
  }).join('');
}

function renderMobileUpcomingView() {
  const container = document.getElementById('mobileUpcomingList');
  if (!container) return;

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const startDay = mobileCalendarExpanded ? 1 : (isCurrentMonth ? today.getDate() : 1);
  const visibleDays = mobileCalendarExpanded ? daysInMonth : Math.min(7, daysInMonth - startDay + 1);

  const dayCards = [];
  for (let day = startDay; day < startDay + visibleDays; day++) {
    const dayDate = new Date(year, month, day);
    const dateStr = toYMDLocal(dayDate);
    const eventsForDay = getVisibleEvents().filter((event) => event.date === dateStr);
    const labels = eventsForDay.slice(0, 2).map((event) => {
      const icon = event.type === 'eclipse' ? '🌙' : event.type === 'meteor' ? '☄️' : event.type === 'launch' ? '🚀' : '⭐';
      return `<span class="mobile-upcoming-event">${icon} ${escapeHTML(event.title)}</span>`;
    }).join('');
    const moreCount = eventsForDay.length > 2 ? `<span class="mobile-upcoming-more">+${eventsForDay.length - 2} more</span>` : '';
    const dayLabel = dayDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

    dayCards.push(`
      <div class="mobile-upcoming-day">
        <div class="mobile-upcoming-date">${dayLabel}</div>
        <div class="mobile-upcoming-events">
          ${eventsForDay.length > 0 ? labels + moreCount : '<span class="mobile-upcoming-event">No events</span>'}
        </div>
      </div>
    `);
  }

  const toggleLabel = daysInMonth > 7 ? (mobileCalendarExpanded ? 'Show less' : 'View more') : '';
  const toggleMarkup = daysInMonth > 7 ? `<button class="mobile-upcoming-toggle" type="button">${toggleLabel}</button>` : '';

  container.innerHTML = `
    <div class="mobile-upcoming-header">
      <div>
        <div class="mobile-upcoming-title">Upcoming days</div>
        <div class="mobile-upcoming-subtitle">${monthNames[month]} ${year}</div>
      </div>
      ${toggleMarkup}
    </div>
    <div class="mobile-upcoming-days" role="region" aria-label="Calendar days" tabindex="0">
      ${dayCards.join('')}
    </div>
  `;

  const toggleButton = container.querySelector('.mobile-upcoming-toggle');
  if (toggleButton) {
    toggleButton.addEventListener('click', () => {
      mobileCalendarExpanded = !mobileCalendarExpanded;
      renderMobileUpcomingView();
    });
  }
}

function renderCalendarView() {
  if (isMobileCalendarView()) {
    renderMobileUpcomingView();
    return;
  }

  generateCalendar();
}

// ============================================
// CALENDAR GENERATION
// ============================================

/**
 * Generate the calendar grid for the current month
 */
function generateCalendar() {
  const grid = document.getElementById('calendarGrid');
  if (!grid) return;
  
  grid.innerHTML = '';

  // Add day headers
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  days.forEach(day => {
    const header = document.createElement('div');
    header.className = 'day-header';
    header.textContent = day;
    grid.appendChild(header);
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();
  const prevLastDate = new Date(year, month, 0).getDate();

  const today = new Date();

  // Previous month days
  for (let i = firstDay - 1; i >= 0; i--) {
    const dayDiv = createDayElement(
      new Date(year, month - 1, prevLastDate - i),
      true
    );
    grid.appendChild(dayDiv);
  }

  // Current month days
  for (let date = 1; date <= lastDate; date++) {
    const dayDiv = createDayElement(
      new Date(year, month, date),
      false,
      today.getDate() === date && today.getMonth() === month && today.getFullYear() === year
    );
    grid.appendChild(dayDiv);
  }

  // Next month days
  const remainingDays = 42 - (firstDay + lastDate);
  for (let date = 1; date <= remainingDays; date++) {
    const dayDiv = createDayElement(
      new Date(year, month + 1, date),
      true
    );
    grid.appendChild(dayDiv);
  }
}

/**
 * Create a single day element for the calendar
 */
function createDayElement(date, otherMonth, isToday = false) {
  const dayDiv = document.createElement('div');
  dayDiv.className = 'calendar-day';
  if (otherMonth) dayDiv.classList.add('other-month');
  if (isToday) dayDiv.classList.add('today');

  const dayNumber = document.createElement('div');
  dayNumber.className = 'day-number';
  dayNumber.textContent = date.getDate();
  dayDiv.appendChild(dayNumber);

  const moonPhase = document.createElement('div');
  moonPhase.className = 'moon-phase';
  moonPhase.textContent = getMoonPhase(date);
  dayDiv.appendChild(moonPhase);

  const events = getEventsForDate(date);
  if (events.length > 0) {
    dayDiv.addEventListener('click', () => showEventDetails(date));
  }

  // Create an event list wrapper that shows up to 3 items to avoid resizing
  if (events.length > 0) {
    const eventList = document.createElement('div');
    eventList.className = 'event-list';

    events.forEach((event, idx) => {
      const eventIndicator = document.createElement('div');
      eventIndicator.className = `event-indicator ${event.type}`;
      const tooltipText = getEventTooltipText(event);
      eventIndicator.dataset.tooltip = tooltipText;
      eventIndicator.title = window.innerWidth < 1025 ? tooltipText : '';
      eventIndicator.tabIndex = 0;
      eventIndicator.setAttribute('role', 'button');
      eventIndicator.setAttribute('aria-label', tooltipText);
      const displayTitle = event.agency ? `${event.agency}: ${event.title}` : event.title;
      // choose icon based on event type
      let iconClass = 'fa-star';
      if (event.type === 'eclipse') iconClass = 'fa-moon';
      else if (event.type === 'meteor') iconClass = 'fa-meteor';
      else if (event.type === 'launch') iconClass = 'fa-rocket';

      const icon = document.createElement('i');
      icon.className = `fas ${iconClass}`;
      icon.setAttribute('aria-hidden', 'true');
      eventIndicator.appendChild(icon);

      const eventLabel = document.createElement('span');
      eventLabel.className = 'event-label event-label-long';

      const eventLabelText = document.createElement('span');
      eventLabelText.className = 'event-label-text';
      eventLabelText.textContent = ` ${displayTitle}`;
      eventLabel.appendChild(eventLabelText);
      eventIndicator.appendChild(eventLabel);

      const updateMarqueeDistance = () => {
        const overflowWidth = Math.max(0, eventLabelText.scrollWidth - eventLabel.clientWidth);
        const marqueeWidth = overflowWidth + (overflowWidth > 0 ? 16 : 0);
        eventLabel.style.setProperty('--marquee-shift', `${marqueeWidth}px`);

        const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (marqueeWidth > 0 && !reduceMotion) {
          let offset = 0;
          let lastFrame = performance.now();
          const moveLabel = (now) => {
            const elapsed = Math.min(now - lastFrame, 50);
            lastFrame = now;
            offset += elapsed * 0.035;
            if (offset >= marqueeWidth) offset = 0;
            eventLabelText.style.transform = `translate3d(-${offset}px, 0, 0)`;
            requestAnimationFrame(moveLabel);
          };
          eventLabelText.style.willChange = 'transform';
          requestAnimationFrame(moveLabel);
        }
      };

      requestAnimationFrame(() => {
        requestAnimationFrame(updateMarqueeDistance);
      });

      eventIndicator.addEventListener('click', (e) => {
        e.stopPropagation();
        showEventDetails(date);
      });
      eventIndicator.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          showEventDetails(date);
        }
      });

      // Add up to 3 visible items into the compact list
      if (idx < 3) {
        eventList.appendChild(eventIndicator);
      }
    });

    // If there are more than 3 events, add a "+N more" indicator that opens details
    if (events.length > 3) {
      const moreCount = document.createElement('div');
      moreCount.className = 'more-indicator';
      moreCount.textContent = `+${events.length - 3} more`;
      moreCount.addEventListener('click', (e) => {
        e.stopPropagation();
        showEventDetails(date);
      });
      eventList.appendChild(moreCount);
    }

    dayDiv.appendChild(eventList);
  }

  return dayDiv;
}

/**
 * Update the current month display
 */
function updateMonth() {
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  const monthDisplay = document.getElementById('currentMonth');
  if (monthDisplay) {
    monthDisplay.textContent = `${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
  }
  renderCalendarView();
  generateEventsList();
}

// ============================================
// EVENTS LIST GENERATION
// ============================================

/**
 * Generate the events list view
 */
function generateEventsList() {
  const eventsList = document.getElementById('eventsList');
  if (!eventsList) return;
  
  eventsList.innerHTML = '';

  const sortedEvents = [...getEventsForMonth(currentDate.getFullYear(), currentDate.getMonth())]
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!sortedEvents.length) {
    eventsList.innerHTML = '<p class="events-empty">No selected-hemisphere events are listed for this month.</p>';
    return;
  }

  sortedEvents.forEach(event => {
    const eventCard = document.createElement('div');
    eventCard.className = `event-card ${event.type}`;
    
    const eventDate = parseYMD(event.date);
    const dateStr = eventDate.toLocaleDateString('en-US', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });

    const safeYoutubeUrl = sanitizeExternalUrl(event.youtubeUrl);

    // Create button based on event type
    let buttonHTML = '';
    if (safeYoutubeUrl) {
      const buttonIcon = event.liveStream ? 'fa-video' : 'fa-youtube';
      const buttonText = event.liveStream ? 'Watch Live' : 'View on YouTube';
      buttonHTML = `
        <button type="button" class="export-btn watch-btn" data-url="${escapeHTML(safeYoutubeUrl)}">
          <i class="fab ${buttonIcon}" aria-hidden="true"></i> ${buttonText}
        </button>
      `;
    } else {
      buttonHTML = `
        <button type="button" class="export-btn">
          <i class="fas fa-circle-info" aria-hidden="true"></i> View details
        </button>
      `;
    }

    // Add location for launch events
    const locationHTML = event.location ? `<div class="event-location"><i class="fas fa-map-marker-alt" aria-hidden="true"></i> ${escapeHTML(event.location)}</div>` : '';

    eventCard.innerHTML = `
      <div class="event-date">${dateStr}</div>
      <div class="event-title">${escapeHTML(event.title)}</div>
      <div class="event-description">${escapeHTML(event.description)}</div>
      <div class="event-meta"><i class="fas fa-clock" aria-hidden="true"></i> Best viewing: ${escapeHTML(getEventTiming(event))}</div>
      <div class="event-meta"><i class="fas fa-earth-americas" aria-hidden="true"></i> ${escapeHTML(getHemisphereLabel(event))}</div>
      ${locationHTML}
      ${buttonHTML}
    `;
    
    // Add event listener to button
    const btn = eventCard.querySelector('.export-btn, .watch-btn');
    if (safeYoutubeUrl) {
      btn.addEventListener('click', () => {
        openExternalUrl(safeYoutubeUrl);
      });
    } else {
      btn.addEventListener('click', () => showEventDetails(event));
    }
    
    eventsList.appendChild(eventCard);
  });
}

// ============================================
// MODAL MANAGEMENT
// ============================================

/**
 * Show event details in modal
 */
function showEventDetails(target) {
  let eventDate = null;
  if (target instanceof Date) eventDate = target;
  else if (typeof target === 'string') eventDate = parseYMD(target);
  else if (target && target.date) eventDate = parseYMD(target.date);
  else return;
  const events = getEventsForDate(eventDate);
  if (!events.length) return;

  selectedEvent = events[0];
  const modal = document.getElementById('exportModal');
  const body = document.getElementById('eventDetailsBody');
  const title = document.getElementById('modalTitle');
  if (!modal || !body || !title) return;

  const dateStr = eventDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  title.textContent = `Events on ${dateStr}`;
  body.innerHTML = events.map(event => {
    const safeYoutubeUrl = sanitizeExternalUrl(event.youtubeUrl);
    const detailsButton = safeYoutubeUrl ?
      `<button type="button" class="details-btn watch-btn" data-url="${escapeHTML(safeYoutubeUrl)}"><i class="fas fa-video" aria-hidden="true"></i> Watch Live</button>` :
      '';

    const locationHTML = event.location ? `<div class="event-location"><i class="fas fa-map-marker-alt"></i> ${escapeHTML(event.location)}</div>` : '';

    return `
      <div class="event-details-card ${event.type}">
        <div class="event-details-header">
          <div>
            <div class="event-title">${escapeHTML(event.title)}</div>
            <div class="event-date">${escapeHTML(event.date)}</div>
          </div>
          ${detailsButton}
        </div>
        <div class="event-description">${escapeHTML(event.description)}</div>
        <div class="event-meta"><i class="fas fa-clock" aria-hidden="true"></i> Best viewing: ${escapeHTML(getEventTiming(event))}</div>
        <div class="event-meta"><i class="fas fa-earth-americas" aria-hidden="true"></i> ${escapeHTML(getHemisphereLabel(event))}</div>
        ${locationHTML}
      </div>
    `;
  }).join('');

  modalReturnFocus = document.activeElement;
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  const closeButton = document.getElementById('closeModal');
  if (closeButton) requestAnimationFrame(() => closeButton.focus());

  body.querySelectorAll('.details-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      openExternalUrl(btn.dataset.url);
    });
  });
}

/**
 * Close the modal
 */
function closeModal() {
  const modal = document.getElementById('exportModal');
  if (modal) {
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
  }
  selectedEvent = null;
  if (modalReturnFocus && typeof modalReturnFocus.focus === 'function') {
    modalReturnFocus.focus();
  }
  modalReturnFocus = null;
}

// ============================================
// CALENDAR EXPORT FUNCTIONALITY
// ============================================

/**
 * Export event to various calendar formats
 */
function exportToCalendar(type, event) {
  if (!event) return;

  const startDate = parseYMD(event.date);
  const endDate = new Date(startDate);
  endDate.setHours(endDate.getHours() + 1);

  const formatDate = (date) => {
    return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  if (type === 'google') {
    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(event.title)}&dates=${formatDate(startDate)}/${formatDate(endDate)}&details=${encodeURIComponent(event.description)}&location=${encodeURIComponent(event.location || 'Sky')}`;
    openExternalUrl(url);
  } else if (type === 'ical' || type === 'apple' || type === 'outlook') {
    const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Astronomy Calendar//EN
BEGIN:VEVENT
UID:${event.date}-${event.title.replace(/\s+/g, '-')}@astronomycalendar.com
DTSTAMP:${formatDate(new Date())}
DTSTART:${formatDate(startDate)}
DTEND:${formatDate(endDate)}
SUMMARY:${event.title}
DESCRIPTION:${event.description}
LOCATION:${event.location || 'Sky'}
END:VEVENT
END:VCALENDAR`;

    const blob = new Blob([icsContent], { type: 'text/calendar' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.title.replace(/\s+/g, '-')}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }

  closeModal();
}

// ============================================
// EVENT LISTENERS
// ============================================

/**
 * Initialize all event listeners when DOM is ready
 */
function initializeEventListeners() {
  document.querySelectorAll('.hemisphere-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedHemisphere = btn.dataset.hemisphere;
      document.querySelectorAll('.hemisphere-btn').forEach(option => {
        const isSelected = option === btn;
        option.classList.toggle('active', isSelected);
        option.setAttribute('aria-pressed', String(isSelected));
      });

      try {
        localStorage.setItem('oaj_hemisphere', selectedHemisphere);
      } catch (error) {
        // Continue without persistence when storage is unavailable.
      }

      mobileCalendarExpanded = false;
      updateMonth();
      generateEventsList();
    });
  });

  // Previous month button
  const prevBtn = document.getElementById('prevMonth');
  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      currentDate.setMonth(currentDate.getMonth() - 1);
      updateMonth();
    });
  }

  // Next month button
  const nextBtn = document.getElementById('nextMonth');
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      currentDate.setMonth(currentDate.getMonth() + 1);
      updateMonth();
    });
  }

  // View toggle buttons
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-btn').forEach(b => {
        const selected = b === btn;
        b.classList.toggle('active', selected);
        b.setAttribute('aria-pressed', String(selected));
      });
      
      const view = btn.dataset.view;
      const monthView = document.getElementById('monthView');
      const eventsView = document.getElementById('eventsView');
      
      if (monthView && eventsView) {
        if (view === 'month') {
          monthView.style.display = 'block';
          eventsView.style.display = 'none';
        } else {
          monthView.style.display = 'none';
          eventsView.style.display = 'block';
        }
      }
    });
  });

  // Close modal button
  const closeBtn = document.getElementById('closeModal');
  if (closeBtn) {
    closeBtn.addEventListener('click', closeModal);
  }

  // Export options
  document.querySelectorAll('.export-option').forEach(option => {
    option.addEventListener('click', () => {
      exportToCalendar(option.dataset.export, selectedEvent);
    });
  });

  // Close modal when clicking outside, with Escape support and a keyboard focus trap.
  const modal = document.getElementById('exportModal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target.id === 'exportModal') {
        closeModal();
      }
    });
    modal.addEventListener('keydown', (e) => {
      if (!modal.classList.contains('active')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key === 'Tab') {
        const focusable = Array.from(modal.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }
}

function ensureFooterLegalLinks() {
  const footerContent = document.querySelector('footer .footer-content');
  if (!footerContent) return;

  let legal = footerContent.querySelector('.footer-legal');
  if (!legal) {
    legal = document.createElement('nav');
    legal.className = 'footer-legal';
    legal.setAttribute('aria-label', 'Legal');
    legal.innerHTML =
      '<a href="/privacy.html">Privacy</a>' +
      '<a href="/terms.html">Terms</a>' +
      '<button type="button" class="footer-cookie-settings" data-cookie-settings>Cookie settings</button>';

    const copyright = footerContent.querySelector('.copyright-container');
    if (copyright) {
      footerContent.insertBefore(legal, copyright);
    } else {
      footerContent.appendChild(legal);
    }
  }

  legal.querySelectorAll('[data-cookie-settings]').forEach((button) => {
    if (button.dataset.cookieBound === '1') return;
    button.dataset.cookieBound = '1';
    button.addEventListener('click', () => {
      if (window.OAJCookiePreferences && typeof window.OAJCookiePreferences.show === 'function') {
        window.OAJCookiePreferences.show();
      }
    });
  });
}

// ============================================
// INITIALIZATION
// ============================================

/**
 * Initialize the calendar when DOM is loaded
 */
document.addEventListener('DOMContentLoaded', () => {
  // Initialize the mobile navigation on every page where it exists.
  initializeMobileMenu();
  highlightActiveNavigationLink();
  ensureFooterLegalLinks();
  renderHomeUpdates();
  window.addEventListener('resize', () => {
    renderCalendarView();
  });

  // Check if we're on a page with the calendar
  const calendarGrid = document.getElementById('calendarGrid');
  if (calendarGrid) {
    try {
      const savedHemisphere = localStorage.getItem('oaj_hemisphere');
      if (savedHemisphere === 'north' || savedHemisphere === 'south') {
        selectedHemisphere = savedHemisphere;
      }
    } catch (error) {
      // Use the northern default when storage is unavailable.
    }

    document.querySelectorAll('.hemisphere-btn').forEach(btn => {
      const isSelected = btn.dataset.hemisphere === selectedHemisphere;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    });

    // Show initial calendar with celestial events
    updateMonth();
    generateEventsList();
    initializeEventListeners();
    
    // Fetch space launches in the background
    fetchSpaceLaunches();
    
    console.log('✨ Astronomy Calendar initialized successfully!');
    console.log('🚀 Fetching latest space launch data...');
  }
  initializeDropdownToggle();
  
  // Initialize weather and dark sky features
  cleanLocationStorage();
  initializeWeatherWidget();

  // Initialize ISS transit planner features
  initializeIssTransitWidget();
  
  // Setup image download watermarks
  setupImageDownloadWatermarks();
  
  // Protect images from right-click context menu
  protectImages();
  
  // Enable nav debug when requested via URL (?debug=nav) or localStorage flag
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('debug') === 'nav' || localStorage.getItem('debugNav') === '1') {
      initializeNavDebugging();
      console.log('🐞 Nav debug: enabled');
    }
  } catch (err) {}
});

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Manually refresh launch data (can be called from console)
 */
function refreshLaunches() {
  console.log('🔄 Manually refreshing space launches...');
  fetchSpaceLaunches();
}

function setBodyScrollLock(lock) {
  if (lock) {
    scrollPosition = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add('nav-open');
    document.body.classList.add('nav-open');
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      document.documentElement.style.paddingRight = `${scrollbarWidth}px`;
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  } else {
    document.documentElement.classList.remove('nav-open');
    document.body.classList.remove('nav-open');
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
    document.documentElement.style.paddingRight = '';
    document.body.style.paddingRight = '';
  }
}

function highlightActiveNavigationLink() {
  const navLinks = document.querySelectorAll('a.nav-link[href]');
  if (!navLinks.length) return;

  const normalizePage = (pathname) => {
    const value = (pathname || '').split('/').pop() || 'index.html';
    return value === '' ? 'index.html' : value;
  };

  const currentPage = normalizePage(window.location.pathname);

  navLinks.forEach((link) => {
    if (link.classList.contains('logo-link')) return;

    const href = link.getAttribute('href');
    if (!href || href.startsWith('#')) return;

    const targetPage = normalizePage(new URL(href, window.location.origin).pathname);
    if (targetPage === currentPage) {
      link.classList.add('nav-link-active');
      link.setAttribute('aria-current', 'page');
    }
  });
}

function initializeMobileMenu() {
  const mobileMenuButton = document.getElementById('mobile-menu-button');
  const mobileMenuClose = document.getElementById('mobile-menu-close');
  const nav = document.getElementById('mobile-navigation-main');
  const backdrop = document.getElementById('mobile-nav-backdrop');

  if (!mobileMenuButton || !mobileMenuClose || !nav || !backdrop) {
    return;
  }

  const isSmallScreen = () => window.matchMedia('(max-width: 600px)').matches;
  const focusableSelector = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
  let previouslyFocused = null;

  const closeMenu = (restoreFocus = true) => {
    const wasOpen = nav.classList.contains('open');
    nav.classList.remove('open');
    backdrop.classList.remove('active');
    setBodyScrollLock(false);
    mobileMenuButton.setAttribute('aria-expanded', 'false');
    mobileMenuButton.setAttribute('aria-label', 'Open navigation menu');
    nav.setAttribute('aria-hidden', 'true');
    nav.setAttribute('inert', '');
    backdrop.setAttribute('aria-hidden', 'true');

    if (restoreFocus && wasOpen && previouslyFocused && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus();
    }
  };

  const openMenu = () => {
    if (!isSmallScreen()) return;
    previouslyFocused = document.activeElement;
    nav.classList.add('open');
    backdrop.classList.add('active');
    setBodyScrollLock(true);
    mobileMenuButton.setAttribute('aria-expanded', 'true');
    mobileMenuButton.setAttribute('aria-label', 'Close navigation menu');
    nav.setAttribute('aria-hidden', 'false');
    nav.removeAttribute('inert');
    backdrop.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => mobileMenuClose.focus());
  };

  mobileMenuButton.addEventListener('click', (event) => {
    event.preventDefault();
    if (nav.classList.contains('open')) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  mobileMenuClose.addEventListener('click', (event) => {
    event.preventDefault();
    closeMenu();
  });

  backdrop.addEventListener('click', () => closeMenu());

  document.addEventListener('keydown', (event) => {
    if (!nav.classList.contains('open')) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
      return;
    }

    if (event.key === 'Tab') {
      const focusable = Array.from(nav.querySelectorAll(focusableSelector))
        .filter((el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener('resize', () => {
    if (!isSmallScreen()) closeMenu(false);
  });

  closeMenu(false);
}

function initializeDropdownToggle() {
  const dropdownToggle = document.getElementById('projects-toggle');
  const projectsSubmenu = document.getElementById('projects-submenu');
  const dropdown = dropdownToggle?.closest('.dropdown');

  if (!dropdownToggle || !projectsSubmenu || !dropdown) return;

  const updateDropdownState = (isOpen) => {
    dropdown.classList.toggle('open', isOpen);
    dropdownToggle.setAttribute('aria-expanded', String(isOpen));
    projectsSubmenu.setAttribute('aria-hidden', String(!isOpen));
  };

  const toggleDropdown = () => {
    const isOpen = dropdownToggle.getAttribute('aria-expanded') === 'true';
    updateDropdownState(!isOpen);
  };

  dropdownToggle.addEventListener('click', (event) => {
    event.preventDefault();
    toggleDropdown();
  });

  dropdownToggle.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleDropdown();
    }
  });


/**
 * Debugging and monitoring helper for mobile navigation issues.
 * Activates when URL contains ?debug=nav or localStorage.debugNav === '1'.
 */
function initializeNavDebugging() {
  const createPanel = () => {
    const panel = document.createElement('div');
    panel.className = 'debug-log-panel';
    panel.innerHTML = '<h4>Nav Debug</h4>';
    document.body.appendChild(panel);
    return panel;
  };

  const panel = createPanel();

  const log = (msg) => {
    console.log(msg);
    const entry = document.createElement('div');
    entry.className = 'debug-log-entry';
    entry.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
    panel.appendChild(entry);
    panel.scrollTop = panel.scrollHeight;
  };

  // Highlight and log clicks/touches and detect top-most overlay elements
  document.addEventListener('click', (e) => {
    const x = e.clientX, y = e.clientY;
    const el = document.elementFromPoint(x, y);
    log(`click -> target: ${el ? el.tagName + (el.id ? '#'+el.id : '') + (el.className ? ' .' + el.className.split(' ').join('.') : '') : 'none'}`);
    if (el) {
      el.classList.add('debug-outline');
      setTimeout(() => el.classList.remove('debug-outline'), 1200);
    }
    // Also log the element at the same point using z-index heuristics
    const candidates = Array.from(document.querySelectorAll('body *')).filter(n => n.nodeType === 1);
    const overlays = candidates.filter(n => {
      const s = window.getComputedStyle(n);
      return (s.position === 'fixed' || s.position === 'absolute') && Number((s.zIndex || 0)) >= 100;
    });
    if (overlays.length) {
      log(`potential overlays (z>=100): ${overlays.slice(0,5).map(o => o.tagName + (o.id?('#'+o.id):'') + (o.className?('.'+o.className.split(' ').join('.')):'' )).join(', ')}`);
    }
  }, { capture: true });

  // Monitor state changes to modal, mobile nav, and backdrop
  const observeTargets = ['exportModal', 'mobile-navigation-main', 'mobile-nav-backdrop'];
  const observer = new MutationObserver((mutations) => {
    mutations.forEach(m => {
      const t = m.target;
      if (t && observeTargets.includes(t.id)) {
        log(`mutation: ${t.id} changed -> class='${t.className}' aria-hidden='${t.getAttribute('aria-hidden')}'`);
      }
    });
  });

  observeTargets.forEach(id => {
    const node = document.getElementById(id);
    if (node) observer.observe(node, { attributes: true, attributeFilter: ['class', 'aria-hidden', 'style'] });
  });

  // Periodically log whether modal or backdrop are visible
  const poll = setInterval(() => {
    const modal = document.getElementById('exportModal');
    const nav = document.getElementById('mobile-navigation-main');
    const backdrop = document.getElementById('mobile-nav-backdrop');
    const modalActive = modal && modal.classList.contains('active');
    const navOpen = nav && nav.classList.contains('open');
    const backdropActive = backdrop && backdrop.classList.contains('active');
    log(`state: modalActive=${modalActive} navOpen=${navOpen} backdropActive=${backdropActive} body.nav-open=${document.body.classList.contains('nav-open')}`);
  }, 3500);

  // Make debug togglable with localStorage key
  const toggleBtn = document.createElement('button');
  toggleBtn.textContent = 'Stop Debug';
  toggleBtn.style.display = 'block';
  toggleBtn.style.marginTop = '8px';
  toggleBtn.addEventListener('click', () => {
    clearInterval(poll);
    observer.disconnect();
    panel.remove();
    localStorage.removeItem('debugNav');
    log('Nav debug stopped');
  });
  panel.appendChild(toggleBtn);
}
  document.addEventListener('click', (event) => {
    if (!dropdown.contains(event.target)) {
      updateDropdownState(false);
    }
  });
}

/**
 * Add watermark to image when it's being downloaded
 * Creates a watermarked version and triggers the download
 */
function createWatermarkedImage(imgElement) {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      
      const ctx = canvas.getContext('2d');
      
      // Draw the original image
      ctx.drawImage(img, 0, 0);
      
      // Add semi-transparent overlay
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Add watermark text
      ctx.font = `bold ${Math.max(24, canvas.width / 12)}px Arial`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.6;
      
      // Rotate and add watermark
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(-Math.PI / 4);
      ctx.fillText('Our Astro Journey', 0, 0);
      ctx.restore();
      
      resolve(canvas);
    };
    
    img.src = imgElement.src || imgElement.currentSrc;
  });
}

/**
 * Keep image links behaving like normal links so gallery images can be opened.
 * The underlying anchor already handles opening the image in a new tab.
 */
function setupImageDownloadWatermarks() {
  const imageLinks = document.querySelectorAll('.img-link');

  imageLinks.forEach(link => {
    link.setAttribute('data-image-link', 'true');
  });
}

/**
 * Prevent context menu on images (right-click)
 */
function protectImages() {
  const images = document.querySelectorAll('img.image');
  images.forEach(img => {
    img.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      return false;
    });
  });
}

const DARK_SKY_SITES = [
  { name: 'Brecon Beacons Dark Sky Reserve', lat: 51.8806, lon: -3.4020, region: 'Wales, UK' },
  { name: 'Exmoor Dark Sky Reserve', lat: 51.2365, lon: -3.8332, region: 'England, UK' },
  { name: 'Galloway Forest Park', lat: 54.8333, lon: -4.5000, region: 'Scotland, UK' },
  { name: 'Kerry International Dark Sky Reserve', lat: 52.0466, lon: -9.5314, region: 'Ireland' },
  { name: 'Northumberland National Park', lat: 55.2179, lon: -2.2230, region: 'England, UK' },
  { name: 'Aoraki Mackenzie Dark Sky Reserve', lat: -44.0070, lon: 170.1170, region: 'New Zealand' },
  { name: 'Cherry Springs State Park', lat: 41.6634, lon: -77.8168, region: 'Pennsylvania, USA' },
  { name: 'Mauna Kea Summit', lat: 19.8207, lon: -155.4681, region: 'Hawaii, USA' },
  { name: 'NamibRand Nature Reserve', lat: -24.7700, lon: 15.9650, region: 'Namibia' },
  { name: 'Pic du Midi Observatory', lat: 42.9361, lon: 0.1430, region: 'France' }
];

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (value) => (value * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2))
    * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatLocationName(place) {
  if (!place) return 'Local area';
  if (place.name && place.country) {
    return `${place.name}, ${place.country}`;
  }
  return place.name || place.admin1 || place.country || 'Local area';
}

function setWeatherStatus(message, isError = false) {
  const statusEl = document.getElementById('weather-status');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#ffb3b3' : 'rgba(255, 255, 255, 0.85)';
}

function setDarkSkyStatus(message, isError = false) {
  const statusEl = document.getElementById('darksky-status');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#ffb3b3' : 'rgba(255, 255, 255, 0.85)';
}

const COUNTRY_LABELS = {
  GB: 'United Kingdom',
  US: 'United States',
  CA: 'Canada',
  AU: 'Australia',
  IE: 'Ireland',
  NZ: 'New Zealand',
  DE: 'Germany',
  FR: 'France',
  ES: 'Spain',
  IT: 'Italy'
};

const COUNTRY_PREFERENCE_STORAGE_KEY = 'oaj_selected_country';
const WEATHER_LOCATION_STORAGE_KEY = 'oaj_weather_location_query';
const DARKSKY_LOCATION_STORAGE_KEY = 'oaj_darksky_location_query';

function getCountryLabel(countryCode) {
  return COUNTRY_LABELS[countryCode] || '';
}

function initializeCountrySelectors() {
  const weatherCountrySelect = document.getElementById('weather-country-select');
  const darkSkyCountrySelect = document.getElementById('darksky-country-select');
  const issCountrySelect = document.getElementById('iss-country-select');
  const selectors = [weatherCountrySelect, darkSkyCountrySelect, issCountrySelect].filter(Boolean);
  if (!selectors.length) return;

  const hasOption = (selectEl, value) => Array.from(selectEl.options).some((option) => option.value === value);

  const applyCountry = (value) => {
    selectors.forEach((selectEl) => {
      if (hasOption(selectEl, value)) {
        selectEl.value = value;
      }
    });

    try {
      localStorage.setItem(COUNTRY_PREFERENCE_STORAGE_KEY, value);
    } catch (error) {
      console.warn('Unable to persist country preference.', error);
    }
  };

  let savedCountry = '';
  try {
    savedCountry = localStorage.getItem(COUNTRY_PREFERENCE_STORAGE_KEY) || '';
  } catch (error) {
    savedCountry = '';
  }

  if (savedCountry) {
    applyCountry(savedCountry);
  }

  selectors.forEach((selectEl) => {
    selectEl.addEventListener('change', () => {
      applyCountry(selectEl.value);
    });
  });
}

const LOCATION_LIFETIME = 30 * 24 * 60 * 60 * 1000;
const LOCATION_KEYS = ['weather', 'darksky', 'iss'].map(tool => 'oaj_' + tool + '_location_query');

function readSavedPlace(key) {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  let item;
  try { item = JSON.parse(raw); } catch (_) { /* Discard invalid records. */ }
  const age = Date.now() - item?.savedAt;
  if (typeof item?.place === 'string' && item.place.trim() && Number.isFinite(item.savedAt) &&
      age >= 0 && age < LOCATION_LIFETIME) return item;
  localStorage.removeItem(key);
  return null;
}

function cleanLocationStorage() {
  try {
    for (const key of LOCATION_KEYS) {
      localStorage.removeItem(key);
      readSavedPlace(key + '_v2');
    }
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith('oaj_place_v1_')) localStorage.removeItem(key);
    }
  } catch (_) { /* Searches still work without storage. */ }
}

function initializeLocationInputMemory(inputId, storageKey) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const key = storageKey + '_v2';
  const search = document.getElementById(inputId.replace('location-input', 'search-btn'));
  const panel = document.createElement('div');
  panel.className = 'location-memory';
  panel.style.cssText = 'margin:0.65rem 0;line-height:1.5;font-size:0.92rem;min-width:0';
  panel.innerHTML =
    '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:0.25rem 1rem">' +
      '<label style="display:flex;align-items:center;gap:0.6rem;cursor:pointer;min-height:44px">' +
      '<input type="checkbox" autocomplete="off" style="width:1.2rem;height:1.2rem;flex:none;accent-color:#8acbff">Remember my location</label>' +
      '<button type="button" hidden style="display:none;background:none;color:inherit;border:0;text-decoration:underline;font:inherit;min-height:44px;cursor:pointer">Forget location</button>' +
    '</div>' +
    '<div>Save the typed place for this tool on this device for 30 days when you search. Leave unticked on shared devices.</div>' +
    '<div role="status" aria-live="polite"></div>';
  (input.closest('.weather-action-row') || input.closest('.location-search')).after(panel);
  const remember = panel.querySelector('input');
  const forget = panel.querySelector('button');
  const status = panel.querySelector('[role=status]');
  const hint = panel.children[1];
  hint.id = inputId + '-memory-hint';
  remember.setAttribute('aria-describedby', hint.id);
  let saved = null;
  let timer;

  function refresh(restore = false) {
    clearTimeout(timer);
    const previous = saved;
    try {
      saved = readSavedPlace(key);
    } catch (_) {
      remember.checked = false;
      remember.disabled = true;
      status.textContent = 'Browser storage is unavailable. You can still search.';
      return;
    }
    if (previous && previous.place !== saved?.place && input.value.trim() === previous.place) input.value = '';
    if (restore && saved && !input.value) input.value = saved.place;
    forget.hidden = !saved;
    forget.style.display = saved ? 'inline-flex' : 'none';
    remember.checked = !!saved && input.value.trim() === saved.place;
    status.textContent = saved ? 'Saved until ' + new Date(saved.savedAt + LOCATION_LIFETIME).toLocaleDateString('en-GB') + '.' : '';
    if (saved) {
      // A 30-day delay exceeds the browser's maximum timeout.
      timer = setTimeout(() => refresh(), Math.min(2147483647, Math.max(1, saved.savedAt + LOCATION_LIFETIME - Date.now())));
    }
  }

  function remove(clearField) {
    try {
      localStorage.removeItem(key);
      saved = null;
      if (clearField) input.value = '';
      refresh();
      status.textContent = 'Saved location removed.';
    } catch (_) {
      status.textContent = 'Could not remove the location. Clear site data in your browser.';
    }
  }

  function onSearch() {
    const place = input.value.trim();
    if (!remember.checked || !place || place === saved?.place) return;
    try {
      localStorage.setItem(key, JSON.stringify({ place, savedAt: Date.now() }));
      refresh();
    } catch (_) {
      remember.checked = false;
      status.textContent = 'Could not save this place. Search is still available.';
    }
  }

  input.addEventListener('input', () => {
    if (!saved) return;
    remember.checked = input.value.trim() === saved.place;
    if (!remember.checked) status.textContent = 'Your previous saved place is unchanged. Tick to replace it when you search.';
  });
  remember.addEventListener('change', () => {
    if (!remember.checked && saved) remove(false);
    else status.textContent = remember.checked ? 'Search to save this place.' : '';
  });
  forget.addEventListener('click', () => { remove(true); input.focus(); });
  search.addEventListener('click', onSearch);
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) onSearch(); });
  window.addEventListener('storage', event => { if (!event.key || event.key === key) refresh(); });
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && saved && Date.now() >= saved.savedAt + LOCATION_LIFETIME) refresh();
  });
  refresh(true);
}

function toggleClearOutsideResult(visible) {
  const card = document.getElementById('clearoutside-result');
  if (!card) return;
  card.classList.toggle('hidden', !visible);
  card.setAttribute('aria-hidden', String(!visible));
}

function buildClearOutsideUrl(latitude, longitude) {
  const lat = Number(latitude).toFixed(4);
  const lon = Number(longitude).toFixed(4);
  return `https://clearoutside.com/forecast/${lat}/${lon}`;
}

function renderClearOutsideForecast(latitude, longitude, label) {
  const iframe = document.getElementById('clearoutside-embed');
  const openLink = document.getElementById('clearoutside-open-link');
  const locationName = document.getElementById('weather-location-name');
  if (!iframe || !openLink || !locationName) return;

  const url = buildClearOutsideUrl(latitude, longitude);
  const displayName = label || `Lat ${Number(latitude).toFixed(2)}, Lon ${Number(longitude).toFixed(2)}`;

  iframe.src = url;
  openLink.href = url;
  locationName.textContent = displayName;
  setWeatherStatus(`Showing Clear Outside forecast for ${displayName}`);
  toggleClearOutsideResult(true);
}

function setWeatherFallbackLink(query = '', visible = false) {
  const fallbackLink = document.getElementById('weather-fallback-link');
  if (!fallbackLink) return;

  fallbackLink.href = 'https://clearoutside.com';
  fallbackLink.textContent = query
    ? `Could not auto-locate "${query}". Search directly on Clear Outside`
    : 'Search directly on Clear Outside';
  fallbackLink.hidden = !visible;
}

function buildDarkSkyList(latitude, longitude) {
  const list = document.getElementById('darksky-list');
  if (!list) return;

  const nearbySites = DARK_SKY_SITES
    .map(site => ({
      ...site,
      distance: calculateDistanceKm(latitude, longitude, site.lat, site.lon)
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5);

  list.innerHTML = '';
  if (!nearbySites.length) {
    list.innerHTML = '<p class="darksky-empty">No nearby dark sky sites could be found.</p>';
    return;
  }

  nearbySites.forEach(site => {
    const item = document.createElement('div');
    item.className = 'darksky-site';
    item.innerHTML = `
      <strong>${site.name}</strong>
      <span>${site.region}</span>
      <span>${site.distance.toFixed(1)} km away</span>
      <a href="https://www.google.com/maps/search/${encodeURIComponent(site.name + ', ' + site.region)}" target="_blank" rel="noopener noreferrer">View on map</a>
    `;
    list.appendChild(item);
  });
}

const UK_POSTCODE_PATTERN = /^([A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})$/i;

function looksLikeUkPostcode(query, countryCode = '') {
  if (countryCode && countryCode !== 'GB') return false;
  return UK_POSTCODE_PATTERN.test(String(query).trim());
}

async function geocodeUkPostcode(query) {
  const normalized = String(query).trim().toUpperCase();
  if (!normalized) return null;

  // First try an exact postcode lookup.
  const exactUrl = `https://api.postcodes.io/postcodes/${encodeURIComponent(normalized)}`;
  const exactResponse = await fetch(exactUrl);
  if (exactResponse.ok) {
    const exactData = await exactResponse.json();
    if (exactData.status === 200 && exactData.result) {
      return {
        name: exactData.result.postcode || normalized,
        admin1: exactData.result.region || exactData.result.admin_district || 'United Kingdom',
        country: 'United Kingdom',
        latitude: exactData.result.latitude,
        longitude: exactData.result.longitude
      };
    }
  }

  // Then try search in case the input is partial or formatted differently.
  const searchUrl = `https://api.postcodes.io/postcodes?q=${encodeURIComponent(normalized)}`;
  const searchResponse = await fetch(searchUrl);
  if (!searchResponse.ok) {
    return null;
  }

  const searchData = await searchResponse.json();
  const match = Array.isArray(searchData.result) && searchData.result.length ? searchData.result[0] : null;
  if (!match) return null;

  return {
    name: match.postcode || normalized,
    admin1: match.region || match.admin_district || 'United Kingdom',
    country: 'United Kingdom',
    latitude: match.latitude,
    longitude: match.longitude
  };
}

async function geocodePostalByCountry(query, countryCode) {
  if (!countryCode) return null;

  const sanitizedPostal = String(query).trim();
  if (!sanitizedPostal) return null;

  const zipUrl = `https://api.zippopotam.us/${encodeURIComponent(countryCode)}/${encodeURIComponent(sanitizedPostal)}`;
  const response = await fetch(zipUrl);
  if (!response.ok) return null;

  const data = await response.json();
  const place = Array.isArray(data.places) && data.places.length ? data.places[0] : null;
  if (!place) return null;

  return {
    name: place['place name'] || data['post code'] || sanitizedPostal,
    admin1: place.state || place['state abbreviation'] || getCountryLabel(countryCode),
    country: data.country || getCountryLabel(countryCode),
    latitude: Number(place.latitude),
    longitude: Number(place.longitude)
  };
}

async function geocodeOpenMeteo(query, countryCode = '') {
  const params = new URLSearchParams({
    name: query,
    count: '5',
    language: 'en',
    format: 'json'
  });

  if (countryCode) {
    params.set('countryCode', countryCode);
  }

  const geocodeUrl = `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
  const response = await fetch(geocodeUrl);
  if (!response.ok) {
    throw new Error('Geocoding failed');
  }
  const data = await response.json();
  return data.results && data.results.length ? data.results[0] : null;
}

async function geocodeNominatim(query, countryCode = '') {
  const params = new URLSearchParams({
    format: 'jsonv2',
    limit: '1',
    q: query
  });

  if (countryCode) {
    params.set('countrycodes', countryCode.toLowerCase());
  }

  const nominatimUrl = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
  const response = await fetch(nominatimUrl);
  if (!response.ok) {
    return null;
  }

  const results = await response.json();
  if (!Array.isArray(results) || !results.length) return null;

  const match = results[0];
  return {
    name: match.display_name || query,
    country: '',
    latitude: Number(match.lat),
    longitude: Number(match.lon)
  };
}

async function geocodePlace(query) {
  const normalizedQuery = String(query).trim();

  return geocodePlaceByCountry(normalizedQuery, '');
}

async function geocodePlaceByCountry(query, countryCode = '') {
  const normalizedQuery = String(query).trim();
  const normalizedCountry = String(countryCode || '').toUpperCase();

  // Prefer postcode-specific lookup for UK postcodes because generic geocoders can miss them.
  if (looksLikeUkPostcode(normalizedQuery, normalizedCountry)) {
    const postcodeMatch = await geocodeUkPostcode(normalizedQuery);
    if (postcodeMatch) return postcodeMatch;
  }

  const postalMatch = await geocodePostalByCountry(normalizedQuery, normalizedCountry);
  if (postalMatch) return postalMatch;

  try {
    const countryQuery = normalizedCountry && getCountryLabel(normalizedCountry)
      ? `${normalizedQuery}, ${getCountryLabel(normalizedCountry)}`
      : normalizedQuery;
    const openMeteoMatch = await geocodeOpenMeteo(countryQuery, normalizedCountry);
    if (openMeteoMatch) return openMeteoMatch;
  } catch (error) {
    console.warn('Open-Meteo geocoding failed, trying fallback service.', error);
  }

  return geocodeNominatim(normalizedQuery, normalizedCountry);
}

async function reverseGeocodeCoordinates(latitude, longitude) {
  const reverseUrl = `https://geocoding-api.open-meteo.com/v1/reverse?latitude=${latitude}&longitude=${longitude}&count=1&language=en&format=json`;
  const response = await fetch(reverseUrl);
  if (!response.ok) {
    throw new Error('Reverse geocoding failed');
  }
  const data = await response.json();
  return data.results && data.results.length ? data.results[0] : null;
}

async function handleWeatherSearch() {
  const input = document.getElementById('weather-location-input');
  const countrySelect = document.getElementById('weather-country-select');
  if (!input) return;
  const query = input.value.trim();
  const countryCode = countrySelect ? countrySelect.value : '';
  if (!query) {
    setWeatherStatus('Please enter a town, city, or postcode.', true);
    return;
  }

  setWeatherStatus('Looking up location…');
  toggleClearOutsideResult(false);
  setWeatherFallbackLink('', false);
  try {
    const place = await geocodePlaceByCountry(query, countryCode);
    if (!place) {
      setWeatherStatus('Location not found. Try a different place, postcode, zip code, or country.', true);
      setWeatherFallbackLink(query, true);
      return;
    }

    renderClearOutsideForecast(place.latitude, place.longitude, formatLocationName(place));
    setWeatherFallbackLink('', false);
  } catch (error) {
    console.error(error);
    setWeatherStatus('Unable to look up that location right now. Please try again.', true);
    setWeatherFallbackLink(query, true);
  }
}

async function handleDarkSkySearch() {
  if (typeof window.oajDarkSkySearch === 'function') {
    return window.oajDarkSkySearch();
  }
  const input = document.getElementById('darksky-location-input');
  const countrySelect = document.getElementById('darksky-country-select');
  if (!input) return;
  const query = input.value.trim();
  const countryCode = countrySelect ? countrySelect.value : '';
  if (!query) {
    setDarkSkyStatus('Please enter a town, city, or postcode.', true);
    return;
  }

  setDarkSkyStatus('Looking up location…');
  try {
    const place = await geocodePlaceByCountry(query, countryCode);
    if (!place) {
      setDarkSkyStatus('Location not found. Try a different place, postcode, zip code, or country.', true);
      return;
    }

    buildDarkSkyList(place.latitude, place.longitude);
    setDarkSkyStatus(`Showing dark sky sites near ${formatLocationName(place)}`);
  } catch (error) {
    console.error(error);
    setDarkSkyStatus('Unable to look up that location right now. Please try again.', true);
  }
}

async function requestWeatherLocation() {
  if (!navigator.geolocation) {
    setWeatherStatus('Geolocation is not available in this browser.', true);
    return;
  }

  setWeatherStatus('Requesting your location…');
  toggleClearOutsideResult(false);
  setWeatherFallbackLink('', false);
  navigator.geolocation.getCurrentPosition(async (position) => {
    try {
      const geoPlace = await reverseGeocodeCoordinates(position.coords.latitude, position.coords.longitude);
      const label = formatLocationName(geoPlace);
      renderClearOutsideForecast(position.coords.latitude, position.coords.longitude, label);
      setWeatherFallbackLink('', false);
    } catch (error) {
      setWeatherStatus('Unable to determine your location. Try the manual search.', true);
      setWeatherFallbackLink('', true);
      console.error(error);
    }
  }, (error) => {
    console.error(error);
    setWeatherStatus('Location permission denied or unavailable. Use the manual search instead.', true);
    setWeatherFallbackLink('', true);
  }, {
    enableHighAccuracy: false,
    timeout: 15000,
    maximumAge: 300000
  });
}

function initializeWeatherWidget() {
  const searchBtn = document.getElementById('weather-search-btn');
  const locationBtn = document.getElementById('weather-location-btn');
  const searchInput = document.getElementById('weather-location-input');
  const darkSkySearchBtn = document.getElementById('darksky-search-btn');
  const darkSkyInput = document.getElementById('darksky-location-input');

  initializeCountrySelectors();
  initializeLocationInputMemory('weather-location-input', WEATHER_LOCATION_STORAGE_KEY);
  initializeLocationInputMemory('darksky-location-input', DARKSKY_LOCATION_STORAGE_KEY);

  if (searchBtn) {
    searchBtn.addEventListener('click', handleWeatherSearch);
  }

  if (locationBtn) {
    locationBtn.addEventListener('click', requestWeatherLocation);
  }

  if (searchInput) {
    searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        handleWeatherSearch();
      }
    });
  }

  if (darkSkySearchBtn) {
    darkSkySearchBtn.addEventListener('click', handleDarkSkySearch);
  }

  if (darkSkyInput) {
    darkSkyInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        handleDarkSkySearch();
      }
    });
  }
}

/* ---------- ISS transit planner ---------- */

const ISS_LOCATION_STORAGE_KEY = 'oaj_iss_location_query';
const ISS_POSITION_API_URL = 'https://api.wheretheiss.at/v1/satellites/25544';

let issObserverLocation = null;
let issLiveTimerId = null;

function setIssStatus(message, isError = false) {
  const statusEl = document.getElementById('iss-status');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#ffb3b3' : 'rgba(255, 255, 255, 0.85)';
}

function formatIssCoordinates(latitude, longitude) {
  const lat = Number(latitude).toFixed(4);
  const lon = Number(longitude).toFixed(4);
  return `${lat}, ${lon}`;
}

function toggleIssResultCard(visible) {
  const card = document.getElementById('iss-result-card');
  if (!card) return;
  card.classList.toggle('hidden', !visible);
  card.setAttribute('aria-hidden', String(!visible));
}

function renderIssPlanningTools(latitude, longitude, label) {
  const locationName = document.getElementById('iss-location-name');
  const coordsText = document.getElementById('iss-coords-text');
  const distanceItem = document.getElementById('iss-live-distance-item');

  const displayName = label || `Lat ${Number(latitude).toFixed(2)}, Lon ${Number(longitude).toFixed(2)}`;

  if (locationName) locationName.textContent = displayName;
  if (coordsText) coordsText.textContent = formatIssCoordinates(latitude, longitude);

  issObserverLocation = { latitude: Number(latitude), longitude: Number(longitude) };
  if (distanceItem) distanceItem.hidden = false;

  toggleIssResultCard(true);
  setIssStatus(`Planning coordinates ready for ${displayName}. Paste them into Transit-Finder to search upcoming ISS transits.`);
}

async function copyIssCoordinates() {
  const coordsText = document.getElementById('iss-coords-text');
  const copyBtn = document.getElementById('iss-copy-coords-btn');
  if (!coordsText || !copyBtn) return;

  const value = coordsText.textContent.trim();
  if (!value || value === '—') return;

  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(value);
      copied = true;
    }
  } catch (error) {
    copied = false;
  }

  if (!copied) {
    try {
      const helper = document.createElement('textarea');
      helper.value = value;
      helper.setAttribute('readonly', '');
      helper.style.position = 'absolute';
      helper.style.left = '-9999px';
      document.body.appendChild(helper);
      helper.select();
      copied = document.execCommand('copy');
      document.body.removeChild(helper);
    } catch (error) {
      copied = false;
    }
  }

  const originalLabel = 'Copy Coordinates';
  copyBtn.textContent = copied ? 'Copied!' : 'Copy failed';
  setTimeout(() => {
    copyBtn.textContent = originalLabel;
  }, 1800);
}

async function handleIssSearch() {
  const input = document.getElementById('iss-location-input');
  const countrySelect = document.getElementById('iss-country-select');
  if (!input) return;
  const query = input.value.trim();
  const countryCode = countrySelect ? countrySelect.value : '';
  if (!query) {
    setIssStatus('Please enter a town, city, or postcode.', true);
    return;
  }

  setIssStatus('Looking up location…');
  try {
    const place = await geocodePlaceByCountry(query, countryCode);
    if (!place) {
      setIssStatus('Location not found. Try a different place, postcode, zip code, or country.', true);
      return;
    }

    renderIssPlanningTools(place.latitude, place.longitude, formatLocationName(place));
  } catch (error) {
    console.error(error);
    setIssStatus('Unable to look up that location right now. Please try again.', true);
  }
}

function requestIssLocation() {
  if (!navigator.geolocation) {
    setIssStatus('Geolocation is not available in this browser.', true);
    return;
  }

  setIssStatus('Requesting your location…');
  toggleIssResultCard(false);
  navigator.geolocation.getCurrentPosition(async (position) => {
    try {
      const geoPlace = await reverseGeocodeCoordinates(position.coords.latitude, position.coords.longitude);
      const label = formatLocationName(geoPlace);
      renderIssPlanningTools(position.coords.latitude, position.coords.longitude, label);
    } catch (error) {
      setIssStatus('Unable to determine your location. Try the manual search.', true);
      console.error(error);
    }
  }, (error) => {
    console.error(error);
    setIssStatus('Location permission denied or unavailable. Use the manual search instead.', true);
  }, {
    enableHighAccuracy: false,
    timeout: 15000,
    maximumAge: 300000
  });
}

function updateIssLiveCard(data) {
  const latEl = document.getElementById('iss-live-lat');
  const lonEl = document.getElementById('iss-live-lon');
  const altEl = document.getElementById('iss-live-alt');
  const velEl = document.getElementById('iss-live-vel');
  const distanceEl = document.getElementById('iss-live-distance');
  const updatedEl = document.getElementById('iss-live-updated');

  if (latEl) latEl.textContent = `${Number(data.latitude).toFixed(2)}°`;
  if (lonEl) lonEl.textContent = `${Number(data.longitude).toFixed(2)}°`;
  if (altEl) altEl.textContent = `${Math.round(Number(data.altitude)).toLocaleString('en-GB')} km`;
  if (velEl) velEl.textContent = `${Math.round(Number(data.velocity)).toLocaleString('en-GB')} km/h`;

  if (distanceEl && issObserverLocation) {
    const distance = calculateDistanceKm(
      issObserverLocation.latitude,
      issObserverLocation.longitude,
      Number(data.latitude),
      Number(data.longitude)
    );
    distanceEl.textContent = `${Math.round(distance).toLocaleString('en-GB')} km`;
  }

  if (updatedEl) {
    const timestamp = Number(data.timestamp) * 1000;
    const updated = Number.isFinite(timestamp) ? new Date(timestamp) : new Date();
    updatedEl.textContent = `Last updated ${updated.toLocaleTimeString('en-GB')}.`;
  }
}

async function fetchIssLivePosition() {
  const updatedEl = document.getElementById('iss-live-updated');
  try {
    const response = await fetch(ISS_POSITION_API_URL);
    if (!response.ok) {
      throw new Error('ISS position request failed');
    }
    const data = await response.json();
    updateIssLiveCard(data);
  } catch (error) {
    console.error(error);
    if (updatedEl) {
      updatedEl.textContent = 'Live position is temporarily unavailable. Retrying…';
    }
  }
}

function startIssLiveUpdates() {
  if (!document.getElementById('iss-live-card')) return;

  fetchIssLivePosition();
  if (issLiveTimerId) {
    clearInterval(issLiveTimerId);
  }
  issLiveTimerId = setInterval(fetchIssLivePosition, 5000);
}

function initializeIssTransitWidget() {
  const searchBtn = document.getElementById('iss-search-btn');
  const locationBtn = document.getElementById('iss-location-btn');
  const searchInput = document.getElementById('iss-location-input');
  const copyBtn = document.getElementById('iss-copy-coords-btn');
  const liveCard = document.getElementById('iss-live-card');
  if (!searchBtn && !liveCard) return;

  initializeLocationInputMemory('iss-location-input', ISS_LOCATION_STORAGE_KEY);

  if (searchBtn) {
    searchBtn.addEventListener('click', handleIssSearch);
  }

  if (locationBtn) {
    locationBtn.addEventListener('click', requestIssLocation);
  }

  if (searchInput) {
    searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        handleIssSearch();
      }
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', copyIssCoordinates);
  }

  startIssLiveUpdates();
}

/**
 * Get all events for a specific month
 */
function getEventsForMonth(year, month) {
  return getVisibleEvents().filter(event => {
    const eventDate = parseYMD(event.date);
    return eventDate.getFullYear() === year && eventDate.getMonth() === month;
  });
}

// Export functions for potential use in other scripts or console
if (typeof window !== 'undefined') {
  window.refreshLaunches = refreshLaunches;
  window.astronomyEvents = astronomyEvents;
  window.setupImageDownloadWatermarks = setupImageDownloadWatermarks;
}
