const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("hilfsanwendung", {
  getSystemData: () => ipcRenderer.invoke("get-system-data"),
  setGameModePerformance: (enabled, processId = 0) => ipcRenderer.invoke("set-game-mode-performance", enabled, processId),
  getAppVersion: () => ipcRenderer.invoke("get-app-version"),
  sideBotGetStore: () => ipcRenderer.invoke("sidebot-get-store"),
  sideBotSaveStore: (update) => ipcRenderer.invoke("sidebot-save-store", update),
  sideBotChat: (input) => ipcRenderer.invoke("sidebot-chat", input),
  onSideBotProgress: (callback) => {
    const listener = (_event, update) => callback(update);
    ipcRenderer.on("sidebot-progress", listener);
    return () => ipcRenderer.removeListener("sidebot-progress", listener);
  },
  sideBotTestProvider: (provider) => ipcRenderer.invoke("sidebot-test-provider", provider),
  sideBotOllamaModels: () => ipcRenderer.invoke("sidebot-ollama-models"),
  protectLocalData: (operation, value) => ipcRenderer.sendSync("protect-local-data", operation, value),
  setSpotifyArtworkLookup: (enabled) => ipcRenderer.invoke("set-spotify-artwork-lookup", enabled),
  checkUpdate: () => ipcRenderer.invoke("check-update"),
  openTempFolder: () => ipcRenderer.invoke("open-temp-folder"),
  getClipboardText: () => ipcRenderer.invoke("get-clipboard-text"),
  setClipboardText: (value) => ipcRenderer.invoke("set-clipboard-text", value),
  openTaskManager: () => ipcRenderer.invoke("open-task-manager"),
  getWeatherData: (city) => ipcRenderer.invoke("get-weather-data", city),
  getAudioData: () => ipcRenderer.invoke("get-audio-data"),
  setAudioVolume: (value) => ipcRenderer.invoke("set-audio-volume", value),
  setAudioInputVolume: (value) => ipcRenderer.invoke("set-audio-input-volume", value),
  setAudioDefaultDevice: (flow, deviceId) => ipcRenderer.invoke("set-audio-default-device", flow, deviceId),
  getGameAudioVolume: (processName) => ipcRenderer.invoke("get-game-audio-volume", processName),
  setGameAudioVolume: (processName, value) => ipcRenderer.invoke("set-game-audio-volume", processName, value),
  setAudioOutputMute: (muted) => ipcRenderer.invoke("set-audio-output-mute", muted),
  setAudioInputMute: (muted) => ipcRenderer.invoke("set-audio-input-mute", muted),
  getQuickLaunchItems: (forceRefresh = false) => ipcRenderer.invoke("get-quick-launch-items", forceRefresh),
  getLaunchers: (forceRefresh = false) => ipcRenderer.invoke("get-launchers", forceRefresh),
  launchQuickItem: (id) => ipcRenderer.invoke("launch-quick-item", id),
  getGameLibrary: () => ipcRenderer.invoke("get-game-library"),
  launchGame: (gameId) => ipcRenderer.invoke("launch-game", gameId),
  getDisplays: () => ipcRenderer.invoke("get-displays"),
  moveToSecondary: () => ipcRenderer.send("move-to-secondary"),
  openSpotify: () => ipcRenderer.send("open-spotify"),
  spotifyControl: (control) => ipcRenderer.send("spotify-control", control),
  getSpotifyVolume: () => ipcRenderer.invoke("get-spotify-volume"),
  setSpotifyVolume: (value) => ipcRenderer.invoke("set-spotify-volume", value),
  getSpotifyAuthStatus: () => ipcRenderer.invoke("spotify-auth-status"),
  connectSpotify: (clientId) => ipcRenderer.invoke("spotify-connect", clientId),
  getSpotifyPlaylists: () => ipcRenderer.invoke("spotify-get-playlists"),
  addCurrentSpotifyTrack: (playlistId) => ipcRenderer.invoke("spotify-add-current-track", playlistId),
  disconnectSpotify: () => ipcRenderer.invoke("spotify-disconnect"),
  openDiscord: () => ipcRenderer.send("open-discord"),
  discordControl: (control) => ipcRenderer.send("discord-control", control),
  openUrl: (url) => ipcRenderer.send("open-url", url),
  setDesktopShortcut: (enabled) => ipcRenderer.invoke("set-desktop-shortcut", enabled),
  getAutoStart: () => ipcRenderer.invoke("get-auto-start"),
  setAutoStart: (enabled) => ipcRenderer.invoke("set-auto-start", enabled),
  minimizeWindow: () => ipcRenderer.invoke("minimize-window"),
  closeWindow: () => ipcRenderer.invoke("close-window"),
  toggleFullscreen: () => ipcRenderer.invoke("toggle-fullscreen"),
  onFullscreenChanged: (callback) => {
    const listener = (_event, fullscreen) => callback(fullscreen);
    ipcRenderer.on("fullscreen-changed", listener);
    return () => ipcRenderer.removeListener("fullscreen-changed", listener);
  },
  onSpotifyStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("spotify-status", listener);
    return () => ipcRenderer.removeListener("spotify-status", listener);
  },
});
