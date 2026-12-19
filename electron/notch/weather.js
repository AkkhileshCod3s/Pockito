// Weather via Open-Meteo (free, keyless). Location is approximated from the
// public IP via ip-api.com; cached for 30 minutes.
let cache = null;
let cacheAt = 0;
let pending = null;

const WMO = {
  0: ['Clear sky', 'sun'], 1: ['Mostly clear', 'sun'], 2: ['Partly cloudy', 'cloud-sun'], 3: ['Overcast', 'cloud'],
  45: ['Fog', 'fog'], 48: ['Rime fog', 'fog'],
  51: ['Light drizzle', 'drizzle'], 53: ['Drizzle', 'drizzle'], 55: ['Heavy drizzle', 'drizzle'],
  61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
  71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
  80: ['Rain showers', 'rain'], 81: ['Rain showers', 'rain'], 82: ['Violent showers', 'rain'],
  85: ['Snow showers', 'snow'], 86: ['Snow showers', 'snow'],
  95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm + hail', 'storm'], 99: ['Thunderstorm + hail', 'storm'],
};

async function fetchJson(url, timeoutMs = 9000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export function createWeather() {
  return {
    async get(force = false) {
      if (!force && cache && Date.now() - cacheAt < 30 * 60000) return { ok: true, data: cache };
      if (pending) return pending;
      pending = (async () => {
        try {
          const loc = await fetchJson('http://ip-api.com/json/?fields=status,city,country,lat,lon');
          if (loc.status !== 'success') throw new Error('Could not locate this device');
          const w = await fetchJson(
            `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
            '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m' +
            '&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=4&timezone=auto'
          );
          const cur = w.current || {};
          const [label, icon] = WMO[cur.weather_code] || ['Unknown', 'cloud'];
          const days = (w.daily?.time || []).map((d, i) => ({
            date: d,
            max: Math.round(w.daily.temperature_2m_max[i]),
            min: Math.round(w.daily.temperature_2m_min[i]),
            icon: (WMO[w.daily.weather_code[i]] || ['', 'cloud'])[1],
          }));
          cache = {
            city: loc.city, country: loc.country,
            temp: Math.round(cur.temperature_2m), feels: Math.round(cur.apparent_temperature),
            humidity: cur.relative_humidity_2m, wind: Math.round(cur.wind_speed_10m),
            label, icon, days,
          };
          cacheAt = Date.now();
          return { ok: true, data: cache };
        } catch (err) {
          return { ok: false, error: err.name === 'AbortError' ? 'Weather request timed out' : (err.message || 'Weather unavailable') };
        } finally {
          pending = null;
        }
      })();
      return pending;
    },
  };
}