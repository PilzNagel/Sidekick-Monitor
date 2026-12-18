const https = require("https");

const weatherCache = new Map();
const CACHE_DURATION = 15 * 60 * 1000;

function getJson(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { "User-Agent": "Sidekick-Monitor/1.0.4" } }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        body += chunk;
        if (body.length > 1024 * 1024) {
          request.destroy(new Error("Weather API response exceeded the size limit."));
        }
      });
      response.on("end", () => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new Error(`Weather API returned HTTP ${response.statusCode}.`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(new Error(`Weather API returned invalid JSON: ${error.message}`));
        }
      });
    });
    request.setTimeout(10000, () => request.destroy(new Error("Weather request timed out.")));
    request.on("error", reject);
  });
}

async function getWeatherData(city) {
  if (typeof city !== "string" || city.trim().length < 2 || city.trim().length > 80) {
    throw new TypeError("Bitte einen Ort mit 2 bis 80 Zeichen angeben.");
  }
  const normalizedCity = city.trim();
  const cacheKey = normalizedCity.toLocaleLowerCase();
  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.updatedAt < CACHE_DURATION) return cached.data;

  const geocodingUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geocodingUrl.search = new URLSearchParams({
    name: normalizedCity,
    count: "1",
    language: "de",
    format: "json",
  }).toString();
  const geocoding = await getJson(geocodingUrl);
  const place = geocoding.results?.[0];
  if (!place) throw new Error(`Für "${normalizedCity}" wurde kein Ort gefunden.`);

  const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
  forecastUrl.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m",
    hourly: "temperature_2m,weather_code,precipitation_probability",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "4",
  }).toString();
  const forecast = await getJson(forecastUrl);
  const data = {
    city: [place.name, place.admin1, place.country].filter(Boolean).join(", "),
    temperature: forecast.current?.temperature_2m,
    feelsLike: forecast.current?.apparent_temperature,
    weatherCode: forecast.current?.weather_code,
    windSpeed: forecast.current?.wind_speed_10m,
    currentTime: forecast.current?.time,
    high: forecast.daily?.temperature_2m_max?.[0],
    low: forecast.daily?.temperature_2m_min?.[0],
    precipitationProbability: forecast.daily?.precipitation_probability_max?.[0],
    hourly: (forecast.hourly?.time || []).map((time, index) => ({
      time,
      temperature: forecast.hourly?.temperature_2m?.[index],
      weatherCode: forecast.hourly?.weather_code?.[index],
      precipitationProbability: forecast.hourly?.precipitation_probability?.[index],
    })),
    forecast: (forecast.daily?.time || []).map((date, index) => ({
      date,
      weatherCode: forecast.daily?.weather_code?.[index],
      high: forecast.daily?.temperature_2m_max?.[index],
      low: forecast.daily?.temperature_2m_min?.[index],
      precipitationProbability: forecast.daily?.precipitation_probability_max?.[index],
    })),
    updatedAt: Date.now(),
  };
  weatherCache.set(cacheKey, { data, updatedAt: Date.now() });
  return data;
}

module.exports = { getWeatherData };
