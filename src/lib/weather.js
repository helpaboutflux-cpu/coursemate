// Open-Meteo weekend forecast (free, no key) with Cache API storage.

const WMO = {
  0: ["맑음", "sun"], 1: ["대체로 맑음", "sun"], 2: ["구름 조금", "cloud"], 3: ["흐림", "cloud"],
  45: ["안개", "cloud"], 48: ["안개", "cloud"], 51: ["이슬비", "rain"], 53: ["이슬비", "rain"], 55: ["이슬비", "rain"],
  56: ["어는 이슬비", "rain"], 57: ["어는 이슬비", "rain"], 61: ["비", "rain"], 63: ["비", "rain"], 65: ["강한 비", "rain"],
  66: ["어는 비", "rain"], 67: ["어는 비", "rain"], 71: ["눈", "snow"], 73: ["눈", "snow"], 75: ["강한 눈", "snow"],
  77: ["눈 알갱이", "snow"], 80: ["소나기", "rain"], 81: ["소나기", "rain"], 82: ["강한 소나기", "rain"],
  85: ["눈 소나기", "snow"], 86: ["눈 소나기", "snow"], 95: ["뇌우", "rain"], 96: ["뇌우", "rain"], 99: ["뇌우", "rain"],
};

const DOW = ["일", "월", "화", "수", "목", "금", "토"];

function kstToday() {
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  return kst.toISOString().slice(0, 10);
}

function parseDate(d) {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd));
}

function dateInfo(d) {
  const dt = parseDate(d);
  return { date: d, dow: `(${DOW[dt.getUTCDay()]})`, dateLabel: `${String(dt.getUTCMonth() + 1).padStart(2, "0")}.${String(dt.getUTCDate()).padStart(2, "0")}`, weekday: DOW[dt.getUTCDay()], dayNum: dt.getUTCDay() };
}

export function pickWeekend(dates, todayStr) {
  // upcoming Saturday & Sunday (if today is Sunday, that same Sunday)
  for (const d of dates) {
    const info = dateInfo(d);
    if (d >= todayStr && info.dayNum === 6) {
      const sun = dates.find((x) => x > d && dateInfo(x).dayNum === 0);
      return { sat: d, sun: sun || null, target: d };
    }
    if (d >= todayStr && info.dayNum === 0) {
      const prevSat = dates.find((x) => x < d && dateInfo(x).dayNum === 6);
      return { sat: prevSat || null, sun: d, target: d };
    }
  }
  return { sat: dates[0] || null, sun: dates[1] || null, target: dates[0] || null };
}

export async function getWeather(env, snap, regionSlug) {
  const region = snap.regions[regionSlug];
  if (!region) return null;
  const [lat, lon] = region.center;
  const cache = caches.default;
  const today = kstToday();
  const cacheKey = new Request(`https://cache.coursemate.internal/weather/v2/${regionSlug}/${today}`);
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return await hit.json();
  } catch { /* ignore cache errors */ }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=10`;
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "CourseMate/1.0 (https://coursemate.helpaboutflux.workers.dev)" } });
    if (!res.ok) return null;
    const data = await res.json();
    const daily = data.daily || {};
    const times = daily.time || [];
    if (!times.length) return null;
    const wk = pickWeekend(times, today);
    const days = [];
    for (const d of [wk.sat, wk.sun]) {
      if (!d) continue;
      const i = times.indexOf(d);
      if (i < 0) continue;
      const code = daily.weather_code?.[i] ?? 0;
      const w = WMO[code] || ["흐림", "cloud"];
      const info = dateInfo(d);
      days.push({
        date: d, dow: info.weekday, dateLabel: info.dateLabel, code, label: w[0], icon: w[1],
        tmax: Math.round(daily.temperature_2m_max?.[i] ?? 0), tmin: Math.round(daily.temperature_2m_min?.[i] ?? 0),
        pop: Math.round(daily.precipitation_probability_max?.[i] ?? 0),
      });
    }
    const target = days.find((d) => d.date === wk.target) || days[0] || null;
    const out = { region: regionSlug, regionName: region.name, days, target, fetchedAt: new Date().toISOString(), source: "Open-Meteo" };
    try {
      await cache.put(cacheKey, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=10800" } }));
    } catch { /* ignore */ }
    return out;
  } catch {
    return null;
  }
}
