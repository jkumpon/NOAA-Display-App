(() => {
  'use strict';
  const locations = window.NOAA_LOCATIONS;
  const $ = id => document.getElementById(id);
  const CACHE = 'noaa-display-v1:';
  const state = { location: 0, periods: [], index: 0, menu: false, selection: 0, busy: false, stale: false, fetchedAt: 0, request: 0 };
  const setText = (id, value) => { $(id).textContent = value; };
  const show = (id, yes) => { $(id).hidden = !yes; };
  function getCache(id) { try { return JSON.parse(localStorage.getItem(CACHE + id)); } catch { return null; } }
  function saveCache(id, data) { try { localStorage.setItem(CACHE + id, JSON.stringify(data)); } catch {} }
  function validPeriods(periods) { return Array.isArray(periods) ? periods.filter(p => p && p.name && (p.temperature != null) && Number.isFinite(Date.parse(p.endTime)) && Date.parse(p.endTime) > Date.now()) : []; }
  async function json(url) {
    const response = await fetch(url, { headers: { Accept: 'application/geo+json, application/json' }, cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
  async function fetchForecast(loc) {
    // The local Python server supplies the NWS-requested application User-Agent.
    // Static HTTPS deployments can attempt the browser API path instead.
    if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      try { return await json(`api/forecast?location=${encodeURIComponent(loc.id)}`); }
      catch (error) { console.warn('Local proxy unavailable; trying NOAA directly.', error); }
    }
    const point = await json(`https://api.weather.gov/points/${loc.lat},${loc.lon}`);
    const url = point.properties?.forecast;
    if (!url || !url.startsWith('https://api.weather.gov/')) throw new Error('Forecast endpoint unavailable');
    return json(url);
  }
  async function load({ reset = false } = {}) {
    const loc = locations[state.location];
    const request = ++state.request;
    const priorPeriod = reset ? null : state.periods[state.index]?.startTime;
    if (reset) { state.periods = []; state.index = 0; state.fetchedAt = 0; state.stale = false; }
    const cached = getCache(loc.id);
    const usable = validPeriods(cached?.periods);
    if (usable.length && !state.periods.length) {
      state.periods = usable; state.fetchedAt = cached.fetchedAt || 0;
      state.stale = true;
    }
    state.busy = true; render();
    try {
      const data = await fetchForecast(loc);
      const periods = validPeriods(data.properties?.periods);
      if (!periods.length) throw new Error('NOAA returned no applicable forecast periods');
      if (request !== state.request) return;
      state.periods = periods;
      const match = priorPeriod ? periods.findIndex(p => p.startTime === priorPeriod) : 0;
      state.index = Math.max(0, match);
      state.fetchedAt = Date.now(); state.stale = false;
      saveCache(loc.id, { periods, fetchedAt: state.fetchedAt });
    } catch (error) {
      if (request !== state.request) return;
      console.error('NOAA forecast error:', error);
      state.periods = validPeriods(state.periods);
      state.index = Math.min(state.index, Math.max(0, state.periods.length - 1));
      state.stale = true;
    } finally {
      if (request === state.request) { state.busy = false; render(); }
    }
  }
  // Legacy NOAA website weather icons. API imagery is tried first, preserving dual-condition icons.
  function fallbackIcon(p) {
    const s = (p.shortForecast || '').toLowerCase();
    const night = !p.isDaytime;
    const prefix = night ? 'n' : '';
    let file;
    if (/thunder/.test(s)) file = 'tsra';
    else if (/freezing rain|sleet|ice pellet/.test(s)) file = 'fzra';
    else if (/snow/.test(s) && /rain|shower/.test(s) && /rain/.test(s)) file = 'ra_sn';
    else if (/snow|flurr/.test(s)) file = 'sn';
    else if (/rain|drizzle|shower/.test(s)) file = 'ra';
    else if (/fog/.test(s)) file = 'fg';
    else if (/mostly cloudy|increasing cloud|considerable cloud/.test(s)) file = 'bkn';
    else if (/partly|mostly sunny|mostly clear|decreasing cloud/.test(s)) file = 'sct';
    else if (/cloudy|overcast/.test(s)) file = 'ovc';
    else if (/sunny|clear/.test(s)) file = 'skc';
    else return null;
    return `https://forecast.weather.gov/newimages/medium/${prefix}${file}.png`;
  }
  function setImage(p) {
    const img = $('weather-image');
    const candidates = [];
    if (typeof p.icon === 'string' && /^https:\/\/(api|forecast)\.weather\.gov\//.test(p.icon)) {
      try { const url = new URL(p.icon); if (url.hostname === 'api.weather.gov') url.searchParams.set('size', 'large'); candidates.push(url.href); } catch {}
      if (!candidates.includes(p.icon)) candidates.push(p.icon);
    }
    const fallback = fallbackIcon(p);
    if (fallback && !candidates.includes(fallback)) candidates.push(fallback);
    const key = candidates.join('|');
    if (img.dataset.key === key) return;
    img.dataset.key = key;
    let i = 0;
    show('weather-image', false); show('image-placeholder', true);
    img.onload = () => { if (img.dataset.key === key) { show('weather-image', true); show('image-placeholder', false); } };
    img.onerror = () => { if (img.dataset.key === key) next(); };
    function next() { if (i < candidates.length) img.src = candidates[i++]; else { img.removeAttribute('src'); show('weather-image', false); show('image-placeholder', true); } }
    next();
  }
  function render() {
    setText('location', locations[state.location].name);
    show('favorites', state.menu);
    show('forecast', !state.menu && state.periods.length > 0);
    show('message', !state.menu && !state.periods.length);
    show('footer', !state.menu);
    show('open-favorites', !state.menu);
    if (state.menu) { renderFavorites(); return; }
    const p = state.periods[state.index];
    $('previous').disabled = !p || state.index === 0;
    $('next').disabled = !p || state.index >= state.periods.length - 1;
    if (!p) {
      $('message').querySelector('h1').textContent = state.busy ? 'Loading forecast…' : 'Forecast unavailable';
      $('message').querySelector('p').textContent = state.busy ? 'Connecting to NOAA' : 'Check your connection. Reopen the app to retry, or select a favorite.';
      $('position').replaceChildren(); setText('freshness', ''); return;
    }
    setText('period', p.name);
    const temp = typeof p.temperature === 'object' ? p.temperature.value : p.temperature;
    const unit = p.temperatureUnit || (p.temperature?.unitCode?.endsWith('degC') ? 'C' : 'F');
    setText('temperature', `${p.isDaytime ? 'High' : 'Low'}: ${temp ?? '—'}°${unit}`);
    $('temperature').className = p.isDaytime ? 'high' : 'low';
    setText('condition', p.shortForecast || 'Forecast');
    $('condition').className = (p.shortForecast || '').length > 42 ? 'long' : '';
    setImage(p);
    $('position').replaceChildren(...state.periods.map((_, i) => { const dot = document.createElement('span'); dot.className = 'dot' + (i === state.index ? ' active' : ''); return dot; }));
    $('position').setAttribute('aria-label', `Forecast ${state.index + 1} of ${state.periods.length}`);
    const age = state.fetchedAt ? new Date(state.fetchedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    setText('freshness', state.stale ? `Cached forecast${age ? ' · fetched ' + age : ''}` : '');
    $('freshness').className = state.stale ? 'stale' : '';
  }
  function renderFavorites() {
    $('favorite-list').replaceChildren(...locations.map((loc, i) => {
      const b = document.createElement('button'); b.className = 'favorite' + (i === state.selection ? ' selected' : '');
      b.textContent = loc.name; b.setAttribute('aria-current', i === state.location ? 'true' : 'false');
      if (i === state.location) { const mark = document.createElement('span'); mark.textContent = '✓'; b.append(mark); }
      b.addEventListener('click', () => selectLocation(i)); return b;
    }));
  }
  function openMenu() { state.menu = true; state.selection = state.location; render(); }
  function closeMenu() { state.menu = false; render(); }
  function selectLocation(i) { if (i === state.location) { closeMenu(); return; } state.location = i; state.menu = false; load({ reset: true }); }
  function step(delta) { if (state.menu || !state.periods.length) return; state.index = Math.max(0, Math.min(state.periods.length - 1, state.index + delta)); render(); }
  document.addEventListener('keydown', event => {
    const key = event.key;
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Escape','Backspace'].includes(key)) return;
    // Up and Down are intentionally reserved for future radar and hourly views.
    if (key === 'ArrowUp' || key === 'ArrowDown') { event.preventDefault(); return; }
    // Let the host handle Back when the favorites overlay is already closed.
    if (!state.menu && ['Escape','Backspace'].includes(key)) return;
    event.preventDefault();
    if (state.menu) {
      if (key === 'ArrowLeft') state.selection = Math.max(0, state.selection - 1);
      else if (key === 'ArrowRight') state.selection = Math.min(locations.length - 1, state.selection + 1);
      else if (key === 'Enter' && !event.repeat) return selectLocation(state.selection);
      else if (['Escape','Backspace'].includes(key)) return closeMenu();
      render();
    } else {
      if (key === 'ArrowRight') step(1);
      else if (key === 'ArrowLeft') step(-1);
      else if (key === 'Enter' && !event.repeat) openMenu();
    }
  });
  $('open-favorites').addEventListener('click', openMenu);
  $('previous').addEventListener('click', () => step(-1));
  $('next').addEventListener('click', () => step(1));
  // A resumed webview may not reload its document. Treat a hidden-to-visible
  // transition as reopening; the physical glasses lifecycle needs validation.
  let wasHidden = document.hidden;
  function launch() { state.location = 0; state.menu = false; load({ reset: true }); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { wasHidden = true; return; }
    if (wasHidden) { wasHidden = false; launch(); }
  });
  if (!wasHidden) launch();
})();
