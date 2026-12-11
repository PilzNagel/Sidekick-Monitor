const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("hilfsanwendung", {
  getSystemData: () => ipcRenderer.invoke("get-system-data"),
  getWeatherData: (city) => ipcRenderer.invoke("get-weather-data", city),
  getAudioData: () => ipcRenderer.invoke("get-audio-data"),
  setAudioVolume: (value) => ipcRenderer.invoke("set-audio-volume", value),
  getGameAudioVolume: (processName) => ipcRenderer.invoke("get-game-audio-volume", processName),
  setGameAudioVolume: (processName, value) => ipcRenderer.invoke("set-game-audio-volume", processName, value),
  setAudioOutputMute: (muted) => ipcRenderer.invoke("set-audio-output-mute", muted),
  setAudioInputMute: (muted) => ipcRenderer.invoke("set-audio-input-mute", muted),
  getQuickLaunchItems: () => ipcRenderer.invoke("get-quick-launch-items"),
  launchQuickItem: (id) => ipcRenderer.invoke("launch-quick-item", id),
  getGameLibrary: () => ipcRenderer.invoke("get-game-library"),
  launchGame: (gameId) => ipcRenderer.invoke("launch-game", gameId),
  getDisplays: () => ipcRenderer.invoke("get-displays"),
  moveToSecondary: () => ipcRenderer.send("move-to-secondary"),
  openSpotify: () => ipcRenderer.send("open-spotify"),
  spotifyControl: (control) => ipcRenderer.send("spotify-control", control),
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
