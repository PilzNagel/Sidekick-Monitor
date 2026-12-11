const $ = (id) => document.getElementById(id);
let systemRefreshTimer = null;
let weatherRefreshTimer = null;
let audioRefreshTimer = null;
let audioSnapshot = null;
let gameVolumeProcess = null;
let latestSystemData = null;
let quickLaunchItems = [];
const DEFAULT_SYSTEM_REFRESH_SECONDS = 8;
const MIN_SYSTEM_REFRESH_SECONDS = 1;
const MAX_SYSTEM_REFRESH_SECONDS = 30;
const WEATHER_REFRESH_MILLISECONDS = 15 * 60 * 1000;
const AUDIO_REFRESH_MILLISECONDS = 10 * 1000;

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

function renderSpotifyStatus(title, coverUrl) {
  const currentTitle = title || "Spotify bereit";
  $("spotify-title").textContent = currentTitle;
  $("spotify-artist").textContent = currentTitle !== "Spotify bereit"
    ? "Aktueller Spotify-Fensterstatus"
    : "Musik und Podcasts";
  const cover = $("spotify-cover");
  if (coverUrl) {
    cover.innerHTML = `<img src="${escapeHtml(coverUrl)}" alt="Cover">`;
    cover.classList.add("has-cover");
  } else {
    cover.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#1ed760"/><path d="M6.4 9.2c3.7-1.1 8.1-.8 11.2.9M7.2 12.1c3-.9 6.7-.7 9.3.8M8 15c2.2-.6 4.9-.4 6.9.7" fill="none" stroke="#102116" stroke-linecap="round" stroke-width="1.4"/></svg>';
    cover.classList.remove("has-cover");
  }
}

function setClock() {
  const now = new Date();
  $("clock-hours").textContent = String(now.getHours()).padStart(2, "0");
  $("clock-minutes").textContent = String(now.getMinutes()).padStart(2, "0");
  $("clock-seconds").textContent = String(now.getSeconds()).padStart(2, "0");
  $("weekday").textContent = now.toLocaleDateString("de-DE", { weekday: "long" }).toUpperCase();
  $("date").textContent = now.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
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

    const cores = data.cpu.perCore || [];
    $("core-grid").innerHTML = cores.slice(0, 16).map((load) =>
      `<div class="core" title="${load.toFixed(0)}%" style="--load:${load}%"></div>`
    ).join("");

    const memoryLoad = data.memory.usedPercent || 0;
    $("memory-load").textContent = `${memoryLoad.toFixed(0)}%`;
    $("memory-meter").style.width = `${memoryLoad}%`;
    $("memory-detail").textContent = `${formatBytes(data.memory.used)} von ${formatBytes(data.memory.total)}`;
    $("memory-free").textContent = formatBytes(data.memory.available);

    const activeNetwork = data.network.find((item) => item.operstate === "up") || data.network[0];
    $("network-state").textContent = activeNetwork?.operstate === "up" ? "Verbunden" : "Getrennt";
    $("network-address").textContent = activeNetwork?.ip4 || "Keine IP-Adresse";
    const stats = data.networkStats[0];
    $("rx-rate").textContent = `${((stats?.rxSec || 0) / 1024 / 1024).toFixed(2)} MB/s`;
    $("tx-rate").textContent = `${((stats?.txSec || 0) / 1024 / 1024).toFixed(2)} MB/s`;

    const gpu = data.graphics[0];
    const gpuLoad = gpu?.utilizationGpu || 0;
    $("gpu-load").textContent = `${gpuLoad}%`;
    $("gpu-meter").style.width = `${gpuLoad}%`;
    $("gpu-name").textContent = gpu?.model || "Keine GPU erkannt";
    $("gpu-temperature").textContent = gpu?.temperatureGpu ? `${gpu.temperatureGpu} °C` : "n/a";
    $("gpu-vram-used").textContent = gpu?.memoryUsed ? `${gpu.memoryUsed} MB` : "n/a";
    $("gpu-vram-total").textContent = gpu?.memoryTotal
      ? `${gpu.memoryTotal} MB`
      : (gpu?.vram ? `${gpu.vram} MB` : "n/a");
    const coreClock = gpu?.clockCore ? `${gpu.clockCore} MHz` : "Core n/a";
    const memoryClock = gpu?.clockMemory ? `${gpu.clockMemory} MHz` : "Speicher n/a";
    $("gpu-clocks").textContent = `${coreClock} / ${memoryClock}`;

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

    renderSpotifyStatus(data.spotifyTitle, data.spotifyCoverUrl);
    if (data.discordProfile) {
      $("discord-name").textContent = data.discordProfile.name || "Discord";
      const avatar = $("discord-avatar");
      if (data.discordProfile.avatarUrl) {
        avatar.innerHTML = `<img src="${escapeHtml(data.discordProfile.avatarUrl)}" alt="Discord-Avatar">`;
      } else {
        avatar.innerHTML = '<svg viewBox="0 0 24 24" aria-label="Discord"><path d="M19.2 5.1A18 18 0 0 0 14.8 4l-.5 1a16 16 0 0 0-4.6 0l-.5-1a18 18 0 0 0-4.4 1.1C2 9 1.3 12.8 1.6 16.6A17.8 17.8 0 0 0 7 19l1.1-1.5a11 11 0 0 1-1.7-.8l.4-.3a12.6 12.6 0 0 0 10.4 0l.4.3c-.5.3-1.1.6-1.7.8L17 19a17.8 17.8 0 0 0 5.4-2.4c.4-4.4-.7-8.1-3.2-11.5ZM8.7 14.2c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>';
      }
      $("discord-status").textContent = "Verbunden";
    }
    $("disk-list").innerHTML = data.disk.slice(0, 4).map((disk) => `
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
    $("battery").textContent = data.battery.hasBattery
      ? `${data.battery.percent}%${data.battery.charging ? " · Laden" : ""}`
      : "Netzbetrieb";
    latestSystemData = data;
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
    $("weather-icon").textContent = getWeatherIcon(data.weatherCode);
    $("weather-temperature").textContent = `${Math.round(data.temperature)}°`;
    $("weather-description").textContent = getWeatherDescription(data.weatherCode);
    $("weather-city").textContent = data.city;
    $("weather-range").textContent = `H: ${Math.round(data.high)}° · T: ${Math.round(data.low)}°`;
    $("weather-wind").textContent = `Wind ${Math.round(data.windSpeed)} km/h`;
    $("weather-updated").textContent = city.split(",")[0];
  } catch (error) {
    $("weather-updated").textContent = "Fehler";
    $("weather-description").textContent = error.message;
    console.error("Wetterdaten konnten nicht geladen werden.", error);
  } finally {
    updateWeather.inProgress = false;
  }
}

function renderAudioSnapshot(data) {
  audioSnapshot = data;
  const output = data.output || {};
  const input = data.input || {};
  $("audio-output-name").textContent = output.available ? output.name || "Standard-Ausgabe" : "Kein Ausgabegerät";
  $("audio-input-name").textContent = input.available ? input.name || "Standard-Mikrofon" : "Kein Mikrofon";
  $("audio-state").textContent = output.available ? `${output.volume}%` : "Nicht verfügbar";
  $("audio-volume").value = String(output.volume || 0);
  $("audio-volume-value").textContent = output.available ? `${output.volume}%` : "--%";

  const outputMute = $("audio-output-mute");
  outputMute.classList.toggle("active", output.muted === true);
  outputMute.textContent = output.muted ? "×" : "♫";
  outputMute.title = output.muted ? "Ausgabe aktivieren" : "Ausgabe stummschalten";
  outputMute.setAttribute("aria-label", outputMute.title);

  const inputMute = $("audio-input-mute");
  inputMute.classList.toggle("active", input.muted === true);
  inputMute.textContent = input.muted ? "×" : "●";
  inputMute.title = input.muted ? "Mikrofon aktivieren" : "Mikrofon stummschalten";
  inputMute.setAttribute("aria-label", inputMute.title);
}

async function updateAudio() {
  if (updateAudio.inProgress || !window.hilfsanwendung?.getAudioData) return;
  updateAudio.inProgress = true;
  try {
    renderAudioSnapshot(await window.hilfsanwendung.getAudioData());
  } catch (error) {
    $("audio-state").textContent = "Fehler";
    $("audio-output-name").textContent = "Audio-Status nicht verfügbar";
    $("audio-input-name").textContent = error.message;
    console.error("Windows-Audiostatus konnte nicht gelesen werden.", error);
  } finally {
    updateAudio.inProgress = false;
  }
}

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
  if (systemRefreshTimer !== null) clearInterval(systemRefreshTimer);
  systemRefreshTimer = setInterval(updateSystem, seconds * 1000);
}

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
  const definitions = window.SidekickSystemWarnings.definitions;
  const settings = loadPreferences().systemWarnings || {};
  $("system-warning-options").innerHTML = definitions.map((definition) => {
    const setting = settings[definition.id] || {};
    const enabled = typeof setting.enabled === "boolean" ? setting.enabled : true;
    const threshold = window.SidekickSystemWarnings.normalizeWarningThreshold(setting.threshold, definition);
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
  const warnings = window.SidekickSystemWarnings.getSystemWarnings(
    data,
    loadPreferences().systemWarnings || {}
  );
  const message = warnings.map((warning) => {
    const value = `${Math.round(warning.value)} ${warning.unit}`;
    const threshold = `${warning.threshold} ${warning.unit}`;
    return `${warning.label}: ${value} (Grenzwert ${threshold})`;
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
  $("network-state").textContent = "Verbunden";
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
  $("battery").textContent = "Netzbetrieb";
}

$("move-button").addEventListener("click", () => window.hilfsanwendung.moveToSecondary());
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
$("spotify-play").addEventListener("click", () => window.hilfsanwendung.spotifyControl("play"));
$("spotify-next").addEventListener("click", () => window.hilfsanwendung.spotifyControl("next"));
$("spotify-volume-down").addEventListener("click", () => window.hilfsanwendung.spotifyControl("volumeDown"));
$("spotify-volume-up").addEventListener("click", () => window.hilfsanwendung.spotifyControl("volumeUp"));
function bindDiscordAction(id, control) {
  $(id).addEventListener("click", () => {
    $(id).classList.toggle("active");
    window.hilfsanwendung.discordControl(control);
  });
}
bindDiscordAction("discord-mute", "mute");
bindDiscordAction("discord-deafen", "deafen");
bindDiscordAction("discord-camera", "camera");
bindDiscordAction("discord-stream", "stream");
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
  ["weather-card", "Wetter"],
  ["audio-card", "Audio"],
];

const translations = {
  de: { cpu: "CPU", memory: "ARBEITSSPEICHER", network: "NETZWERK", gpu: "GRAFIK", game: "AKTIVES SPIEL", spotify: "SPOTIFY", discord: "DISCORD", disk: "SPEICHER", system: "SYSTEM", messages: "NACHRICHTEN", browser: "BROWSER-SHORTCUTS", settings: "Einstellungen", library: "Spielebibliothek", librarySearch: "Spiele suchen...", libraryLoading: "Bibliothek wird geladen...", libraryEmpty: "Keine unterstützten Spiele gefunden.", libraryNoMatches: "Keine passenden Spiele.", libraryGames: "Spiele", libraryLaunch: "Starten", libraryStarting: "Startet...", libraryError: "Fehler", launcher_steam: "Steam", launcher_epic: "Epic Games", launcher_gog: "GOG", launcher_ea: "EA app", launcher_ubisoft: "Ubisoft Connect", launcher_battlenet: "Battle.net", launcher_xbox: "Xbox", launcher_riot: "Riot Games", launcher_itch: "itch.io", launcher_other: "Launcher" },
  en: { cpu: "CPU", memory: "MEMORY", network: "NETWORK", gpu: "GRAPHICS", game: "ACTIVE GAME", spotify: "SPOTIFY", discord: "DISCORD", disk: "STORAGE", system: "SYSTEM", messages: "MESSAGES", browser: "WEB SHORTCUTS", settings: "Settings", library: "Game library", librarySearch: "Search games...", libraryLoading: "Scanning your library...", libraryEmpty: "No supported games found.", libraryNoMatches: "No matching games.", libraryGames: "games", libraryLaunch: "Play", libraryStarting: "Starting...", libraryError: "Error", launcher_steam: "Steam", launcher_epic: "Epic Games", launcher_gog: "GOG", launcher_ea: "EA app", launcher_ubisoft: "Ubisoft Connect", launcher_battlenet: "Battle.net", launcher_xbox: "Xbox", launcher_riot: "Riot Games", launcher_itch: "itch.io", launcher_other: "Launcher" },
  es: { cpu: "CPU", memory: "MEMORIA", network: "RED", gpu: "GRÁFICOS", game: "JUEGO ACTIVO", spotify: "SPOTIFY", discord: "DISCORD", disk: "ALMACENAMIENTO", system: "SISTEMA", messages: "MENSAJES", settings: "Configuración", library: "Biblioteca de juegos", librarySearch: "Buscar juegos...", libraryLoading: "Cargando biblioteca...", libraryEmpty: "No se encontraron juegos compatibles.", libraryNoMatches: "No hay juegos coincidentes.", libraryGames: "juegos", libraryLaunch: "Jugar", libraryStarting: "Iniciando...", libraryError: "Error", launcher_steam: "Steam", launcher_epic: "Epic Games", launcher_gog: "GOG", launcher_ea: "EA app", launcher_ubisoft: "Ubisoft Connect", launcher_battlenet: "Battle.net", launcher_xbox: "Xbox", launcher_riot: "Riot Games", launcher_itch: "itch.io", launcher_other: "Launcher" },
  fr: { cpu: "CPU", memory: "MÉMOIRE", network: "RÉSEAU", gpu: "GRAPHISME", game: "JEU ACTIF", spotify: "SPOTIFY", discord: "DISCORD", disk: "STOCKAGE", system: "SYSTÈME", messages: "MESSAGES", settings: "Paramètres", library: "Bibliothèque de jeux", librarySearch: "Rechercher des jeux...", libraryLoading: "Chargement de la bibliothèque...", libraryEmpty: "Aucun jeu compatible trouvé.", libraryNoMatches: "Aucun jeu correspondant.", libraryGames: "jeux", libraryLaunch: "Jouer", libraryStarting: "Démarrage...", libraryError: "Erreur", launcher_steam: "Steam", launcher_epic: "Epic Games", launcher_gog: "GOG", launcher_ea: "EA app", launcher_ubisoft: "Ubisoft Connect", launcher_battlenet: "Battle.net", launcher_xbox: "Xbox", launcher_riot: "Riot Games", launcher_itch: "itch.io", launcher_other: "Launcher" },
  nl: { cpu: "CPU", memory: "GEHEUGEN", network: "NETWERK", gpu: "GRAFISCH", game: "ACTIEF SPEL", spotify: "SPOTIFY", discord: "DISCORD", disk: "OPSLAG", system: "SYSTEEM", messages: "BERICHTEN", settings: "Instellingen", library: "Spelbibliotheek", librarySearch: "Spellen zoeken...", libraryLoading: "Bibliotheek laden...", libraryEmpty: "Geen ondersteunde spellen gevonden.", libraryNoMatches: "Geen spellen gevonden.", libraryGames: "spellen", libraryLaunch: "Spelen", libraryStarting: "Starten...", libraryError: "Fout", launcher_steam: "Steam", launcher_epic: "Epic Games", launcher_gog: "GOG", launcher_ea: "EA app", launcher_ubisoft: "Ubisoft Connect", launcher_battlenet: "Battle.net", launcher_xbox: "Xbox", launcher_riot: "Riot Games", launcher_itch: "itch.io", launcher_other: "Launcher" },
  it: { cpu: "CPU", memory: "MEMORIA", network: "RETE", gpu: "GRAFICA", game: "GIOCO ATTIVO", spotify: "SPOTIFY", discord: "DISCORD", disk: "ARCHIVIO", system: "SISTEMA", messages: "MESSAGGI", settings: "Impostazioni", library: "Libreria giochi", librarySearch: "Cerca giochi...", libraryLoading: "Caricamento libreria...", libraryEmpty: "Nessun gioco supportato trovato.", libraryNoMatches: "Nessuna corrispondenza.", libraryGames: "giochi", libraryLaunch: "Avvia", libraryStarting: "Avvio...", libraryError: "Errore", launcher_steam: "Steam", launcher_epic: "Epic Games", launcher_gog: "GOG", launcher_ea: "EA app", launcher_ubisoft: "Ubisoft Connect", launcher_battlenet: "Battle.net", launcher_xbox: "Xbox", launcher_riot: "Riot Games", launcher_itch: "itch.io", launcher_other: "Launcher" },
  pt: { cpu: "CPU", memory: "MEMÓRIA", network: "REDE", gpu: "GRÁFICOS", game: "JOGO ATIVO", spotify: "SPOTIFY", discord: "DISCORD", disk: "ARMAZENAMENTO", system: "SISTEMA", messages: "MENSAGENS", settings: "Definições", library: "Biblioteca de jogos", librarySearch: "Pesquisar jogos...", libraryLoading: "A carregar biblioteca...", libraryEmpty: "Nenhum jogo compatível encontrado.", libraryNoMatches: "Nenhum jogo correspondente.", libraryGames: "jogos", libraryLaunch: "Jogar", libraryStarting: "A iniciar...", libraryError: "Erro", launcher_steam: "Steam", launcher_epic: "Epic Games", launcher_gog: "GOG", launcher_ea: "EA app", launcher_ubisoft: "Ubisoft Connect", launcher_battlenet: "Battle.net", launcher_xbox: "Xbox", launcher_riot: "Riot Games", launcher_itch: "itch.io", launcher_other: "Launcher" },
};

const extraCardLabels = {
  de: { weather: "WETTER", audio: "AUDIO" },
  en: { weather: "WEATHER", audio: "AUDIO" },
  es: { weather: "TIEMPO", audio: "AUDIO" },
  fr: { weather: "MÉTÉO", audio: "AUDIO" },
  nl: { weather: "WEER", audio: "AUDIO" },
  it: { weather: "METEO", audio: "AUDIO" },
  pt: { weather: "CLIMA", audio: "ÁUDIO" },
};

function loadPreferences() {
  try {
    return JSON.parse(localStorage.getItem("hilfsanwendung-preferences") || "{}");
  } catch {
    return {};
  }
}

function savePreferences(preferences) {
  localStorage.setItem("hilfsanwendung-preferences", JSON.stringify(preferences));
}

function applyPreferences() {
  const preferences = loadPreferences();
  const theme = preferences.theme || "charcoal";
  const language = preferences.language || "de";
  const font = preferences.font || "Segoe UI";
  const fontSize = preferences.fontSize || 14;
  const refreshSeconds = getSystemRefreshSeconds(preferences.sensorRefreshSeconds);
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll(".theme-option").forEach((button) => {
    button.classList.toggle("active", button.dataset.theme === theme);
  });
  $("language-select").value = language;
  $("font-select").value = font;
  document.documentElement.style.setProperty("--app-font", `"${font}", "Segoe UI", sans-serif`);
  document.documentElement.style.setProperty("--app-font-size", `${fontSize}px`);
  document.documentElement.style.setProperty("--user-font-scale", String(fontSize / 14));
  document.documentElement.style.setProperty("--accent-custom", preferences.accentColor || "");
  document.documentElement.style.setProperty("--background-custom", preferences.backgroundColor || "");
  $("font-size").value = fontSize;
  $("font-size-value").textContent = `${fontSize} px`;
  $("sensor-refresh-rate").value = String(refreshSeconds);
  $("sensor-refresh-rate-value").textContent = `${refreshSeconds} Sek.`;
  configureSystemRefreshRate(refreshSeconds);
  $("weather-location").value = preferences.weatherLocation || "";
  $("accent-color").value = preferences.accentColor || getComputedStyle(document.documentElement).getPropertyValue("--accent-strong").trim();
  $("background-color").value = preferences.backgroundColor || getComputedStyle(document.documentElement).getPropertyValue("--background").trim();
  $("desktop-shortcut").checked = preferences.desktopShortcut === true;
  $("auto-start").checked = preferences.autoStart === true;
  setAutoStartPlacement(preferences.autoStart === true);
  applyClockPosition(preferences.clockPosition || "left");
  applyCardOrder(preferences.cardOrder || cardDefinitions.map(([className]) => className));

  const text = translations[language] || translations.de;
  document.querySelector(".cpu-card .card-heading span:first-child").textContent = text.cpu;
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
  $("game-library-title").textContent = text.library;
  $("game-library-open").innerHTML = `<span>⌘</span> ${escapeHtml(text.library)} <b>→</b>`;
  $("game-library-search").placeholder = text.librarySearch;

  for (const [className] of cardDefinitions) {
    const card = document.querySelector(`.${className}`);
    if (card) card.hidden = preferences.hiddenCards?.includes(className) === true;
  }
  renderCardOptions();
  renderEditControls();
  renderBrowserShortcuts();
  renderBrowserShortcutSettings();
  renderSystemWarningSettings();
  renderSystemWarningBanner(latestSystemData);
  syncGridLayout();
  renderSettingsPreview();
  if ($("game-library-backdrop").classList.contains("open") && gameLibrary.length) renderGameLibrary();
}

function renderSettingsPreview() {
  const preferences = loadPreferences();
  const language = preferences.language || "de";
  const preview = $("settings-preview");
  preview.dataset.theme = preferences.theme || "charcoal";
  preview.style.setProperty("--preview-accent", preferences.accentColor || getComputedStyle(document.documentElement).getPropertyValue("--accent-strong").trim());
  preview.style.setProperty("--preview-background", preferences.backgroundColor || getComputedStyle(document.documentElement).getPropertyValue("--background").trim());
  preview.style.fontFamily = `"${preferences.font || "Segoe UI"}", "Segoe UI", sans-serif`;
  preview.style.fontSize = `${preferences.fontSize || 14}px`;
  preview.dataset.clockPosition = preferences.clockPosition || "left";
  $("preview-date").textContent = new Date().toLocaleDateString(language, {
    weekday: "long",
    day: "2-digit",
    month: "short",
  }).toUpperCase();

  const hidden = new Set(preferences.hiddenCards || []);
  const order = preferences.cardOrder || cardDefinitions.map(([className]) => className);
  const visible = order.filter((className) => !hidden.has(className)).slice(0, 4);
  const translationKeys = {
    "cpu-card": "cpu",
    "memory-card": "memory",
    "network-card": "network",
    "gpu-card": "gpu",
    "game-card": "game",
    "spotify-card": "spotify",
    "discord-card": "discord",
    "system-card": "system",
    "disk-card": "disk",
    "browser-shortcuts-card": "browser",
    "weather-card": "weather",
    "audio-card": "audio",
  };
  const labels = translations[language] || translations.de;
  $("preview-cards").innerHTML = visible.map((className, index) => {
    const label = labels[translationKeys[className]] || cardDefinitions.find(([name]) => name === className)?.[1] || "CARD";
    return `<div class="preview-tile"><span>${escapeHtml(label)}</span><strong>${[42, 68, 23, 51][index]}<small>%</small></strong><i style="--preview-value:${[42, 68, 23, 51][index]}%"></i></div>`;
  }).join("");
}

function applyCardOrder(order) {
  const grid = document.querySelector(".grid");
  const known = new Set(order);
  const completeOrder = [
    ...order,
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
  renderCardOrderOptions();
}

function syncGridLayout() {
  const grid = document.querySelector(".grid");
  if (!grid) return;
  const visibleCards = [...grid.querySelectorAll(".card")].filter((card) => !card.hidden);
  if (!visibleCards.length) {
    grid.style.gridTemplateColumns = "1fr";
    grid.style.gridTemplateRows = "minmax(0, 1fr)";
    return;
  }

  const gap = 12;
  const width = grid.clientWidth;
  const height = grid.clientHeight;
  const maxColumns = Math.max(1, Math.min(5, Math.floor((width + gap) / 230)));
  const wideCards = new Set(["gpu-card", "game-card", "spotify-card", "audio-card", "system-card"]);
  let bestLayout = null;
  for (let columns = 1; columns <= maxColumns; columns += 1) {
    let row = 0;
    let column = 0;
    let usedUnits = 0;
    const placements = [];
    for (const card of visibleCards) {
      const cardClass = [...card.classList].find((className) => wideCards.has(className));
      const span = columns >= 4 && cardClass ? 2 : 1;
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
  const preferences = loadPreferences();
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
  const order = preferences.cardOrder || cardDefinitions.map(([className]) => className);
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
  const order = [...(preferences.cardOrder || cardDefinitions.map(([name]) => name))];
  const index = order.indexOf(className);
  const target = index + direction;
  if (target < 0 || target >= order.length) return;
  [order[index], order[target]] = [order[target], order[index]];
  preferences.cardOrder = order;
  savePreferences(preferences);
  applyCardOrder(order);
  applyPreferences();
}

function renderEditControls() {
  document.querySelectorAll(".grid > .card").forEach((card) => {
    if (card.querySelector(".card-edit-toolbar")) return;
    const entry = cardDefinitions.find(([className]) => card.classList.contains(className));
    if (!entry) return;
    const toolbar = document.createElement("div");
    toolbar.className = "card-edit-toolbar";
    toolbar.innerHTML = `
      <button data-card-action="left" title="Nach links">←</button>
      <button data-card-action="right" title="Nach rechts">→</button>
      <button data-card-action="hide" title="Karte ausblenden">×</button>
    `;
    card.appendChild(toolbar);
    toolbar.querySelectorAll("button").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        const action = button.dataset.cardAction;
        if (action === "hide") {
          const hidden = new Set(loadPreferences().hiddenCards || []);
          hidden.add(entry[0]);
          const next = loadPreferences();
          next.hiddenCards = [...hidden];
          savePreferences(next);
          applyPreferences();
        } else {
          moveCardInSettings(entry[0], action === "left" ? -1 : 1);
        }
      });
    });
  });
}

function renderCardOptions() {
  const preferences = loadPreferences();
  const hiddenCards = preferences.hiddenCards || [];
  $("card-options").innerHTML = cardDefinitions.map(([className, label]) => `
    <label class="card-option">
      <input type="checkbox" data-card="${className}" ${hiddenCards.includes(className) ? "" : "checked"}>
      <span>${label}</span>
    </label>
  `).join("");

  $("card-options").querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", () => {
      const preferences = loadPreferences();
      const hiddenCards = [...$("card-options").querySelectorAll("input:not(:checked)")].map((item) => item.dataset.card);
      preferences.hiddenCards = hiddenCards;
      savePreferences(preferences);
      applyPreferences();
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
  configureSystemRefreshRate(seconds);
  updateSystem();
});

$("settings-button").addEventListener("click", () => {
  $("settings-panel").classList.add("open");
  $("settings-panel").setAttribute("aria-hidden", "false");
  $("settings-backdrop").classList.add("open");
  $("settings-backdrop").setAttribute("aria-hidden", "false");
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
    setting.threshold = window.SidekickSystemWarnings.normalizeWarningThreshold(field.value, definition);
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
document.querySelectorAll("[data-settings-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    const selectedGroup = button.dataset.settingsTab;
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
  });
});
$("settings-close").addEventListener("click", () => {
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
document.querySelectorAll(".theme-option").forEach((button) => {
  button.addEventListener("click", () => {
    const preferences = loadPreferences();
    preferences.theme = button.dataset.theme;
    delete preferences.accentColor;
    delete preferences.backgroundColor;
    savePreferences(preferences);
    applyPreferences();
  });
});

$("font-select").addEventListener("change", (event) => {
  const preferences = loadPreferences();
  preferences.font = event.target.value;
  savePreferences(preferences);
  document.documentElement.style.setProperty("--app-font", `"${preferences.font}", "Segoe UI", sans-serif`);
  renderSettingsPreview();
});

$("font-size").addEventListener("input", (event) => {
  const preferences = loadPreferences();
  preferences.fontSize = Number(event.target.value);
  savePreferences(preferences);
  document.documentElement.style.setProperty("--app-font-size", `${preferences.fontSize}px`);
  document.documentElement.style.setProperty("--user-font-scale", String(preferences.fontSize / 14));
  $("font-size-value").textContent = `${preferences.fontSize} px`;
  renderSettingsPreview();
  syncGridLayout();
});

$("accent-color").addEventListener("input", (event) => {
  const preferences = loadPreferences();
  preferences.accentColor = event.target.value;
  savePreferences(preferences);
  document.documentElement.style.setProperty("--accent-custom", preferences.accentColor);
  renderSettingsPreview();
});

$("background-color").addEventListener("input", (event) => {
  const preferences = loadPreferences();
  preferences.backgroundColor = event.target.value;
  savePreferences(preferences);
  document.documentElement.style.setProperty("--background-custom", preferences.backgroundColor);
  renderSettingsPreview();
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
  const top = $("settings-startup-top");
  const bottom = $("settings-startup-bottom");
  const destination = enabled ? bottom : top;
  if (card.parentElement !== destination) destination.append(card);
  bottom.hidden = !enabled;
}

async function syncAutoStartSetting() {
  if (!window.hilfsanwendung?.getAutoStart) {
    showWelcomeSetup();
    return;
  }
  try {
    const enabled = await window.hilfsanwendung.getAutoStart();
    await updateAutoStartSetting(enabled);
    if (localStorage.getItem("sidekick-onboarding-complete") !== "true") {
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

document.querySelectorAll("[data-clock-position]").forEach((button) => {
  button.addEventListener("click", () => {
    const preferences = loadPreferences();
    preferences.clockPosition = button.dataset.clockPosition;
    savePreferences(preferences);
    applyPreferences();
  });
});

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
    const shortcutUpdated = await updateDesktopShortcut(preferences.desktopShortcut);
    if (!shortcutUpdated) {
      $("welcome-error").textContent = "Die Desktop-Verknüpfung konnte nicht erstellt werden. Bitte erneut versuchen.";
      return;
    }
    await updateAutoStartSetting($("welcome-auto-start").checked);
    localStorage.setItem("sidekick-onboarding-complete", "true");
    $("welcome-backdrop").classList.remove("open");
    $("welcome-backdrop").setAttribute("aria-hidden", "true");
  } catch (error) {
    $("welcome-auto-start").checked = loadPreferences().autoStart === true;
    $("welcome-error").textContent = "Einrichtung fehlgeschlagen: " + error.message;
  }
});

function showWelcomeSetup() {
  if (localStorage.getItem("sidekick-onboarding-complete") === "true") return;
  $("welcome-language").value = loadPreferences().language || "de";
  $("welcome-theme").value = loadPreferences().theme || "charcoal";
  $("welcome-auto-start").checked = loadPreferences().autoStart === true;
  $("welcome-backdrop").classList.add("open");
  $("welcome-backdrop").setAttribute("aria-hidden", "false");
}

$("clock-left").addEventListener("click", () => changeClockPosition(-1));
$("clock-right").addEventListener("click", () => changeClockPosition(1));

function changeClockPosition(direction) {
  const positions = ["left", "center", "right"];
  const preferences = loadPreferences();
  const current = positions.indexOf(preferences.clockPosition || "left");
  const next = (current + direction + positions.length) % positions.length;
  preferences.clockPosition = positions[next];
  savePreferences(preferences);
  applyPreferences();
}

$("quick-search").addEventListener("submit", (event) => {
  event.preventDefault();
  const query = $("search-input").value.trim();
  if (!query) return;
  window.hilfsanwendung.openUrl(`https://www.google.com/search?q=${encodeURIComponent(query)}`);
  $("search-input").value = "";
});

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openQuickLauncher();
  }
  if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    $("search-input").focus();
  }
  if (event.key === "Escape") {
    if ($("quick-launch-backdrop").classList.contains("open")) closeQuickLauncher();
    else if ($("game-library-backdrop").classList.contains("open")) closeGameLibrary();
    else if ($("settings-panel").classList.contains("open")) $("settings-close").click();
  }
});

$("edit-button").addEventListener("click", () => {
  document.body.classList.toggle("edit-mode");
  $("edit-button").classList.toggle("active");
  $("clock-controls").classList.toggle("visible");
});

let draggedCard = null;
document.querySelectorAll(".card").forEach((card) => {
  card.setAttribute("draggable", "true");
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
    draggedCard = null;
  });
  card.addEventListener("dragover", (event) => {
    if (document.body.classList.contains("edit-mode")) event.preventDefault();
  });
  card.addEventListener("drop", (event) => {
    event.preventDefault();
    if (!draggedCard || draggedCard === card) return;
    const grid = document.querySelector(".grid");
    const draggedIndex = [...grid.children].indexOf(draggedCard);
    const targetIndex = [...grid.children].indexOf(card);
    if (draggedIndex < targetIndex) grid.insertBefore(draggedCard, card.nextSibling);
    else grid.insertBefore(draggedCard, card);
    saveCardOrder();
  });
});

function saveCardOrder() {
  const preferences = loadPreferences();
  preferences.cardOrder = [...document.querySelectorAll(".grid > .card")].map((card) =>
    cardDefinitions.find(([className]) => card.classList.contains(className))?.[0]
  ).filter(Boolean);
  savePreferences(preferences);
  applyCardOrder(preferences.cardOrder);
}

window.addEventListener("resize", syncGridLayout);
window.hilfsanwendung?.onSpotifyStatus((status) => {
  renderSpotifyStatus(status.title, status.coverUrl);
});
setClock();
renderCardOptions();
applyPreferences();
syncAutoStartSetting();
updateSystem();
updateWeather();
updateAudio();
setInterval(setClock, 1000);
weatherRefreshTimer = setInterval(updateWeather, WEATHER_REFRESH_MILLISECONDS);
audioRefreshTimer = setInterval(updateAudio, AUDIO_REFRESH_MILLISECONDS);
