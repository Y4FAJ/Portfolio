'use strict';

const get = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const hero = get('.hero');
const dots = all('.pagination button');
const layouts = all('.layouts button');

const sound = get('.sound');

// Tiny 8-bit feedback tones, silent unless the visitor enables them.
let audio;
let soundOn = false;
function chirp(frequencies = [523.25, 659.25]) {
  if (!soundOn || !audio) return;
  if (audio.state === 'suspended') audio.resume().catch(() => {});
  frequencies.forEach((frequency, index) => {
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime + index * 0.062;
    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.linearRampToValueAtTime(0.095, start + 0.009);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.15);
  });
}
const AudioEngine = window.AudioContext || window.webkitAudioContext;
if (!AudioEngine) sound.style.display = 'none';
sound.addEventListener('click', () => {
  audio ??= new AudioEngine();
  soundOn = !soundOn;
  sound.setAttribute('aria-pressed', String(soundOn));
  sound.title = 'Turn sound effects ' + (soundOn ? 'off' : 'on');
  chirp([523.25, 659.25, 783.99]);
});
all('a').forEach(link => link.addEventListener('click', () => chirp([587, 880])));

all('[aria-haspopup="dialog"]').forEach(button => {
  button.addEventListener('click', () => {
    const dialog = document.getElementById(button.getAttribute('aria-controls'));
    if (dialog.id === 'image-viewer') {
      const entry = button.closest('[data-label]');
      get('#image-title').textContent = entry.dataset.label;
      const photo = entry.querySelector('img').cloneNode();
      photo.removeAttribute('width');
      photo.removeAttribute('height');
      const viewer = dialog.querySelector('.full-image');
      viewer.classList.remove('zoomed');
      viewer.replaceChildren(photo);
      viewer.scrollTo(0, 0);
      photo.tabIndex = 0;
      photo.setAttribute('role','button');
      photo.setAttribute('aria-label','Zoom ' + entry.dataset.label);
      photo.setAttribute('aria-pressed','false');
      const zoom = () => {
        const zoomed = viewer.classList.toggle('zoomed');
        photo.setAttribute('aria-pressed', String(zoomed));
        viewer.scrollTo(0,0);
      };
      photo.addEventListener('click', zoom);
      photo.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoom(); }
      });
    }
    dialog.showModal();
    chirp([440, 659, 880]);
  });
});
all('dialog').forEach(dialog => {
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => chirp([659, 440]));
});

function updateNavigation() {
  const achievements = location.hash === '#achievements';
  all('nav a[href^="#"]').forEach(link => {
    const active = (link.hash === '#achievements') === achievements;
    link.classList.toggle('current', active);
    if (active) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange', updateNavigation);
updateNavigation();

function switchLayout(mode) {
  get('.cards').dataset.layout = mode;
  layouts.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.layout === mode)));
}
try {
  if (localStorage.getItem('project-layout') === 'list') switchLayout('list');
} catch {}
layouts.forEach(button => button.addEventListener('click', () => {
  const mode = button.dataset.layout;
  if (get('.cards').dataset.layout === mode) return;
  switchLayout(mode);
  try { localStorage.setItem('project-layout', mode); } catch {}
  if (!reduceMotion.matches) {
    all('.card').forEach((card,i) => card.animate(
      [{ opacity:.4, transform:'translateY(7px)' }, { opacity:1, transform:'translateY(0px)' }],
      {duration:270, delay:i*28, easing:'ease-out'}
    ));
  }
  chirp(mode === 'list' ? [660,523] : [523,660]);
}));

const input = get('#city-input');
const form = get('#search-form');
const reading = get('.reading');
const statusMessage = get('.weather-message');
const matches = get('.matches');
const forecast = get('.forecast');
let request;
let current = 0;

function clearPanels() {
  request?.abort();
  reading.inert = false;
  statusMessage.hidden = true;
  matches.hidden = true;
  forecast.removeAttribute('aria-busy');
}
function setTheme(theme) {
  hero.className = 'hero ' + theme;
}
function selectDot(index) {
  dots.forEach((dot, i) => dot.setAttribute('aria-pressed',String(index === i)));
}

// Saved readings use the live result layout so all text scales with the browser.
const examples = [
  {temperature_2m:8.1, relative_humidity_2m:77, wind_speed_10m:3.2, weather_code:2, is_day:0},
  {temperature_2m:8.6, relative_humidity_2m:85, wind_speed_10m:12.2, weather_code:51, is_day:1},
  {temperature_2m:23.4, relative_humidity_2m:45, wind_speed_10m:20.8, weather_code:0, is_day:1}
];
function showCity(index) {
  clearPanels();
  current = (index + examples.length) % examples.length;
  const city = dots[current].getAttribute('aria-label');
  displayWeather({name:city}, {
    current: examples[current],
    current_units: {temperature_2m:'°C', relative_humidity_2m:'%', wind_speed_10m:'km/h'}
  }, true);
  selectDot(current);
  chirp([[523,784],[494,587],[659,988]][current]);
}
dots.forEach((dot,i) => dot.addEventListener('click', () => showCity(i)));
get('.preview').addEventListener('keydown', e => {
  if (e.target === reading && reading.hasAttribute('role')) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      showCity(current + 1);
      return;
    }
  } else if (!dots.includes(e.target)) return;
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  e.preventDefault();
  showCity(current + (e.key === 'ArrowRight' ? 1 : -1));
  if (dots.includes(e.target)) dots[current].focus({preventScroll:true});
});

let dragStart;
let dragged = false;
reading.addEventListener('pointerdown', e => {
  if (!reading.hasAttribute('role') || !e.isPrimary || e.button !== 0) return;
  dragStart = e.clientX;
  dragged = false;
  if (e.pointerType !== 'mouse') reading.setPointerCapture(e.pointerId);
});
reading.addEventListener('pointercancel', () => {dragStart = undefined;});
reading.addEventListener('pointerup', e => {
  if (dragStart === undefined) return;
  const distance = dragStart - e.clientX;
  dragStart = undefined;
  dragged = Math.abs(distance) > 32 && e.pointerType !== "mouse";
  if (dragged) showCity(current + Math.sign(distance));
});
reading.addEventListener('click', e => {
  if (!reading.hasAttribute('role') || !window.getSelection().isCollapsed) return;
  if (!dragged || e.detail === 0) showCity(current + 1);
  dragged = false;
});

// The same weather codes, themes and current conditions as Weather-Program.
const WEATHER_CODES = {
  0: { description: "Clear skies", emoji: "☀️", theme: "clear" },
  1: { description: "Mainly clear", emoji: "🌤️", theme: "clear" },
  2: { description: "Partly cloudy", emoji: "⛅", theme: "partly-cloudy" },
  3: { description: "Overcast", emoji: "☁️", theme: "overcast" },
  45: { description: "Fog", emoji: "🌫️", theme: "fog" },
  48: { description: "Depositing rime fog", emoji: "🌫️", theme: "fog" },
  51: { description: "Light drizzle", emoji: "🌦️", theme: "rain" },
  53: { description: "Moderate drizzle", emoji: "🌦️", theme: "rain" },
  55: { description: "Dense drizzle", emoji: "🌧️", theme: "rain" },
  56: { description: "Light freezing drizzle", emoji: "🌧️", theme: "rain" },
  57: { description: "Dense freezing drizzle", emoji: "🌧️", theme: "rain" },
  61: { description: "Slight rain", emoji: "🌧️", theme: "rain" },
  63: { description: "Moderate rain", emoji: "🌧️", theme: "rain" },
  65: { description: "Heavy rain", emoji: "🌧️", theme: "rain" },
  66: { description: "Light freezing rain", emoji: "🌧️", theme: "rain" },
  67: { description: "Heavy freezing rain", emoji: "🌧️", theme: "rain" },
  71: { description: "Slight snowfall", emoji: "🌨️", theme: "snow" },
  73: { description: "Moderate snowfall", emoji: "🌨️", theme: "snow" },
  75: { description: "Heavy snowfall", emoji: "❄️", theme: "snow" },
  77: { description: "Snow grains", emoji: "❄️", theme: "snow" },
  80: { description: "Slight rain showers", emoji: "🌦️", theme: "rain" },
  81: { description: "Moderate rain showers", emoji: "🌧️", theme: "rain" },
  82: { description: "Violent rain showers", emoji: "🌧️", theme: "rain" },
  85: { description: "Slight snow showers", emoji: "🌨️", theme: "snow" },
  86: { description: "Heavy snow showers", emoji: "❄️", theme: "snow" },
  95: { description: "Thunderstorm", emoji: "⛈️", theme: "thunder" },
  96: { description: "Thunderstorm with slight hail", emoji: "⛈️", theme: "thunder" },
  99: { description: "Thunderstorm with heavy hail", emoji: "⛈️", theme: "thunder" },
};


// Resolves the final theme, swapping day skies for night ones after dark
function themeFor(current) {
  const codeInfo = WEATHER_CODES[current.weather_code] || {
    description: "Unknown conditions",
    emoji: "🌡️",
    theme: "default",
  };
  let theme = codeInfo.theme;
  if (current.is_day === 0) {
    if (theme === "clear") theme = "night";
    else if (theme === "partly-cloudy" || theme === "overcast") theme = "night-cloudy";
  }
  return { codeInfo, theme };
}


function message(text, dismissible = false) {
  reading.inert = true;
  statusMessage.textContent = text;
  if (dismissible) {
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = 'Back to weather';
    back.addEventListener('click', () => { clearPanels(); input.focus(); });
    statusMessage.append(back);
  }
  statusMessage.hidden = false;
}

async function readJSON(url, signal) {
  const response = await fetch(url, {signal, referrerPolicy:'no-referrer',credentials:'omit'});
  if (!response.ok) throw new Error('Weather service unavailable');
  return response.json();
}

function displayWeather(place, data, example = false) {
  const currentData = data.current;
  const units = data.current_units;
  const {codeInfo, theme} = themeFor(currentData);
  get('#city-name').textContent = place.name;
  get('#weather-emoji').textContent = theme === 'night' ? '🌙' : codeInfo.emoji;
  get('#temperature').textContent = currentData.temperature_2m + units.temperature_2m;
  get('#description').textContent = codeInfo.description;
  get('#humidity').textContent = currentData.relative_humidity_2m + units.relative_humidity_2m;
  get('#wind').textContent = currentData.wind_speed_10m + ' ' + units.wind_speed_10m;
  get('#updated').textContent = example ? 'Example weather · 12:00 UTC' : 'Data last updated at ' + currentData.time.slice(11,16) + ' UTC';
  setTheme(theme);
  selectDot(-1);
  input.value = place.name;
  statusMessage.hidden = true;
  reading.inert = false;
  reading.hidden = false;
  if (example) {
    reading.tabIndex = 0;
    reading.setAttribute('role','button');
    reading.setAttribute('aria-description','Show next example city');
    return;
  }
  reading.tabIndex = -1;
  reading.removeAttribute('role');
  reading.removeAttribute('aria-description');
  if (form.contains(document.activeElement) || document.activeElement === document.body) {
    reading.focus({preventScroll:true});
  }
  chirp([523, 659, 784]);
}

function placeOptions(places) {
  const results = get('.results');
  results.replaceChildren();
  for (const place of places) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = place.name;
    const region = document.createElement('span');
    region.textContent = [place.admin1,place.country].filter(Boolean).join(', ');
    button.append(region);
    button.addEventListener('click', () => {
      runSearch(input.value, place);
    });
    results.append(button);
  }
  statusMessage.hidden = true;
  matches.hidden = false;
  results.scrollTop = 0;
  results.firstElementChild?.focus({preventScroll:true});
}

async function runSearch(city, selected) {
  clearPanels();
  request = new AbortController();
  const controller = request;
  const signal = controller.signal;
  const timer = setTimeout(() => controller.abort('timeout'), 12000);
  forecast.setAttribute('aria-busy','true');
  message('Fetching weather…');
  try {
    if (!selected) {
      const geo = await readJSON('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city), signal);
      if (signal.aborted) return;
      if (!geo.results?.length) {
        message('City not found. Try a different spelling.', true);
        return;
      }
      const exact = new Map();
      for (const place of geo.results) {
        if (place.name.toLowerCase() === city.toLowerCase()) {
          const id = [place.name,place.admin1,place.country].join('|');
          if (!exact.has(id)) exact.set(id, place);
        }
      }
      if (exact.size > 1) {
        placeOptions(exact.values());
        return;
      }
      selected = exact.values().next().value || geo.results[0];
    }
    const params = new URLSearchParams({
      latitude: selected.latitude,
      longitude: selected.longitude,
      current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day'
    });
    const data = await readJSON('https://api.open-meteo.com/v1/forecast?' + params, signal);
    if (!signal.aborted) displayWeather(selected,data);
  } catch (error) {
    if (!signal.aborted || signal.reason === 'timeout') {
      message('Live weather is unavailable. Try again or choose an example below.', true);
    }
  } finally {
    clearTimeout(timer);
    if (controller === request) forecast.removeAttribute('aria-busy');
  }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  const city = input.value.trim();
  if (city) runSearch(city);
  else input.focus();
});
input.addEventListener('focus', () => input.select());
input.addEventListener('input', clearPanels);
get('.preview').addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    clearPanels();
    input.focus();
  }
});

showCity(0);
