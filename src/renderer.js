const $ = (id) => document.getElementById(id);
// Start the fail-safe before any dashboard initialization can throw or stall.
const startupFailsafe = setTimeout(() => $("startup-splash")?.classList.add("finished"), 12000);
let systemRefreshTimer = null;
let configuredSystemRefreshSeconds = null;
let weatherRefreshTimer = null;
let audioRefreshTimer = null;
let audioSnapshot = null;
let gameVolumeProcess = null;
let latestSystemData = null;
let quickLaunchItems = [];
let sidebrowsInitialized = false;
let sidebrowsTabs = [];
let activeSidebrowsTabId = null;
let appliedSpotifyArtworkLookup = null;
let spotifyConnected = false;
let spotifyPlaylists = [];
let spotifyUiPlaying = false;
let gameLayoutSnapshot = null;
let gameLayoutActiveId = null;
let appliedGameModePerformance = null;
let appliedGameModeProcessId = null;
let tutorialTargetElement = null;
const DEFAULT_SYSTEM_REFRESH_SECONDS = 15;
const MIN_SYSTEM_REFRESH_SECONDS = 5;
const MAX_SYSTEM_REFRESH_SECONDS = 30;
const systemHistory = { cpu: [], memory: [], gpu: [] };
let latestWeatherForecast = [];
let latestWeatherHourly = [];
let latestWeatherCurrentTime = "";
const HISTORY_LIMIT = 90;
const tutorialPages = [
  { title: "Systemwerte auf einen Blick", copy: "CPU, Arbeitsspeicher, Grafik und Netzwerk werden hier laufend angezeigt. Tippe auf „Verlauf“, um Messwerte zu vergleichen.", target: ".cpu-card" },
  { title: "SideBot und SideBrows", copy: "Über das Menü links wechselst du zwischen Dashboard, SideBrows und SideBot.", target: "#section-nav-toggle" },
  { title: "Spiele und Launcher", copy: "Sidekick erkennt viele Spiele automatisch. Hier findest du außerdem deine erkannten Launcher und die Spielebibliothek.", target: ".game-card" },
  { title: "Menü & Layout", copy: "Im Menü findest du Einstellungen, Taskmanager, Stilprofile und Schnellstarter.", target: "#header-menu-toggle" },
  { title: "Deine Apps", copy: "Lege bis zu sechs App-Favoriten an und starte sie direkt von dieser Karte.", target: ".quick-apps-card" },
];
let tutorialPage = 0;
const WEATHER_REFRESH_MILLISECONDS = 15 * 60 * 1000;
const AUDIO_REFRESH_MILLISECONDS = 30 * 1000;
const COLOR_PROFILES = [
  { id: "glacier-blue", name: "Glacier Blue", colors: ["#0A1F44", "#0D3E7C", "#1579E6", "#5BAFF9", "#B9DEFF", "#EAF6FF"] },
  { id: "cherry-cola", name: "Cherry Cola", colors: ["#2B010B", "#540012", "#8F001A", "#D4193C", "#FF6B7A", "#FFE7EA"] },
  { id: "pistachio", name: "Pistachio", colors: ["#1B3B1A", "#2E5D2C", "#5B8F43", "#8FCF6A", "#C7E9A5", "#F3FBE6"] },
  { id: "lavender", name: "Lavender", colors: ["#4B2E83", "#6C44D9", "#9671F6", "#BCA6FF", "#DDD0FF", "#F5F2FF"] },
  { id: "tropical-aqua", name: "Tropical Aqua", colors: ["#004D4D", "#007E7A", "#00B3A6", "#34DCC7", "#A6F4EA", "#E8FFFB"] },
  { id: "ruby-red", name: "Ruby Red", colors: ["#5B0A14", "#8F0417", "#E11D3A", "#FF4757", "#FFA3AE", "#FFE8EB"] },
  { id: "desert-sand", name: "Desert Sand", colors: ["#3E2A1F", "#6B4426", "#A0673A", "#D9A870", "#F4D9B6", "#FFF6E8"] },
  { id: "electric-cyan", name: "Electric Cyan", colors: ["#001F2E", "#003E5C", "#007EA7", "#00C2FF", "#7BEFFF", "#E6FCFF"] },
  { id: "olive-luxe", name: "Olive Luxe", colors: ["#2B3A0A", "#4D6B17", "#7A9F2A", "#B4D658", "#D9EC9A", "#F5FAE6"] },
  { id: "peach-sorbet", name: "Peach Sorbet", colors: ["#7A2E1E", "#C24D33", "#FF7A59", "#FFA98A", "#FFD6C2", "#FFF4EF"] },
  { id: "graphite", name: "Graphit", colors: ["#0D0E10", "#17191C", "#00E676", "#5C7466", "#96999F", "#F2F2F0"] },
];

const byteUnits = ["B", "KB", "MB", "GB", "TB"];
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), byteUnits.length - 1);
  const value = bytes / 1024 ** unit;
  return `${value.toFixed(unit >= 3 ? 1 : 0)} ${byteUnits[unit]}`;
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days} T ${hours} Std`;
  return `${hours} Std ${minutes} Min`;
}

function renderSpotifyStatus(title, coverUrl, running = false, artist = "") {
  const isRunning = running === true;
  if (!isRunning) setSpotifyUiPlaying(false);
  const rawTitle = isRunning ? (title || "Spotify geöffnet") : "Spotify geschlossen";
  const cleanTitle = rawTitle.replace(/\s*[-–—]\s*Spotify(?:\s+(?:Premium|Free))?\s*$/i, "").trim();
  const parts = cleanTitle.split(/\s+[–—]\s+|\s+-\s+/).map((part) => part.trim()).filter(Boolean);
  const currentTitle = isRunning && parts.length > 1 ? parts.slice(1).join(" – ") : cleanTitle;
  $("spotify-state").textContent = isRunning ? "Läuft" : "Geschlossen";
  $("spotify-title").textContent = currentTitle;
  $("spotify-artist").textContent = isRunning ? (artist || (parts.length > 1 ? parts[0] : "")) : "Öffne Spotify für die Mediensteuerung";
  const cover = $("spotify-cover");
  if (coverUrl) {
    cover.innerHTML = `<img src="${escapeHtml(coverUrl)}" alt="Cover">`;
    cover.classList.add("has-cover");
  } else {
    cover.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#1ed760"/><path d="M6.4 9.2c3.7-1.1 8.1-.8 11.2.9M7.2 12.1c3-.9 6.7-.7 9.3.8M8 15c2.2-.6 4.9-.4 6.9.7" fill="none" stroke="#102116" stroke-linecap="round" stroke-width="1.4"/></svg>';
    cover.classList.remove("has-cover");
  }
  updateSpotifyAddTrackState();
  if (isRunning) void updateSpotifyAppVolume();
}

function setSpotifyUiPlaying(playing) {
  spotifyUiPlaying = playing === true;
  const button = $("spotify-play");
  if (!button) return;
  button.dataset.playing = String(spotifyUiPlaying);
  button.setAttribute("aria-pressed", String(spotifyUiPlaying));
  button.innerHTML = spotifyUiPlaying
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM15 5h4v14h-4z"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7L8 5Z"/></svg>';
}

async function updateSpotifyAppVolume() {
  try {
    const value = await window.hilfsanwendung.getSpotifyVolume();
    const slider = $("spotify-volume");
    if (value === null || !Number.isInteger(value) || value < 0 || value > 100) {
      slider.disabled = true;
      $("spotify-volume-value").textContent = "--%";
      return;
    }
    slider.disabled = false;
    slider.value = String(value);
    $("spotify-volume-value").textContent = `${value}%`;
  } catch (error) {
    $("spotify-volume").disabled = true;
    $("spotify-volume-value").textContent = "--%";
    console.debug("Spotify-App-Lautstärke ist noch nicht verfügbar.", error);
  }
}

function setClock() {
  const now = new Date();
  $("clock-hours").textContent = String(now.getHours()).padStart(2, "0");
  $("clock-minutes").textContent = String(now.getMinutes()).padStart(2, "0");
  $("clock-seconds").textContent = String(now.getSeconds()).padStart(2, "0");
  const dateLocale = loadPreferences().language === "en" ? "en-US" : "de-DE";
  $("weekday").textContent = now.toLocaleDateString(dateLocale, { weekday: "long" }).toUpperCase();
  $("date").textContent = now.toLocaleDateString(dateLocale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function applyDatePlacement(underClock) {
  const dateBlock = $("date-block");
  document.querySelector(".window-controls").prepend(dateBlock);
  document.documentElement.dataset.dateUnderClock = "false";
}

async function loadGameVolume(processName) {
  try {
    const volume = await window.hilfsanwendung.getGameAudioVolume(processName);
    if (gameVolumeProcess !== processName) return;
    const slider = $("game-volume");
    if (volume === null) {
      slider.disabled = true;
      $("game-volume-status").textContent = "Noch kein Spielton erkannt";
      return;
    }
    slider.disabled = false;
    slider.value = String(volume);
    $("game-volume-value").textContent = `${volume}%`;
    $("game-volume-status").textContent = "Lautstärke des Spiels";
  } catch (error) {
    if (gameVolumeProcess !== processName) return;
    $("game-volume").disabled = true;
    $("game-volume-status").textContent = "Spiellautstärke nicht verfügbar";
    console.error("Spiellautstärke konnte nicht gelesen werden.", error);
  }
}

async function updateSystem() {
  if (updateSystem.inProgress) return;
  updateSystem.inProgress = true;
  try {
    if (!window.hilfsanwendung || typeof window.hilfsanwendung.getSystemData !== "function") {
      updatePreviewFallback();
      return;
    }
    const data = await window.hilfsanwendung.getSystemData();

    const cpuLoad = data.cpu.load || 0;
    $("cpu-load").textContent = `${cpuLoad.toFixed(0)}%`;
    $("cpu-meter").style.width = `${cpuLoad}%`;
    $("cpu-name").textContent = `${data.cpu.brand || data.cpu.manufacturer} · ${data.cpu.cores} Kerne`;
    const cpuTemperature = data.cpu.temperature;
    const cpuTemperatureElement = $("cpu-temperature");
    if (Number.isFinite(cpuTemperature) && cpuTemperature > 0 && cpuTemperature <= 125) {
      cpuTemperatureElement.textContent = `${Math.round(cpuTemperature)} °C`;
      cpuTemperatureElement.hidden = false;
    } else {
      cpuTemperatureElement.textContent = "";
      cpuTemperatureElement.hidden = true;
    }

    const cores = data.cpu.perCore || [];
    $("core-grid").innerHTML = cores.slice(0, 16).map((load) =>
      `<div class="core" title="${load.toFixed(0)}%" style="--load:${load}%"></div>`
    ).join("");

    const memoryLoad = data.memory.usedPercent || 0;
    $("memory-load").textContent = `${memoryLoad.toFixed(0)}%`;
    $("memory-meter").style.width = `${memoryLoad}%`;
    $("memory-detail").textContent = `${formatBytes(data.memory.used)} von ${formatBytes(data.memory.total)}`;
    $("memory-free").textContent = formatBytes(data.memory.available);

    const networkInterfaces = Array.isArray(data.network) ? data.network : [];
    const networkStats = Array.isArray(data.networkStats) ? data.networkStats : [];
    const physicalNetworkInterfaces = networkInterfaces.filter((item) => item.operstate === "up" && !/virtual|loopback|bridge|vEthernet|hyper.?v|virtualbox|vmware|\bVPN\b|wireguard|\btap\b|\btun\b/i.test(`${item.type} ${item.interface}`));
    const connectedNetworkInterfaces = physicalNetworkInterfaces.length
      ? physicalNetworkInterfaces
      : networkInterfaces.filter((item) => item.operstate === "up");
    const normalizedInterfaceName = (value) => String(value || "").toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
    const statsForInterface = (iface) => networkStats.find((item) => item.interface === iface)
      || networkStats.find((item) => normalizedInterfaceName(item.interface) === normalizedInterfaceName(iface));
    const activeNetwork = connectedNetworkInterfaces.find((item) => {
      const stats = statsForInterface(item.interface);
      return (Number(stats?.rxSec) > 0) || (Number(stats?.txSec) > 0);
    }) || connectedNetworkInterfaces[0];
    const networkKind = activeNetwork
      ? (/wireless|wi-?fi|wlan/i.test(`${activeNetwork.type} ${activeNetwork.interface}`)
        ? "WLAN"
        : (/wired|ethernet|lan/i.test(`${activeNetwork.type} ${activeNetwork.interface}`) ? "LAN" : ""))
      : "";
    $("network-state").textContent = activeNetwork
      ? (networkKind ? `Verbunden über ${networkKind}` : "Verbunden")
      : "Getrennt";
    $("network-address").textContent = activeNetwork
      ? (activeNetwork.interface ? `Schnittstelle: ${activeNetwork.interface}` : "Netzwerk aktiv")
      : "Keine Verbindung";
    $("network-ping").textContent = data.networkPing !== null && data.networkPing !== undefined && Number.isFinite(Number(data.networkPing))
      ? `Ping: ${Math.round(Number(data.networkPing))} ms`
      : "Ping: nicht verfügbar";
    const stats = statsForInterface(activeNetwork?.interface) || networkStats[0];
    const formatNetworkRate = (rate) => rate === null || rate === undefined || !Number.isFinite(Number(rate))
      ? (activeNetwork ? "0.00 MB/s" : "-- MB/s")
      : `${(Math.max(0, Number(rate)) / 1024 / 1024).toFixed(2)} MB/s`;
    $("rx-rate").textContent = formatNetworkRate(stats?.rxSec);
    $("tx-rate").textContent = formatNetworkRate(stats?.txSec);

    const selectedGpus = renderSelectedGpuStats(data.graphics || []);
    const gpu = selectedGpus[0] || null;

    if (data.activeGame) {
      $("game-name").textContent = data.activeGame.name;
      $("game-process").textContent = data.activeGame.process;
      $("game-state").textContent = "Aktiv";
      $("game-icon").innerHTML = data.activeGame.iconDataUrl
        ? `<img src="${escapeHtml(data.activeGame.iconDataUrl)}" alt="">`
        : escapeHtml(data.activeGame.name.charAt(0).toUpperCase() || "G");
    } else {
      $("game-name").textContent = "Kein Spiel aktiv";
      $("game-process").textContent = "Spielerkennung bereit";
      $("game-state").textContent = "Wartet";
      $("game-icon").textContent = "G";
    }
    const activeGameProcess = data.activeGame?.process?.toLowerCase().endsWith(".exe")
      ? data.activeGame.process
      : null;
    $("game-volume-control").hidden = !activeGameProcess;
    if (activeGameProcess && activeGameProcess !== gameVolumeProcess) {
      gameVolumeProcess = activeGameProcess;
      $("game-volume").disabled = true;
      $("game-volume-status").textContent = "Spielton wird erkannt...";
      void loadGameVolume(activeGameProcess);
    } else if (!activeGameProcess) {
      gameVolumeProcess = null;
    }

    renderSpotifyStatus(data.spotifyTitle, data.spotifyCoverUrl, data.spotifyRunning, data.spotifyArtist);
    renderBatteryDevices(data.deviceBatteries || []);
    if (data.discordProfile) {
      $("discord-name").textContent = data.discordProfile.name || "Discord";
      const avatar = $("discord-avatar");
      if (data.discordProfile.avatarUrl) {
        avatar.innerHTML = `<img src="${escapeHtml(data.discordProfile.avatarUrl)}" alt="Discord-Avatar">`;
      } else {
        avatar.innerHTML = '<svg viewBox="0 0 24 24" aria-label="Discord"><path d="M19.2 5.1A18 18 0 0 0 14.8 4l-.5 1a16 16 0 0 0-4.6 0l-.5-1a18 18 0 0 0-4.4 1.1C2 9 1.3 12.8 1.6 16.6A17.8 17.8 0 0 0 7 19l1.1-1.5a11 11 0 0 1-1.7-.8l.4-.3a12.6 12.6 0 0 0 10.4 0l.4.3c-.5.3-1.1.6-1.7.8L17 19a17.8 17.8 0 0 0 5.4-2.4c.4-4.4-.7-8.1-3.2-11.5ZM8.7 14.2c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>';
      }
      $("discord-status").textContent = data.discordProfile.running === true ? "Läuft" : "Geschlossen";
    }
    $("disk-list").innerHTML = (Array.isArray(data.disk) ? data.disk : []).slice(0, 4).map((disk) => `
      <div class="disk-row">
        <span class="disk-name">${disk.mount || disk.fs}</span>
        <div class="meter"><div class="meter-fill" style="width:${disk.use || 0}%"></div></div>
        <strong>${disk.use?.toFixed(0) || 0}% · ${formatBytes(disk.available)} frei</strong>
      </div>
    `).join("");

    $("hostname").textContent = data.system.hostname;
    $("os-version").textContent = `${data.system.distro} ${data.system.release}`;
    $("architecture").textContent = data.system.arch;
    $("platform").textContent = `${data.system.platform} · ${data.system.distro}`;
    $("uptime").textContent = formatUptime(data.system.uptime);
    latestSystemData = data;
    const preferences = loadPreferences();
    const telemetryWarnings = window.SidekickSystemWarnings.getSystemWarnings(data, preferences.systemWarnings || {});
    window.SideBot?.updatePcStatus?.({
      cpu: { load: Math.round(Number(data.cpu?.load) || 0), temperatureC: Number.isFinite(Number(data.cpu?.temperature)) ? Math.round(Number(data.cpu.temperature)) : null },
      memory: { usedPercent: Math.round(Number(data.memory?.usedPercent) || 0), usedGB: Number(data.memory?.used) / 1024 ** 3, totalGB: Number(data.memory?.total) / 1024 ** 3 },
      gpu: selectedGpus.slice(0, 2).map((item) => ({ name: item.model || item.vendor || "GPU", utilizationPercent: Number.isFinite(Number(item.utilizationGpu)) ? Math.round(Number(item.utilizationGpu)) : null, temperatureC: Number.isFinite(Number(item.temperatureGpu)) ? Math.round(Number(item.temperatureGpu)) : null, vramUsedMB: Number(item.memoryUsed) / 1024 ** 2, vramTotalMB: Number(item.memoryTotal || item.vram) / 1024 ** 2 })),
      alerts: telemetryWarnings.map((warning) => ({ metric: warning.label, value: Math.round(warning.value), unit: warning.unit, threshold: warning.threshold })),
    });
    syncGameLayoutProfile(Boolean(data.activeGame));
    updateGameModeControls();
    const preferredRefresh = getSystemRefreshSeconds(preferences.sensorRefreshSeconds);
    configureSystemRefreshRate(isGameModeActive(preferences) ? Math.max(30, preferredRefresh) : preferredRefresh);
    const now = Date.now();
    for (const [key, value] of [["cpu", cpuLoad], ["memory", memoryLoad], ["gpu", gpu?.utilizationGpu]]) {
      if (Number.isFinite(Number(value))) {
        systemHistory[key].push({ time: now, value: Number(value) });
        if (systemHistory[key].length > HISTORY_LIMIT) systemHistory[key].shift();
      }
    }
    renderSystemWarningBanner(data);
  } catch (error) {
    console.error(error);
  } finally {
    updateSystem.inProgress = false;
  }
}

function getWeatherDescription(code) {
  if ([0].includes(code)) return "Klar";
  if ([1, 2].includes(code)) return "Überwiegend klar";
  if ([3].includes(code)) return "Bewölkt";
  if ([45, 48].includes(code)) return "Neblig";
  if ([51, 53, 55, 56, 57].includes(code)) return "Nieselregen";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Regen";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Schnee";
  if ([95, 96, 99].includes(code)) return "Gewitter";
  return "Wetter";
}

function getWeatherIcon(code) {
  if ([95, 96, 99].includes(code)) return "⛈";
  if ([0].includes(code)) return "☀";
  if ([1, 2].includes(code)) return "⛅";
  if ([3, 45, 48].includes(code)) return "☁";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "🌧";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "❄";
  return "☁";
}

async function updateWeather() {
  if (updateWeather.inProgress) return;
  const city = String(loadPreferences().weatherLocation || "").trim();
  if (!city) {
    $("weather-temperature").textContent = "--°";
    $("weather-description").textContent = "Ort in den Einstellungen festlegen";
    $("weather-city").textContent = "Wetter wird nicht abgerufen";
    $("weather-range").textContent = "H: --° · T: --°";
    $("weather-wind").textContent = "Wind -- km/h";
    $("weather-updated").textContent = "Ort fehlt";
    return;
  }
  updateWeather.inProgress = true;
  $("weather-updated").textContent = "Lädt...";
  try {
    const data = await window.hilfsanwendung.getWeatherData(city);
    latestWeatherForecast = Array.isArray(data.forecast) ? data.forecast : [];
    latestWeatherHourly = Array.isArray(data.hourly) ? data.hourly : [];
    latestWeatherCurrentTime = String(data.currentTime || "");
    $("weather-icon").textContent = getWeatherIcon(data.weatherCode);
    $("weather-temperature").textContent = `${Math.round(data.temperature)}°`;
    $("weather-description").textContent = getWeatherDescription(data.weatherCode);
    $("weather-city").textContent = data.city;
    $("weather-range").textContent = `H: ${Math.round(data.high)}° · T: ${Math.round(data.low)}°`;
    $("weather-wind").textContent = `Wind ${Math.round(data.windSpeed)} km/h`;
    $("weather-updated").textContent = city.split(",")[0];
    renderWeatherForecast();
  } catch (error) {
    $("weather-updated").textContent = "Fehler";
    $("weather-description").textContent = error.message;
    console.error("Wetterdaten konnten nicht geladen werden.", error);
  } finally {
    updateWeather.inProgress = false;
  }
}

function renderWeatherForecast() {
  const list = $("weather-forecast-list");
  list.replaceChildren();
  const city = String(loadPreferences().weatherLocation || "").trim();
  $("weather-forecast-city").textContent = city || "ORT FEHLT";
  $("weather-com-link").href = `https://www.wetter.com/suche/?search=${encodeURIComponent(city || "")}`;
  latestWeatherForecast.slice(0, 4).forEach((day, index) => {
    const row = document.createElement("article");
    row.className = index === 0 ? "weather-forecast-day weather-forecast-today" : "weather-forecast-day";
    const date = document.createElement("strong");
    const dateLocale = activeUiLanguage === "en" ? "en-US" : "de-DE";
    date.textContent = index === 0 ? "Heute" : new Date(`${day.date}T12:00:00`).toLocaleDateString(dateLocale, { weekday: "long", day: "numeric", month: "short" });
    const icon = document.createElement("span");
    icon.className = "weather-forecast-icon";
    icon.textContent = getWeatherIcon(day.weatherCode);
    const description = document.createElement("small");
    description.textContent = getWeatherDescription(day.weatherCode);
    const temperatures = document.createElement("span");
    temperatures.className = "weather-forecast-temperatures";
    temperatures.textContent = `${Math.round(day.high)}° / ${Math.round(day.low)}°`;
    const rain = document.createElement("span");
    rain.className = "weather-forecast-rain";
    rain.textContent = `${Math.round(day.precipitationProbability || 0)}% Regen`;
    row.append(date, icon, description, temperatures, rain);
    if (index === 0) {
      const hourlyTitle = document.createElement("strong");
      hourlyTitle.className = "weather-hourly-title";
      hourlyTitle.textContent = "Stündlich heute";
      const hourlyStrip = document.createElement("div");
      hourlyStrip.className = "weather-hourly-strip";
      const currentDate = String(day.date || "");
      const currentHour = latestWeatherCurrentTime.split("T")[1]?.slice(0, 2) || "00";
      const todaysHours = latestWeatherHourly.filter((hour) => {
        const [datePart, timePart = "00"] = String(hour.time || "").split("T");
        return datePart === currentDate && timePart.slice(0, 2) >= currentHour;
      });
      todaysHours.forEach((hour) => {
        const item = document.createElement("div");
        item.className = "weather-hour";
        const time = document.createElement("strong");
        time.textContent = String(hour.time).split("T")[1]?.slice(0, 5) || "--:--";
        const hourIcon = document.createElement("span");
        hourIcon.textContent = getWeatherIcon(hour.weatherCode);
        const temp = document.createElement("span");
        temp.textContent = Number.isFinite(Number(hour.temperature)) ? `${Math.round(hour.temperature)}°` : "--°";
        const rain = document.createElement("small");
        rain.textContent = `${Math.round(hour.precipitationProbability || 0)}% Regen`;
        item.append(time, hourIcon, temp, rain);
        hourlyStrip.append(item);
      });
      if (!todaysHours.length) hourlyStrip.textContent = "Stündliche Daten derzeit nicht verfügbar.";
      row.append(hourlyTitle, hourlyStrip);
    }
    list.append(row);
  });
  if (!latestWeatherForecast.length) list.textContent = "Lege zuerst in den Einstellungen einen Wetter-Ort fest.";
}

$("weather-forecast-open").addEventListener("click", () => {
  renderWeatherForecast();
  $("weather-forecast-backdrop").classList.add("open");
  $("weather-forecast-backdrop").setAttribute("aria-hidden", "false");
});
$("weather-forecast-close").addEventListener("click", () => {
  $("weather-forecast-backdrop").classList.remove("open");
  $("weather-forecast-backdrop").setAttribute("aria-hidden", "true");
});
$("weather-forecast-backdrop").addEventListener("click", (event) => {
  if (event.target === $("weather-forecast-backdrop")) $("weather-forecast-close").click();
});
function renderAudioSnapshot(data) {
  audioSnapshot = data;
  const output = data.output || {};
  const input = data.input || {};
  $("audio-state").textContent = output.available ? `${output.volume}%` : "Nicht verfügbar";
  $("audio-volume").value = String(output.volume || 0);
  $("audio-volume-value").textContent = output.available ? `${output.volume}%` : "--%";
  $("audio-volume").disabled = !output.available;
  $("audio-input-volume").value = String(input.volume || 0);
  $("audio-input-volume-value").textContent = input.available ? `${input.volume}%` : "--%";
  $("audio-input-volume").disabled = !input.available;
  renderAudioDeviceOptions($("audio-output-device"), data.outputDevices, output.id, "Kein Ausgabegerät gefunden");
  renderAudioDeviceOptions($("audio-input-device"), data.inputDevices, input.id, "Kein Mikrofon gefunden");

  const outputMute = $("audio-output-mute");
  outputMute.disabled = !output.available;
  outputMute.classList.toggle("active", output.muted === true);
  outputMute.textContent = output.muted ? "×" : "♫";
  outputMute.title = output.muted ? "Ausgabe aktivieren" : "Ausgabe stummschalten";
  outputMute.setAttribute("aria-label", outputMute.title);

  const inputMute = $("audio-input-mute");
  inputMute.disabled = !input.available;
  inputMute.classList.toggle("active", input.muted === true);
  inputMute.textContent = input.muted ? "×" : "●";
  inputMute.title = input.muted ? "Mikrofon aktivieren" : "Mikrofon stummschalten";
  inputMute.setAttribute("aria-label", inputMute.title);
}

function renderAudioDeviceOptions(select, devicesValue, selectedId, emptyLabel) {
  const devices = Array.isArray(devicesValue) ? devicesValue : [];
  const previous = select.value;
  select.replaceChildren();
  if (!devices.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = emptyLabel;
    select.append(option);
    select.disabled = true;
    return;
  }
  for (const device of devices) {
    if (typeof device?.id !== "string" || typeof device?.name !== "string") continue;
    const option = document.createElement("option");
    option.value = device.id;
    option.textContent = device.name;
    select.append(option);
  }
  const target = devices.some((device) => device.id === selectedId) ? selectedId : previous;
  select.value = target && devices.some((device) => device.id === target) ? target : (selectedId || "");
  select.disabled = !select.options.length;
}

async function updateAudio() {
  if (updateAudio.inProgress || !window.hilfsanwendung?.getAudioData) return;
  updateAudio.inProgress = true;
  try {
    renderAudioSnapshot(await window.hilfsanwendung.getAudioData());
  } catch (error) {
    $("audio-state").textContent = "Fehler";
    console.error("Windows-Audiostatus konnte nicht gelesen werden.", error);
  } finally {
    updateAudio.inProgress = false;
  }
}

let clipboardMonitoring = true;
let clipboardTimer = null;
let clipboardHistory = [];
let lastClipboardText = "";
const MAX_CLIPBOARD_ITEMS = 4;
let launcherItems = [];

function renderBatteryDevices(batteries) {
  const list = $("battery-device-list");
  if (!batteries.length) {
    list.innerHTML = '<p class="empty-state">Windows meldet keine Geräteakkus. Manche Zubehörgeräte zeigen ihren Akkustand nur in der Hersteller-App.</p>';
    $("battery-devices-status").textContent = "Nicht verfügbar";
    return;
  }
  $("battery-devices-status").textContent = `${batteries.length} erkannt`;
  list.innerHTML = batteries.map((battery) => {
    const status = battery.status === 6 || battery.status === 7 || battery.status === 8 || battery.status === 9 ? "Lädt" : battery.percent <= 15 ? "Niedrig" : "";
    return `<div class="battery-device-row"><span title="${escapeHtml(battery.name)}">${escapeHtml(battery.name)}</span><strong>${battery.percent}%</strong><small>${status}</small><i><b style="width:${battery.percent}%"></b></i></div>`;
  }).join("");
}

function renderClipboardHistory() {
  const list = $("clipboard-list");
  if (!clipboardHistory.length) {
    list.innerHTML = '<p class="empty-state">Kopiere Text, um ihn hier zu merken.</p>';
    return;
  }
  list.innerHTML = clipboardHistory.map((entry, index) => {
    const preview = entry.replace(/\s+/g, " ").trim().slice(0, 100);
    return `<button class="clipboard-entry" type="button" data-clipboard-index="${index}" title="Text zurück in die Zwischenablage kopieren"><span>${escapeHtml(preview)}${entry.length > 100 ? "…" : ""}</span><small>Kopieren</small></button>`;
  }).join("");
}

async function sampleClipboard() {
  if (!clipboardMonitoring) return;
  try {
    const text = await window.hilfsanwendung.getClipboardText();
    if (!text || !text.trim() || text.length > 100000 || lastClipboardText === text) return;
    lastClipboardText = text;
    clipboardHistory = [text, ...clipboardHistory.filter((item) => item !== text)].slice(0, MAX_CLIPBOARD_ITEMS);
    renderClipboardHistory();
  } catch (error) {
    console.warn("Zwischenablage konnte nicht gelesen werden.", error);
  }
}

$("clipboard-list").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-clipboard-index]");
  if (!button) return;
  const text = clipboardHistory[Number(button.dataset.clipboardIndex)];
  if (typeof text !== "string") return;
  try {
    await window.hilfsanwendung.setClipboardText(text);
    lastClipboardText = text;
  } catch (error) {
    console.warn("Zwischenablage-Eintrag konnte nicht kopiert werden.", error);
  }
});
$("clipboard-clear").addEventListener("click", async () => {
  try { lastClipboardText = await window.hilfsanwendung.getClipboardText(); } catch { lastClipboardText = ""; }
  clipboardHistory = [];
  renderClipboardHistory();
});
clipboardTimer = setInterval(sampleClipboard, 1200);
void sampleClipboard();

async function loadLaunchers(forceRefresh = false) {
  const list = $("launcher-list");
  list.innerHTML = '<p class="empty-state">Launcher werden gesucht …</p>';
  try {
    launcherItems = await window.hilfsanwendung.getLaunchers(forceRefresh);
    if (!launcherItems.length) {
      list.innerHTML = '<p class="empty-state">Keine Launcher-Verknüpfungen im Windows-Startmenü gefunden.</p>';
      return;
    }
    list.innerHTML = launcherItems.map((item) => `<button class="launcher-entry" type="button" data-launcher-id="${escapeHtml(item.id)}" title="${escapeHtml(item.name)}">${item.iconDataUrl ? `<img class="launcher-logo" src="${escapeHtml(item.iconDataUrl)}" alt="">` : `<span class="launcher-monogram">${escapeHtml(item.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2))}</span>`}<strong>${escapeHtml(item.name)}</strong></button>`).join("");
  } catch (error) {
    list.innerHTML = `<p class="empty-state">Launcher konnten nicht geladen werden: ${escapeHtml(error.message)}</p>`;
  }
}

$("launcher-list").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-launcher-id]");
  if (!button) return;
  button.disabled = true;
  try { await window.hilfsanwendung.launchQuickItem(button.dataset.launcherId); }
  catch (error) { button.title = `Start fehlgeschlagen: ${error.message}`; }
  finally { button.disabled = false; }
});
$("launchers-refresh").addEventListener("click", () => { launcherItems = []; void loadLaunchers(true); });
$("task-manager-button").addEventListener("click", async () => {
  try { await window.hilfsanwendung.openTaskManager(); }
  catch (error) { console.error("Task-Manager konnte nicht geöffnet werden.", error); }
});

const MAX_BROWSER_SHORTCUTS = 6;

function getBrowserShortcutUrl(value) {
  const rawUrl = String(value || "").trim();
  if (!rawUrl) return "";
  const normalized = /^[a-z][a-z\d+.-]*:/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  try {
    const url = new URL(normalized);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) return "";
    return url.href;
  } catch {
    return "";
  }
}

function getBrowserShortcutFaviconCandidates(value) {
  const shortcutUrl = getBrowserShortcutUrl(value);
  if (!shortcutUrl) return [];
  const origin = new URL(shortcutUrl).origin;
  return [`${origin}/favicon.ico`, `${origin}/favicon.png`, `${origin}/apple-touch-icon.png`];
}

function renderBrowserShortcuts() {
  const configuredShortcuts = loadPreferences().browserShortcuts;
  const shortcuts = (Array.isArray(configuredShortcuts) ? configuredShortcuts : [])
    .map((shortcut) => ({
      title: String(shortcut.title || "").trim(),
      url: getBrowserShortcutUrl(shortcut.url),
    }))
    .filter((shortcut) => shortcut.title && shortcut.url)
    .slice(0, MAX_BROWSER_SHORTCUTS);
  const grid = $("browser-shortcut-grid");
  if (!shortcuts.length) {
    grid.innerHTML = '<p class="empty-state">Links in den Einstellungen hinzufügen</p>';
    return;
  }
  grid.innerHTML = shortcuts.map((shortcut) => `
    <button class="browser-shortcut-tile" type="button" data-shortcut-url="${escapeHtml(shortcut.url)}" title="${escapeHtml(shortcut.url)}">
      <span class="browser-shortcut-icon" aria-hidden="true">
        <img class="website-favicon" src="${escapeHtml(getBrowserShortcutFaviconCandidates(shortcut.url)[0])}" data-favicon-index="0" alt="" referrerpolicy="no-referrer" loading="lazy">
        <span class="browser-shortcut-letter">${escapeHtml(shortcut.title.charAt(0).toUpperCase())}</span>
      </span>
      <span>${escapeHtml(shortcut.title)}</span>
    </button>
  `).join("");
}

function getSystemRefreshSeconds(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_SYSTEM_REFRESH_SECONDS;
  return Math.max(MIN_SYSTEM_REFRESH_SECONDS, Math.min(MAX_SYSTEM_REFRESH_SECONDS, Math.round(parsed)));
}

function configureSystemRefreshRate(seconds) {
  if (configuredSystemRefreshSeconds === seconds && systemRefreshTimer !== null) return;
  if (systemRefreshTimer !== null) clearInterval(systemRefreshTimer);
  configuredSystemRefreshSeconds = seconds;
  systemRefreshTimer = setInterval(updateSystem, seconds * 1000);
}

function renderHistory(key) {
  const samples = systemHistory[key] || [];
  const canvas = $("history-chart");
  const context = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  context.clearRect(0, 0, width, height);
  context.strokeStyle = "rgba(255,255,255,.12)";
  context.lineWidth = 1;
  for (let i = 1; i <= 4; i++) { const y = (height - 24) * i / 5; context.beginPath(); context.moveTo(44, y); context.lineTo(width - 12, y); context.stroke(); }
  $("history-empty").hidden = samples.length > 0;
  if (!samples.length) return;
  const max = Math.max(100, ...samples.map((sample) => sample.value));
  context.strokeStyle = "#9db7a5"; context.lineWidth = 3; context.beginPath();
  samples.forEach((sample, index) => {
    const x = 44 + (width - 60) * index / Math.max(1, samples.length - 1);
    const y = height - 24 - (height - 48) * sample.value / max;
    if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
  });
  context.stroke();
}

document.querySelectorAll("[data-history]").forEach((button) => button.addEventListener("click", () => {
  const key = button.dataset.history;
  $("history-title").textContent = { cpu: "CPU-Verlauf", memory: "RAM-Verlauf", gpu: "GPU-Verlauf" }[key];
  $("history-caption").textContent = `Letzte ${HISTORY_LIMIT} Messungen · Aktualisierung alle ${getSystemRefreshSeconds(loadPreferences().sensorRefreshSeconds)} Sekunden`;
  renderHistory(key);
  $("history-backdrop").classList.add("open");
  $("history-backdrop").setAttribute("aria-hidden", "false");
}));
$("history-close").addEventListener("click", () => { $("history-backdrop").classList.remove("open"); $("history-backdrop").setAttribute("aria-hidden", "true"); });

async function checkForUpdate() {
  try {
    const result = await window.hilfsanwendung.checkUpdate();
    const current = await window.hilfsanwendung.getAppVersion();
    $("update-status").textContent = result.available ? `Version ${result.version} ist verfügbar (installiert: ${current}).` : `Sidekick ist aktuell (Version ${current}).`;
    if (result.available) {
      $("update-button").hidden = false;
      $("update-button").onclick = () => window.hilfsanwendung.openUrl(result.url);
      $("update-popup-copy").textContent = `Version ${result.version} ist verfügbar. Du kannst sie jetzt öffnen oder das Popup für diesen Programmstart schließen.`;
      $("update-popup-download").onclick = () => window.hilfsanwendung.openUrl(result.url);
      $("update-popup-backdrop").classList.add("open");
      $("update-popup-backdrop").setAttribute("aria-hidden", "false");
    }
  } catch { $("update-status").textContent = "Update-Prüfung derzeit nicht möglich."; }
}
checkForUpdate();
$("update-popup-later").addEventListener("click", () => {
  $("update-popup-backdrop").classList.remove("open");
  $("update-popup-backdrop").setAttribute("aria-hidden", "true");
});
$("open-temp-folder-button").addEventListener("click", async () => {
  const button = $("open-temp-folder-button"); button.disabled = true;
  try { await window.hilfsanwendung.openTempFolder(); $("cache-status").textContent = "Windows-Temp-Ordner ist geöffnet. Prüfe Dateien, bevor du sie löschst."; }
  catch (error) { $("cache-status").textContent = `Ordner konnte nicht geöffnet werden: ${error.message}`; }
  finally { button.disabled = false; }
});

$("reset-settings-button").addEventListener("click", async () => {
  const confirmed = window.confirm("Sidekick auf Standard zurücksetzen? Dashboard, Design, Warnungen und Schnellzugriffe werden zurückgesetzt. Der Sidekick-Autostart wird deaktiviert und die Sidekick-Desktopverknüpfung entfernt.");
  if (!confirmed) return;
  const button = $("reset-settings-button");
  const previousAutoStart = loadPreferences().autoStart === true;
  button.disabled = true;
  $("reset-settings-status").textContent = "Setze Einstellungen zurück …";
  try {
    await updateAutoStartSetting(false);
    const shortcutUpdated = await updateDesktopShortcut(false);
    if (!shortcutUpdated) throw new Error("Die Desktopverknüpfung konnte nicht entfernt werden.");
    removeProtectedLocalValue("hilfsanwendung-preferences");
    applyPreferences();
    $("reset-settings-status").textContent = "Sidekick wurde auf die Standardeinstellungen zurückgesetzt.";
  } catch (error) {
    if (previousAutoStart) {
      try { await updateAutoStartSetting(true); } catch (rollbackError) { console.error("Autostart konnte nach dem fehlgeschlagenen Reset nicht wiederhergestellt werden.", rollbackError); }
    }
    $("reset-settings-status").textContent = `Reset nicht vollständig: ${error.message}`;
  } finally {
    button.disabled = false;
  }
});

document.querySelectorAll("[data-external-link]").forEach((link) => link.addEventListener("click", (event) => { event.preventDefault(); window.hilfsanwendung.openUrl(link.href); }));


function isGameModeActive(preferences = loadPreferences()) {
  if (typeof preferences.gameModeOverride === "boolean") return preferences.gameModeOverride;
  return Boolean(latestSystemData?.activeGame && preferences.gameModeEnabled !== false);
}
function updateGameModeControls() {
  const active = isGameModeActive();
  const gameProcessId = active ? Number(latestSystemData?.activeGame?.processId) || 0 : 0;
  document.querySelectorAll("[data-game-mode-toggle]").forEach((button) => {
    button.classList.toggle("active", active);
    button.setAttribute("aria-checked", String(active));
  });
  const classicButton = $("classic-game-mode-button");
  classicButton.classList.toggle("active", active);
  classicButton.setAttribute("aria-pressed", String(active));
  if (appliedGameModePerformance !== active || appliedGameModeProcessId !== gameProcessId) {
    appliedGameModePerformance = active;
    appliedGameModeProcessId = gameProcessId;
    const refresh = getSystemRefreshSeconds(loadPreferences().sensorRefreshSeconds);
    configureSystemRefreshRate(active ? Math.max(30, refresh) : refresh);
    void Promise.resolve(window.hilfsanwendung?.setGameModePerformance?.(active, gameProcessId)).catch((error) => {
      console.warn("Game-Mode-Prozesspriorität konnte nicht angepasst werden.", error);
    });
  }
}
function toggleGameMode() {
  const preferences = loadPreferences();
  preferences.gameModeOverride = !isGameModeActive(preferences);
  savePreferences(preferences);
  updateGameModeControls();
  syncGameLayoutProfile(Boolean(latestSystemData?.activeGame));
}
document.querySelectorAll("[data-game-mode-toggle]").forEach((button) => button.addEventListener("click", toggleGameMode));
$("classic-game-mode-button").addEventListener("click", toggleGameMode);

$("game-mode-enabled").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  preferences.gameModeEnabled = event.target.checked;
  delete preferences.gameModeOverride;
  savePreferences(preferences);
  syncGameLayoutProfile(Boolean(latestSystemData?.activeGame));
  updateGameModeControls();
});

function renderQuickAppSettings() {
  const labels = translations[loadPreferences().language] || translations.de;
  const favorites = loadPreferences().quickAppFavorites || [];
  const available = quickLaunchItems.filter((item) => item.type === "app");
  const target = $("quick-app-settings");
  if (!available.length) { target.innerHTML = `<p class="settings-hint">${escapeHtml(labels.appsNone)}</p>`; return; }
  target.innerHTML = available.slice(0, 250).map((item) => `<label class="quick-app-option"><input type="checkbox" data-quick-app-id="${escapeHtml(item.id)}" ${favorites.includes(item.id) ? "checked" : ""} ${favorites.length >= 6 && !favorites.includes(item.id) ? "disabled" : ""}><span>${escapeHtml(item.name)}</span></label>`).join("");
  renderQuickAppTiles();
}
function renderQuickAppTiles() {
  const favorites = loadPreferences().quickAppFavorites || [];
  const selected = favorites.map((id) => quickLaunchItems.find((item) => item.id === id)).filter(Boolean).slice(0, 6);
  const labels = translations[loadPreferences().language] || translations.de;
  $("quick-app-grid").innerHTML = selected.length ? selected.map((item) => `<button class="quick-app-tile" type="button" data-quick-app-launch="${escapeHtml(item.id)}" title="${escapeHtml(item.name)}"><span>${escapeHtml(item.name.slice(0, 1).toUpperCase())}</span><strong>${escapeHtml(item.name)}</strong></button>`).join("") : `<p class="empty-state">${escapeHtml(labels.appsEmpty)}</p>`;
}
async function loadQuickAppChoices(force = false) {
  try { quickLaunchItems = await window.hilfsanwendung.getQuickLaunchItems(force); renderQuickAppSettings(); }
  catch (error) { const labels = translations[loadPreferences().language] || translations.de; $("quick-app-settings").innerHTML = `<p class="settings-hint">${escapeHtml(labels.appsLoadError)}: ${escapeHtml(error.message)}</p>`; }
}
$("quick-app-settings").addEventListener("change", (event) => {
  const input = event.target.closest("[data-quick-app-id]"); if (!input) return;
  const preferences = loadPreferences(); let favorites = [...(preferences.quickAppFavorites || [])];
  if (input.checked && !favorites.includes(input.dataset.quickAppId)) favorites.push(input.dataset.quickAppId);
  else favorites = favorites.filter((id) => id !== input.dataset.quickAppId);
  preferences.quickAppFavorites = favorites.slice(0, 6); savePreferences(preferences); renderQuickAppSettings();
});
$("quick-app-grid").addEventListener("click", async (event) => { const tile = event.target.closest("[data-quick-app-launch]"); if (tile) await window.hilfsanwendung.launchQuickItem(tile.dataset.quickAppLaunch); });
$("refresh-quick-apps").addEventListener("click", () => { quickLaunchItems = []; void loadQuickAppChoices(true); });
document.querySelector("[data-open-quick-app-settings]").addEventListener("click", () => { document.querySelector('[data-settings-tab="quick"]').click(); $("settings-button").click(); });
$("export-settings").addEventListener("click", () => { const data = JSON.stringify({ schema: 1, preferences: loadPreferences() }, null, 2); const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([data], { type: "application/json" })); link.download = "sidekick-einstellungen.json"; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1500); $("settings-transfer-status").textContent = "Einstellungen wurden exportiert."; });
$("import-settings").addEventListener("click", () => $("settings-import-file").click());
$("settings-import-file").addEventListener("change", async (event) => { const file = event.target.files?.[0]; if (!file) return; try { if (file.size > 1024 * 1024) throw new Error("Datei ist größer als 1 MB."); const parsed = JSON.parse(await file.text()); const imported = parsed.preferences; if (!imported || typeof imported !== "object" || Array.isArray(imported)) throw new Error("Ungültige Sidekick-Einstellungsdatei."); const current = loadPreferences(); savePreferences({ ...current, ...imported }); applyPreferences(); $("settings-transfer-status").textContent = "Einstellungen wurden importiert."; } catch (error) { $("settings-transfer-status").textContent = `Import fehlgeschlagen: ${error.message}`; } finally { event.target.value = ""; } });
function renderBrowserShortcutSettings() {
  const configuredShortcuts = loadPreferences().browserShortcuts;
  const shortcuts = (Array.isArray(configuredShortcuts) ? configuredShortcuts : []).slice(0, MAX_BROWSER_SHORTCUTS);
  $("browser-shortcut-settings").innerHTML = shortcuts.map((shortcut, index) => `
    <div class="browser-shortcut-row" data-shortcut-index="${index}">
      <input data-shortcut-field="title" type="text" maxlength="32" value="${escapeHtml(shortcut.title || "")}" placeholder="Name, z. B. YouTube" aria-label="Shortcut-Name">
      <input data-shortcut-field="url" type="text" maxlength="2048" value="${escapeHtml(shortcut.url || "")}" placeholder="Adresse, z. B. youtube.com" aria-label="Webadresse">
      <button class="browser-shortcut-remove" type="button" data-shortcut-remove="${index}" aria-label="Shortcut entfernen" title="Entfernen">×</button>
    </div>
  `).join("");
  $("add-browser-shortcut").disabled = shortcuts.length >= MAX_BROWSER_SHORTCUTS;
}

function renderSystemWarningSettings() {
  const definitions = window.SidekickSystemWarnings?.definitions || [
    { id: "cpuLoad", label: "CPU-Auslastung", description: "Hohe Prozessorlast", defaultThreshold: 90, minThreshold: 50, maxThreshold: 100, unit: "%" },
    { id: "cpuTemperature", label: "CPU-Temperatur", description: "Hohe Prozessortemperatur", defaultThreshold: 90, minThreshold: 60, maxThreshold: 110, unit: "°C" },
    { id: "gpuLoad", label: "GPU-Auslastung", description: "Hohe Grafikkartenlast", defaultThreshold: 95, minThreshold: 50, maxThreshold: 100, unit: "%" },
    { id: "gpuTemperature", label: "GPU-Temperatur", description: "Hohe Grafikkartentemperatur", defaultThreshold: 85, minThreshold: 60, maxThreshold: 110, unit: "°C" },
    { id: "vramUsage", label: "VRAM-Auslastung", description: "Knapp werdender Grafikspeicher", defaultThreshold: 90, minThreshold: 50, maxThreshold: 100, unit: "%" },
    { id: "ramUsage", label: "Arbeitsspeicher (RAM)", description: "Knapp werdender Arbeitsspeicher", defaultThreshold: 90, minThreshold: 50, maxThreshold: 100, unit: "%" },
    { id: "diskUsage", label: "Datenträger", description: "Fast vollständig belegter Speicherplatz", defaultThreshold: 90, minThreshold: 50, maxThreshold: 100, unit: "%" },
  ];
  const settings = loadPreferences().systemWarnings || {};
  $("system-warning-options").innerHTML = definitions.map((definition) => {
    const setting = settings[definition.id] || {};
    const enabled = typeof setting.enabled === "boolean" ? setting.enabled : true;
    const normalize = window.SidekickSystemWarnings?.normalizeWarningThreshold;
    const threshold = normalize ? normalize(setting.threshold, definition) : Math.max(definition.minThreshold, Math.min(definition.maxThreshold, Number(setting.threshold) || definition.defaultThreshold));
    const enabledId = `system-warning-enabled-${definition.id}`;
    const thresholdId = `system-warning-threshold-${definition.id}`;
    return `
      <div class="system-warning-option">
        <label class="system-warning-toggle" for="${enabledId}">
          <input id="${enabledId}" type="checkbox" data-warning-id="${definition.id}" data-warning-field="enabled" ${enabled ? "checked" : ""}>
          <span><strong>${escapeHtml(definition.label)}</strong><small>${escapeHtml(definition.description)}</small></span>
        </label>
        <label class="system-warning-threshold" for="${thresholdId}">
          <span>Warnen ab</span>
          <span><input id="${thresholdId}" type="number" min="${definition.minThreshold}" max="${definition.maxThreshold}" step="1" value="${threshold}" data-warning-id="${definition.id}" data-warning-field="threshold" ${enabled ? "" : "disabled"}><span>${escapeHtml(definition.unit)}</span></span>
        </label>
      </div>
    `;
  }).join("");
}

function renderSystemWarningBanner(data) {
  const banner = $("system-warning-banner");
  const warnings = window.SidekickSystemWarnings?.getSystemWarnings?.(
    data,
    loadPreferences().systemWarnings || {}
  ) || [];
  const message = warnings.map((warning) => {
    const value = `${Math.round(warning.value)} ${warning.unit}`;
    const threshold = `${warning.threshold} ${warning.unit}`;
    const language = loadPreferences().language || "de";
    const label = language === "en" ? (translateUiText(warning.label, "en") || warning.label) : warning.label;
    return language === "en" ? `${label}: ${value} (threshold ${threshold})` : `${label}: ${value} (Grenzwert ${threshold})`;
  }).join(" · ");
  const wasHidden = banner.hidden;
  if (banner.dataset.message !== message) {
    $("system-warning-message").textContent = message;
    banner.dataset.message = message;
  }
  banner.hidden = warnings.length === 0;
  if (wasHidden !== banner.hidden) requestAnimationFrame(syncGridLayout);
}

function getQuickLaunchEntries(query) {
  const search = query.trim().toLocaleLowerCase();
  const shortcuts = (loadPreferences().browserShortcuts || [])
    .filter((shortcut) => shortcut.title && getBrowserShortcutUrl(shortcut.url))
    .map((shortcut) => ({
      id: `web:${shortcut.title}:${shortcut.url}`,
      name: shortcut.title,
      type: "web",
      url: getBrowserShortcutUrl(shortcut.url),
    }));
  const matchingItems = quickLaunchItems
    .filter((item) => !search || item.name.toLocaleLowerCase().includes(search))
    .slice(0, 40);
  const matchingShortcuts = shortcuts.filter((item) => !search || item.name.toLocaleLowerCase().includes(search));
  const results = [...matchingShortcuts, ...matchingItems];
  if (search) {
    results.unshift({
      id: `search:${search}`,
      name: `Im Web nach „${query.trim()}“ suchen`,
      type: "search",
      query: query.trim(),
    });
  }
  return results;
}

function renderQuickLauncher() {
  const query = $("quick-launch-search").value;
  const results = getQuickLaunchEntries(query);
  const list = $("quick-launch-results");
  if (!results.length) {
    list.innerHTML = "";
    $("quick-launch-status").textContent = "Keine passenden Startmenü-Einträge oder Websites.";
    return;
  }
  $("quick-launch-status").textContent = `${results.length}${query.trim() ? " Treffer" : " Schnellzugriffe"}`;
  list.innerHTML = results.map((item, index) => {
    const typeLabel = item.type === "web" ? "Website"
      : item.type === "search" ? "Websuche"
        : item.type === "app" ? "App"
          : "Datei oder Ordner";
    const icon = item.type === "web" ? "↗"
      : item.type === "search" ? "⌕"
        : item.type === "app" ? "▣"
          : "▤";
    return `
      <button class="quick-launch-result" type="button" data-quick-launch-id="${escapeHtml(item.id)}" ${index === 0 ? 'data-selected="true"' : ""}>
        <span class="quick-launch-result-icon type-${item.type}" aria-hidden="true">${icon}</span>
        <span class="quick-launch-result-copy"><strong>${escapeHtml(item.name)}</strong><small>${typeLabel}</small></span>
        <kbd>${index === 0 ? "↵" : ""}</kbd>
      </button>
    `;
  }).join("");
}

async function openQuickLauncher() {
  $("quick-launch-backdrop").classList.add("open");
  $("quick-launch-backdrop").setAttribute("aria-hidden", "false");
  $("quick-launch-search").value = "";
  $("quick-launch-status").textContent = "Startmenü wird durchsucht...";
  $("quick-launch-results").innerHTML = "";
  try {
    quickLaunchItems = await window.hilfsanwendung.getQuickLaunchItems();
    renderQuickLauncher();
    $("quick-launch-search").focus();
  } catch (error) {
    $("quick-launch-status").textContent = `Schnellstarter konnte nicht geladen werden: ${error.message}`;
  }
}

function closeQuickLauncher() {
  $("quick-launch-backdrop").classList.remove("open");
  $("quick-launch-backdrop").setAttribute("aria-hidden", "true");
}

async function openQuickLauncherEntry(id, button) {
  const item = getQuickLaunchEntries($("quick-launch-search").value).find((entry) => entry.id === id);
  if (!item) return;
  if (button) button.disabled = true;
  try {
    if (item.type === "web") {
      window.hilfsanwendung.openUrl(item.url);
    } else if (item.type === "search") {
      window.hilfsanwendung.openUrl(`https://www.google.com/search?q=${encodeURIComponent(item.query)}`);
    } else {
      await window.hilfsanwendung.launchQuickItem(item.id);
    }
    closeQuickLauncher();
  } catch (error) {
    $("quick-launch-status").textContent = `Konnte "${item.name}" nicht öffnen: ${error.message}`;
    if (button) button.disabled = false;
  }
}

function updateBrowserShortcut(index, field, value) {
  const preferences = loadPreferences();
  const configuredShortcuts = preferences.browserShortcuts;
  const shortcuts = [...(Array.isArray(configuredShortcuts) ? configuredShortcuts : [])].slice(0, MAX_BROWSER_SHORTCUTS);
  if (!shortcuts[index] || !["title", "url"].includes(field)) return;
  shortcuts[index] = {
    ...shortcuts[index],
    [field]: field === "title" ? value.slice(0, 32) : value.slice(0, 2048),
  };
  preferences.browserShortcuts = shortcuts;
  savePreferences(preferences);

  const row = $("browser-shortcut-settings").querySelector(`[data-shortcut-index="${index}"]`);
  const urlInput = row?.querySelector('[data-shortcut-field="url"]');
  const url = getBrowserShortcutUrl(shortcuts[index].url);
  const hasIncompleteFields = !shortcuts[index].title.trim() || !shortcuts[index].url.trim();
  if (urlInput) urlInput.setAttribute("aria-invalid", String(!hasIncompleteFields && !url));
  $("browser-shortcut-status").textContent = !hasIncompleteFields && !url
    ? "Bitte eine gültige HTTP- oder HTTPS-Adresse angeben."
    : "";
  renderBrowserShortcuts();
}

let gameLibrary = [];

const launcherBadges = {
  steam: "S",
  epic: "EPIC",
  gog: "GOG",
  ea: "EA",
  ubisoft: "U",
  battlenet: "B",
  xbox: "X",
  riot: "R",
  itch: "itch",
};

function libraryText(key) {
  const language = loadPreferences().language || "de";
  const labels = translations[language] || translations.de;
  return labels[key] || translations.de[key] || "";
}

function renderGameLibrary() {
  const query = $("game-library-search").value.trim().toLocaleLowerCase();
  const games = gameLibrary.filter((game) => game.name.toLocaleLowerCase().includes(query));
  const list = $("game-library-list");
  if (!gameLibrary.length) {
    list.innerHTML = "";
    $("game-library-status").textContent = libraryText("libraryEmpty");
    return;
  }
  if (!games.length) {
    list.innerHTML = "";
    $("game-library-status").textContent = libraryText("libraryNoMatches");
    return;
  }
  $("game-library-status").textContent = `${games.length} ${libraryText("libraryGames")}`;
  list.innerHTML = games.map((game) => `
    <button class="library-game-card" data-game-id="${escapeHtml(game.id)}" aria-label="${escapeHtml(libraryText("libraryLaunch"))}: ${escapeHtml(game.name)}">
      <span class="library-game-art">
        ${game.iconDataUrl
          ? `<img src="${escapeHtml(game.iconDataUrl)}" alt="">`
          : `<span class="launcher-badge launcher-${escapeHtml(game.launcher)}">${escapeHtml(launcherBadges[game.launcher] || "G")}</span>`}
      </span>
      <span class="library-game-copy">
        <strong>${escapeHtml(game.name)}</strong>
        <small>${escapeHtml(libraryText(`launcher_${game.launcher}`) || libraryText("launcher_other"))}</small>
      </span>
      <span class="library-play-indicator" aria-hidden="true">▶</span>
    </button>
  `).join("");
}

async function openGameLibrary() {
  const backdrop = $("game-library-backdrop");
  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");
  $("game-library-search").value = "";
  $("game-library-status").textContent = libraryText("libraryLoading");
  $("game-library-list").innerHTML = "";
  try {
    if (!window.hilfsanwendung?.getGameLibrary) throw new Error("Spielebibliothek ist in dieser Version nicht verfügbar.");
    gameLibrary = await window.hilfsanwendung.getGameLibrary();
    renderGameLibrary();
    $("game-library-search").focus();
  } catch (error) {
    $("game-library-status").textContent = `${libraryText("libraryError")}: ${error.message}`;
  }
}

function closeGameLibrary() {
  $("game-library-backdrop").classList.remove("open");
  $("game-library-backdrop").setAttribute("aria-hidden", "true");
}

async function launchLibraryGame(gameId, button) {
  button.disabled = true;
  button.textContent = libraryText("libraryStarting");
  $("game-library-status").textContent = libraryText("libraryStarting");
  try {
    await window.hilfsanwendung.launchGame(gameId);
    closeGameLibrary();
    updateSystem();
  } catch (error) {
    $("game-library-status").textContent = `${libraryText("libraryError")}: ${error.message}`;
    button.disabled = false;
  }
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

let previewFallbackActive = false;
function updatePreviewFallback() {
  previewFallbackActive = true;
  const cpuLoad = 18;
  $("cpu-load").textContent = `${cpuLoad}%`;
  $("cpu-meter").style.width = `${cpuLoad}%`;
  $("cpu-name").textContent = "Preview-Modus";
  $("core-grid").innerHTML = Array.from({ length: 8 }, (_, index) =>
    `<div class="core" style="--load:${12 + index * 3}%"></div>`
  ).join("");
  $("memory-load").textContent = "42%";
  $("memory-meter").style.width = "42%";
  $("memory-detail").textContent = "13,4 GB von 32 GB";
  $("memory-free").textContent = "18,6 GB";
  $("network-state").textContent = "Status unbekannt";
  $("network-address").textContent = "Preview";
  $("rx-rate").textContent = "2.48 MB/s";
  $("tx-rate").textContent = "0.82 MB/s";
  $("gpu-load").textContent = "38%";
  $("gpu-meter").style.width = "38%";
  $("gpu-name").textContent = "Grafikkarte";
  $("gpu-temperature").textContent = "51 °C";
  $("gpu-vram-used").textContent = "4.2 GB";
  $("gpu-vram-total").textContent = "12 GB";
  $("gpu-clocks").textContent = "Core 1800 MHz";
  $("hostname").textContent = "Dieser-PC";
  $("os-version").textContent = "Windows";
  $("architecture").textContent = "64-bit";
  $("platform").textContent = "Windows";
  $("uptime").textContent = "Preview";
}


$("quick-launch-button").addEventListener("click", openQuickLauncher);
$("quick-launch-backdrop").addEventListener("click", (event) => {
  if (event.target === $("quick-launch-backdrop")) closeQuickLauncher();
});
$("quick-launch-search").addEventListener("input", renderQuickLauncher);
$("quick-launch-results").addEventListener("click", (event) => {
  const result = event.target.closest("[data-quick-launch-id]");
  if (result) openQuickLauncherEntry(result.dataset.quickLaunchId, result);
});
$("game-library-open").addEventListener("click", openGameLibrary);
$("game-library-close").addEventListener("click", closeGameLibrary);
$("game-library-backdrop").addEventListener("click", (event) => {
  if (event.target === $("game-library-backdrop")) closeGameLibrary();
});
$("game-library-search").addEventListener("input", renderGameLibrary);
$("game-library-list").addEventListener("click", (event) => {
  const button = event.target.closest(".library-game-card");
  if (button) launchLibraryGame(button.dataset.gameId, button);
});
$("spotify-open").addEventListener("click", () => window.hilfsanwendung.openSpotify());
$("spotify-prev").addEventListener("click", () => window.hilfsanwendung.spotifyControl("previous"));
$("spotify-play").addEventListener("click", () => {
  setSpotifyUiPlaying(!spotifyUiPlaying);
  window.hilfsanwendung.spotifyControl("play");
});
$("spotify-next").addEventListener("click", () => window.hilfsanwendung.spotifyControl("next"));
$("spotify-volume").addEventListener("input", (event) => {
  $("spotify-volume-value").textContent = `${event.currentTarget.value}%`;
  $("spotify-action-status").textContent = "Spotify-Lautstärke wird angepasst …";
  writeSpotifyVolume(Number(event.currentTarget.value));
});
$("spotify-volume").addEventListener("change", (event) => writeSpotifyVolume(Number(event.currentTarget.value), true));

function renderSpotifyPlaylistOptions(selectedId = loadPreferences().spotifyPlaylistId || "") {
  const select = $("spotify-playlist-select");
  select.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = spotifyPlaylists.length ? "Playlist auswählen …" : "Keine Playlist geladen";
  select.append(placeholder);
  for (const playlist of spotifyPlaylists) {
    const option = document.createElement("option");
    option.value = playlist.id;
    option.textContent = `${playlist.name} · ${playlist.owner}${playlist.collaborative ? " · gemeinsam" : ""}`;
    select.append(option);
  }
  select.disabled = !spotifyConnected || !spotifyPlaylists.length;
  select.value = spotifyPlaylists.some((playlist) => playlist.id === selectedId) ? selectedId : "";
  updateSpotifyAddTrackState();
}

function updateSpotifyAddTrackState() {
  const button = $("spotify-add-track");
  const hasPlaylist = Boolean($("spotify-playlist-select").value);
  button.disabled = !spotifyConnected || !hasPlaylist;
  button.title = !spotifyConnected
    ? "Spotify verbinden oder die Freigabe erneuern"
    : !hasPlaylist
      ? "Zuerst in den Einstellungen eine Ziel-Playlist auswählen"
      : "Aktuellen Spotify-Titel zur ausgewählten Playlist hinzufügen";

  const status = $("spotify-action-status");
  if (status.dataset.mode === "hint" || !status.dataset.mode) {
    status.dataset.mode = "hint";
    status.textContent = !spotifyConnected
      ? "Spotify in den Einstellungen verbinden."
      : !hasPlaylist
        ? "Wähle in den Einstellungen eine Ziel-Playlist aus."
        : "Bereit: Fügt den aktuellen Spotify-Titel hinzu.";
  }
}

function setSpotifyActionStatus(message, mode = "result") {
  const status = $("spotify-action-status");
  status.dataset.mode = mode;
  status.textContent = message;
}

async function loadSpotifyIntegration({ loadPlaylists = true } = {}) {
  $("spotify-client-id").value = loadPreferences().spotifyClientId || "";
  try {
    const status = await window.hilfsanwendung.getSpotifyAuthStatus();
    const storedConnectionExists = status.connected === true;
    const clientInput = $("spotify-client-id");
    if (storedConnectionExists && !clientInput.value) {
      clientInput.value = status.clientId;
      const preferences = loadPreferences();
      preferences.spotifyClientId = status.clientId;
      savePreferences(preferences);
    }
    const idMatches = !storedConnectionExists || clientInput.value.trim() === status.clientId;
    spotifyConnected = storedConnectionExists && idMatches && status.requiresReauthorization !== true;
    $("spotify-disconnect").hidden = !storedConnectionExists;
    $("spotify-connect").textContent = storedConnectionExists ? "Spotify-Freigabe erneuern" : "Mit Spotify verbinden";
    if (!storedConnectionExists) {
      spotifyPlaylists = [];
      $("spotify-integration-status").textContent = "Noch nicht verbunden. Du brauchst eine Client-ID aus dem Spotify Developer Dashboard.";
    } else if (!idMatches) {
      spotifyConnected = false;
      spotifyPlaylists = [];
      $("spotify-integration-status").textContent = "Die Client-ID wurde geändert. Verbinde Spotify mit dieser Client-ID erneut.";
    } else if (status.requiresReauthorization) {
      spotifyConnected = false;
      spotifyPlaylists = [];
      const missing = Array.isArray(status.missingScopes) ? status.missingScopes : [];
      $("spotify-integration-status").textContent = `Der gespeicherten Spotify-Freigabe fehlen Rechte für Playlists${missing.length ? ` (${missing.join(", ")})` : ""}. Klicke auf „Spotify-Freigabe erneuern“ und bestätige die angeforderten Rechte.`;
    } else if (loadPlaylists) {
      $("spotify-integration-status").textContent = "Spotify-Konto verbunden. Playlists werden geladen …";
      spotifyPlaylists = await window.hilfsanwendung.getSpotifyPlaylists();
      $("spotify-integration-status").textContent = spotifyPlaylists.length
        ? `${spotifyPlaylists.length} Playlist${spotifyPlaylists.length === 1 ? "" : "s"} gefunden.`
        : "Keine eigenen oder kollaborativen Playlists gefunden. Nur diese lassen sich über Spotify bearbeiten.";
    }
    setSpotifyActionStatus("", "hint");
    renderSpotifyPlaylistOptions();
  } catch (error) {
    spotifyConnected = false;
    spotifyPlaylists = [];
    $("spotify-disconnect").hidden = true;
    $("spotify-connect").textContent = "Mit Spotify verbinden";
    $("spotify-integration-status").textContent = error.message || "Spotify-Verbindung konnte nicht geprüft werden.";
    setSpotifyActionStatus("", "hint");
    renderSpotifyPlaylistOptions("");
  }
}

$("spotify-connect").addEventListener("click", async () => {
  const clientId = $("spotify-client-id").value.trim();
  const button = $("spotify-connect");
  const preferences = loadPreferences();
  preferences.spotifyClientId = clientId;
  savePreferences(preferences);
  button.disabled = true;
  $("spotify-integration-status").textContent = "Spotify öffnet sich im Standardbrowser. Gib die Freigabe und kehre hierher zurück …";
  try {
    await window.hilfsanwendung.connectSpotify(clientId);
    spotifyPlaylists = [];
    await loadSpotifyIntegration();
  } catch (error) {
    $("spotify-integration-status").textContent = error.message || "Spotify konnte nicht verbunden werden.";
  } finally {
    button.disabled = false;
  }
});

$("spotify-disconnect").addEventListener("click", async () => {
  await window.hilfsanwendung.disconnectSpotify();
  const preferences = loadPreferences();
  delete preferences.spotifyPlaylistId;
  savePreferences(preferences);
  spotifyConnected = false;
  spotifyPlaylists = [];
  $("spotify-integration-status").textContent = "Spotify-Verbindung getrennt.";
  renderSpotifyPlaylistOptions("");
});

$("spotify-playlist-select").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  if (event.currentTarget.value) preferences.spotifyPlaylistId = event.currentTarget.value;
  else delete preferences.spotifyPlaylistId;
  savePreferences(preferences);
  setSpotifyActionStatus("", "hint");
  renderSpotifyPlaylistOptions(event.currentTarget.value);
});

$("spotify-add-track").addEventListener("click", async () => {
  const playlistId = loadPreferences().spotifyPlaylistId;
  if (!playlistId) {
    $("spotify-action-status").textContent = "Wähle zuerst in den Einstellungen eine Ziel-Playlist aus.";
    return;
  }
  const button = $("spotify-add-track");
  button.disabled = true;
  setSpotifyActionStatus("Aktueller Titel wird zu Spotify hinzugefügt …", "busy");
  try {
    const result = await window.hilfsanwendung.addCurrentSpotifyTrack(playlistId);
    setSpotifyActionStatus(`„${result.title}“ wurde zur Playlist hinzugefügt.`);
  } catch (error) {
    setSpotifyActionStatus(error.message || "Der Titel konnte nicht hinzugefügt werden.");
  } finally {
    renderSpotifyPlaylistOptions();
  }
});
function bindDiscordAction(id, control) {
  $(id).addEventListener("click", () => {
    window.hilfsanwendung.discordControl(control);
  });
}
bindDiscordAction("discord-mute", "mute");
bindDiscordAction("discord-deafen", "deafen");
$("discord-open").addEventListener("click", () => window.hilfsanwendung.openDiscord());

const cardDefinitions = [
  ["cpu-card", "CPU"],
  ["memory-card", "Arbeitsspeicher"],
  ["network-card", "Netzwerk"],
  ["gpu-card", "Grafik"],
  ["game-card", "Aktives Spiel"],
  ["spotify-card", "Spotify"],
  ["discord-card", "Discord"],
  ["system-card", "System"],
  ["disk-card", "Speicher"],
  ["browser-shortcuts-card", "Browser-Shortcuts"],
  ["quick-apps-card", "App-Schnellstarter"],
  ["weather-card", "Wetter"],
  ["audio-card", "Audio"],
  ["battery-devices-card", "Geräteakkus"],
  ["clipboard-card", "Zwischenablage"],
];

const cardElementOptions = {
  "cpu-card": [["cpu-meter", "Auslastung", ".meter"], ["cpu-name", "Prozessorname", "#cpu-name"], ["cpu-cores", "Kern-Auslastung", "#core-grid"], ["cpu-temperature", "Temperatur", "#cpu-temperature"]],
  "memory-card": [["memory-meter", "Auslastung", ".meter"], ["memory-detail", "Belegung", "#memory-detail"], ["memory-free", "Verfügbarer Speicher", ".mini-stat"]],
  "network-card": [["network-rates", "Empfang und Versand", ".network-values"], ["network-connection", "Verbindungsdetails", ".network-meta"]],
  "gpu-card": [["gpu-meter", "Auslastung", "#gpu-meter-row"], ["gpu-name", "Grafikkartenname", "#gpu-name"], ["gpu-temperature", "Temperatur", "#gpu-temperature-row"], ["gpu-vram-used", "VRAM genutzt", "#gpu-vram-used-row"], ["gpu-vram-total", "VRAM gesamt", "#gpu-vram-total-row"], ["gpu-clocks", "Taktrate", "#gpu-clocks-row"]],
  "weather-card": [["weather-main", "Aktuelles Wetter", ".weather-main"], ["weather-city", "Ort und Meldung", "#weather-city"], ["weather-details", "Temperaturbereich und Wind", ".weather-details"]],
  "game-card": [["active-game", "Aktives Spiel", ".game-pane"], ["game-library", "Spielebibliothek", "#game-library-open"], ["launchers", "Launcher", ".launcher-pane"]],
  "spotify-card": [["spotify-track", "Titel und Interpret", ".spotify-track"], ["spotify-controls", "Steuerung", ".spotify-controls"]],
  "discord-card": [["discord-profile", "Profil und Status", ".discord-profile"], ["discord-actions", "Steuerung", ".discord-actions"]],
  "system-card": [["system-details", "Systeminformationen", ".system-list"]],
  "disk-card": [["disk-details", "Laufwerke", ".disk-list"]],
  "browser-shortcuts-card": [["browser-links", "Webseiten", "#browser-shortcut-grid"]],
  "quick-apps-card": [["quick-apps", "App-Kacheln", "#quick-app-grid"]],
  "battery-devices-card": [["battery-devices", "Geräte und Akkustände", "#battery-device-list"]],
  "clipboard-card": [["clipboard-history", "Kopierte Texte", "#clipboard-list"], ["clipboard-privacy", "Datenschutzhinweis", ".clipboard-privacy"]],
  "audio-card": [["audio-output", "Ausgabe", ".audio-channel:first-child"], ["audio-input", "Mikrofon", ".audio-channel:nth-child(2)"], ["audio-devices", "Geräteauswahl", ".audio-devices-column"]],
};

const translations = {
  de: { cpu: "CPU", memory: "ARBEITSSPEICHER", network: "NETZWERK", gpu: "GRAFIK", game: "AKTIVES SPIEL", spotify: "SPOTIFY", discord: "DISCORD", disk: "SPEICHER", system: "SYSTEM", messages: "NACHRICHTEN", browser: "BROWSER-SHORTCUTS", quickApps: "APP-SCHNELLSTARTER", appSettings: "Einstellungen", appsEmpty: "Apps in den Einstellungen auswählen", appSettingsTitle: "App-Favoriten", appSettingsCopy: "Bis zu sechs Apps vom PC als Dashboard-Kacheln speichern.", searchApps: "Apps suchen", appsLoading: "Startmenü wird geladen …", appsNone: "Keine Startmenü-Apps gefunden. Nutze „Apps suchen“ nach Abschluss des Windows-Scans.", appsLoadError: "Apps konnten nicht geladen werden", settings: "Einstellungen", library: "Spielebibliothek", librarySearch: "Spiele suchen...", libraryLoading: "Bibliothek wird geladen...", libraryEmpty: "Keine unterstützten Spiele gefunden.", libraryNoMatches: "Keine passenden Spiele.", libraryGames: "Spiele", libraryLaunch: "Starten", libraryStarting: "Startet...", libraryError: "Fehler", launcher_steam: "Steam", launcher_epic: "Epic Games", launcher_gog: "GOG", launcher_ea: "EA app", launcher_ubisoft: "Ubisoft Connect", launcher_battlenet: "Battle.net", launcher_xbox: "Xbox", launcher_riot: "Riot Games", launcher_itch: "itch.io", launcher_other: "Launcher" },
  en: { cpu: "CPU", memory: "MEMORY", network: "NETWORK", gpu: "GRAPHICS", game: "ACTIVE GAME", spotify: "SPOTIFY", discord: "DISCORD", disk: "STORAGE", system: "SYSTEM", messages: "MESSAGES", browser: "WEB SHORTCUTS", quickApps: "APP LAUNCHER", appSettings: "Settings", appsEmpty: "Choose apps in Settings", appSettingsTitle: "App favorites", appSettingsCopy: "Save up to six PC apps as dashboard tiles.", searchApps: "Scan apps", appsLoading: "Loading Start menu …", appsNone: "No Start menu apps found. Select “Scan apps” after the Windows scan completes.", appsLoadError: "Could not load apps", settings: "Settings", library: "Game library", librarySearch: "Search games...", libraryLoading: "Scanning your library...", libraryEmpty: "No supported games found.", libraryNoMatches: "No matching games.", libraryGames: "games", libraryLaunch: "Play", libraryStarting: "Starting...", libraryError: "Error", launcher_steam: "Steam", launcher_epic: "Epic Games", launcher_gog: "GOG", launcher_ea: "EA app", launcher_ubisoft: "Ubisoft Connect", launcher_battlenet: "Battle.net", launcher_xbox: "Xbox", launcher_riot: "Riot Games", launcher_itch: "itch.io", launcher_other: "Launcher" },
};

const extraCardLabels = {
  de: { weather: "WETTER", audio: "AUDIO", batteries: "AKKUS", clipboard: "ZWISCHENABLAGE", launchers: "LAUNCHER" },
  en: { weather: "WEATHER", audio: "AUDIO", batteries: "BATTERIES", clipboard: "CLIPBOARD", launchers: "LAUNCHERS" },
};

// The UI is authored in German. Translate both existing and newly rendered UI
// text so dynamic cards, dialogs, status messages, and SideBot controls follow
// the selected language as well.
const englishUiText = {
  "Systemübersicht": "System overview", "Dein System. Im Blick.": "Your system. At a glance.", "Sensoren und Widgets werden gestartet …": "Starting sensors and widgets …",
  "Uhrzeitposition": "Clock position", "Uhrzeit horizontal verschieben": "Move the clock horizontally", "Zentrieren": "Center",
  "＋ Neuer Chat": "＋ New chat", "⇄ Übersetzen": "⇄ Translate",
  "Bereiche öffnen": "Open sections", "Menü öffnen": "Open menu", "Einstellungen": "Settings", "Stil ändern": "Change style", "Taskmanager": "Task Manager", "App-Schnellstarter": "App launcher", "Unterstütze mich": "Support me", "Dashboard": "Dashboard", "Schnellzugriff": "Quick access", "Spielebibliothek": "Game library", "Spiele suchen...": "Search games...", "Spiele suchen …": "Search games …",
  "APP-SCHNELLSTARTER": "APP LAUNCHER", "Apps in den Einstellungen auswählen": "Choose apps in Settings", "App-Favoriten": "App favorites", "Bis zu sechs Apps vom PC als Dashboard-Kacheln speichern.": "Save up to six PC apps as dashboard tiles.", "Apps suchen": "Scan apps", "Startmenü wird geladen …": "Loading Start menu …", "Keine Startmenü-Apps gefunden. Nutze „Apps suchen“ nach Abschluss des Windows-Scans.": "No Start menu apps found. Select “Scan apps” after the Windows scan completes.", "Apps konnten nicht geladen werden": "Could not load apps",
  "CPU": "CPU", "ARBEITSSPEICHER": "MEMORY", "NETZWERK": "NETWORK", "GRAFIK": "GRAPHICS", "AKTIVES SPIEL": "ACTIVE GAME", "SPOTIFY": "SPOTIFY", "DISCORD": "DISCORD", "SPEICHER": "STORAGE", "SYSTEM": "SYSTEM", "BROWSER-SHORTCUTS": "WEB SHORTCUTS", "AKKUS": "BATTERIES", "ZWISCHENABLAGE": "CLIPBOARD", "WETTER": "WEATHER", "AUDIO": "AUDIO", "LAUNCHER": "LAUNCHERS",
  "Mit Windows starten": "Start with Windows", "Sidekick beim Anmelden automatisch öffnen": "Open Sidekick automatically when you sign in", "Allgemein": "General", "Sprache & Leistung": "Language & performance", "Darstellung": "Appearance", "Design & Schrift": "Design & font", "Dashboard-Karten": "Dashboard cards", "Karten & Reihenfolge": "Cards & order", "Schnellzugriff & Wetter": "Quick access & weather", "Web & Wetter": "Web & weather", "Warnungen": "Alerts", "Grenzwerte": "Thresholds", "Leistung & Messung": "Performance & monitoring", "Messung & Spielmodus": "Monitoring & game mode", "Verbindungen & Datenschutz": "Integrations & privacy", "Spotify & Datenschutz": "Spotify & privacy", "Updates & Wartung": "Updates & maintenance", "Version & Wartung": "Version & maintenance", "System & Allgemein": "System & general", "Sprache": "Language", "Rechtes Menü": "Right-side menu", "Hamburgermenü": "Hamburger menu", "Klassische Kopfleiste": "Classic header", "Schnellzugriffskarte unten rechts": "Quick access card at bottom right", "Automatischen Spielmodus aktivieren": "Enable automatic game mode", "Spielmodus": "Game mode", "Spielmodus umschalten": "Toggle game mode", "Erkennt ein Spiel im Vordergrund und reduziert Sidekicks Messlast während des Spielens.": "Detects a game in the foreground and reduces Sidekick's monitoring load while you play.", "Sensor-Aktualisierung": "Sensor refresh rate", "Angezeigte Grafikkarte": "Displayed graphics card", "Grafikkarten im Dashboard auswählen": "Choose graphics cards for the dashboard", "Grafikkarten werden erkannt …": "Detecting graphics cards …", "Spotify-Cover online suchen": "Look up Spotify artwork online", "Mit Spotify verbinden": "Connect to Spotify", "Verbindung trennen": "Disconnect", "Ziel-Playlist": "Target playlist", "Erst Spotify verbinden": "Connect Spotify first", "Datenschutz & Netzwerk": "Privacy & network", "Desktop-Verknüpfung erstellen": "Create desktop shortcut", "Einstellungen sichern": "Back up settings", "Exportieren": "Export", "Importieren": "Import", "Wartung & Updates": "Maintenance & updates", "Windows-Temp-Ordner öffnen": "Open Windows temp folder", "Alles auf Standard setzen": "Restore defaults", "Darstellung & Farbprofile": "Appearance & color profiles", "Hell-/Dunkelmodus": "Light/dark mode", "Dunkel": "Dark", "Hell": "Light", "Designsystem": "Design system", "Karten verschieben": "Arrange cards", "Im Modus erscheint auf jeder Karte ein klarer Ziehgriff. Ziehe Karten an ihre neue Position oder blende sie direkt aus.": "In this mode, each card has a drag handle. Drag cards to a new position or hide them.", "Schriftart": "Font", "Schriftgröße": "Font size", "Eigene Farben & Hintergrund": "Custom colors & background", "Akzentfarbe": "Accent color", "Hintergrundfarbe": "Background color", "Eigenes Hintergrundbild": "Custom background image", "Bild entfernen": "Remove image", "Tutorial erneut starten": "Restart tutorial", "Öffne eine Karte über den Pfeil, um ihre Inhalte einzeln ein- oder auszublenden.": "Open a card with its arrow to show or hide individual contents.", "Browser-Shortcuts": "Browser shortcuts", "Eigene Webseiten als Schnellzugriff auf dem Dashboard. Es sind bis zu 6 Shortcuts möglich.": "Add your favorite websites to the dashboard. You can add up to six shortcuts.", "Wetter-Ort": "Weather location", "Stadt, z. B. Berlin": "City, e.g. Berlin", "Speichern": "Save", "Systemwarnungen": "System alerts", "Aktiviere einzelne Warnungen und lege fest, ab welchem Wert sie im Dashboard erscheinen. Ein Hinweis bleibt sichtbar, bis der Messwert wieder unter den Grenzwert fällt.": "Enable alerts and set the threshold at which they appear on the dashboard. An alert stays visible until the value falls below its threshold.", "Nicht verfügbare Sensorwerte, etwa GPU-Temperatur oder VRAM, werden automatisch übersprungen.": "Unavailable sensor readings, such as GPU temperature or VRAM, are skipped automatically.",
  "DEINE INSTALLIERTEN SPIELE": "YOUR INSTALLED GAMES", "Schnellstarter": "App launcher", "Apps, Dateien oder Websites suchen...": "Search apps, files, or websites...", "Startmenü wird durchsucht...": "Searching the Start menu...", "Willkommen bei Sidekick": "Welcome to Sidekick", "Richte deinen Monitor in wenigen Sekunden ein. Alles lässt sich später in den Einstellungen ändern.": "Set up your monitor in seconds. You can change everything later in Settings.", "Design": "Theme", "Sidekick einrichten": "Set up Sidekick", "LETZTE MESSWERTE": "RECENT READINGS", "Werte seit dem Öffnen von Sidekick": "Readings since Sidekick opened", "Die nächsten vier Tage": "The next four days", "Mehr Wetterdetails auf wetter.com": "More weather details on wetter.com", "Tutorial überspringen": "Skip tutorial", "Weiter →": "Next →", "UPDATE VERFÜGBAR": "UPDATE AVAILABLE", "Neue Sidekick-Version": "New Sidekick version", "Später": "Later", "Release öffnen →": "Open release →",
  "Keine passenden Spiele.": "No matching games.", "Keine unterstützten Spiele gefunden.": "No supported games found.", "Bibliothek wird geladen...": "Loading game library...", "Starten": "Launch", "Wartet": "Waiting", "Kein Spiel aktiv": "No active game", "Spielerkennung bereit": "Game detection ready", "Aktiv": "Active", "Läuft": "Running", "Geschlossen": "Closed", "Getrennt": "Disconnected", "Verbunden": "Connected", "Nicht verfügbar": "Unavailable", "Fehler": "Error", "Keine Verbindung": "No connection", "Ort fehlt": "Location missing", "Wetter wird nicht abgerufen": "Weather is not being fetched", "Ort in den Einstellungen festlegen": "Set a location in Settings", "Stündlich heute": "Hourly today", "Heute": "Today", "Regen": "Rain", "Nieselregen": "Drizzle", "Bewölkt": "Cloudy", "Kopiere Text, um ihn hier zu merken.": "Copy text to save it here.", "Leeren": "Clear", "Nur während Sidekick geöffnet ist · bleibt lokal": "Only while Sidekick is open · stored locally", "Ausgabe": "Output", "Mikrofon": "Microphone", "Geräteauswahl": "Device selection", "Ausgabegerät": "Output device", "Mikrofon-Lautstärke": "Microphone volume", "Ausgabe stummschalten": "Mute output", "Ausgabe aktivieren": "Unmute output", "Mikrofon stummschalten": "Mute microphone", "Mikrofon aktivieren": "Unmute microphone", "Spotify geschlossen": "Spotify is closed", "Öffne Spotify für die Mediensteuerung": "Open Spotify to control playback", "Jetzt läuft": "Now playing", "Verlauf": "History", "CPU-Verlauf": "CPU history", "RAM-Verlauf": "RAM history", "GPU-Verlauf": "GPU history", "Messwertverlauf": "Metric history", "Schließen": "Close", "Öffnen": "Open", "Entfernen": "Remove", "Verbinden": "Connect", "Verbindung wird geprüft …": "Checking connection …", "Noch kein Key gespeichert": "No key saved yet", "Übersetzen": "Translate", "Text zum Übersetzen": "Text to translate", "Sprache automatisch erkennen": "Detect language automatically", "Neuer Chat": "New chat", "Chat löschen": "Delete chat", "Wobei kann ich dir helfen?": "How can I help?", "Frage etwas, lass dir einen Text erklären oder aktiviere die Websuche für aktuelle Informationen.": "Ask a question, get an explanation, or enable web search for current information.", "SideBot-Einstellungen": "SideBot settings", "Chatverläufe verwalten": "Manage chat history", "Alle Chatverläufe wurden gelöscht.": "All chat history has been deleted.", "Gedächtnis": "Memory", "Plugins & Skills": "Plugins & skills", "Datenschutz & Verhalten": "Privacy & behavior", "Hilfe": "Help", "Anpassen": "Customize", "Profil speichern": "Save profile", "Gespeicherte Profile": "Saved profiles", "Aktuelles Dashboard": "Current dashboard", "Name für dieses Layout": "Name this layout", "Profil im Spielmodus": "Game mode profile", "Aktuelles Dashboard behalten": "Keep current dashboard", "Wähle ein gespeichertes Kartenprofil, das Sidekick bei einem erkannten Spiel zeigt.": "Choose a saved card layout for Sidekick to use when a game is detected.",
};
Object.assign(englishUiText, {
  "Systemüberblick": "System overview", "Systemdaten": "System information", "Verfügbar": "Available", "Verbunden über Netzwerk": "Connected via network", "Empfang": "Download", "Versand": "Upload", "Schnittstelle": "Interface", "Netzwerk aktiv": "Network active", "Ping: nicht verfügbar": "Ping: unavailable", "Keine unterstützten Spiele gefunden.": "No supported games found.", "Spielton wird erkannt...": "Detecting game audio...", "Lautstärke des Spiels": "Game volume", "Spiellautstärke nicht verfügbar": "Game volume unavailable", "Spotify geöffnet": "Spotify is open", "Spotify geschlossen": "Spotify is closed", "Nicht verfügbar": "Unavailable", "Nicht verbunden": "Not connected", "Wird geladen …": "Loading …", "Lädt...": "Loading...", "Keine Daten": "No data", "Keine Geräte gefunden": "No devices found", "Keine Launcher-Verknüpfungen im Windows-Startmenü gefunden.": "No launcher shortcuts found in the Windows Start menu.", "Launcher werden gesucht …": "Searching for launchers …", "Links in den Einstellungen hinzufügen": "Add links in Settings", "Nur während Sidekick geöffnet ist · bleibt lokal": "Only while Sidekick is open · stored locally", "Windows meldet keine Geräteakkus. Manche Zubehörgeräte zeigen ihren Akkustand nur in der Hersteller-App.": "Windows does not report any device batteries. Some accessories only show battery status in their manufacturer's app.", "Zwischenablageverlauf gelöscht": "Clipboard history cleared", "Verlauf geleert": "History cleared", "Kopiere Text, um ihn hier zu merken.": "Copy text to save it here.", "Start fehlgeschlagen": "Launch failed", "Derzeit nicht verfügbar": "Currently unavailable", "Wetter-Ort speichern": "Save weather location", "Wetter wird nicht abgerufen": "Weather is not being fetched", "Ort fehlt": "Location missing", "Wetterdaten werden geladen …": "Loading weather data …", "Wettervorhersage": "Weather forecast", "Die nächsten drei Tage": "The next three days", "Die nächsten vier Tage": "The next four days", "Stündliche Daten derzeit nicht verfügbar.": "Hourly data is currently unavailable.", "Lege zuerst in den Einstellungen einen Wetter-Ort fest.": "Set a weather location in Settings first.", "H: --° · T: --°": "High: --° · Low: --°", "Keine Vorhersage verfügbar.": "No forecast available.", "Vier-Tage-Vorschau": "Four-day forecast", "Drei-Tage-Vorschau": "Three-day forecast", "Mehr Wetterdetails auf wetter.com": "More weather details on wetter.com", "Wetter wird geladen …": "Loading weather …", "Ausgabe aktivieren": "Unmute output", "Ausgabe stummschalten": "Mute output", "Mikrofon aktivieren": "Unmute microphone", "Mikrofon stummschalten": "Mute microphone", "Audio-Status nicht verfügbar": "Audio status unavailable", "Audio-Geräte werden geladen …": "Loading audio devices …", "Keine Audio-Geräte gefunden.": "No audio devices found.", "Ausgabegerät": "Output device", "Mikrofon": "Microphone", "Geräteauswahl": "Device selection", "Ausgabe": "Output", "Mikrofon-Lautstärke": "Microphone volume", "Spotify-Playlist": "Spotify playlist", "Playlist laden": "Load playlist", "Wiedergabe": "Playback", "Pause": "Pause", "Weiter": "Next", "Zurück": "Previous", "Lautstärke": "Volume", "Titel konnte nicht geladen werden.": "Could not load track.", "Bitte Spotify öffnen.": "Please open Spotify.", "App-Schnellstarter": "App launcher", "App-Favoriten": "App favorites", "Apps in den Einstellungen auswählen": "Choose apps in Settings", "Keine Apps ausgewählt": "No apps selected", "Öffne eine Karte über den Pfeil, um ihre Inhalte einzeln ein- oder auszublenden.": "Open a card with its arrow to show or hide individual contents.", "Karten anzeigen": "Show cards", "Kartenreihenfolge": "Card order", "Farbprofil": "Color profile", "FARBPROFIL": "COLOR PROFILE", "Das Profil stimmt Hintergrund, Karten, Akzentfarben und Dashboard-Details gemeinsam ab.": "This profile coordinates the background, cards, accent colors, and dashboard details.", "Fertig": "Done", "Abbrechen": "Cancel", "Zurücksetzen": "Reset", "Speichern": "Save", "Importieren": "Import", "Exportieren": "Export", "Datei auswählen": "Choose file", "Keine ausgewählt": "None selected", "Seit Sidekick geöffnet ist": "Since Sidekick opened", "Letzte Messwerte": "Recent readings", "Letzte Messungen": "Recent readings", "Noch keine Messwerte vorhanden.": "No readings yet.", "Keine Messwerte vorhanden.": "No readings available.", "Messwertverlauf": "Metric history", "Werte seit dem Öffnen von Sidekick": "Readings since Sidekick opened", "Tutorial": "Tutorial", "SIDEKICK KURZ ERKLÄRT": "SIDEKICK QUICK TOUR", "Dein System im Blick": "Your system at a glance", "Systemwerte auf einen Blick": "System stats at a glance", "SideBot und SideBrows": "SideBot and SideBrows", "Spiele und Launcher": "Games and launchers", "Menü & Layout": "Menu & layout", "Deine Apps": "Your apps", "Seite": "Page", "Weiter": "Next", "Zurück": "Back", "Überspringen": "Skip", "Einrichtung abgeschlossen": "Setup complete", "Willkommen": "Welcome", "Willkommen bei Sidekick": "Welcome to Sidekick", "Sprache": "Language", "Design": "Theme", "Mit Windows starten": "Start with Windows", "Tutorial überspringen": "Skip tutorial", "Später": "Later", "Release öffnen →": "Open release →", "Update-Prüfung derzeit nicht möglich.": "Unable to check for updates right now.", "Sidekick ist aktuell": "Sidekick is up to date", "Neue Version herunterladen": "Download new version", "Einstellungen wurden importiert.": "Settings imported.", "Import fehlgeschlagen": "Import failed", "Profil speichern": "Save profile", "Profil löschen": "Delete profile", "Aktuelles Dashboard": "Current dashboard", "Gespeicherte Profile": "Saved profiles", "Profil im Spielmodus": "Game mode profile", "Eigenes Gedächtnis": "Personal memory", "Titel, z. B. Sprache": "Title, e.g. language", "Info, die SideBot behalten soll": "Information for SideBot to remember", "An SideBot übertragen": "Share with SideBot", "API-Key lokal verschlüsselt gespeichert": "API key stored locally with encryption", "Noch kein Key gespeichert": "No key saved yet", "Ollama-Adresse": "Ollama URL", "Modell": "Model", "Anbieter": "Provider", "Verbindung testen": "Test connection", "Einstellungen speichern": "Save settings", "Neuer Chat": "New chat", "Chatverläufe": "Chat history", "Wobei kann ich dir helfen?": "How can I help?", "Schreibe eine Nachricht …": "Write a message …", "Websuche": "Web search", "Übersetzen": "Translate", "Text": "Text", "Quellsprache": "Source language", "Zielsprache": "Target language", "Sprache automatisch erkennen": "Detect language automatically", "Übersetzung läuft …": "Translating …", "Übersetzung fehlgeschlagen.": "Translation failed.", "Verbindung wird geprüft …": "Checking connection …", "Verbindung fehlgeschlagen.": "Connection failed.", "Ollama nicht erreichbar.": "Ollama is unreachable.", "Alle Chatverläufe wurden gelöscht.": "All chat history has been deleted.", "Chat löschen": "Delete chat", "Skill entfernen": "Remove skill", "Plugins & Skills": "Plugins & skills", "Datenschutz & Verhalten": "Privacy & behavior", "Hilfe": "Help", "Einstellungen zurücksetzen": "Reset settings", "Sidekick wurde auf die Standardeinstellungen zurückgesetzt.": "Sidekick settings have been restored to defaults.", "Windows-Temp-Ordner öffnen": "Open Windows temp folder", "Sidekick gefällt dir?": "Enjoying Sidekick?", "Unterstütze mich": "Support me", "Task-Manager öffnen": "Open Task Manager", "Fenster minimieren": "Minimize window", "Fenster schließen": "Close window", "Vorheriges Farbprofil": "Previous color profile", "Nächstes Farbprofil": "Next color profile", "Farben dieses Profils": "Colors in this profile", "Uhrzeit nach links": "Move clock left", "Uhrzeit nach rechts": "Move clock right", "Neuen Tab öffnen": "Open new tab", "Bereiche": "Sections", "Einstellungsgruppen": "Settings sections",
});
Object.assign(englishUiText, {
  "System & Allgemein": "System & general", "Darstellung": "Appearance", "Design & Schrift": "Design & typography", "Karten & Reihenfolge": "Cards & order", "Schnellzugriff": "Quick access", "Web & Wetter": "Web & weather", "Leistung": "Performance", "Leistung & Messung": "Performance & monitoring", "Messung & Spielmodus": "Monitoring & game mode", "Verbindungen": "Integrations", "Verbindungen & Datenschutz": "Integrations & privacy", "Warnungen": "Alerts", "Warnungen anpassen": "Configure alerts", "Systemwarnungen": "System alerts", "Schnellzugriffskarte unten links": "Quick access card at bottom left", "Füge einzelne Infos als Felder hinzu. Nur aktivierte Gedächtnisfelder werden an den KI-Anbieter übertragen.": "Add information as separate fields. Only enabled memory fields are sent to the AI provider.", "Gedächtnis löschen": "Clear memory", "Gedächtnis verwenden": "Use memory", "＋ Gedächtnisfeld hinzufügen": "＋ Add memory field", "Skill hinzufügen": "Add skill", "Alle Chatverläufe löschen": "Delete all chat history", "Chats bleiben lokal verschlüsselt auf diesem Windows-Benutzerkonto.": "Chats are encrypted locally for this Windows user account.", "Websuche-Plugin für alle Anbieter": "Web search plugin for all providers", "API-Schlüssel werden mit Windows-Benutzer-Verschlüsselung lokal gespeichert. Bei OpenAI/Gemini werden Nachrichten an den Anbieter gesendet; es können API-Kosten entstehen. Ollama läuft auf deinem PC, die Websuche sendet Suchbegriffe an DuckDuckGo.": "API keys are encrypted locally using Windows user protection. Messages are sent to OpenAI or Gemini and may incur API costs. Ollama runs on your PC; web searches send search terms to DuckDuckGo.", "Ollama benötigt keinen API-Key. Installiere Ollama über": "Ollama does not require an API key. Install Ollama from", ", starte die App und lade ein Modell. Für Qwen kannst du in PowerShell `ollama pull qwen2.5-coder:7b` ausführen. Die Standardadresse lautet `http://127.0.0.1:11434` und ist lokal auf deinem PC.": ", start the app, and download a model. For Qwen, run `ollama pull qwen2.5-coder:7b` in PowerShell. The default local address is `http://127.0.0.1:11434`.", ". Erstelle dort einen Gemini-Key und füge ihn hier ein.": ". Create a Gemini key there and paste it here.", ". Melde dich an, erstelle einen geheimen Key und füge ihn hier ein. API-Aufrufe können kostenpflichtig sein.": ". Sign in, create a secret key, and paste it here. API calls may incur charges.", "Wähle ein längeres Messintervall, wenn Sidekick beim Spielen möglichst wenig Ressourcen nutzen soll.": "Choose a longer refresh interval to minimize Sidekick's resource use while gaming.", "Aktualisiert CPU, GPU, RAM, Netzwerk und Systemdaten im gewählten Abstand. Bei erkanntem Spiel wird die Abfrage auf 30 Sekunden reduziert.": "Refreshes CPU, GPU, memory, network, and system data at the selected interval. When a game is detected, updates slow to once every 30 seconds.", "Die klassische Kopfleiste zeigt Einstellungen neben der Fenstersteuerung. Die Schnellzugriffskarte ersetzt beide rechten Menüs und bleibt fest unten links im Dashboard.": "The classic header places Settings beside the window controls. The quick access card replaces both right-side menus and stays fixed at the bottom left of the dashboard.", "Wenn aktiviert, wird der aktuelle Titel an Apple iTunes gesendet, um ein Cover zu finden. Standardmäßig aus.": "When enabled, the current track title is sent to Apple iTunes to find cover art. Off by default.", "Der eingegebene Ort wird für Wetterdaten an Open-Meteo gesendet. Es findet keine automatische Standortbestimmung statt.": "The entered location is sent to Open-Meteo for weather data. Your location is never detected automatically.", "Systemwerte, Gerätename und Zwischenablage werden nicht an den Sidekick-Entwickler übertragen. Einstellungen und Hintergrundbilder verschlüsselt Sidekick lokal mit dem Schutz deines Windows-Benutzerkontos; falls Windows das nicht bereitstellt, bleiben sie nur bis zum Beenden im Arbeitsspeicher. Sidekick fragt Updates bei GitHub ab und misst den Ping über Cloudflare. Wenn du einen Wetter-Ort einträgst, wird er an Open-Meteo gesendet. SideBrows überträgt Suchanfragen und besuchte Seiten an Google bzw. die jeweiligen Webseiten. Spotify-Titel werden nur bei aktiviertem Cover-Opt-in an Apple iTunes gesendet. Diese Anbieter sehen dabei die Verbindungsdaten deiner Internetverbindung. Sidekick hat keine eigene Telemetrie oder einen Server, der PC-Daten sammelt. HTTPS verschlüsselt die Verbindung zum jeweiligen Anbieter, aber nicht Ende-zu-Ende vor diesem Anbieter.": "System readings, device name, and clipboard contents are not sent to the Sidekick developer. Settings and wallpapers are encrypted locally using your Windows account; if Windows protection is unavailable, they stay in memory only until the app closes. Sidekick checks GitHub for updates and measures ping through Cloudflare. A weather location is sent to Open-Meteo. SideBrows sends searches and visited pages to Google or the relevant websites. Spotify track titles are sent to Apple iTunes only when cover lookup is enabled. These providers can see your internet connection data. Sidekick has no telemetry or server collecting PC data. HTTPS encrypts the connection to each provider, but does not provide end-to-end privacy from that provider.", "Ollama-Adresse": "Ollama address", "Gespeicherten Key löschen": "Delete saved key", "Noch nicht verbunden.": "Not connected yet.", "Suche nach einer neuen Version …": "Checking for a new version …", "Öffnet den Ordner mit temporären Dateien. Du kannst dort selbst auswählen, was du löschst.": "Opens the temporary files folder. You can choose which files to delete.", "Windows-Geräte": "Windows devices", "Akkus werden gesucht …": "Searching for batteries …", "GPU wird geladen": "Loading GPU", "Prozessor wird geladen": "Loading processor", "Wird erkannt …": "Detecting …", "Gerät": "Device", "FARBPROFIL": "COLOR PROFILE", "Spiel-Lautstärke": "Game volume", "Spotify-Lautstärke": "Spotify volume", "Musik und Podcasts": "Music and podcasts", "Ausgabegerät": "Output device", "Mikrofon-Lautstärke": "Microphone volume", "Keine Playlist geladen": "No playlist loaded", "Lautsprecher auswählen": "Select speakers", "Mikrofon auswählen": "Select microphone", "Eingabe": "Input", "Tägliche Vorhersage": "Daily forecast", "Stündlich heute": "Hourly today", "Mehr Wetterdetails auf wetter.com": "More weather details on wetter.com", "WETTER ·": "WEATHER ·", "H: --° · T: --°": "High: --° · Low: --°", "Fehler: ": "Error: ", "Keine Launcher-Verknüpfungen im Windows-Startmenü gefunden.": "No launcher shortcuts found in the Windows Start menu.", "Akkus werden gesucht …": "Searching for batteries …", "Launcher werden gesucht …": "Searching for launchers …", "Keine Audio-Geräte gefunden.": "No audio devices found.", "Sidekick-Updates prüfen": "Check for Sidekick updates", "Update-Prüfung derzeit nicht möglich.": "Unable to check for updates right now.", "Noch keine Messwerte vorhanden.": "No readings yet.", "Werte seit dem Öffnen von Sidekick": "Readings since Sidekick opened.", "Dein zweiter Bildschirm": "Your second screen", "DEIN ZWEITER BILDSCHIRM": "YOUR SECOND SCREEN", "DEINE INSTALLIERTEN SPIELE": "YOUR INSTALLED GAMES", "SIDEKICK KURZ ERKLÄRT · 1/5": "SIDEKICK QUICK TOUR · 1/5", "SIDEKICK KURZ ERKLÄRT": "SIDEKICK QUICK TOUR", "Tutorial überspringen": "Skip tutorial", "Weiter →": "Next →", "Zurück": "Back", "Später": "Later", "Release öffnen →": "Open release →", "Update-Prüfung derzeit nicht möglich.": "Unable to check for updates right now.", "Die nächsten drei Tage": "The next three days", "Vier-Tage-Vorschau": "Four-day forecast", "Drei-Tage-Vorschau": "Three-day forecast", "Mehr Wetterdetails auf wetter.com": "More weather details on wetter.com", "Alle Chatverläufe wurden gelöscht.": "All chat history has been deleted.", "Verbindung fehlgeschlagen.": "Connection failed.", "Übersetzung läuft …": "Translating …", "Übersetzung fehlgeschlagen.": "Translation failed.", "Ollama nicht erreichbar.": "Ollama is unreachable.", "Neuen Tab öffnen": "Open new tab", "Farbprofil": "Color profile", "Fertig": "Done", "Abbrechen": "Cancel", "Zurücksetzen": "Reset", "Datei auswählen": "Choose file", "Keine ausgewählt": "None selected", "Fehler": "Error", "Keine Verbindung": "No connection", "Wetter wird nicht abgerufen": "Weather is not being fetched", "Ort fehlt": "Location missing", "Ort in den Einstellungen festlegen": "Set a location in Settings", "Startmenü wird durchsucht...": "Searching the Start menu...", "Spielebibliothek": "Game library", "Wartet": "Waiting", "Kein Spiel aktiv": "No active game", "Spielerkennung bereit": "Game detection ready", "Öffne Spotify für die Mediensteuerung": "Open Spotify to control playback", "Leeren": "Clear", "Nur während Sidekick geöffnet ist · bleibt lokal": "Only while Sidekick is open · stored locally", "Kopiere Text, um ihn hier zu merken.": "Copy text to save it here.", "Wobei kann ich dir helfen?": "How can I help?", "Schreibe eine Nachricht …": "Write a message …", "Anbieter": "Provider", "Modell": "Model", "Verbindung testen": "Test connection", "Einstellungen speichern": "Save settings", "Neuer Chat": "New chat", "Chat löschen": "Delete chat", "Plugins & Skills": "Plugins & skills", "Datenschutz & Verhalten": "Privacy & behavior", "Hilfe": "Help", "Gedächtnis": "Memory", "Öffnen": "Open", "Schließen": "Close", "Entfernen": "Remove", "Verbinden": "Connect", "Speichern": "Save", "Importieren": "Import", "Exportieren": "Export", "Einstellungen wurden importiert.": "Settings imported.", "Import fehlgeschlagen": "Import failed", "Sidekick wurde auf die Standardeinstellungen zurückgesetzt.": "Sidekick settings were restored to defaults.", "Akzentfarbe": "Accent color", "Hintergrundfarbe": "Background color", "Eigenes Hintergrundbild": "Custom background image", "Schriftart": "Font", "Schriftgröße": "Font size", "Systemwarnungen": "System alerts", "Leistung & Messung": "Performance & monitoring", "Verbindungen & Datenschutz": "Integrations & privacy", "Updates & Wartung": "Updates & maintenance", "System & Allgemein": "System & general", "Karten & Reihenfolge": "Cards & order", "Design & Schrift": "Design & typography", "Wetter-Ort": "Weather location", "Wetter wird nicht abgerufen": "Weather is not being fetched", "Desktop-Verknüpfung erstellen": "Create desktop shortcut", "Profil speichern": "Save profile", "Gespeicherte Profile": "Saved profiles", "Profil im Spielmodus": "Game mode profile", "Aktuelles Dashboard": "Current dashboard", "Name für dieses Layout": "Name this layout", "Alles auf Standard setzen": "Restore defaults", "Update verfügbar": "Update available", "Neue Sidekick-Version": "New Sidekick version", "Unterstütze mich": "Support me", "Sidekick gefällt dir?": "Enjoying Sidekick?", "Fenster minimieren": "Minimize window", "Schließen": "Close", "Bereiche öffnen": "Open sections", "Einstellungen öffnen": "Open settings", "Fenstersteuerung": "Window controls", "Uhrzeit nach links": "Move clock left", "Uhrzeit nach rechts": "Move clock right", "Vorheriges Farbprofil": "Previous color profile", "Nächstes Farbprofil": "Next color profile", "Farben dieses Profils": "Colors in this profile", "Tutorial erneut starten": "Restart tutorial", "SideBot-Einstellungen": "SideBot settings", "Unterstützung": "Support", "Menü & Layout": "Menu & layout", "Deine Apps": "Your apps", "Spiele und Launcher": "Games and launchers", "SideBot und SideBrows": "SideBot and SideBrows", "Systemwerte auf einen Blick": "System stats at a glance", "Dein System im Blick": "Your system at a glance", "Ersteinrichtung": "Initial setup", "Sidekick einrichten": "Set up Sidekick", "Willkommen bei Sidekick": "Welcome to Sidekick", "Richte deinen Monitor in wenigen Sekunden ein. Alles lässt sich später in den Einstellungen ändern.": "Set up your monitor in seconds. You can change everything later in Settings.", "Design": "Theme", "Sprache": "Language", "Allgemein": "General", "Darstellung": "Appearance", "Warnungen": "Alerts", "Leistung": "Performance", "Verbindungen": "Integrations", "Updates": "Updates", "Systemwarnung": "System alert", "Schnellzugriff & Wetter": "Quick access & weather", "Rechtes Menü": "Right-side menu", "Hamburgermenü": "Hamburger menu", "Klassische Kopfleiste": "Classic header", "Automatischen Spielmodus aktivieren": "Enable automatic game mode", "Karten verschieben": "Arrange cards", "Browser-Shortcuts": "Browser shortcuts", "Eigene Webseiten als Schnellzugriff auf dem Dashboard. Es sind bis zu 6 Shortcuts möglich.": "Add your favorite websites to the dashboard. Up to six shortcuts are supported.", "Apps suchen": "Scan apps", "Bis zu sechs Apps vom PC als Dashboard-Kacheln speichern.": "Save up to six PC apps as dashboard tiles.", "WETTER": "WEATHER", "ARBEITSSPEICHER": "MEMORY", "NETZWERK": "NETWORK", "GRAFIK": "GRAPHICS", "AKTIVES SPIEL": "ACTIVE GAME", "SPEICHER": "STORAGE", "ZWISCHENABLAGE": "CLIPBOARD", "AKKUS": "BATTERIES", "BROWSER-SHORTCUTS": "WEB SHORTCUTS", "Schnellstarter": "App launcher", "Apps, Dateien oder Websites suchen...": "Search apps, files, or websites...", "Taskmanager": "Task Manager", "Stil ändern": "Change style", "WETTER · ORT": "WEATHER · LOCATION", "Heute": "Today", "Regen": "Rain", "Nieselregen": "Drizzle", "Bewölkt": "Cloudy", "Verfügbar": "Available", "Verbunden": "Connected", "Getrennt": "Disconnected", "Läuft": "Running", "Geschlossen": "Closed", "Aktiv": "Active", "Nicht verfügbar": "Unavailable", "Mikrofon": "Microphone", "Ausgabe": "Output", "Einstellungen": "Settings", "Übersetzen": "Translate", "Websuche": "Web search", "Chatverläufe": "Chat history", "App-Favoriten": "App favorites", "Kopiere Text, um ihn hier zu merken.": "Copy text to save it here.", "Wetter wird geladen …": "Loading weather …", "Wird erkannt …": "Detecting …", "Lädt...": "Loading...", "Starten": "Launch", "Wartet": "Waiting", "Werte seit dem Öffnen von Sidekick": "Readings since Sidekick opened", "Fertig": "Done", "Senden": "Send", "Abbrechen": "Cancel", "Schließen": "Close", "Öffnen": "Open", "Audio-Status nicht verfügbar": "Audio status unavailable", "Spotify geschlossen": "Spotify is closed", "Lautstärke": "Volume", "Stumm": "Mute", "Taskmanager öffnen": "Open Task Manager", "Systemübersicht": "System overview", "UHR": "CLOCK", "Wetter": "Weather", "Spielebibliothek": "Game library", "App-Schnellstarter": "App launcher",
});
Object.assign(englishUiText, {
  "Klar": "Clear", "Überwiegend klar": "Mainly clear", "Bewölkt": "Cloudy", "Neblig": "Foggy", "Nieselregen": "Drizzle", "Regen": "Rain", "Schnee": "Snow", "Gewitter": "Thunderstorm", "Wetter": "Weather", "Wird erkannt …": "Detecting …", "Prozessor wird geladen": "Loading processor", "GPU wird geladen": "Loading GPU", "RAM-Verlauf": "Memory history", "ARBEITSSPEICHER": "MEMORY", "Verfügbar": "Available", "Empfang": "Download", "Versand": "Upload", "Verbunden über Netzwerk": "Connected via network", "Netzwerk aktiv": "Network active", "Schnittstelle": "Interface", "Ping: nicht verfügbar": "Ping: unavailable", "Gerät": "Device", "Version": "Version", "Architektur": "Architecture", "Plattform": "Platform", "Laufzeit": "Uptime", "Temperatur": "Temperature", "VRAM genutzt": "VRAM used", "VRAM gesamt": "Total VRAM", "Taktrate": "Clock speed", "Spielerkennung bereit": "Game detection ready", "Kein Spiel aktiv": "No active game", "Spiel-Lautstärke": "Game volume", "Lautstärke des Spiels": "Game volume", "Spiellautstärke nicht verfügbar": "Game volume unavailable", "Schnittstelle: WLAN": "Interface: Wi-Fi", "Ort fehlt": "Location missing", "Wetter wird nicht abgerufen": "Weather is not being fetched", "Ort in den Einstellungen festlegen": "Set a location in Settings", "Startmenü wird geladen …": "Loading Start menu …", "Startmenü wird durchsucht...": "Searching the Start menu...", "Seite": "Page", "Wobei kann ich dir helfen?": "How can I help?", "Frage etwas, lass dir einen Text erklären oder aktiviere die Websuche für aktuelle Informationen.": "Ask a question, get an explanation, or enable web search for current information.", "Einstellungen": "Settings", "Allgemein": "General", "Sprache & Leistung": "Language & performance", "System & Allgemein": "System & general", "Dashboard-Karten": "Dashboard cards", "Schnellzugriff & Wetter": "Quick access & weather", "Schnellzugriff": "Quick access", "Updates": "Updates", "Wartung & Updates": "Maintenance & updates", "Wartung & Updates": "Maintenance & updates", "Datenschutz & Netzwerk": "Privacy & network", "Geräteauswahl": "Device selection", "Ausgabegerät": "Output device", "Mikrofon-Lautstärke": "Microphone volume", "Verlauf": "History", "CPU-Verlauf": "CPU history", "RAM-Verlauf": "Memory history", "GPU-Verlauf": "GPU history", "Systemübersicht": "System overview", "Bitte einen Ort mit 2 bis 80 Zeichen angeben.": "Enter a location between 2 and 80 characters.", "Für den eingegebenen Ort wurde kein Ergebnis gefunden.": "No results were found for that location.", "Keine Wetterdaten verfügbar.": "No weather data available.", "Batteries": "Batteries", "Nicht verfügbar": "Unavailable", "Unterstütze mich": "Support me", "Sidekick gefällt dir?": "Enjoying Sidekick?", "Drei-Tage-Vorschau": "Three-day forecast", "Vier-Tage-Vorschau": "Four-day forecast", "Die nächsten drei Tage": "The next three days", "Die nächsten vier Tage": "The next four days", "Heute": "Today", "Morgen": "Tomorrow", "Übermorgen": "The day after tomorrow", "Fehler": "Error", "Keine passenden Spiele.": "No matching games.", "Keine Audio-Geräte gefunden.": "No audio devices found.", "Verbindung fehlgeschlagen.": "Connection failed.", "Verbindung wird geprüft …": "Checking connection …", "API-Key lokal verschlüsselt gespeichert": "API key stored locally with encryption", "Noch kein Key gespeichert": "No key saved yet", "Ollama nicht erreichbar.": "Ollama is unreachable.", "Verbindung testen": "Test connection", "Einstellungen speichern": "Save settings", "Neuer Chat": "New chat", "Chat löschen": "Delete chat", "Plugins & Skills": "Plugins & skills", "Datenschutz & Verhalten": "Privacy & behavior", "Hilfe": "Help", "Alle Chatverläufe löschen": "Delete all chat history", "Alle Chatverläufe wurden gelöscht.": "All chat history has been deleted.", "Gedächtnis verwenden": "Use memory", "Gedächtnis löschen": "Clear memory", "Skill hinzufügen": "Add skill", "Skill entfernen": "Remove skill", "Übersetzen": "Translate", "Sprache automatisch erkennen": "Detect language automatically", "Übersetzung läuft …": "Translating …", "Übersetzung fehlgeschlagen.": "Translation failed.", "API-Schlüssel werden mit Windows-Benutzer-Verschlüsselung lokal gespeichert. Bei OpenAI/Gemini werden Nachrichten an den Anbieter gesendet; es können API-Kosten entstehen. Ollama läuft auf deinem PC, die Websuche sendet Suchbegriffe an DuckDuckGo.": "API keys are encrypted locally using Windows user protection. Messages are sent to OpenAI or Gemini and may incur API costs. Ollama runs on your PC; web searches send search terms to DuckDuckGo.", "Chats bleiben lokal verschlüsselt auf diesem Windows-Benutzerkonto.": "Chats are encrypted locally for this Windows user account.", "Zurücksetzen": "Reset", "Speichern": "Save", "Importieren": "Import", "Exportieren": "Export", "Fertig": "Done", "Abbrechen": "Cancel", "Entfernen": "Remove", "Öffnen": "Open", "Schließen": "Close", "Ändern": "Change", "Später": "Later", "Release öffnen →": "Open release →", "Update verfügbar": "Update available", "Neue Sidekick-Version": "New Sidekick version", "Tutorial überspringen": "Skip tutorial", "Weiter →": "Next →", "Sidekick einrichten": "Set up Sidekick", "Willkommen bei Sidekick": "Welcome to Sidekick", "Richte deinen Monitor in wenigen Sekunden ein. Alles lässt sich später in den Einstellungen ändern.": "Set up your monitor in seconds. You can change everything later in Settings.", "DEIN ZWEITER BILDSCHIRM": "YOUR SECOND SCREEN", "DEINE INSTALLIERTEN SPIELE": "YOUR INSTALLED GAMES", "SIDEKICK KURZ ERKLÄRT · 1/5": "SIDEKICK QUICK TOUR · 1/5", "LAYOUT PROFILE": "LAYOUT PROFILE", "FARBPROFIL": "COLOR PROFILE", "WETTER ·": "WEATHER ·", "APP-SCHNELLSTARTER": "APP LAUNCHER", "BROWSER-SHORTCUTS": "WEB SHORTCUTS", "SPEICHER": "STORAGE", "ARBEITSSPEICHER": "MEMORY", "AKTIVES SPIEL": "ACTIVE GAME", "AKKUS": "BATTERIES", "ZWISCHENABLAGE": "CLIPBOARD", "WETTER": "WEATHER", "GRAFIK": "GRAPHICS", "NETZWERK": "NETWORK", "Schnellstarter": "App launcher", "Apps, Dateien oder Websites suchen...": "Search apps, files, or websites...", "Spiele suchen...": "Search games...", "Spielbibliothek": "Game library", "Wähle ein gespeichertes Kartenprofil, das Sidekick bei einem erkannten Spiel zeigt.": "Choose a saved card layout for Sidekick to use when a game is detected.", "Die nächsten vier Tage": "The next four days", "Mehr Wetterdetails auf wetter.com": "More weather details on wetter.com", "Kopiere Text, um ihn hier zu merken.": "Copy text to save it here.", "Keine Launcher-Verknüpfungen im Windows-Startmenü gefunden.": "No launcher shortcuts found in the Windows Start menu.", "Windows meldet keine Geräteakkus. Manche Zubehörgeräte zeigen ihren Akkustand nur in der Hersteller-App.": "Windows does not report any device batteries. Some accessories only show battery status in their manufacturer's app.", "Noch keine Messwerte vorhanden.": "No readings yet.", "Ort in den Einstellungen festlegen": "Set a location in Settings", "Wind -- km/h": "Wind -- km/h", "H: --° · T: --°": "High: --° · Low: --°", "Schreibe eine Nachricht …": "Write a message …", "Text zum Übersetzen": "Text to translate", "Ziel-Playlist": "Target playlist", "Erst Spotify verbinden": "Connect Spotify first", "Desktop-Verknüpfung erstellen": "Create desktop shortcut", "Karten verschieben": "Arrange cards", "Schriftart": "Font", "Schriftgröße": "Font size", "Hell-/Dunkelmodus": "Light/dark mode", "Darstellung & Farbprofile": "Appearance & color profiles", "Eigenes Hintergrundbild": "Custom background image", "Alles auf Standard setzen": "Restore defaults", "Karten anzeigen": "Show cards", "Kartenreihenfolge": "Card order", "Aktiviere einzelne Warnungen und lege fest, ab welchem Wert sie im Dashboard erscheinen. Ein Hinweis bleibt sichtbar, bis der Messwert wieder unter den Grenzwert fällt.": "Enable alerts and set the threshold at which they appear on the dashboard. An alert stays visible until the value falls below its threshold.", "Nicht verfügbare Sensorwerte, etwa GPU-Temperatur oder VRAM, werden automatisch übersprungen.": "Unavailable sensor readings, such as GPU temperature or VRAM, are skipped automatically.", "Im Modus erscheint auf jeder Karte ein klarer Ziehgriff. Ziehe Karten an ihre neue Position oder blende sie direkt aus.": "In this mode, each card has a drag handle. Drag cards to a new position or hide them.", "Fenster schließen": "Close window", "Fenster minimieren": "Minimize window", "Uhrzeit nach links": "Move clock left", "Uhrzeit nach rechts": "Move clock right", "Neuen Tab öffnen": "Open new tab",
});
Object.assign(englishUiText, {
  "Kein Spiel aktiv": "No active game", "Spielerkennung bereit": "Game detection ready", "Wartet": "Waiting", "Spotify bereit": "Spotify ready", "Spotify geschlossen": "Spotify is closed", "Öffne Spotify für die Mediensteuerung": "Open Spotify to control playback", "Läuft": "Playing", "Geschlossen": "Closed", "GERÄTEAUSWAHL": "DEVICE SELECTION", "Geräteauswahl": "Device selection", "Verbunden über WLAN": "Connected via Wi-Fi", "Verbunden über LAN": "Connected via LAN", "Verbunden über Netzwerk": "Connected via network", "Schnittstelle: WLAN": "Interface: Wi-Fi", "Schnittstelle: LAN": "Interface: LAN", "Bei „Beide“ zeigt die Grafik-Karte zwei GPUs nebeneinander.": "Select “Both” to show two GPUs side by side.", "Bei „Beide“ zeigt die Grafikkarte zwei GPUs nebeneinander.": "Select “Both” to show two GPUs side by side.", "Beide Grafikkarten": "Both graphics cards", "Beide GPUs": "Both GPUs", "Automatisch erkannte Grafikkarte": "Automatically detected graphics card", "Automatisch": "Automatic", "Spotify-Lautstärke": "Spotify volume", "Spotify-Lautstärke angepasst.": "Spotify volume adjusted.", "Spotify-Lautstärke nicht verfügbar.": "Spotify volume unavailable.", "Temperatur": "Temperature", "Verfügbar": "Available", "Empfang": "Download", "Versand": "Upload", "Architektur": "Architecture", "Plattform": "Platform", "Laufzeit": "Uptime", "Gerät": "Device", "Ausgabegerät": "Output device", "Mikrofon": "Microphone", "Ausgabe": "Output", "H: --° · T: --°": "High: --° · Low: --°", "Ort in den Einstellungen festlegen": "Set a location in Settings", "Ort fehlt": "Location missing", "Wetter wird nicht abgerufen": "Weather is not being fetched", "Überwiegend klar": "Mainly clear", "Klar": "Clear", "Neblig": "Foggy", "Nieselregen": "Drizzle", "Bewölkt": "Cloudy", "Regen": "Rain", "Schnee": "Snow", "Gewitter": "Thunderstorm", "Wetter": "Weather", "Wetter wird geladen …": "Loading weather …", "Schnittstelle": "Interface", "Ping: nicht verfügbar": "Ping: unavailable", "Audio-Status nicht verfügbar": "Audio status unavailable", "Launcher werden gesucht …": "Searching for launchers …", "Keine Launcher-Verknüpfungen im Windows-Startmenü gefunden.": "No launcher shortcuts found in the Windows Start menu.", "Kein Titel": "No title", "Spotify geöffnet": "Spotify is open", "Spotify geschlossen": "Spotify is closed", "Verlauf": "History", "CPU-Verlauf": "CPU history", "RAM-Verlauf": "Memory history", "GPU-Verlauf": "GPU history",
});
Object.assign(englishUiText, {
  "Dashboard-Karten": "Dashboard cards", "Öffne eine Karte über den Pfeil, um ihre Inhalte einzeln ein- oder auszublenden.": "Open a card with its arrow to show or hide individual contents.",
  "Arbeitsspeicher": "Memory", "Netzwerk": "Network", "Grafik": "Graphics", "Aktives Spiel": "Active game", "Spotify": "Spotify", "System": "System", "Speicher": "Storage", "Browser-Shortcuts": "Browser shortcuts", "App-Schnellstarter": "App launcher", "Wetter": "Weather", "Audio": "Audio", "Schnellzugriff": "Quick access", "Geräteakkus": "Device batteries", "Zwischenablage": "Clipboard",
  "Auslastung": "Usage", "Prozessorname": "Processor name", "Kern-Auslastung": "Per-core usage", "Temperatur": "Temperature", "Belegung": "In use", "Verfügbarer Speicher": "Available memory", "Empfang und Versand": "Download and upload", "Verbindungsdetails": "Connection details", "Grafikkartenname": "Graphics card name", "VRAM genutzt": "VRAM used", "VRAM gesamt": "Total VRAM", "Taktrate": "Clock speed", "Aktuelles Wetter": "Current weather", "Ort und Meldung": "Location and status", "Temperaturbereich und Wind": "Temperature range and wind", "Spielebibliothek": "Game library", "Launcher": "Launchers", "Titel und Interpret": "Track and artist", "Steuerung": "Controls", "Profil und Status": "Profile and status", "Systeminformationen": "System information", "Laufwerke": "Drives", "Webseiten": "Websites", "App-Kacheln": "App tiles", "Geräte und Akkustände": "Devices and battery levels", "Kopierte Texte": "Copied text", "Datenschutzhinweis": "Privacy notice", "Ausgabe": "Output", "Mikrofon": "Microphone", "Geräteauswahl": "Device selection", "Für diese Karte gibt es keine einzelnen Anzeigefelder.": "This card has no individual display options.", "Warnen ab": "Alert above",
  "CPU-Auslastung": "CPU usage", "Hohe Prozessorlast": "High processor load", "GPU-Temperatur": "GPU temperature", "Hohe Grafikkartentemperatur": "High graphics card temperature", "VRAM-Auslastung": "VRAM usage", "Knapp werdender Grafikspeicher": "Low graphics memory", "Arbeitsspeicher (RAM)": "Memory (RAM)", "Knapp werdender Arbeitsspeicher": "Low available memory", "Datenträger": "Disk", "Fast vollständig belegter Speicherplatz": "Disk is almost full", "Grenzwert": "Threshold", "Warnen ab": "Alert above",
  "Systemwarnungen": "System alerts", "Aktiviere einzelne Warnungen und lege fest, ab welchem Wert sie im Dashboard erscheinen. Ein Hinweis bleibt sichtbar, bis der Messwert wieder unter den Grenzwert fällt.": "Enable individual alerts and choose the threshold at which they appear on the dashboard. An alert stays visible until the reading falls below its threshold.", "Nicht verfügbare Sensorwerte, etwa GPU-Temperatur oder VRAM, werden automatisch übersprungen.": "Unavailable sensor readings, such as GPU temperature or VRAM, are skipped automatically.",
  "Integrationen & Datenschutz": "Integrations & privacy", "Verbindungen & Datenschutz": "Integrations & privacy", "Datenschutz & Netzwerk": "Privacy & network", "Spotify-Playlist": "Spotify playlist", "Spotify Client-ID": "Spotify client ID", "Client-ID aus dem Spotify Developer Dashboard": "Client ID from the Spotify Developer Dashboard", "Lege im ": "Create an app in the ", " eine App an und registriere diese Redirect-URI: ": " and register this redirect URI: ", ". Danach verbindest du dein Spotify-Konto. Die Client-ID ist öffentlich; dein Zugriffstoken wird lokal verschlüsselt gespeichert. Im Personal-Tier benötigt das Entwicklerkonto Premium; die App kann bis zu fünf Spotify-Nutzer autorisieren. Sidekick zeigt nur eigene oder kollaborative Playlists an, die du bearbeiten kannst.": ". Then connect your Spotify account. The client ID is public; your access token is encrypted and stored locally. The developer account needs Premium for the Spotify personal tier, which allows up to five Spotify users. Sidekick only shows playlists you own or can edit collaboratively.", "Mit Spotify verbinden": "Connect to Spotify", "Verbindung trennen": "Disconnect", "Ziel-Playlist": "Target playlist", "Erst Spotify verbinden": "Connect Spotify first", "Noch nicht verbunden.": "Not connected yet.", "Die Client-ID wurde geändert. Verbinde Spotify mit dieser Client-ID erneut.": "The client ID changed. Reconnect Spotify using this client ID.", "Der gespeicherten Spotify-Freigabe fehlen Rechte für Playlists": "The saved Spotify authorization is missing playlist permissions", "Klicke auf „Spotify-Freigabe erneuern“ und bestätige die angeforderten Rechte.": "Click “Renew Spotify authorization” and approve the requested permissions.", "Spotify öffnet sich im Standardbrowser. Gib die Freigabe und kehre hierher zurück …": "Spotify will open in your default browser. Approve access, then return here …", "Spotify-Verbindung konnte nicht geprüft werden.": "Could not check the Spotify connection.", "Wähle zuerst in den Einstellungen eine Ziel-Playlist aus.": "First choose a target playlist in Settings.", "Installierte Modelle laden": "Load installed models", "Konnte nicht geladen werden.": "Could not be loaded.", "Noch kein Spielton erkannt": "No game audio detected yet", "Lautstärke des Spiels": "Game volume", "Spiellautstärke nicht verfügbar": "Game volume unavailable", "Spielton wird erkannt...": "Detecting game audio...", "Lautstärke des Spiels konnte nicht geändert werden": "Could not change game volume", "Spotify-Lautstärke wird angepasst …": "Adjusting Spotify volume …", "Spotify-Lautstärke angepasst.": "Spotify volume adjusted.", "Spotify-Lautstärke nicht verfügbar.": "Spotify volume unavailable.", "Playlist auswählen …": "Choose a playlist …", "Keine Playlist geladen": "No playlist loaded",
  "Systemwerte, Gerätename und Zwischenablage werden nicht an den Sidekick-Entwickler übertragen. Einstellungen und Hintergrundbilder verschlüsselt Sidekick lokal mit dem Schutz deines Windows-Benutzerkontos; falls Windows das nicht bereitstellt, bleiben sie nur bis zum Beenden im Arbeitsspeicher. Sidekick fragt Updates bei GitHub ab und misst den Ping über Cloudflare. Wenn du einen Wetter-Ort einträgst, wird er an Open-Meteo gesendet. SideBrows überträgt Suchanfragen und besuchte Seiten an Google bzw. die jeweiligen Webseiten. Spotify-Titel werden nur bei aktiviertem Cover-Opt-in an Apple iTunes gesendet. Diese Anbieter sehen dabei die Verbindungsdaten deiner Internetverbindung. Sidekick hat keine eigene Telemetrie oder einen Server, der PC-Daten sammelt. HTTPS verschlüsselt die Verbindung zum jeweiligen Anbieter, aber nicht Ende-zu-Ende vor diesem Anbieter.": "System readings, device name, and clipboard contents are not sent to the Sidekick developer. Settings and background images are encrypted locally using your Windows account protection; if Windows does not provide it, they remain in memory only until the app closes. Sidekick checks GitHub for updates and measures ping through Cloudflare. If you enter a weather location, it is sent to Open-Meteo. SideBrows sends searches and visited pages to Google or the respective websites. Spotify track names are sent to Apple iTunes only when artwork lookup is enabled. These providers can see your internet connection data. Sidekick has no telemetry or server that collects PC data. HTTPS encrypts the connection to each provider, but it does not provide end-to-end encryption from that provider.",
  "Eigene Webseiten als Schnellzugriff auf dem Dashboard. Es sind bis zu 6 Shortcuts möglich.": "Add your favorite websites to the dashboard. You can add up to six shortcuts.", "+ Hinzufügen": "+ Add", "Name, z. B. YouTube": "Name, e.g. YouTube", "Adresse, z. B. youtube.com": "Address, e.g. youtube.com", "Shortcut-Name": "Shortcut name", "Webadresse": "Web address", "Shortcut entfernen": "Remove shortcut", "App-Favoriten": "App favorites", "Bis zu sechs Apps vom PC als Dashboard-Kacheln speichern.": "Save up to six PC apps as dashboard tiles.", "Der eingegebene Ort wird für Wetterdaten an Open-Meteo gesendet. Es findet keine automatische Standortbestimmung statt.": "The location you enter is sent to Open-Meteo for weather data. Sidekick does not detect your location automatically.",
  "Dein KI-Assistent": "Your AI assistant", "SIDEKICK KI": "SIDEKICK AI", "SIDE BOT": "SIDE BOT", "ANPASSUNG": "SETTINGS", "Neuer Chat": "New chat", "CHATVERLÄUFE": "CHAT HISTORY", "Wobei kann ich dir helfen?": "How can I help?", "Frage etwas, lass dir einen Text erklären oder aktiviere die Websuche für aktuelle Informationen.": "Ask a question, get an explanation, or enable web search for current information.", "Einfach erklären": "Explain simply", "Programmierhilfe": "Coding help", "Lernhilfe": "Study help", "Bisheriges Gedächtnis": "Previous memory", "An SideBot übertragen": "Share with SideBot", "Titel, z. B. Sprache": "Title, e.g. language", "Info, die SideBot behalten soll": "Information for SideBot to remember", "Titel des Gedächtnisfeldes": "Memory field title", "Inhalt des Gedächtnisfeldes": "Memory field content", "Entfernen": "Remove", "Skill entfernen": "Remove skill", "Anbieter": "Provider", "Verbindung testen": "Test connection", "API-Key lokal verschlüsselt gespeichert": "API key stored locally with encryption", "Noch kein Key gespeichert": "No key saved yet", "Gespeicherten Key löschen": "Delete saved key", "Modell": "Model", "Key erstellen: ": "Create a key: ", ". Melde dich an, erstelle einen geheimen Key und füge ihn hier ein. API-Aufrufe können kostenpflichtig sein.": ". Sign in, create a secret key, and paste it here. API calls may incur charges.", ". Erstelle dort einen Gemini-Key und füge ihn hier ein.": ". Create a Gemini key there and paste it here.", "Google AI Studio": "Google AI Studio", "OpenAI API-Key-Seite": "OpenAI API key page", "Ollama benötigt keinen API-Key. Installiere Ollama über": "Ollama does not require an API key. Install Ollama from", ", starte die App und lade ein Modell. Für Qwen kannst du in PowerShell `ollama pull qwen2.5-coder:7b` ausführen. Die Standardadresse lautet `http://127.0.0.1:11434` und ist lokal auf deinem PC.": ", start the app, and download a model. For Qwen, run `ollama pull qwen2.5-coder:7b` in PowerShell. Its default address, `http://127.0.0.1:11434`, is local to your PC.", "Ollama-Adresse": "Ollama address", "Installierte Modelle laden": "Load installed models", "Datenschutz & Verhalten": "Privacy & behavior", "Eigene Anweisungen": "Custom instructions", "Wie soll SideBot antworten?": "How should SideBot respond?", "Gedächtnis verwenden": "Use memory", "Füge einzelne Infos als Felder hinzu. Nur aktivierte Gedächtnisfelder werden an den KI-Anbieter übertragen.": "Add information as separate fields. Only enabled memory fields are sent to the AI provider.", "＋ Gedächtnisfeld hinzufügen": "＋ Add memory field", "Gedächtnis löschen": "Clear memory", "Plugins & Skills": "Plugins & skills", "Websuche-Plugin für alle Anbieter": "Web search plugin for all providers", "Eigener Skill": "Custom skill", "Anweisung für SideBot": "Instructions for SideBot", "Skill hinzufügen": "Add skill", "Chatverläufe verwalten": "Manage chat history", "Chats bleiben lokal verschlüsselt auf diesem Windows-Benutzerkonto.": "Chats are encrypted locally for this Windows user account.", "Alle Chatverläufe löschen": "Delete all chat history", "Einstellungen speichern": "Save settings", "SideBot-Einstellungen": "SideBot settings", "Ollama nutzt SideBots DuckDuckGo-Websuche": "Ollama uses SideBot's DuckDuckGo web search", "Websuche des gewählten Cloud-Anbieters": "Web search from the selected cloud provider", "Keine installierten Ollama-Modelle gefunden.": "No installed Ollama models found.", "SideBot-Daten konnten nicht gespeichert werden.": "Could not save SideBot data.", "SideBot-Speicher konnte nicht geöffnet werden.": "Could not open SideBot storage.", "Speichern fehlgeschlagen.": "Saving failed.", "Verbindung fehlgeschlagen.": "Connection failed.", "Alle Chatverläufe wurden gelöscht.": "All chat history has been deleted.", "Keine Antwort erhalten.": "No response received.", "Anfrage fehlgeschlagen.": "Request failed.", "Ich suche passende aktuelle Informationen im Web …": "Searching the web for relevant, up-to-date information …", "Ich frage ": "Asking ", " …": " …", "Übersetzung läuft …": "Translating …", "Übersetzung fehlgeschlagen.": "Translation failed.", "Verbindung wird geprüft …": "Checking connection …", "Bitte Suchtext oder gültige Webadresse eingeben": "Enter a search term or a valid web address", "SideBrows öffnet nur HTTPS-Seiten": "SideBrows only opens HTTPS pages", "Tab schließen": "Close tab", "Farbe": "Color", "Karte am Griff ziehen": "Drag the card by its handle", "Ziehen": "Drag", "Ausblenden": "Hide",
});
Object.assign(englishUiText, {
  "ANPASSUNG": "SETTINGS",
  "Passe Sidekick an. Änderungen werden sofort gespeichert und Smart Fit ordnet die Karten automatisch passend an.": "Customize Sidekick. Changes are saved automatically, and Smart Fit arranges the cards to fit.",
  "Bei „Beide“ zeigt die Grafik-Karte zwei GPUs nebeneinander.": "Select “Both” to show two GPUs side by side.",
});
Object.assign(englishUiText, {
  "Größe: 1 Platz": "Size: 1 slot", "Größe: 2 Plätze": "Size: 2 slots",
});
// SideBot keeps these two action labels German even when the rest of the UI is English.
Object.assign(englishUiText, {
  "＋ Neuer Chat": "＋ Neuer Chat",
  "⇄ Übersetzen": "⇄ Übersetzen",
  "Neuer Chat": "Neuer Chat",
  "Übersetzen": "Übersetzen",
});
const germanUiText = Object.fromEntries(Object.entries(englishUiText).map(([german, english]) => [english, german]));
let activeUiLanguage = "de";
function translateUiText(text, language) {
  const clean = text.trim();
  let translated = language === "en" ? englishUiText[clean] : germanUiText[clean];
  if (!translated && language === "en") {
    let match = clean.match(/^(\d+) Kerne$/); if (match) translated = `${match[1]} cores`;
    match ||= clean.match(/^(.+ · )([\d.]+) Kerne$/); if (match) translated = `${match[1]}${match[2]} cores`;
    match ||= clean.match(/^(\d+) T (\d+) Std$/); if (match) translated = `${match[1]} d ${match[2]} hr`;
    match ||= clean.match(/^(\d+) Std (\d+) Min$/); if (match) translated = `${match[1]} hr ${match[2]} min`;
    match ||= clean.match(/^Verbunden über (WLAN|LAN)$/); if (match) translated = `Connected via ${match[1] === "WLAN" ? "Wi-Fi" : "LAN"}`;
    match ||= clean.match(/^Schnittstelle: (.+)$/); if (match) translated = `Interface: ${match[1]}`;
    match ||= clean.match(/^Ping: (\d+) ms$/); if (match) translated = `Ping: ${match[1]} ms`;
    match ||= clean.match(/^H: (.+) · T: (.+)$/); if (match) translated = `High: ${match[1]} · Low: ${match[2]}`;
    match ||= clean.match(/^Wind (.+)$/); if (match) translated = `Wind ${match[1]}`;
    match ||= clean.match(/^(.+?) von (.+)$/); if (match) translated = `${match[1]} of ${match[2]}`;
    match ||= clean.match(/^(\d+%) · (.+) frei$/); if (match) translated = `${match[1]} · ${match[2]} free`;
    match ||= clean.match(/^Version (.+) ist verfügbar \(installiert: (.+)\)\.$/); if (match) translated = `Version ${match[1]} is available (installed: ${match[2]}).`;
    match ||= clean.match(/^Sidekick ist aktuell \(Version (.+)\)\.$/); if (match) translated = `Sidekick is up to date (version ${match[1]}).`;
    match ||= clean.match(/^Letzte (\d+) Messungen · Aktualisierung alle (\d+) Sekunden$/); if (match) translated = `Last ${match[1]} readings · refresh every ${match[2]} seconds`;
    match ||= clean.match(/^([\d.,]+) von ([\d.,]+) (B|KB|MB|GB|TB)$/); if (match) translated = `${match[1]} of ${match[2]} ${match[3]}`;
    match ||= clean.match(/^([\d.,]+) (B|KB|MB|GB|TB) frei$/); if (match) translated = `${match[1]} ${match[2]} free`;
    match ||= clean.match(/^([\d.,]+) erkannt$/); if (match) translated = `${match[1]} detected`;
    match ||= clean.match(/^Grafikkarte (\d+)$/); if (match) translated = `Graphics card ${match[1]}`;
    match ||= clean.match(/^RAM-Auslastung$/); if (match) translated = "Memory usage";
    match ||= clean.match(/^Datenträger (.+)$/); if (match) translated = `Disk ${match[1]}`;
    match ||= clean.match(/^(.+?) \((GPU \d+)\)$/); if (match) translated = `${match[1]} (${match[2]})`;
    match ||= clean.match(/^(.+?) · ([\d.,]+) Kerne$/); if (match) translated = `${match[1]} · ${match[2]} cores`;
    match ||= clean.match(/^Ordner konnte nicht geöffnet werden: (.+)$/); if (match) translated = `Could not open folder: ${match[1]}`;
    match ||= clean.match(/^Import fehlgeschlagen: (.+)$/); if (match) translated = `Import failed: ${match[1]}`;
    match ||= clean.match(/^Reset nicht vollständig: (.+)$/); if (match) translated = `Reset incomplete: ${match[1]}`;
    match ||= clean.match(/^Konnte "(.+)" nicht öffnen: (.+)$/); if (match) translated = `Could not open "${match[1]}": ${match[2]}`;
    match ||= clean.match(/^Fehler: (.+)$/); if (match) translated = `Error: ${match[1]}`;
    match ||= clean.match(/^Version (.+) ist verfügbar\. Du kannst sie jetzt öffnen oder das Popup für diesen Programmstart schließen\.$/); if (match) translated = `Version ${match[1]} is available. You can open it now or close this notice for this app session.`;
    match ||= clean.match(/^Titel des Gedächtnisfeldes (\d+)$/); if (match) translated = `Memory field title ${match[1]}`;
    match ||= clean.match(/^Inhalt des Gedächtnisfeldes (\d+)$/); if (match) translated = `Memory field content ${match[1]}`;
  } else if (!translated && language === "de") {
    let match = clean.match(/^Connected via Wi-Fi$/); if (match) translated = "Verbunden über WLAN";
    match ||= clean.match(/^Connected via LAN$/); if (match) translated = "Verbunden über LAN";
    match ||= clean.match(/^Interface: Wi-Fi$/); if (match) translated = "Schnittstelle: WLAN";
    match ||= clean.match(/^Interface: (.+)$/); if (match) translated = `Schnittstelle: ${match[1]}`;
    match ||= clean.match(/^High: (.+) · Low: (.+)$/); if (match) translated = `H: ${match[1]} · T: ${match[2]}`;
    match ||= clean.match(/^Wind (.+)$/); if (match) translated = `Wind ${match[1]}`;
    match ||= clean.match(/^(.+?) of (.+)$/); if (match) translated = `${match[1]} von ${match[2]}`;
    match ||= clean.match(/^(\d+%) · (.+) free$/); if (match) translated = `${match[1]} · ${match[2]} frei`;
    match ||= clean.match(/^Last (\d+) readings · refresh every (\d+) seconds$/); if (match) translated = `Letzte ${match[1]} Messungen · Aktualisierung alle ${match[2]} Sekunden`;
    match ||= clean.match(/^([\d.,]+) cores$/); if (match) translated = `${match[1]} Kerne`;
    match ||= clean.match(/^(.+ · )([\d.,]+) cores$/); if (match) translated = `${match[1]}${match[2]} Kerne`;
    match ||= clean.match(/^Could not open folder: (.+)$/); if (match) translated = `Ordner konnte nicht geöffnet werden: ${match[1]}`;
    match ||= clean.match(/^Import failed: (.+)$/); if (match) translated = `Import fehlgeschlagen: ${match[1]}`;
    match ||= clean.match(/^Reset incomplete: (.+)$/); if (match) translated = `Reset nicht vollständig: ${match[1]}`;
    match ||= clean.match(/^Could not open "(.+)": (.+)$/); if (match) translated = `Konnte "${match[1]}" nicht öffnen: ${match[2]}`;
    match ||= clean.match(/^Error: (.+)$/); if (match) translated = `Fehler: ${match[1]}`;
    match ||= clean.match(/^Memory field title (\d+)$/); if (match) translated = `Titel des Gedächtnisfeldes ${match[1]}`;
    match ||= clean.match(/^Memory field content (\d+)$/); if (match) translated = `Inhalt des Gedächtnisfeldes ${match[1]}`;
    match ||= clean.match(/^([\d.,]+) hr ([\d.,]+) min$/); if (match) translated = `${match[1]} Std ${match[2]} Min`;
    match ||= clean.match(/^([\d.,]+) d ([\d.,]+) hr$/); if (match) translated = `${match[1]} T ${match[2]} Std`;
  }
  if (!translated) return;
  const leading = text.match(/^\s*/)?.[0] || "";
  const trailing = text.match(/\s*$/)?.[0] || "";
  return `${leading}${translated}${trailing}`;
}
function translateUiSubtree(root = document.body, language = loadPreferences().language || "de") {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    // Chat bubbles may contain user text or generated answers; only translate
    // SideBot's own interface and its transient progress indicator.
    if (node.parentElement?.closest(".sidebot-message:not(.sidebot-progress)")) continue;
    const translated = translateUiText(node.nodeValue, language);
    if (translated !== undefined && translated !== node.nodeValue) node.nodeValue = translated;
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    for (const element of [root, ...root.querySelectorAll("[title], [placeholder], [aria-label]")]) {
      if (element.closest(".sidebot-message:not(.sidebot-progress)")) continue;
      for (const attribute of ["title", "placeholder", "aria-label"]) {
        if (!element.hasAttribute(attribute)) continue;
        const translated = translateUiText(element.getAttribute(attribute), language);
        if (translated !== undefined) element.setAttribute(attribute, translated);
      }
    }
  }
}
const uiTranslationObserver = new MutationObserver((mutations) => {
  const language = activeUiLanguage;
  for (const mutation of mutations) {
    if (mutation.type === "attributes") {
      if (mutation.target.closest?.(".sidebot-message:not(.sidebot-progress)")) continue;
      const current = mutation.target.getAttribute(mutation.attributeName);
      const translated = translateUiText(current, language);
      if (translated !== undefined && translated !== current) mutation.target.setAttribute(mutation.attributeName, translated);
      continue;
    }
    if (mutation.type === "characterData") {
      if (mutation.target.parentElement?.closest(".sidebot-message:not(.sidebot-progress)")) continue;
      const translated = translateUiText(mutation.target.nodeValue, language);
      if (translated !== undefined && translated !== mutation.target.nodeValue) mutation.target.nodeValue = translated;
    } else for (const node of mutation.addedNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.parentElement?.closest(".sidebot-message:not(.sidebot-progress)")) continue;
        const translated = translateUiText(node.nodeValue, language);
        if (translated !== undefined && translated !== node.nodeValue) node.nodeValue = translated;
      } else if (node.nodeType === Node.ELEMENT_NODE) translateUiSubtree(node, language);
    }
  }
});
uiTranslationObserver.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["title", "placeholder", "aria-label"] });

function loadPreferences() {
  try {
    const preferences = JSON.parse(readProtectedLocalValue("hilfsanwendung-preferences") || "{}");
    let removedCountdownData = false;
    for (const key of ["countdownEnabled", "countdowns", "countdownTitle", "countdownTarget"]) { if (key in preferences) { delete preferences[key]; removedCountdownData = true; } }
    if (Array.isArray(preferences.hiddenCards) && preferences.hiddenCards.includes("countdown-card")) { preferences.hiddenCards = preferences.hiddenCards.filter((name) => name !== "countdown-card"); removedCountdownData = true; }
    if (removedCountdownData) writeProtectedLocalValue("hilfsanwendung-preferences", JSON.stringify(preferences));
    if (preferences.language && !["de", "en"].includes(preferences.language)) {
      preferences.language = "de";
      writeProtectedLocalValue("hilfsanwendung-preferences", JSON.stringify(preferences));
    }
    // Drop the abandoned free-raster layout so older saved settings cannot trap
    // the dashboard in its custom view.
    if (preferences.customGridLayout || preferences.cardSpans || preferences.cardPositions) {
      delete preferences.customGridLayout;
      delete preferences.cardSpans;
      delete preferences.cardPositions;
      writeProtectedLocalValue("hilfsanwendung-preferences", JSON.stringify(preferences));
    }
    return preferences;
  } catch {
    return {};
  }
}

function savePreferences(preferences) {
  writeProtectedLocalValue("hilfsanwendung-preferences", JSON.stringify(preferences));
}

const protectedStoragePrefix = "sidekick-protected-v1:";
const volatileProtectedValues = new Map();
function readProtectedLocalValue(key) {
  if (volatileProtectedValues.has(key)) return volatileProtectedValues.get(key);
  const stored = localStorage.getItem(key);
  if (stored === null) return null;
  if (stored.startsWith(protectedStoragePrefix)) {
    const result = window.hilfsanwendung?.protectLocalData?.("decrypt", stored.slice(protectedStoragePrefix.length));
    if (result?.ok && typeof result.value === "string") return result.value;
    console.warn("Ein verschlüsselter Einstellungswert konnte nicht entschlüsselt werden.", result?.error || "Datenschutzfunktion nicht verfügbar.");
    return null;
  }
  // Migrate older plaintext preferences immediately to Windows user-bound encryption.
  writeProtectedLocalValue(key, stored);
  return stored;
}
function writeProtectedLocalValue(key, value) {
  const result = window.hilfsanwendung?.protectLocalData?.("encrypt", String(value));
  if (result?.ok && typeof result.value === "string") {
    localStorage.setItem(key, `${protectedStoragePrefix}${result.value}`);
    volatileProtectedValues.delete(key);
    return true;
  }
  // Keep the app usable without ever falling back to saving plaintext.
  localStorage.removeItem(key);
  volatileProtectedValues.set(key, String(value));
  console.warn("Sichere lokale Speicherung ist nicht verfügbar; Einstellungen bleiben nur bis zum Beenden im Arbeitsspeicher.", result?.error || "Datenschutzfunktion nicht verfügbar.");
  return false;
}
function removeProtectedLocalValue(key) {
  volatileProtectedValues.delete(key);
  localStorage.removeItem(key);
}

const layoutFields = ["cardOrder", "hiddenCards", "cardSlots"];
function saveLayoutSnapshot(name) {
  const preferences = loadPreferences();
  const layoutProfiles = Array.isArray(preferences.layoutProfiles) ? preferences.layoutProfiles : [];
  const snapshot = Object.fromEntries(layoutFields.map((field) => [field, preferences[field]]));
  const profile = { id: `layout-${Date.now()}`, name: name.trim().slice(0, 32) || `Layout ${layoutProfiles.length + 1}`, ...snapshot };
  layoutProfiles.push(profile);
  preferences.layoutProfiles = layoutProfiles.slice(-12);
  savePreferences(preferences);
  renderLayoutProfileSelectors();
}
function applyLayoutSnapshot(profile) {
  if (!profile) return;
  const preferences = loadPreferences();
  for (const field of layoutFields) if (profile[field] !== undefined) preferences[field] = profile[field];
  savePreferences(preferences);
  applyPreferences();
}
function renderLayoutProfileSelectors() {
  const preferences = loadPreferences();
  const profiles = Array.isArray(preferences.layoutProfiles) ? preferences.layoutProfiles : [];
  const html = '<option value="">Aktuelles Dashboard behalten</option>' + profiles.map((profile) => `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.name)}</option>`).join("");
  $("layout-profile-select").innerHTML = '<option value="">Aktuelles Dashboard</option>' + profiles.map((profile) => `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.name)}</option>`).join("");
  $("game-layout-profile").innerHTML = html;
  $("game-layout-profile").value = preferences.gameLayoutProfile || "";
}
function openStyleDrawer() {
  renderLayoutProfileSelectors();
  const drawer = $("style-drawer");
  document.body.classList.add("style-drawer-open");
  drawer.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => drawer.classList.add("open"));
}
function closeStyleDrawer() { const drawer = $("style-drawer"); drawer.classList.remove("open"); drawer.setAttribute("aria-hidden", "true"); document.body.classList.remove("style-drawer-open"); }
function syncGameLayoutProfile(inGame) {
  const preferences = loadPreferences();
  const targetId = isGameModeActive(preferences) ? preferences.gameLayoutProfile : "";
  if (targetId === gameLayoutActiveId) return;
  let restoredLayout = false;
  if (gameLayoutActiveId && gameLayoutSnapshot) {
    const restored = loadPreferences();
    Object.assign(restored, gameLayoutSnapshot);
    savePreferences(restored);
    gameLayoutActiveId = null;
    gameLayoutSnapshot = null;
    restoredLayout = true;
  }
  const profile = (loadPreferences().layoutProfiles || []).find((item) => item.id === targetId);
  if (!profile) { if (restoredLayout) applyPreferences(); return; }
  const next = loadPreferences();
  gameLayoutSnapshot = Object.fromEntries(layoutFields.map((field) => [field, next[field]]));
  gameLayoutActiveId = profile.id;
  for (const field of layoutFields) if (profile[field] !== undefined) next[field] = profile[field];
  if (isGameModeActive(next) && Array.isArray(next.hiddenCards)) {
    next.hiddenCards = next.hiddenCards.filter((className) => className !== "battery-devices-card");
  }
  savePreferences(next);
  applyPreferences();
}
$("style-drawer-close").addEventListener("click", closeStyleDrawer);
$("save-layout-profile").addEventListener("click", () => {
  saveLayoutSnapshot($("layout-profile-name").value);
  $("layout-profile-name").value = "";
});
$("layout-profile-select").addEventListener("change", (event) => {
  const profile = (loadPreferences().layoutProfiles || []).find((item) => item.id === event.target.value);
  if (profile) applyLayoutSnapshot(profile);
});
$("game-layout-profile").addEventListener("change", (event) => {
  const preferences = loadPreferences(); preferences.gameLayoutProfile = event.target.value; savePreferences(preferences);
  syncGameLayoutProfile(Boolean(latestSystemData?.activeGame));
});
function renderColorProfile(preferences = loadPreferences()) {
  const profileIndex = COLOR_PROFILES.findIndex((profile) => profile.id === preferences.theme);
  const selectedIndex = profileIndex < 0 ? 0 : profileIndex;
  const profile = COLOR_PROFILES[selectedIndex];
  const root = document.documentElement;
  const light = preferences.appearanceMode === "light";
  const [deep, surface, accent, glow, soft, pale] = profile.colors;
  root.dataset.theme = profile.id;
  root.style.setProperty("--background", light ? pale : deep);
  root.style.setProperty("--card", light ? `color-mix(in srgb, ${soft} 34%, ${pale})` : surface);
  root.style.setProperty("--card-border", light ? `color-mix(in srgb, ${glow} 38%, ${pale})` : `color-mix(in srgb, ${glow} 48%, ${surface})`);
  root.style.setProperty("--text", light ? deep : pale);
  root.style.setProperty("--muted", light ? surface : soft);
  root.style.setProperty("--accent", glow);
  root.style.setProperty("--accent-strong", accent);
  root.style.setProperty("--accent-custom", accent);
  root.style.setProperty("--background-custom", light ? pale : deep);
  root.style.setProperty("--profile-glow", glow);
  root.style.setProperty("--profile-pale", pale);
  root.style.setProperty("--profile-soft", soft);
  $("profile-name").textContent = profile.name;
  $("profile-swatches").innerHTML = profile.colors.map((color, index) =>
    `<span title="${color}" aria-label="Farbe ${index + 1}: ${color}" style="--swatch:${color}"></span>`
  ).join("");
  $("profile-prev").hidden = selectedIndex === 0;
  $("profile-next").hidden = selectedIndex === COLOR_PROFILES.length - 1;
}

function selectPreferredGpuIndex(graphics = []) {
  if (!graphics.length) return 0;
  const isVirtual = (gpu) => /meta virtual|virtual display|basic (render|display)|indirect display|remote display|mirage/i.test(`${gpu.vendor || ""} ${gpu.model || ""}`);
  const discrete = graphics.findIndex((gpu) => !isVirtual(gpu) && /nvidia|geforce|amd|radeon/i.test(`${gpu.vendor || ""} ${gpu.model || ""}`));
  if (discrete >= 0) return discrete;
  const realAdapter = graphics.findIndex((gpu) => !isVirtual(gpu));
  if (realAdapter >= 0) return realAdapter;
  return 0;
}

function renderGpuSelector(graphics) {
  const select = $("gpu-display-mode");
  const available = graphics.map((gpu, index) => ({ gpu, index })).filter(({ gpu }) =>
    !/meta virtual|virtual display|basic (render|display)|indirect display|remote display|mirage/i.test(`${gpu.vendor || ""} ${gpu.model || ""}`)
  );
  const devices = available.length ? available : graphics.map((gpu, index) => ({ gpu, index }));
  const options = devices.map(({ gpu, index }, position) => ({
    value: `gpu-${index}`,
    index,
    label: `${[gpu.vendor, gpu.model].filter(Boolean).join(" ") || `Grafikkarte ${position + 1}`} (GPU ${position + 1})`,
  }));
  if (devices.length > 1) options.push({ value: "both", label: "Beide Grafikkarten" });
  const currentSignature = [...select.options].map((option) => option.value + option.textContent).join("|");
  const nextSignature = options.map((option) => `${option.value}${option.label}`).join("|");
  if (currentSignature !== nextSignature) {
    select.innerHTML = options.map((option) => `<option value="${option.value}">${escapeHtml(option.label)}</option>`).join("");
  }
  if (!devices.length) {
    select.innerHTML = '<option value="">Keine Grafikkarte erkannt</option>';
    select.disabled = true;
    return [];
  }
  select.disabled = false;
  const preferences = loadPreferences();
  let selected = preferences.gpuDisplayMode;
  if (!selected && Number.isInteger(preferences.selectedGpuIndex)) selected = `gpu-${preferences.selectedGpuIndex}`;
  if (!options.some((option) => option.value === selected)) {
    const preferredIndex = selectPreferredGpuIndex(graphics);
    const preferredDevice = devices.find(({ index }) => index === preferredIndex) || devices[0];
    selected = `gpu-${preferredDevice.index}`;
  }
  select.value = selected;
  if (preferences.gpuDisplayMode !== selected || preferences.selectedGpuIndex !== undefined) {
    preferences.gpuDisplayMode = selected;
    delete preferences.selectedGpuIndex;
    savePreferences(preferences);
  }
  if (selected === "both") return devices.slice(0, 2).map(({ gpu }) => gpu);
  const selectedIndex = Number(selected.replace("gpu-", ""));
  return graphics[selectedIndex] ? [graphics[selectedIndex]] : [];
}

function renderGpuStats(gpu, prefix = "gpu") {
  const get = (suffix) => $(suffix ? `${prefix}-${suffix}` : prefix);
  const valid = (value, allowZero = false) => Number.isFinite(Number(value)) && value !== null && value !== "" && (allowZero ? Number(value) >= 0 : Number(value) > 0);
  const utilization = valid(gpu?.utilizationGpu, true) ? Math.max(0, Math.min(100, Number(gpu.utilizationGpu))) : null;
  get("load").textContent = utilization === null ? "" : `${Math.round(utilization)}%`;
  get("load").hidden = utilization === null;
  get("meter-row").hidden = utilization === null;
  get("meter").style.width = `${utilization ?? 0}%`;
  get("name").textContent = gpu?.model || gpu?.vendor || (gpu ? "Grafikkarte" : "Keine Grafikkarte erkannt");
  const temperature = valid(gpu?.temperatureGpu) ? `${gpu.temperatureGpu} °C` : "";
  get("temperature").textContent = temperature;
  get("temperature-row").hidden = !temperature;
  const memoryUsed = valid(gpu?.memoryUsed) ? `${gpu.memoryUsed} MB` : "";
  get("vram-used").textContent = memoryUsed;
  get("vram-used-row").hidden = !memoryUsed;
  const total = valid(gpu?.memoryTotal) ? `${gpu.memoryTotal} MB` : valid(gpu?.vram) ? `${gpu.vram} MB` : "";
  get("vram-total").textContent = total;
  get("vram-total-row").hidden = !total;
  const clocks = [valid(gpu?.clockCore) ? `Core ${gpu.clockCore} MHz` : "", valid(gpu?.clockMemory) ? `Speicher ${gpu.clockMemory} MHz` : ""].filter(Boolean).join(" / ");
  get("clocks").textContent = clocks;
  get("clocks-row").hidden = !clocks;
}

function renderSelectedGpuStats(graphics = latestSystemData?.graphics || []) {
  const selected = renderGpuSelector(graphics);
  const dual = selected.length > 1;
  $("gpu-side-secondary").hidden = !dual;
  $("gpu-card").classList.toggle("gpu-dual", dual);
  const historyValue = $("gpu-load");
  renderGpuStats(selected[0] || null, "gpu");
  renderGpuStats(selected[1] || null, "gpu2");
  historyValue.hidden = !selected[0] || selected[0].utilizationGpu === null || selected[0].utilizationGpu === undefined
    || selected[0].utilizationGpu === "" || !Number.isFinite(Number(selected[0].utilizationGpu));
  if (dual) $("gpu2-label").textContent = selected[1]?.vendor || "GPU 2";
  syncGridLayout();
  return selected;
}

function applyPreferences() {
  const preferences = loadPreferences();
  const theme = preferences.theme || "charcoal";
  const appearanceMode = preferences.appearanceMode === "light" ? "light" : "dark";
  const designSystems = new Set(["classic", "glass"]);
  const designSystem = designSystems.has(preferences.designSystem) ? preferences.designSystem : "classic";
  const language = preferences.language || "de";
  activeUiLanguage = language;
  const font = preferences.font || "Segoe UI";
  const fontSize = preferences.fontSize || 14;
  const refreshSeconds = getSystemRefreshSeconds(preferences.sensorRefreshSeconds);
  const rightMenuStyle = preferences.rightMenuStyle === "classic" ? "classic" : "hamburger";
  if (preferences.rightMenuStyle !== rightMenuStyle || Object.hasOwn(preferences, "dockQuickEnabled")) {
    preferences.rightMenuStyle = rightMenuStyle;
    delete preferences.dockQuickEnabled;
    savePreferences(preferences);
  }
  document.documentElement.dataset.mode = appearanceMode;
  document.documentElement.dataset.design = designSystem;
  $("appearance-mode").value = appearanceMode;
  $("design-system").value = designSystem;
  renderColorProfile({ ...preferences, theme });
  $("language-select").value = language;
  $("right-menu-style").value = rightMenuStyle;
  document.body.classList.toggle("classic-right-menu", rightMenuStyle === "classic");
  $("header-menu-toggle").hidden = rightMenuStyle === "classic";
  $("classic-settings-button").hidden = rightMenuStyle !== "classic";
  $("classic-style-button").hidden = rightMenuStyle !== "classic";
  $("classic-game-mode-button").hidden = rightMenuStyle !== "classic";
  $("quick-launch-button").hidden = rightMenuStyle !== "classic";
  $("task-manager-button").hidden = rightMenuStyle !== "classic";
  $("font-select").value = font;
  document.documentElement.style.setProperty("--app-font", `"${font}", "Segoe UI", sans-serif`);
  document.documentElement.style.setProperty("--app-font-size", `${fontSize}px`);
  document.documentElement.style.setProperty("--user-font-scale", String(fontSize / 14));
  $("font-size").value = fontSize;
  $("font-size-value").textContent = `${fontSize} px`;
  applyDatePlacement(false);
  const clockPositionPercent = Math.max(12, Math.min(75, Number(preferences.clockPositionPercent) || 50));
  $("clock-position-slider").value = String(clockPositionPercent);
  document.documentElement.style.setProperty("--clock-position", `${clockPositionPercent}%`);
  $("sensor-refresh-rate").value = String(refreshSeconds);
  $("sensor-refresh-rate-value").textContent = `${refreshSeconds} Sek.`;
  configureSystemRefreshRate(isGameModeActive(preferences) ? Math.max(30, refreshSeconds) : refreshSeconds);
  $("weather-location").value = preferences.weatherLocation || "";
  $("desktop-shortcut").checked = preferences.desktopShortcut === true;
  $("auto-start").checked = preferences.autoStart === true;
  const artworkLookupEnabled = preferences.spotifyArtworkLookup === true;
  $("spotify-artwork-lookup").checked = artworkLookupEnabled;
  if (appliedSpotifyArtworkLookup !== artworkLookupEnabled) {
    appliedSpotifyArtworkLookup = artworkLookupEnabled;
    void window.hilfsanwendung?.setSpotifyArtworkLookup?.(artworkLookupEnabled);
  }
  setAutoStartPlacement(preferences.autoStart === true);
  applyClockPosition("center");
  const customAccent = /^#[0-9a-f]{6}$/i.test(preferences.customAccentColor || "") ? preferences.customAccentColor : "";
  const customBackground = /^#[0-9a-f]{6}$/i.test(preferences.customBackgroundColor || "") ? preferences.customBackgroundColor : "";
  document.documentElement.style.setProperty("--accent-custom", customAccent || "var(--accent-strong)");
  document.documentElement.style.setProperty("--background-custom", customBackground || "var(--background)");
  document.documentElement.style.setProperty("--custom-wallpaper", preferences.customBackgroundImage ? `url("${preferences.customBackgroundImage}")` : "none");
  document.documentElement.dataset.wallpaper = String(Boolean(preferences.customBackgroundImage));
  $("custom-accent-color").value = customAccent || "#00e676";
  $("custom-background-color").value = customBackground || "#0d0e10";
  if (preferences.sidebrowsEnabled === false || preferences.sidebotEnabled === false) {
    preferences.sidebrowsEnabled = true;
    preferences.sidebotEnabled = true;
    savePreferences(preferences);
  }
  $("sidebrows-tab").hidden = false;
  $("sidebot-tab").hidden = false;
  document.body.classList.remove("custom-grid-mode");
  applyCardOrder(preferences.cardOrder || cardDefinitions.map(([className]) => className));

  const text = translations[language] || translations.de;
  $("quick-apps-title").textContent = text.quickApps;
  $("quick-apps-settings").textContent = text.appSettings;
  const quickSettingsHeading = $("quick-app-settings").previousElementSibling;
  const quickSettingsHeadingTitle = quickSettingsHeading?.querySelector("h3");
  const quickSettingsHeadingCopy = quickSettingsHeading?.querySelector("p");
  const quickSettingsScanButton = $("refresh-quick-apps");
  if (quickSettingsHeadingTitle) quickSettingsHeadingTitle.textContent = text.appSettingsTitle;
  if (quickSettingsHeadingCopy) quickSettingsHeadingCopy.textContent = text.appSettingsCopy;
  if (quickSettingsScanButton) quickSettingsScanButton.textContent = text.searchApps;
  const quickSettingsLoading = $("quick-app-settings").querySelector(".settings-hint");
  if (quickSettingsLoading && /Startmenü wird geladen|Loading Start menu/.test(quickSettingsLoading.textContent)) {
    quickSettingsLoading.textContent = text.appsLoading;
  }
  $("cpu-title").textContent = text.cpu;
  document.querySelector(".memory-card .card-heading span:first-child").textContent = text.memory;
  document.querySelector(".network-card .card-heading span:first-child").textContent = text.network;
  document.querySelector(".gpu-card .card-heading span:first-child").textContent = text.gpu;
  document.querySelector(".game-card .card-heading span:first-child").textContent = text.game;
  document.querySelector(".spotify-card .card-heading span:first-child").textContent = text.spotify;
  const discordHeading = document.querySelector(".discord-card .card-heading span:first-child");
  if (discordHeading) discordHeading.textContent = text.discord;
  document.querySelector(".disk-card .card-heading span:first-child").textContent = text.disk;
  document.querySelector(".system-card .card-heading span:first-child").textContent = text.system;
  document.querySelector(".browser-shortcuts-card .card-heading span:first-child").textContent = text.browser || translations.de.browser;
  document.querySelector(".weather-card .card-heading span:first-child").textContent =
    extraCardLabels[language]?.weather || extraCardLabels.de.weather;
  document.querySelector(".audio-card .card-heading span:first-child").textContent =
    extraCardLabels[language]?.audio || extraCardLabels.de.audio;
  $("battery-devices-title").textContent = extraCardLabels[language]?.batteries || extraCardLabels.de.batteries;
  $("clipboard-title").textContent = extraCardLabels[language]?.clipboard || extraCardLabels.de.clipboard;
  $("launchers-title").textContent = extraCardLabels[language]?.launchers || extraCardLabels.de.launchers;
  $("game-library-title").textContent = text.library;
  $("game-library-open").innerHTML = `<span>⌘</span> ${escapeHtml(text.library)} <b>→</b>`;
  $("game-library-search").placeholder = text.librarySearch;

  for (const [className] of cardDefinitions) {
    const card = document.querySelector(`.${className}`);
    if (card) card.hidden = preferences.hiddenCards?.includes(className) === true
      && !(className === "battery-devices-card" && isGameModeActive(preferences));
  }
  for (const [cardClass, options] of Object.entries(cardElementOptions)) {
    const card = document.querySelector(`.${cardClass}`);
    if (!card) continue;
    for (const [key, _label, selector] of options) {
      card.querySelectorAll(selector).forEach((element) => element.classList.toggle("user-hidden", preferences.cardElements?.[key] === false));
    }
  }
  renderCardOptions();
  renderEditControls();
  renderBrowserShortcuts();
  renderBrowserShortcutSettings();
  renderQuickAppTiles();
  renderSystemWarningSettings();
  renderSystemWarningBanner(latestSystemData);
  syncGridLayout();
  if ($("game-library-backdrop").classList.contains("open") && gameLibrary.length) renderGameLibrary();
  translateUiSubtree(document.body, language);
  updateGameModeControls();
}

function applyCardOrder(order) {
  const grid = document.querySelector(".grid");
  const knownCards = new Set(cardDefinitions.map(([className]) => className));
  const normalizedOrder = [...new Set((Array.isArray(order) ? order : []).filter((name) => knownCards.has(name)))];
  const known = new Set(normalizedOrder);
  const completeOrder = [
    ...normalizedOrder,
    ...cardDefinitions.map(([className]) => className).filter((className) => !known.has(className)),
  ];
  completeOrder.forEach((className) => {
    const card = document.querySelector(`.${className}`);
    if (card) grid.appendChild(card);
  });
  completeOrder.forEach((className, index) => {
    const card = document.querySelector(`.${className}`);
    if (card) card.style.order = String(index);
  });
}

function syncGridLayout() {
  const grid = document.querySelector(".grid");
  if (!grid) return;
  const visibleCards = [...grid.querySelectorAll(".card")].filter((card) => !card.hidden);
  const layoutCards = visibleCards;
  const preferences = loadPreferences();
  if (document.body.classList.contains("edit-mode") && cardArrangementSnapshot) {
    placeArrangementCards();
    const density = Math.max(0.5, Math.min(1, grid.clientWidth / 1000, grid.clientHeight / 500));
    document.documentElement.style.setProperty("--layout-scale", String(density));
    document.documentElement.style.setProperty("--font-scale", String((Number(preferences.fontSize || 14) / 14) * density));
    return;
  }
  if (grid.clientWidth >= 800 && preferences.cardSlots && Object.keys(preferences.cardSlots).length) {
    const savedSlots = preferences.cardSlots;
    const hasHiddenCards = (preferences.hiddenCards || []).length > 0;
    const orderedVisibleNames = visibleCards.map((card) => cardDefinitions.find(([name]) => card.classList.contains(name))?.[0]).filter(Boolean)
      .sort((a, b) => (savedSlots[a] ?? 0) - (savedSlots[b] ?? 0));
    const compactInput = Object.fromEntries(orderedVisibleNames.map((name, index) => [name, index]));
    const compactSlots = hasHiddenCards
      ? (reflowArrangementSlots(compactInput, preferences.cardSizes || {}, []) || savedSlots)
      : savedSlots;
    const allVisiblePlaced = visibleCards.every((card) => {
      const name = cardDefinitions.find(([className]) => card.classList.contains(className))?.[0];
      return Number.isInteger(compactSlots[name]);
    });
    if (allVisiblePlaced) {
      const width = grid.clientWidth;
      const height = grid.clientHeight;
      const density = Math.max(0.5, Math.min(1, width / 1000, height / 500));
      grid.style.gridTemplateColumns = `repeat(${arrangementColumns}, minmax(0, 1fr))`;
      grid.style.gridTemplateRows = `repeat(${arrangementRows}, minmax(0, 1fr))`;
      grid.dataset.columns = String(arrangementColumns);
      visibleCards.forEach((card) => {
        const name = cardDefinitions.find(([className]) => card.classList.contains(className))?.[0];
        const start = compactSlots[name];
        card.style.gridColumn = `${start % arrangementColumns + 1} / span ${arrangementSpan(name, preferences.cardSizes || {})}`;
        card.style.gridRow = String(Math.floor(start / arrangementColumns) + 1);
      });
      document.documentElement.style.setProperty("--layout-scale", String(density));
      document.documentElement.style.setProperty("--font-scale", String((Number(preferences.fontSize || 14) / 14) * density));
      return;
    }
  }
  grid.style.gridAutoRows = "";
  if (!visibleCards.length) {
    grid.style.gridTemplateColumns = "1fr";
    grid.style.gridTemplateRows = "minmax(0, 1fr)";
    return;
  }

  const gap = 12;
  const width = grid.clientWidth;
  const height = grid.clientHeight;
  if (width < 1 || height < 1) return;
  const maxColumns = Math.max(1, Math.min(5, Math.floor((width + gap) / 230)));
  const wideCards = new Set(["gpu-card", "game-card", "audio-card", "system-card"]);
  let bestLayout = null;
  for (let columns = 1; columns <= maxColumns; columns += 1) {
    let row = 0;
    let column = 0;
    let usedUnits = 0;
    const placements = [];
    for (const card of layoutCards) {
      const cardClass = [...card.classList].find((className) => wideCards.has(className));
      const cardName = cardDefinitions.find(([name]) => card.classList.contains(name))?.[0];
      const desiredSpan = card.classList.contains("gpu-card") && card.classList.contains("gpu-dual") && columns >= 2
        ? 2
        : ((cardClass && columns >= 2) || (preferences.cardSizes?.[cardName] === 2 && columns >= 2) ? 2 : 1);
      const span = Math.min(columns, desiredSpan);
      if (column + span > columns) {
        row += 1;
        column = 0;
      }
      placements.push({ card, row, column, span });
      column += span;
      usedUnits += span;
      if (column === columns) {
        row += 1;
        column = 0;
      }
    }
    const rows = Math.max(1, row + (column > 0 ? 1 : 0));
    const cellWidth = (width - gap * (columns - 1)) / columns;
    const cellHeight = (height - gap * (rows - 1)) / rows;
    const utilization = usedUnits / (columns * rows);
    const score = Math.min(cellWidth / 245, cellHeight / 180, 1.2) + utilization * 0.06 + (columns >= 4 ? 0.025 : 0);
    if (!bestLayout || score > bestLayout.score) {
      bestLayout = { columns, rows, score, cellWidth, cellHeight, placements };
    }
  }

  const density = Math.max(0.56, Math.min(1, bestLayout.cellWidth / 245, bestLayout.cellHeight / 180));
  grid.dataset.columns = String(bestLayout.columns);
  const userFontScale = Number(preferences.fontSize || 14) / 14;
  document.documentElement.style.setProperty("--layout-scale", String(density));
  document.documentElement.style.setProperty("--font-scale", String(userFontScale * density));
  grid.style.gridTemplateColumns = `repeat(${bestLayout.columns}, minmax(0, 1fr))`;
  grid.style.gridTemplateRows = `repeat(${bestLayout.rows}, minmax(0, 1fr))`;
  bestLayout.placements.forEach(({ card, row, column, span }) => {
    card.style.gridColumn = `${column + 1} / span ${span}`;
    card.style.gridRow = `${row + 1}`;
  });
}

function applyClockPosition(position) {
  document.documentElement.dataset.clockPosition = position;
  document.querySelectorAll("[data-clock-position]").forEach((button) => {
    button.classList.toggle("active", button.dataset.clockPosition === position);
  });
}

function renderCardOrderOptions() {
  const preferences = loadPreferences();
  const knownCards = new Set(cardDefinitions.map(([className]) => className));
  const storedOrder = Array.isArray(preferences.cardOrder) ? preferences.cardOrder : [];
  const order = [...new Set(storedOrder.filter((className) => knownCards.has(className)))];
  for (const [className] of cardDefinitions) if (!order.includes(className)) order.push(className);
  $("card-order-options").innerHTML = order.map((className, index) => {
    const label = cardDefinitions.find(([name]) => name === className)?.[1] || className;
    return `
      <div class="card-order-row" data-card="${className}">
        <span>${label}</span>
        <div>
          <button data-direction="-1" data-card="${className}" ${index === 0 ? "disabled" : ""}>↑</button>
          <button data-direction="1" data-card="${className}" ${index === order.length - 1 ? "disabled" : ""}>↓</button>
        </div>
      </div>
    `;
  }).join("");

  $("card-order-options").querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => moveCardInSettings(button.dataset.card, Number(button.dataset.direction)));
  });
}

function moveCardInSettings(className, direction) {
  const preferences = loadPreferences();
  const knownCards = new Set(cardDefinitions.map(([name]) => name));
  const storedOrder = Array.isArray(preferences.cardOrder) ? preferences.cardOrder : [];
  const order = [...new Set(storedOrder.filter((name) => knownCards.has(name)))];
  for (const [name] of cardDefinitions) if (!order.includes(name)) order.push(name);
  const index = order.indexOf(className);
  const target = index + direction;
  if (target < 0 || target >= order.length) return;
  [order[index], order[target]] = [order[target], order[index]];
  preferences.cardOrder = order;
  savePreferences(preferences);
  applyCardOrder(order);
  applyPreferences();
}

let cardArrangementSnapshot = null;

const arrangementColumns = 5;
const arrangementRows = 4;
const arrangementWideCards = new Set(["gpu-card", "game-card", "system-card", "audio-card"]);
function arrangementSpan(cardClass, sizes = cardArrangementSnapshot?.cardSizes || {}) {
  return arrangementWideCards.has(cardClass) || sizes[cardClass] === 2 ? 2 : 1;
}
function buildInitialArrangementSlots(order, sizes = {}) {
  const slots = {};
  const occupied = new Set();
  for (const cardClass of order) {
    const span = arrangementSpan(cardClass, sizes);
    for (let start = 0; start < arrangementColumns * arrangementRows; start += 1) {
      if (span === 2 && start % arrangementColumns + span > arrangementColumns) continue;
      const cells = Array.from({ length: span }, (_, offset) => start + offset);
      if (cells.some((cell) => occupied.has(cell))) continue;
      slots[cardClass] = start;
      cells.forEach((cell) => occupied.add(cell));
      break;
    }
  }
  return slots;
}
function renderArrangementSlots() {
  const grid = document.querySelector(".grid");
  grid.querySelectorAll(".card-drop-slot").forEach((slot) => slot.remove());
  for (let index = 0; index < arrangementColumns * arrangementRows; index += 1) {
    const slot = document.createElement("div");
    slot.className = "card-drop-slot";
    slot.dataset.slotIndex = String(index);
    slot.setAttribute("aria-hidden", "true");
    slot.style.gridColumn = String(index % arrangementColumns + 1);
    slot.style.gridRow = String(Math.floor(index / arrangementColumns) + 1);
    slot.addEventListener("dragover", (event) => {
      if (document.body.classList.contains("edit-mode")) event.preventDefault();
    });
    slot.addEventListener("drop", (event) => {
      event.preventDefault();
      if (draggedCard && cardArrangementSnapshot) moveArrangementCard(draggedCard, Number(slot.dataset.slotIndex));
    });
    grid.prepend(slot);
  }
}
function placeArrangementCards() {
  if (!cardArrangementSnapshot) return;
  const grid = document.querySelector(".grid");
  grid.style.gridTemplateColumns = `repeat(${arrangementColumns}, minmax(0, 1fr))`;
  grid.style.gridTemplateRows = `repeat(${arrangementRows}, minmax(0, 1fr))`;
  grid.dataset.columns = String(arrangementColumns);
  document.querySelectorAll(".grid > .card").forEach((card) => {
    const cardClass = cardDefinitions.find(([name]) => card.classList.contains(name))?.[0];
    if (!cardClass || !Number.isInteger(cardArrangementSnapshot.cardSlots[cardClass])) return;
    const start = cardArrangementSnapshot.cardSlots[cardClass];
    card.style.gridColumn = `${start % arrangementColumns + 1} / span ${arrangementSpan(cardClass, cardArrangementSnapshot.cardSizes)}`;
    card.style.gridRow = String(Math.floor(start / arrangementColumns) + 1);
  });
}
function moveArrangementCard(card, target) {
  const cardClass = cardDefinitions.find(([name]) => card.classList.contains(name))?.[0];
  if (!cardClass) return;
  const span = arrangementSpan(cardClass, cardArrangementSnapshot.cardSizes);
  if (target < 0 || target >= arrangementColumns * arrangementRows || (span === 2 && target % arrangementColumns + span > arrangementColumns)) return;
  const next = reflowArrangementSlots(cardArrangementSnapshot.cardSlots, cardArrangementSnapshot.cardSizes, cardArrangementSnapshot.hiddenCards, cardClass, target);
  if (!next) return;
  cardArrangementSnapshot.cardSlots = next;
  placeArrangementCards();
}
function reflowArrangementSlots(currentSlots, sizes, hiddenCards, priorityCard = "", prioritySlot = 0) {
  const hidden = new Set(hiddenCards || []);
  const visibleEntries = Object.entries(currentSlots).filter(([name]) => !hidden.has(name) && name !== priorityCard);
  const ordered = priorityCard && !hidden.has(priorityCard)
    ? [[priorityCard, prioritySlot], ...visibleEntries]
    : visibleEntries;
  const occupied = new Set();
  const next = {};
  for (const [name, preferred] of ordered) {
    const size = arrangementSpan(name, sizes);
    const candidates = [preferred, ...Array.from({ length: arrangementColumns * arrangementRows }, (_, i) => (preferred + i) % (arrangementColumns * arrangementRows))];
    let placed = false;
    for (const start of candidates) {
      if (size === 2 && start % arrangementColumns + size > arrangementColumns) continue;
      const cells = Array.from({ length: size }, (_, i) => start + i);
      if (cells.some((cell) => occupied.has(cell))) continue;
      next[name] = start;
      cells.forEach((cell) => occupied.add(cell));
      placed = true;
      break;
    }
    if (!placed) return null;
  }
  for (const [name, position] of Object.entries(currentSlots)) if (hidden.has(name)) next[name] = position;
  return next;
}
function resizeArrangementCard(cardClass, requestedSize) {
  if (!cardArrangementSnapshot || arrangementWideCards.has(cardClass)) return;
  const previous = cardArrangementSnapshot.cardSizes[cardClass] === 2 ? 2 : 1;
  const nextSize = requestedSize === 1 || requestedSize === 2 ? requestedSize : (previous === 1 ? 2 : 1);
  if (nextSize === previous) return;
  cardArrangementSnapshot.cardSizes[cardClass] = nextSize;
  const nextSlots = reflowArrangementSlots(cardArrangementSnapshot.cardSlots, cardArrangementSnapshot.cardSizes, cardArrangementSnapshot.hiddenCards, cardClass, cardArrangementSnapshot.cardSlots[cardClass]);
  if (!nextSlots) {
    cardArrangementSnapshot.cardSizes[cardClass] = previous;
    const label = loadPreferences().language === "en" ? "No free slots for this size." : "Für diese Größe sind keine freien Plätze verfügbar.";
    $("card-arrange-status").textContent = label;
    return;
  }
  cardArrangementSnapshot.cardSlots = nextSlots;
  $("card-arrange-status").textContent = "";
  const handle = document.querySelector(`.grid > .${cardClass} .card-resize-handle`);
  if (handle) handle.setAttribute("aria-label", nextSize === 1 ? "Karte ist ein Platz groß. Zum Vergrößern nach rechts unten ziehen." : "Karte ist zwei Plätze groß. Zum Verkleinern nach links oben ziehen.");
  placeArrangementCards();
}

function renderEditControls() {
  document.querySelectorAll(".grid > .card").forEach((card) => {
    if (card.querySelector(".card-edit-toolbar")) return;
    const entry = cardDefinitions.find(([className]) => card.classList.contains(className));
    if (!entry) return;
    const toolbar = document.createElement("div");
    toolbar.className = "card-edit-toolbar";
    const canResize = !arrangementWideCards.has(entry[0]);
    toolbar.innerHTML = `<span class="card-drag-handle" title="Karte am Griff ziehen">⠿ Ziehen</span><button data-card-action="hide" title="Karte ausblenden">Ausblenden</button>`;
    card.appendChild(toolbar);
    if (canResize) {
      const handle = document.createElement("button");
      handle.type = "button"; handle.className = "card-resize-handle"; handle.setAttribute("aria-label", "Kartengröße ändern: an der Ecke ziehen"); handle.title = "An der Ecke ziehen, um die Karte auf zwei Plätze zu vergrößern oder wieder zu verkleinern";
      card.appendChild(handle);
      let pointerStart = null;
      handle.addEventListener("pointerdown", (event) => { if (!cardArrangementSnapshot) return; event.preventDefault(); event.stopPropagation(); pointerStart = { x: event.clientX, y: event.clientY }; handle.setPointerCapture(event.pointerId); });
      handle.addEventListener("pointermove", (event) => {
        if (!pointerStart || !cardArrangementSnapshot) return;
        const dx = event.clientX - pointerStart.x; const dy = event.clientY - pointerStart.y;
        const threshold = Math.max(34, document.querySelector(".grid").clientWidth / arrangementColumns * 0.3);
        const size = arrangementSpan(entry[0], cardArrangementSnapshot.cardSizes);
        if (dx > threshold && dy > 8 && size === 1) { resizeArrangementCard(entry[0], 2); pointerStart = { x: event.clientX, y: event.clientY }; }
        else if ((dx < -threshold || dy < -threshold) && size === 2) { resizeArrangementCard(entry[0], 1); pointerStart = { x: event.clientX, y: event.clientY }; }
      });
      handle.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        resizeArrangementCard(entry[0]);
      });
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, () => { pointerStart = null; });
    }
    toolbar.querySelectorAll("button").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        const action = button.dataset.cardAction;
        if (action === "size") { resizeArrangementCard(entry[0]); return; }
        if (action === "hide") {
          if (!cardArrangementSnapshot) return;
          const hidden = new Set(cardArrangementSnapshot.hiddenCards);
          hidden.add(entry[0]);
          cardArrangementSnapshot.hiddenCards = [...hidden];
          card.hidden = true;
          syncGridLayout();
        }
      });
    });
  });
}

function renderCardOptions() {
  const preferences = loadPreferences();
  const hiddenCards = [...(preferences.hiddenCards || [])];
  const elementSettings = preferences.cardElements || {};
  $("card-options").innerHTML = cardDefinitions.map(([className, label]) => `
    <details class="card-config">
      <summary><span class="card-config-visibility"><input type="checkbox" data-card="${className}" ${hiddenCards.includes(className) ? "" : "checked"}><strong>${label}</strong></span><span class="card-config-arrow" aria-hidden="true">⌄</span></summary>
      <div class="card-content-options">${(cardElementOptions[className] || []).map(([key, title]) => `<label><input type="checkbox" data-card-element="${key}" ${elementSettings[key] === false ? "" : "checked"}><span>${title}</span></label>`).join("") || '<small class="settings-hint">Für diese Karte gibt es keine einzelnen Anzeigefelder.</small>'}</div>
    </details>
  `).join("");

  $("card-options").querySelectorAll("input[data-card]").forEach((input) => {
    input.addEventListener("click", (event) => event.stopPropagation());
    input.addEventListener("change", () => {
      const next = loadPreferences();
      next.hiddenCards = [...$("card-options").querySelectorAll("input[data-card]:not(:checked)")].map((item) => item.dataset.card);
      savePreferences(next);
      applyPreferences();
    });
  });
  $("card-options").querySelectorAll("input[data-card-element]").forEach((input) => {
    input.addEventListener("click", (event) => event.stopPropagation());
    input.addEventListener("change", () => {
      const cardName = input.closest(".card-config").querySelector("input[data-card]").dataset.card;
      const next = loadPreferences();
      next.cardElements = { ...(next.cardElements || {}), [input.dataset.cardElement]: input.checked };
      savePreferences(next);
      applyPreferences();
      const matching = [...$("card-options").querySelectorAll(".card-config")].find((item) => item.querySelector("input[data-card]")?.dataset.card === cardName);
      if (matching) matching.open = true;
    });
  });
}

$("add-browser-shortcut").addEventListener("click", () => {
  const preferences = loadPreferences();
  const shortcuts = Array.isArray(preferences.browserShortcuts) ? [...preferences.browserShortcuts] : [];
  if (shortcuts.length >= MAX_BROWSER_SHORTCUTS) return;
  shortcuts.push({ title: "", url: "" });
  preferences.browserShortcuts = shortcuts;
  savePreferences(preferences);
  renderBrowserShortcutSettings();
  renderQuickAppTiles();
  $("browser-shortcut-settings").querySelector(`[data-shortcut-index="${shortcuts.length - 1}"] [data-shortcut-field="title"]`).focus();
});

$("browser-shortcut-settings").addEventListener("input", (event) => {
  const input = event.target.closest("[data-shortcut-field]");
  const row = input?.closest("[data-shortcut-index]");
  if (!input || !row) return;
  updateBrowserShortcut(Number(row.dataset.shortcutIndex), input.dataset.shortcutField, input.value);
});

$("browser-shortcut-settings").addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-shortcut-remove]");
  if (!removeButton) return;
  const index = Number(removeButton.dataset.shortcutRemove);
  const preferences = loadPreferences();
  const shortcuts = Array.isArray(preferences.browserShortcuts) ? [...preferences.browserShortcuts] : [];
  if (!Number.isInteger(index) || index < 0 || index >= shortcuts.length) return;
  shortcuts.splice(index, 1);
  preferences.browserShortcuts = shortcuts;
  savePreferences(preferences);
  $("browser-shortcut-status").textContent = "";
  renderBrowserShortcutSettings();
  renderQuickAppTiles();
  renderBrowserShortcuts();
});

$("browser-shortcut-grid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-shortcut-url]");
  const url = button && getBrowserShortcutUrl(button.dataset.shortcutUrl);
  if (url) window.hilfsanwendung.openUrl(url);
});

$("weather-location-save").addEventListener("click", async () => {
  const location = $("weather-location").value.trim();
  const preferences = loadPreferences();
  preferences.weatherLocation = location.slice(0, 80);
  savePreferences(preferences);
  $("weather-location-status").textContent = location
    ? "Ort gespeichert. Wetter wird aktualisiert..."
    : "Kein Ort festgelegt. Wetter wird nicht abgerufen.";
  await updateWeather();
  if (location) $("weather-location-status").textContent = "Ort gespeichert. Wetterdaten werden etwa alle 15 Minuten aktualisiert.";
});
$("weather-location").addEventListener("keydown", (event) => {
  if (event.key === "Enter") $("weather-location-save").click();
});

function createVolumeWriter(write, onError, delay = 30) {
  let timer = null;
  let pendingValue = null;
  let writing = false;
  const flush = async () => {
    if (writing || pendingValue === null) return;
    const value = pendingValue;
    pendingValue = null;
    writing = true;
    try {
      await write(value);
    } catch (error) {
      onError(error);
    } finally {
      writing = false;
      if (pendingValue !== null) timer = setTimeout(flush, 0);
    }
  };
  return (value, immediate) => {
    pendingValue = value;
    clearTimeout(timer);
    timer = setTimeout(flush, immediate ? 0 : delay);
  };
}

const writeSystemVolume = createVolumeWriter(async (value) => {
  await window.hilfsanwendung.setAudioVolume(value);
  if (audioSnapshot?.output) audioSnapshot.output.volume = value;
  $("audio-state").textContent = `${value}%`;
}, (error) => {
  $("audio-state").textContent = "Fehler";
  console.error("Systemlautstärke konnte nicht geändert werden.", error);
});

const writeMicrophoneVolume = createVolumeWriter(async (value) => {
  await window.hilfsanwendung.setAudioInputVolume(value);
  if (audioSnapshot?.input) audioSnapshot.input.volume = value;
}, (error) => {
  $("audio-state").textContent = "Fehler";
  console.error("Mikrofonlautstärke konnte nicht geändert werden.", error);
});

const writeSpotifyVolume = createVolumeWriter(async (value) => {
  await window.hilfsanwendung.setSpotifyVolume(value);
  $("spotify-action-status").textContent = "Spotify-Lautstärke angepasst.";
}, (error) => {
  $("spotify-action-status").textContent = error.message || "Spotify-Lautstärke nicht verfügbar.";
  console.error("Spotify-App-Lautstärke konnte nicht geändert werden.", error);
}, 80);

const writeGameVolume = createVolumeWriter(async ({ processName, value }) => {
  await window.hilfsanwendung.setGameAudioVolume(processName, value);
  if (gameVolumeProcess === processName) $("game-volume-status").textContent = "Lautstärke des Spiels";
}, (error) => {
  $("game-volume-status").textContent = error.message || "Spiellautstärke konnte nicht geändert werden";
  console.error("Spiellautstärke konnte nicht geändert werden.", error);
}, 0);

$("audio-volume").addEventListener("input", (event) => {
  $("audio-volume-value").textContent = `${event.currentTarget.value}%`;
  $("audio-state").textContent = `${event.currentTarget.value}%`;
  writeSystemVolume(Number(event.currentTarget.value));
});
$("audio-volume").addEventListener("change", (event) => {
  writeSystemVolume(Number(event.currentTarget.value), true);
});
$("audio-input-volume").addEventListener("input", (event) => {
  $("audio-input-volume-value").textContent = `${event.currentTarget.value}%`;
  writeMicrophoneVolume(Number(event.currentTarget.value));
});
$("audio-input-volume").addEventListener("change", (event) => {
  writeMicrophoneVolume(Number(event.currentTarget.value), true);
});
async function changeDefaultAudioDevice(flow, deviceId, select) {
  if (!deviceId) return;
  select.disabled = true;
  $("audio-state").textContent = "Wird geändert …";
  try {
    await window.hilfsanwendung.setAudioDefaultDevice(flow, deviceId);
    await updateAudio();
  } catch (error) {
    $("audio-state").textContent = "Fehler";
    console.error("Standard-Audiogerät konnte nicht geändert werden.", error);
    await updateAudio();
  } finally {
    select.disabled = !select.options.length || !select.options[0]?.value;
  }
}
$("audio-output-device").addEventListener("change", (event) => changeDefaultAudioDevice(0, event.currentTarget.value, event.currentTarget));
$("audio-input-device").addEventListener("change", (event) => changeDefaultAudioDevice(1, event.currentTarget.value, event.currentTarget));
$("game-volume").addEventListener("input", (event) => {
  $("game-volume-value").textContent = `${event.currentTarget.value}%`;
  $("game-volume-status").textContent = "Wird angepasst...";
  writeGameVolume({ processName: gameVolumeProcess, value: Number(event.currentTarget.value) });
});
$("game-volume").addEventListener("change", (event) => {
  writeGameVolume({ processName: gameVolumeProcess, value: Number(event.currentTarget.value) }, true);
});
$("audio-output-mute").addEventListener("click", async () => {
  if (!audioSnapshot?.output?.available) return;
  const muted = !audioSnapshot.output.muted;
  audioSnapshot.output.muted = muted;
  renderAudioSnapshot(audioSnapshot);
  try {
    await window.hilfsanwendung.setAudioOutputMute(muted);
    await updateAudio();
  } catch (error) {
    audioSnapshot.output.muted = !muted;
    renderAudioSnapshot(audioSnapshot);
    $("audio-state").textContent = "Fehler";
    console.error("Ausgabe-Stummschaltung konnte nicht geändert werden.", error);
  }
});
$("audio-input-mute").addEventListener("click", async () => {
  if (!audioSnapshot?.input?.available) return;
  const muted = !audioSnapshot.input.muted;
  audioSnapshot.input.muted = muted;
  renderAudioSnapshot(audioSnapshot);
  try {
    await window.hilfsanwendung.setAudioInputMute(muted);
    await updateAudio();
  } catch (error) {
    audioSnapshot.input.muted = !muted;
    renderAudioSnapshot(audioSnapshot);
    $("audio-state").textContent = "Fehler";
    console.error("Mikrofon-Stummschaltung konnte nicht geändert werden.", error);
  }
});

$("browser-shortcut-grid").addEventListener("load", (event) => {
  const image = event.target;
  if (!image.matches(".website-favicon")) return;
  image.parentElement.classList.add("has-favicon");
}, true);

$("browser-shortcut-grid").addEventListener("error", (event) => {
  const image = event.target;
  if (!image.matches(".website-favicon")) return;
  const button = image.closest("[data-shortcut-url]");
  const candidates = getBrowserShortcutFaviconCandidates(button?.dataset.shortcutUrl);
  const nextIndex = Number(image.dataset.faviconIndex) + 1;
  if (nextIndex < candidates.length) {
    image.dataset.faviconIndex = String(nextIndex);
    image.src = candidates[nextIndex];
  } else {
    image.hidden = true;
  }
}, true);

$("sensor-refresh-rate").addEventListener("input", (event) => {
  const seconds = getSystemRefreshSeconds(event.currentTarget.value);
  const preferences = loadPreferences();
  preferences.sensorRefreshSeconds = seconds;
  savePreferences(preferences);
  event.currentTarget.value = String(seconds);
  $("sensor-refresh-rate-value").textContent = `${seconds} Sek.`;
  configureSystemRefreshRate(isGameModeActive(preferences) ? Math.max(30, seconds) : seconds);
  updateSystem();
});

$("settings-button").addEventListener("click", () => {
  try { closeAppearanceWorkspace(); } catch (error) { console.error("Darstellungsfenster konnte nicht geschlossen werden.", error); }
  try { closeSectionDrawer(); } catch (error) { console.error("Seitenleiste konnte nicht geschlossen werden.", error); }
  document.body.classList.add("settings-open");
  $("settings-panel").classList.add("open");
  $("settings-panel").setAttribute("aria-hidden", "false");
  $("settings-backdrop").classList.add("open");
  $("settings-backdrop").setAttribute("aria-hidden", "false");
  try { renderSystemWarningSettings(); } catch (error) { console.error("Warnungseinstellungen konnten nicht aufgebaut werden.", error); }
});
$("classic-settings-button").addEventListener("click", () => $("settings-button").click());
$("classic-style-button").addEventListener("click", openStyleDrawer);
$("right-menu-style").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  preferences.rightMenuStyle = event.currentTarget.value === "classic" ? "classic" : "hamburger";
  delete preferences.dockQuickEnabled;
  savePreferences(preferences);
  applyPreferences();
});
$("system-warning-options").addEventListener("change", (event) => {
  const field = event.target.closest("[data-warning-field]");
  if (!field) return;
  const definition = window.SidekickSystemWarnings.definitions.find(
    (item) => item.id === field.dataset.warningId
  );
  if (!definition) return;

  const preferences = loadPreferences();
  const settings = preferences.systemWarnings && typeof preferences.systemWarnings === "object"
    ? { ...preferences.systemWarnings }
    : {};
  const previous = settings[definition.id] && typeof settings[definition.id] === "object"
    ? settings[definition.id]
    : {};
  const setting = {
    enabled: typeof previous.enabled === "boolean" ? previous.enabled : true,
    threshold: window.SidekickSystemWarnings.normalizeWarningThreshold(previous.threshold, definition),
  };
  if (field.dataset.warningField === "enabled") {
    setting.enabled = field.checked;
  } else {
    const normalize = window.SidekickSystemWarnings?.normalizeWarningThreshold;
    setting.threshold = normalize ? normalize(field.value, definition) : Math.max(definition.minThreshold, Math.min(definition.maxThreshold, Number(field.value) || definition.defaultThreshold));
  }
  settings[definition.id] = setting;
  preferences.systemWarnings = settings;
  savePreferences(preferences);
  renderSystemWarningSettings();
  renderSystemWarningBanner(latestSystemData);
});
$("system-warning-settings").addEventListener("click", () => {
  $("settings-button").click();
  document.querySelector('[data-settings-tab="warnings"]').click();
});
const appearanceGroup = document.querySelector('[data-settings-group="appearance"]');
const appearanceGroupHome = appearanceGroup.parentElement;
function closeAppearanceWorkspace(returnToSettings = false) {
  if (appearanceGroup.parentElement !== appearanceGroupHome) appearanceGroupHome.append(appearanceGroup);
  appearanceGroup.hidden = true;
  appearanceGroup.classList.remove("active");
  $("appearance-workspace").hidden = true;
  const systemTab = document.querySelector('[data-settings-tab="system"]');
  if (systemTab) systemTab.click();
  if (returnToSettings) $("settings-button").click();
}
function finishCardArrangement() {
  document.body.classList.remove("edit-mode");
  $("card-edit-tools").hidden = true;
  $("card-edit-actions").hidden = true;
  document.querySelectorAll(".card-drop-slot").forEach((slot) => slot.remove());
  syncGridLayout();
}
function startCardArrangement() {
  closeAppearanceWorkspace();
  const preferences = loadPreferences();
  cardArrangementSnapshot = {
    cardOrder: [...document.querySelectorAll(".grid > .card")].map((card) =>
      cardDefinitions.find(([className]) => card.classList.contains(className))?.[0]
    ).filter(Boolean),
    hiddenCards: [...(preferences.hiddenCards || [])],
    cardSizes: { ...(preferences.cardSizes || {}) },
    clockPositionPercent: Math.max(12, Math.min(75, Number(preferences.clockPositionPercent) || 50)),
    cardSlots: (() => {
      const order = [...document.querySelectorAll(".grid > .card")].map((card) =>
      cardDefinitions.find(([className]) => card.classList.contains(className))?.[0]
      ).filter(Boolean);
      const defaults = buildInitialArrangementSlots(order, preferences.cardSizes || {});
      return order.every((name) => Number.isInteger(preferences.cardSlots?.[name]))
        ? { ...defaults, ...preferences.cardSlots }
        : defaults;
    })(),
  };
  document.body.classList.add("edit-mode");
  $("card-edit-tools").hidden = false;
  $("card-edit-actions").hidden = false;
  $("clock-position-slider").value = String(cardArrangementSnapshot.clockPositionPercent);
  requestAnimationFrame(syncGridLayout);
  renderEditControls();
  renderArrangementSlots();
  placeArrangementCards();
}
function saveClockPosition(value) {
  const clockPositionPercent = Math.max(12, Math.min(75, Math.round(Number(value) || 50)));
  if (cardArrangementSnapshot) cardArrangementSnapshot.clockPositionPercent = clockPositionPercent;
  $("clock-position-slider").value = String(clockPositionPercent);
  document.documentElement.style.setProperty("--clock-position", `${clockPositionPercent}%`);
}
function saveCardArrangement() {
  if (!cardArrangementSnapshot) return;
  const preferences = loadPreferences();
  preferences.cardOrder = [...document.querySelectorAll(".grid > .card")].map((card) =>
    cardDefinitions.find(([className]) => card.classList.contains(className))?.[0]
  ).filter(Boolean);
  preferences.hiddenCards = [...cardArrangementSnapshot.hiddenCards];
  preferences.clockPositionPercent = cardArrangementSnapshot.clockPositionPercent;
  preferences.cardSlots = { ...cardArrangementSnapshot.cardSlots };
  preferences.cardSizes = { ...cardArrangementSnapshot.cardSizes };
  preferences.cardOrder = Object.entries(cardArrangementSnapshot.cardSlots).sort((a, b) => a[1] - b[1]).map(([name]) => name);
  savePreferences(preferences);
  cardArrangementSnapshot = null;
  applyPreferences();
  finishCardArrangement();
}
function resetCardArrangement() {
  if (!cardArrangementSnapshot) return finishCardArrangement();
  const original = cardArrangementSnapshot;
  cardArrangementSnapshot = null;
  applyCardOrder(original.cardOrder);
  document.querySelectorAll(".card-drop-slot").forEach((slot) => slot.remove());
  applyPreferences();
  finishCardArrangement();
}
$("clock-position-slider").addEventListener("input", (event) => saveClockPosition(event.currentTarget.value));
$("clock-center-button").addEventListener("click", () => saveClockPosition(50));
$("appearance-workspace-close").addEventListener("click", () => closeAppearanceWorkspace(true));
$("card-arrange-button").addEventListener("click", startCardArrangement);
$("card-arrange-save").addEventListener("click", saveCardArrangement);
$("card-arrange-reset").addEventListener("click", resetCardArrangement);
document.querySelectorAll("[data-settings-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    const selectedGroup = button.dataset.settingsTab;
    if (selectedGroup === "warnings") renderSystemWarningSettings();
    if (selectedGroup === "quick" && !quickLaunchItems.length) void loadQuickAppChoices();
    document.querySelectorAll("[data-settings-tab]").forEach((tab) => {
      const selected = tab === button;
      tab.classList.toggle("active", selected);
      if (selected) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    });
    document.querySelectorAll("[data-settings-group]").forEach((group) => {
      const selected = group.dataset.settingsGroup === selectedGroup;
      group.classList.toggle("active", selected);
      group.hidden = !selected;
    });
    if (selectedGroup === "appearance") {
      $("settings-close").click();
      $("appearance-workspace").append(appearanceGroup);
      appearanceGroup.append($("appearance-workspace-close"));
      appearanceGroup.scrollTop = 0;
      appearanceGroup.hidden = false;
      $("appearance-workspace").hidden = false;
    }
  });
});
// Keep settings focused: move the existing control sections into their own tabs.
const settingsGroup = (name) => document.querySelector(`[data-settings-group="${name}"]`);
const moveSetting = (selector, target) => {
  const node = document.querySelector(selector)?.closest(".settings-section");
  if (node && target) target.append(node);
};
moveSetting("#game-mode-enabled", settingsGroup("performance"));
moveSetting("#sensor-refresh-rate", settingsGroup("performance"));
moveSetting("#spotify-client-id", settingsGroup("integrations"));
moveSetting(".privacy-note", settingsGroup("integrations"));
moveSetting("#update-status", settingsGroup("updates"));
const systemSettingsGroup = settingsGroup("system");
const systemRefreshOutput = $("sensor-refresh-rate-value");
if (systemRefreshOutput) systemRefreshOutput.textContent = `${$("sensor-refresh-rate").value} Sek.`;
$("settings-close").addEventListener("click", () => {
  document.body.classList.remove("settings-open");
  $("settings-panel").classList.remove("open");
  $("settings-panel").setAttribute("aria-hidden", "true");
  $("settings-backdrop").classList.remove("open");
  $("settings-backdrop").setAttribute("aria-hidden", "true");
});
$("settings-backdrop").addEventListener("click", (event) => {
  if (event.target === $("settings-backdrop")) $("settings-close").click();
});
$("language-select").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  preferences.language = event.target.value;
  savePreferences(preferences);
  applyPreferences();
});
function moveColorProfile(direction) {
  const preferences = loadPreferences();
  let index = COLOR_PROFILES.findIndex((profile) => profile.id === preferences.theme);
  if (index < 0) index = 0;
  index = Math.max(0, Math.min(COLOR_PROFILES.length - 1, index + direction));
  preferences.theme = COLOR_PROFILES[index].id;
  savePreferences(preferences);
  applyPreferences();
}
$("profile-prev").addEventListener("click", () => moveColorProfile(-1));
$("profile-next").addEventListener("click", () => moveColorProfile(1));
$("gpu-display-mode").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  preferences.gpuDisplayMode = event.currentTarget.value;
  savePreferences(preferences);
  if (latestSystemData) renderSelectedGpuStats(latestSystemData.graphics || []);
});

$("appearance-mode").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  preferences.appearanceMode = event.target.value === "light" ? "light" : "dark";
  savePreferences(preferences);
  applyPreferences();
});
$("design-system").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  preferences.designSystem = ["classic", "glass"].includes(event.target.value)
    ? event.target.value
    : "classic";
  savePreferences(preferences);
  applyPreferences();
});
$("spotify-artwork-lookup").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  preferences.spotifyArtworkLookup = event.currentTarget.checked;
  savePreferences(preferences);
  applyPreferences();
});
$("custom-accent-color").addEventListener("input", (event) => { const preferences = loadPreferences(); preferences.customAccentColor = event.target.value; savePreferences(preferences); applyPreferences(); });
$("custom-background-color").addEventListener("input", (event) => { const preferences = loadPreferences(); preferences.customBackgroundColor = event.target.value; savePreferences(preferences); applyPreferences(); });
$("custom-background-image").addEventListener("change", (event) => {
  const file = event.target.files?.[0]; if (!file) return;
  if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) { window.alert("Bitte wähle ein Bild bis maximal 2 MB."); event.target.value = ""; return; }
  const reader = new FileReader();
  reader.onload = () => { const preferences = loadPreferences(); preferences.customBackgroundImage = String(reader.result); savePreferences(preferences); applyPreferences(); };
  reader.readAsDataURL(file);
});
$("clear-background-image").addEventListener("click", () => { const preferences = loadPreferences(); delete preferences.customBackgroundImage; savePreferences(preferences); applyPreferences(); $("custom-background-image").value = ""; });

$("font-select").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  preferences.font = event.target.value;
  savePreferences(preferences);
  document.documentElement.style.setProperty("--app-font", `"${preferences.font}", "Segoe UI", sans-serif`);
});

$("font-size").addEventListener("input", (event) => {
  const preferences = loadPreferences();
  preferences.fontSize = Number(event.target.value);
  savePreferences(preferences);
  document.documentElement.style.setProperty("--app-font-size", `${preferences.fontSize}px`);
  document.documentElement.style.setProperty("--user-font-scale", String(preferences.fontSize / 14));
  $("font-size-value").textContent = `${preferences.fontSize} px`;
  syncGridLayout();
});

$("desktop-shortcut").addEventListener("change", async (event) => {
  const preferences = loadPreferences();
  preferences.desktopShortcut = event.target.checked;
  savePreferences(preferences);
  await updateDesktopShortcut(event.target.checked);
});

$("auto-start").addEventListener("change", async (event) => {
  const checkbox = event.currentTarget;
  const enabled = checkbox.checked;
  $("auto-start-status").textContent = "";
  try {
    await updateAutoStartSetting(enabled);
  } catch (error) {
    console.error("Windows-Autostart konnte nicht geändert werden.", error);
    checkbox.checked = !enabled;
    const preferences = loadPreferences();
    preferences.autoStart = !enabled;
    savePreferences(preferences);
    $("auto-start-status").textContent = "Autostart konnte nicht geändert werden: " + error.message;
  }
});

async function updateAutoStartSetting(enabled) {
  const previous = loadPreferences().autoStart === true;
  try {
    if (window.hilfsanwendung?.setAutoStart) {
      const savedState = await window.hilfsanwendung.setAutoStart(enabled);
      if (savedState !== enabled) throw new Error("Windows hat die Änderung nicht übernommen.");
    }
    const preferences = loadPreferences();
    preferences.autoStart = enabled;
    savePreferences(preferences);
    $("auto-start").checked = enabled;
    setAutoStartPlacement(enabled);
  } catch (error) {
    const preferences = loadPreferences();
    preferences.autoStart = previous;
    savePreferences(preferences);
    $("auto-start").checked = previous;
    setAutoStartPlacement(previous);
    throw error;
  }
}

function setAutoStartPlacement(enabled) {
  const card = $("settings-startup");
  const bottom = $("settings-startup-bottom");
  if (card.parentElement !== bottom) bottom.append(card);
  bottom.hidden = false;
}

async function syncAutoStartSetting() {
  if (!window.hilfsanwendung?.getAutoStart) {
    showWelcomeSetup();
    return;
  }
  try {
    const enabled = await window.hilfsanwendung.getAutoStart();
    await updateAutoStartSetting(enabled);
    if (readProtectedLocalValue("sidekick-onboarding-complete") !== "true") {
      $("welcome-auto-start").checked = enabled;
    }
  } catch (error) {
    console.error("Windows-Autostartstatus konnte nicht gelesen werden.", error);
    $("auto-start-status").textContent = "Autostartstatus konnte nicht gelesen werden: " + error.message;
  }
  showWelcomeSetup();
}

function updateFullscreenButton(fullscreen) {
  const button = $("fullscreen-button");
  const label = fullscreen ? "Vollbild beenden / Fenster verkleinern" : "Vollbild (Taskleiste ausblenden)";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-pressed", String(fullscreen));
  button.innerHTML = fullscreen
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v6H3m18 0h-6V3M3 15h6v6m12-6h-6v6"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg>';
}

$("window-minimize-button").addEventListener("click", async () => {
  try {
    await window.hilfsanwendung?.minimizeWindow?.();
  } catch (error) {
    console.error("Fenster konnte nicht minimiert werden.", error);
  }
});

$("window-close-button").addEventListener("click", async () => {
  try {
    await window.hilfsanwendung?.closeWindow?.();
  } catch (error) {
    console.error("Fenster konnte nicht geschlossen werden.", error);
  }
});

$("fullscreen-button").addEventListener("click", async () => {
  try {
    const fullscreen = await window.hilfsanwendung?.toggleFullscreen?.();
    if (typeof fullscreen === "boolean") updateFullscreenButton(fullscreen);
  } catch (error) {
    console.error("Vollbildmodus konnte nicht geändert werden.", error);
  }
});

window.hilfsanwendung?.onFullscreenChanged?.(updateFullscreenButton);

async function updateDesktopShortcut(enabled) {
  if (!window.hilfsanwendung?.setDesktopShortcut) return true;
  try {
    await window.hilfsanwendung.setDesktopShortcut(enabled);
    return true;
  } catch (error) {
    console.error("Desktop-Verknüpfung konnte nicht aktualisiert werden.", error);
    $("desktop-shortcut").checked = !enabled;
    const preferences = loadPreferences();
    preferences.desktopShortcut = !enabled;
    savePreferences(preferences);
    return false;
  }
}

$("welcome-theme").addEventListener("change", () => {
  const preferences = loadPreferences();
  preferences.theme = $("welcome-theme").value;
  delete preferences.accentColor;
  delete preferences.backgroundColor;
  savePreferences(preferences);
  applyPreferences();
});

$("welcome-start").addEventListener("click", async () => {
  const preferences = loadPreferences();
  preferences.language = $("welcome-language").value;
  preferences.theme = $("welcome-theme").value;
  preferences.desktopShortcut = $("welcome-shortcut").checked;
  savePreferences(preferences);
  applyPreferences();

  try {
    // Bei deaktivierter Checkbox die Shortcut-API gar nicht aufrufen. Eine
    // fehlende oder nicht löschbare Verknüpfung darf die Einrichtung nicht blockieren.
    if (preferences.desktopShortcut) {
      const shortcutUpdated = await updateDesktopShortcut(true);
      if (!shortcutUpdated) {
        $("welcome-error").textContent = "Die Desktop-Verknüpfung konnte nicht erstellt werden. Du kannst Sidekick trotzdem einrichten und es später in den Einstellungen erneut versuchen.";
        return;
      }
    }
    await updateAutoStartSetting($("welcome-auto-start").checked);
    writeProtectedLocalValue("sidekick-onboarding-complete", "true");
    $("welcome-backdrop").classList.remove("open");
    $("welcome-backdrop").setAttribute("aria-hidden", "true");
    showTutorial();
  } catch (error) {
    $("welcome-auto-start").checked = loadPreferences().autoStart === true;
    $("welcome-error").textContent = "Einrichtung fehlgeschlagen: " + error.message;
  }
});

function showWelcomeSetup() {
  if (readProtectedLocalValue("sidekick-onboarding-complete") === "true") return;
  $("welcome-language").value = loadPreferences().language || "de";
  $("welcome-theme").value = loadPreferences().theme || "charcoal";
  $("welcome-auto-start").checked = loadPreferences().autoStart === true;
  $("welcome-backdrop").classList.add("open");
  $("welcome-backdrop").setAttribute("aria-hidden", "false");
}

function showTutorial(force = false) {
  if (!force && readProtectedLocalValue("sidekick-tutorial-complete") === "true") return;
  switchAppTab("dashboard");
  tutorialPage = 0;
  $("tutorial-backdrop").classList.add("open"); $("tutorial-backdrop").setAttribute("aria-hidden", "false");
  requestAnimationFrame(renderTutorialPage);
}
function closeTutorial() {
  writeProtectedLocalValue("sidekick-tutorial-complete", "true");
  tutorialTargetElement?.classList.remove("tutorial-highlight");
  tutorialTargetElement = null;
  $("tutorial-backdrop").classList.remove("open");
  $("tutorial-backdrop").setAttribute("aria-hidden", "true");
}
function renderTutorialPage() {
  const { title, copy, target } = tutorialPages[tutorialPage];
  $("tutorial-title").textContent = title; $("tutorial-copy").textContent = copy;
  $("tutorial-step-label").textContent = `SIDEKICK KURZ ERKLÄRT · ${tutorialPage + 1}/${tutorialPages.length}`;
  $("tutorial-next").textContent = tutorialPage === tutorialPages.length - 1 ? "Fertig ✓" : "Weiter →";
  tutorialTargetElement?.classList.remove("tutorial-highlight");
  let element = document.querySelector(target);
  if (!element || element.hidden || element.getBoundingClientRect().width < 1 || element.getBoundingClientRect().height < 1) {
    element = document.querySelector(".topbar");
  }
  const panel = document.querySelector(".tutorial-panel");
  if (!element || !panel) return;
  tutorialTargetElement = element;
  element.classList.add("tutorial-highlight");
  const rect = element.getBoundingClientRect();
  const width = Math.min(380, window.innerWidth - 28);
  panel.style.width = `${width}px`;
  const left = Math.max(14, Math.min(window.innerWidth - width - 14, rect.left + rect.width / 2 - width / 2));
  panel.style.left = `${left}px`;
  const panelHeight = panel.offsetHeight || 230;
  const above = rect.bottom + panelHeight + 20 > window.innerHeight;
  panel.style.top = `${above ? Math.max(12, rect.top - panelHeight - 18) : Math.min(window.innerHeight - panelHeight - 12, rect.bottom + 18)}px`;
  const pointer = panel.querySelector(".tutorial-pointer");
  pointer.classList.toggle("pointer-down", above);
  pointer.classList.toggle("pointer-up", !above);
  pointer.textContent = above ? "↓" : "↑";
  pointer.style.left = `${Math.max(20, Math.min(width - 30, rect.left + rect.width / 2 - left))}px`;
}
$("tutorial-skip").addEventListener("click", closeTutorial);
$("tutorial-next").addEventListener("click", () => { if (tutorialPage === tutorialPages.length - 1) closeTutorial(); else { tutorialPage++; renderTutorialPage(); } });
if (readProtectedLocalValue("sidekick-onboarding-complete") === "true") showTutorial();
$("restart-tutorial").addEventListener("click", () => { $("settings-close").click(); showTutorial(true); });
window.addEventListener("resize", () => {
  if ($("tutorial-backdrop").classList.contains("open")) renderTutorialPage();
});

const sectionDrawer = $("section-drawer");
const sectionDrawerBackdrop = $("section-drawer-backdrop");
// Render the flyout outside the clipped app shell so dashboard cards cannot
// create a stacking context above it.
document.body.append(sectionDrawerBackdrop, sectionDrawer);
let sectionDrawerCloseTimer = null;
function closeSectionDrawer() {
  clearTimeout(sectionDrawerCloseTimer); sectionDrawer.classList.remove("open");
  $("section-drawer-toggle")?.setAttribute("aria-expanded", "false");
  $("section-nav-toggle").setAttribute("aria-expanded", "false");
  sectionDrawerCloseTimer = setTimeout(() => { sectionDrawer.setAttribute("aria-hidden", "true"); $("section-drawer-backdrop").hidden = true; document.body.classList.remove("section-drawer-open"); }, 250);
}
function openSectionDrawer() {
  clearTimeout(sectionDrawerCloseTimer);
  document.body.classList.add("section-drawer-open");
  $("section-drawer-backdrop").hidden = false; sectionDrawer.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => sectionDrawer.classList.add("open")); $("section-nav-toggle").setAttribute("aria-expanded", "true");
}
$("section-nav-toggle").addEventListener("click", () => sectionDrawer.classList.contains("open") ? closeSectionDrawer() : openSectionDrawer());
$("section-drawer-backdrop").addEventListener("click", closeSectionDrawer);
document.addEventListener("pointerdown", (event) => {
  if (sectionDrawer.classList.contains("open") && !sectionDrawer.contains(event.target) && !$("section-nav-toggle").contains(event.target)) closeSectionDrawer();
});

const headerMenu = $("header-menu");
// The right flyout also lives at document level, independent of the header's
// stacking context and card layout.
document.body.append(headerMenu);
let headerMenuCloseTimer = null;
function closeHeaderMenu() {
  if (headerMenu.hidden) return;
  headerMenu.classList.remove("open");
  clearTimeout(headerMenuCloseTimer);
  headerMenuCloseTimer = setTimeout(() => {
    if (headerMenu.classList.contains("open")) return;
    headerMenu.hidden = true;
    document.body.classList.remove("header-menu-open");
  }, 300);
  $("header-menu-toggle").setAttribute("aria-expanded", "false");
}
$("header-menu-toggle").addEventListener("click", () => {
  const open = headerMenu.hidden;
  if (open) {
    clearTimeout(headerMenuCloseTimer);
    document.body.classList.add("header-menu-open");
    headerMenu.hidden = false;
    requestAnimationFrame(() => headerMenu.classList.add("open"));
  } else {
    closeHeaderMenu();
  }
  $("header-menu-toggle").setAttribute("aria-expanded", String(open));
});
document.addEventListener("pointerdown", (event) => {
  if (!headerMenu.hidden && !headerMenu.contains(event.target) && !$("header-menu-toggle").contains(event.target)) closeHeaderMenu();
});
headerMenu.addEventListener("click", (event) => {
  const action = event.target.closest("[data-menu-action]")?.dataset.menuAction;
  if (!action) return;
  closeHeaderMenu();
  if (action === "settings") $("settings-button").click();
  if (action === "styles") openStyleDrawer();
  if (action === "task-manager") window.hilfsanwendung.openTaskManager();
  if (action === "quick-launch") openQuickLauncher();
});

function renderSidebrowsTabs() {
  const root = $("sidebrows-tabs"); const addButton = $("sidebrows-new-tab"); root.replaceChildren(addButton);
  for (const tab of sidebrowsTabs) {
    const item = document.createElement("div"); item.className = `sidebrows-tab${tab.id === activeSidebrowsTabId ? " active" : ""}`;
    const select = document.createElement("button"); select.type = "button"; select.className = "sidebrows-tab-select"; select.textContent = tab.title || "Neuer Tab"; select.addEventListener("click", () => activateSidebrowsTab(tab.id));
    const close = document.createElement("button"); close.type = "button"; close.className = "sidebrows-tab-close"; close.textContent = "×"; close.setAttribute("aria-label", "Tab schließen"); close.addEventListener("click", () => closeSidebrowsTab(tab.id));
    item.append(select, close); root.append(item);
  }
}
function activateSidebrowsTab(id) {
  const tab = sidebrowsTabs.find((item) => item.id === id); if (!tab) return;
  activeSidebrowsTabId = id;
  for (const item of sidebrowsTabs) {
    const active = item.id === id;
    item.view.classList.toggle("active", active);
    item.view.style.removeProperty("display");
  }
  $("sidebrows-url").value = tab.view.getURL() === "about:blank" ? "" : tab.view.getURL();
  renderSidebrowsTabs();
}
function closeSidebrowsTab(id) {
  const index = sidebrowsTabs.findIndex((tab) => tab.id === id); if (index < 0) return;
  sidebrowsTabs[index].view.remove(); sidebrowsTabs.splice(index, 1);
  if (!sidebrowsTabs.length) createSidebrowsTab("https://www.google.com");
  else if (activeSidebrowsTabId === id) activateSidebrowsTab(sidebrowsTabs[Math.max(0, index - 1)].id);
  renderSidebrowsTabs();
}
function createSidebrowsTab(url = "about:blank") {
  if (sidebrowsTabs.length >= 12) { $("sidebrows-state").textContent = "Maximal 12 Tabs"; return; }
  const id = `browser-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const view = document.createElement("webview"); view.className = "sidebrows-webview"; view.setAttribute("partition", "persist:sidebrows"); view.setAttribute("src", "about:blank"); view.setAttribute("allowpopups", "false");
  const tab = { id, title: "Neuer Tab", view, pendingUrl: url !== "about:blank" ? url : "", ready: false }; sidebrowsTabs.push(tab); sidebrowsInitialized = true;
  view.addEventListener("will-navigate", (event) => { try { if (new URL(event.url).protocol !== "https:") event.preventDefault(); } catch { event.preventDefault(); } });
  view.addEventListener("dom-ready", () => { tab.ready = true; if (tab.pendingUrl) { const pending = tab.pendingUrl; tab.pendingUrl = ""; view.loadURL(pending); } });
  const syncUrl = () => { if (activeSidebrowsTabId === id) $("sidebrows-url").value = view.getURL(); };
  view.addEventListener("did-navigate", syncUrl); view.addEventListener("did-navigate-in-page", syncUrl);
  view.addEventListener("page-title-updated", (event) => { tab.title = String(event.title || "Neuer Tab").slice(0, 60); if (activeSidebrowsTabId === id) $("sidebrows-state").textContent = tab.title; renderSidebrowsTabs(); });
  view.addEventListener("did-fail-load", (event) => { if (event.errorCode !== -3 && activeSidebrowsTabId === id) $("sidebrows-state").textContent = "Seite konnte nicht geladen werden"; });
  $("sidebrows-webviews").append(view);
  activateSidebrowsTab(id);
}
function currentBrowserView() { return sidebrowsTabs.find((tab) => tab.id === activeSidebrowsTabId)?.view || null; }
function navigateBrowserTab(url) { const tab = sidebrowsTabs.find((item) => item.id === activeSidebrowsTabId); if (!tab) return; if (tab.ready) tab.view.loadURL(url); else tab.pendingUrl = url; }
function switchAppTab(name) {
  const dashboard = name === "dashboard", browser = name === "sidebrows", bot = name === "sidebot";
  document.body.classList.toggle("sidebrows-active", browser); document.body.classList.toggle("sidebot-active", bot);
  $("dashboard-view").hidden = !dashboard; $("sidebrows-view").hidden = !browser; $("sidebot-view").hidden = !bot;
  document.querySelectorAll("[data-app-tab]").forEach((tab) => tab.classList.toggle("active", tab.dataset.appTab === name));
  if (browser && !sidebrowsInitialized) createSidebrowsTab("https://www.google.com");
  if (browser) $("sidebrows-url").focus();
  if (bot) window.SideBot?.activate();
  if (dashboard) requestAnimationFrame(syncGridLayout);
}
function openSideBrows(url = "https://www.google.com") {
  switchAppTab("sidebrows");
  const view = currentBrowserView();
  if (url && view) { $("sidebrows-url").value = url; view.loadURL(url); }
}
$("sidebrows-new-tab").addEventListener("click", () => {
  createSidebrowsTab("https://www.google.com");
  $("sidebrows-url").value = "https://www.google.com";
  $("sidebrows-url").placeholder = "Google suchen oder Webadresse eingeben";
  $("sidebrows-url").focus();
  $("sidebrows-url").select();
});
document.querySelectorAll("[data-app-tab]").forEach((tab) => tab.addEventListener("click", () => {
  if (tab.dataset.appTab === "dashboard" && !$('appearance-workspace').hidden) closeAppearanceWorkspace(false);
  switchAppTab(tab.dataset.appTab);
  closeSectionDrawer();
}));
$("sidebrows-address").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = $("sidebrows-url").value.trim(); if (!value) return;
  let target;
  try { target = /^https?:\/\//i.test(value) ? new URL(value) : (/\s|^localhost$/i.test(value) || !value.includes(".") ? new URL(`https://www.google.com/search?q=${encodeURIComponent(value)}`) : new URL(`https://${value}`)); if (!['https:', 'http:'].includes(target.protocol)) throw new Error(); }
  catch { $("sidebrows-state").textContent = "Bitte Suchtext oder gültige Webadresse eingeben"; return; }
  if (target.protocol !== "https:") { $("sidebrows-state").textContent = "SideBrows öffnet nur HTTPS-Seiten"; return; }
  navigateBrowserTab(target.toString());
});
$("sidebrows-back").addEventListener("click", () => { const view = currentBrowserView(); if (view?.canGoBack()) view.goBack(); });
$("sidebrows-forward").addEventListener("click", () => { const view = currentBrowserView(); if (view?.canGoForward()) view.goForward(); });
$("sidebrows-reload").addEventListener("click", () => currentBrowserView()?.reload());

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openQuickLauncher();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l" && document.body.classList.contains("sidebrows-active")) { event.preventDefault(); $("sidebrows-url").focus(); }
  if (event.key === "Escape") {
    if ($("quick-launch-backdrop").classList.contains("open")) closeQuickLauncher();
    else if ($("game-library-backdrop").classList.contains("open")) closeGameLibrary();
    else if ($("history-backdrop").classList.contains("open")) $("history-close").click();
    else if ($("update-popup-backdrop").classList.contains("open")) $("update-popup-later").click();
    else if ($("tutorial-backdrop").classList.contains("open")) closeTutorial();
    else if (!$("sidebot-settings-backdrop").hidden) window.SideBot?.closeSettings?.();
    else if ($("section-drawer").classList.contains("open")) closeSectionDrawer();
    else if (document.body.classList.contains("edit-mode")) resetCardArrangement();
    else if (!$('appearance-workspace').hidden) closeAppearanceWorkspace();
    else if ($("settings-panel").classList.contains("open")) $("settings-close").click();
  }
});

let draggedCard = null;
document.querySelectorAll(".card").forEach((card) => {
  card.setAttribute("draggable", "false");
  card.addEventListener("pointerdown", (event) => {
    if (!document.body.classList.contains("edit-mode")) return;
    card.setAttribute("draggable", String(Boolean(event.target.closest(".card-drag-handle"))));
  });
  card.addEventListener("dragstart", (event) => {
    if (!document.body.classList.contains("edit-mode")) {
      event.preventDefault();
      return;
    }
    draggedCard = card;
    card.classList.add("dragging");
  });
  card.addEventListener("dragend", () => {
    card.classList.remove("dragging");
    card.setAttribute("draggable", "false");
    draggedCard = null;
  });
  card.addEventListener("dragover", (event) => {
    if (document.body.classList.contains("edit-mode")) event.preventDefault();
  });
  card.addEventListener("drop", (event) => {
    event.preventDefault();
    if (!draggedCard || draggedCard === card || !cardArrangementSnapshot) return;
    const targetClass = cardDefinitions.find(([name]) => card.classList.contains(name))?.[0];
    const targetSlot = cardArrangementSnapshot.cardSlots[targetClass];
    if (Number.isInteger(targetSlot)) moveArrangementCard(draggedCard, targetSlot);
  });
});

let gridLayoutFrame = 0;
function queueGridLayout() {
  // The arrangement editor already owns explicit 20-slot geometry. Running the
  // normal responsive layout while dragging causes repeated full-grid reflows.
  if (document.body.classList.contains("edit-mode")) return;
  if (gridLayoutFrame) return;
  gridLayoutFrame = requestAnimationFrame(() => {
    gridLayoutFrame = 0;
    syncGridLayout();
  });
}
window.addEventListener("resize", queueGridLayout);
const dashboardGrid = document.querySelector(".grid");
if (dashboardGrid && "ResizeObserver" in window) {
  new ResizeObserver(queueGridLayout).observe(dashboardGrid);
}
window.hilfsanwendung?.onSpotifyStatus((status) => {
  renderSpotifyStatus(status.title, status.coverUrl, status.running, status.artist);
});
setClock();
renderCardOptions();
applyPreferences();
void loadSpotifyIntegration();
syncAutoStartSetting();
function scheduleLauncherLoad(delay = 20000) {
  setTimeout(() => {
    if (document.visibilityState === "hidden") {
      scheduleLauncherLoad(60000);
      return;
    }
    void loadLaunchers();
  }, delay);
}
scheduleLauncherLoad();
const startupStartedAt = Date.now();
Promise.allSettled([updateSystem(), updateWeather(), updateAudio()]).then(() => {
  clearTimeout(startupFailsafe);
  const delay = Math.max(0, 1700 - (Date.now() - startupStartedAt));
  $("startup-status").textContent = "Alles bereit – Sidekick startet …";
  setTimeout(() => $("startup-splash").classList.add("finished"), delay);
});
setInterval(setClock, 1000);
weatherRefreshTimer = setInterval(updateWeather, WEATHER_REFRESH_MILLISECONDS);
audioRefreshTimer = setInterval(updateAudio, AUDIO_REFRESH_MILLISECONDS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    if (systemRefreshTimer) clearInterval(systemRefreshTimer);
    if (weatherRefreshTimer) clearInterval(weatherRefreshTimer);
    if (audioRefreshTimer) clearInterval(audioRefreshTimer);
    systemRefreshTimer = weatherRefreshTimer = audioRefreshTimer = null;
    configuredSystemRefreshSeconds = null;
    return;
  }
  const preferences = loadPreferences();
  configureSystemRefreshRate(isGameModeActive(preferences)
    ? Math.max(30, getSystemRefreshSeconds(preferences.sensorRefreshSeconds))
    : getSystemRefreshSeconds(preferences.sensorRefreshSeconds));
  weatherRefreshTimer = setInterval(updateWeather, WEATHER_REFRESH_MILLISECONDS);
  audioRefreshTimer = setInterval(updateAudio, AUDIO_REFRESH_MILLISECONDS);
  updateSystem(); updateWeather(); updateAudio();
});
