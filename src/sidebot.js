(() => {
  const $ = (id) => document.getElementById(id);
  const defaults = {
    provider: "openai", openaiModel: "gpt-4.1-mini", geminiModel: "gemini-3.8-flash",
    ollamaModel: "qwen2.5-coder:7b", ollamaUrl: "http://127.0.0.1:11434",
    memoryEnabled: false, memory: "", memoryFields: [], instructions: "", temperature: 0.4, skills: [],
  };
  const builtInSkills = [
    { id: "explain", name: "Einfach erklären", prompt: "Erkläre komplizierte Themen verständlich und mit Beispielen." },
    { id: "code", name: "Programmierhilfe", prompt: "Prüfe Code sorgfältig, nenne mögliche Fehler und erkläre Änderungen." },
    { id: "study", name: "Lernhilfe", prompt: "Hilf beim Lernen mit kleinen Schritten und Verständnisfragen." },
  ];
  let state = { config: { ...defaults }, chats: [], keySet: {} };
  let currentChatId = null;
  let sending = false;
  let activeRequestId = null;
  let activity = "";
  let latestPcStatus = null;

  const selectedChat = () => state.chats.find((chat) => chat.id === currentChatId) || null;
  const makeId = () => `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  function status(message, error = false) { const node = $("sidebot-status"); if (!node) return; node.textContent = error ? message : ""; node.classList.toggle("error", error); }
  function makeChat() {
    const chat = { id: makeId(), title: "Neuer Chat", updatedAt: Date.now(), messages: [] };
    state.chats.unshift(chat); currentChatId = chat.id; renderChats(); renderMessages(); persist();
  }
  async function persist() {
    try {
      const saved = await window.hilfsanwendung.sideBotSaveStore({ config: state.config, chats: state.chats });
      state.keySet = saved.keySet || state.keySet;
    }
    catch (error) { status(error.message || "SideBot-Daten konnten nicht gespeichert werden.", true); }
  }
  function renderChats() {
    const list = $("sidebot-chat-list"); list.replaceChildren();
    for (const chat of state.chats) {
      const row = document.createElement("div"); row.className = `sidebot-chat-item${chat.id === currentChatId ? " active" : ""}`;
      const select = document.createElement("button"); select.type = "button"; select.className = "sidebot-chat-select"; select.textContent = chat.title || "Chat";
      select.addEventListener("click", () => { currentChatId = chat.id; renderChats(); renderMessages(); });
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "sidebot-chat-delete"; remove.textContent = "×"; remove.title = "Chat löschen";
      remove.addEventListener("click", () => { state.chats = state.chats.filter((item) => item.id !== chat.id); if (currentChatId === chat.id) currentChatId = state.chats[0]?.id || null; renderChats(); renderMessages(); persist(); });
      row.append(select, remove); list.append(row);
    }
  }
  function renderMessages() {
    const root = $("sidebot-messages"); root.replaceChildren();
    const chat = selectedChat();
    $("sidebot-chat-title").textContent = chat?.title || "Neuer Chat";
    if (!chat?.messages.length) {
      const empty = document.createElement("div"); empty.className = "sidebot-empty";
      const title = document.createElement("strong"); title.textContent = "Wobei kann ich dir helfen?";
      const detail = document.createElement("span"); detail.textContent = "Frage etwas, lass dir einen Text erklären oder aktiviere die Websuche für aktuelle Informationen.";
      empty.append(title, detail); root.append(empty);
    }
    for (const message of (chat?.messages || [])) {
      const bubble = document.createElement("article"); bubble.className = `sidebot-message ${message.role}`; bubble.textContent = message.content;
      root.append(bubble);
    }
    if (activity) {
      const progress = document.createElement("div"); progress.className = "sidebot-message assistant sidebot-progress"; progress.setAttribute("role", "status"); progress.setAttribute("aria-live", "polite");
      const label = document.createElement("span"); label.textContent = activity;
      const dots = document.createElement("span"); dots.className = "sidebot-progress-dots"; dots.setAttribute("aria-hidden", "true"); dots.textContent = "···";
      progress.append(label, dots); root.append(progress);
    }
    root.scrollTop = root.scrollHeight;
  }
  function renderSkills() {
    const root = $("sidebot-skills"); root.replaceChildren();
    const skills = [...builtInSkills, ...(state.config.skills || [])];
    for (const skill of skills) {
      const label = document.createElement("label"); const input = document.createElement("input"); input.type = "checkbox"; input.checked = (state.config.activeSkills || []).includes(skill.id);
      input.addEventListener("change", () => {
        const current = new Set(state.config.activeSkills || []); if (input.checked) current.add(skill.id); else current.delete(skill.id);
        state.config.activeSkills = [...current];
      });
      const text = document.createElement("span"); text.textContent = skill.name; label.append(input, text);
      if (!builtInSkills.some((item) => item.id === skill.id)) { const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×"; remove.title = "Skill entfernen"; remove.addEventListener("click", () => { state.config.skills = (state.config.skills || []).filter((item) => item.id !== skill.id); state.config.activeSkills = (state.config.activeSkills || []).filter((id) => id !== skill.id); renderSkills(); }); label.append(remove); }
      root.append(label);
    }
  }
  function renderMemoryFields() {
    const root = $("sidebot-memory-fields"); root.replaceChildren();
    let fields = Array.isArray(state.config.memoryFields) ? state.config.memoryFields : [];
    if (!fields.length && state.config.memory) {
      fields = [{ id: makeId(), label: "Bisheriges Gedächtnis", value: state.config.memory, enabled: true }];
      state.config.memory = "";
    }
    state.config.memoryFields = fields.slice(0, 25);
    for (const [index, field] of state.config.memoryFields.entries()) {
      const row = document.createElement("div"); row.className = "sidebot-memory-row";
      const enabled = document.createElement("input"); enabled.type = "checkbox"; enabled.checked = field.enabled !== false; enabled.title = "An SideBot übertragen";
      enabled.addEventListener("change", () => { field.enabled = enabled.checked; });
      const label = document.createElement("input"); label.type = "text"; label.maxLength = 60; label.placeholder = "Titel, z. B. Sprache"; label.value = field.label || ""; label.setAttribute("aria-label", `Titel des Gedächtnisfeldes ${index + 1}`);
      label.addEventListener("input", () => { field.label = label.value; });
      const value = document.createElement("textarea"); value.rows = 2; value.maxLength = 500; value.placeholder = "Info, die SideBot behalten soll"; value.value = field.value || ""; value.setAttribute("aria-label", `Inhalt des Gedächtnisfeldes ${index + 1}`);
      value.addEventListener("input", () => { field.value = value.value; });
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "text-button"; remove.textContent = "Entfernen";
      remove.addEventListener("click", () => { state.config.memoryFields.splice(index, 1); renderMemoryFields(); });
      row.append(enabled, label, value, remove); root.append(row);
    }
  }
  function fillSettings() {
    const config = { ...defaults, ...state.config };
    $("sidebot-provider-setting").value = config.provider;
    $("sidebot-provider").value = config.provider;
    $("sidebot-openai-model").value = config.openaiModel; $("sidebot-gemini-model").value = config.geminiModel;
    $("sidebot-ollama-model").value = config.ollamaModel; $("sidebot-ollama-url").value = config.ollamaUrl;
    $("sidebot-memory-enabled").checked = Boolean(config.memoryEnabled);
    $("sidebot-instructions").value = config.instructions || "";
    $("sidebot-web-plugin").checked = config.webPlugin !== false;
    $("sidebot-openai-key-status").textContent = state.keySet.openai ? "API-Key lokal verschlüsselt gespeichert" : "Noch kein Key gespeichert";
    $("sidebot-gemini-key-status").textContent = state.keySet.gemini ? "API-Key lokal verschlüsselt gespeichert" : "Noch kein Key gespeichert";
    $("sidebot-anthropic-key-status").textContent = state.keySet.anthropic ? "API-Key lokal verschlüsselt gespeichert" : "Noch kein Key gespeichert";
    $("sidebot-nvidia-key-status").textContent = state.keySet.nvidia ? "API-Key lokal verschlüsselt gespeichert" : "Noch kein Key gespeichert";
    $("sidebot-anthropic-model").value = config.anthropicModel || "claude-sonnet-4-5-20250929";
    $("sidebot-nvidia-model").value = config.nvidiaModel || "nvidia/nemotron-3.5-lightning-30b-a3b";
    document.querySelectorAll("[data-provider-fields]").forEach((item) => { item.hidden = item.dataset.providerFields !== config.provider; });
    renderSkills(); renderMemoryFields(); updateWebSearchAvailability();
  }
  function updateWebSearchAvailability() {
    const local = $("sidebot-provider").value === "ollama";
    $("sidebot-web-search").disabled = state.config.webPlugin === false;
    $("sidebot-web-search").title = local ? "Ollama nutzt SideBots DuckDuckGo-Websuche" : "Websuche des gewählten Cloud-Anbieters";
  }
  function openSettings() {
    fillSettings(); $("sidebot-settings").setAttribute("aria-hidden", "false"); $("sidebot-settings-backdrop").hidden = false;
    requestAnimationFrame(() => { $("sidebot-settings").classList.add("open"); document.body.classList.add("sidebot-settings-open"); });
  }
  function closeSettings() {
    $("sidebot-settings").classList.remove("open"); $("sidebot-settings").setAttribute("aria-hidden", "true"); $("sidebot-settings-backdrop").hidden = true; document.body.classList.remove("sidebot-settings-open");
  }
  function collectSettings() {
    state.config = { ...state.config,
      provider: $("sidebot-provider-setting").value,
      openaiModel: $("sidebot-openai-model").value.trim() || defaults.openaiModel,
      geminiModel: $("sidebot-gemini-model").value.trim() || defaults.geminiModel,
      ollamaModel: $("sidebot-ollama-model").value.trim() || defaults.ollamaModel,
      ollamaUrl: $("sidebot-ollama-url").value.trim() || defaults.ollamaUrl,
      anthropicModel: $("sidebot-anthropic-model").value.trim() || "claude-sonnet-4-5-20250929",
      nvidiaModel: $("sidebot-nvidia-model").value.trim() || "nvidia/nemotron-3.5-lightning-30b-a3b",
      memoryEnabled: $("sidebot-memory-enabled").checked, memory: String(state.config.memory || "").slice(0, 3000),
      memoryFields: (state.config.memoryFields || []).slice(0, 25).map((field) => ({ id: String(field.id || makeId()).slice(0, 100), label: String(field.label || "").slice(0, 60), value: String(field.value || "").slice(0, 500), enabled: field.enabled !== false })),
      instructions: $("sidebot-instructions").value.slice(0, 3000),
      webPlugin: $("sidebot-web-plugin").checked,
    };
    const keys = [["openai", "sidebot-openai-key"], ["gemini", "sidebot-gemini-key"], ["anthropic", "sidebot-anthropic-key"], ["nvidia", "sidebot-nvidia-key"]];
    for (const [provider, id] of keys) { const key = $(id).value.trim(); if (key) state.config[`${provider}Key`] = key; $(id).value = ""; }
  }
  function systemPrompt() {
    const lang = $("language-select")?.value || "de";
    let prompt = lang === "en"
      ? "You are SideBot, the helpful assistant built into Sidekick. Use English by default. Detect the language of the user's latest message and reply entirely in that language; for example, reply in German when the user writes in German. Do not mix languages unless asked. Be professional, natural, and precise. Organize longer answers into short paragraphs and use headings or lists only when they improve readability. Answer the user's actual question directly, avoid filler and repetition, and keep simple answers brief."
      : "Du bist SideBot, der hilfreiche Assistent in Sidekick. Antworte standardmäßig auf Deutsch. Erkenne die Sprache der letzten Nachricht und antworte vollständig in dieser Sprache; schreibe zum Beispiel Englisch, wenn der Nutzer Englisch schreibt. Mische Sprachen nur auf ausdrücklichen Wunsch. Schreibe professionell, natürlich und präzise: gliedere längere Antworten in kurze Absätze, nutze Überschriften oder Listen nur wenn sie die Lesbarkeit verbessern, beantworte die konkrete Frage direkt und vermeide Floskeln sowie unnötige Wiederholungen. Bei einfachen Fragen genügt eine kurze Antwort.";
    if (state.config.instructions) prompt += `\n\nEigene Anweisungen:\n${state.config.instructions}`;
    if (state.config.memoryEnabled) {
      const entries = (state.config.memoryFields || []).filter((field) => field.enabled !== false && String(field.value || "").trim()).map((field) => `${field.label || "Info"}: ${field.value}`);
      if (!entries.length && state.config.memory) entries.push(state.config.memory);
      if (entries.length) prompt += `\n\nVom Nutzer gespeichertes Gedächtnis:\n${entries.join("\n")}`;
    }
    const active = new Set(state.config.activeSkills || []);
    for (const skill of [...builtInSkills, ...(state.config.skills || [])]) if (active.has(skill.id)) prompt += `\n\nSkill ${skill.name}: ${skill.prompt}`;
    return prompt;
  }
  async function requestAssistant(messages, overrideSystem = "", requestId = "") {
    const provider = $("sidebot-provider").value;
    state.config.provider = provider;
    const webSearch = !overrideSystem && state.config.webPlugin !== false && $("sidebot-web-search").checked;
    return window.hilfsanwendung.sideBotChat({ provider, messages, system: overrideSystem || systemPrompt(), webSearch, requestId, ...(!overrideSystem && latestPcStatus ? { pcStatus: latestPcStatus } : {}) });
  }
  async function sendMessage(raw) {
    const content = raw.trim(); const chat = selectedChat(); if (!content || sending) return;
    if (!chat) { makeChat(); return sendMessage(content); }
    sending = true; $("sidebot-send").disabled = true;
    activeRequestId = makeId();
    activity = $("sidebot-web-search").checked && state.config.webPlugin !== false ? "Ich suche passende aktuelle Informationen im Web …" : `Ich frage ${$("sidebot-provider").selectedOptions[0]?.textContent || "den KI-Anbieter"} …`;
    chat.messages.push({ role: "user", content }); chat.updatedAt = Date.now();
    if (chat.title === "Neuer Chat") chat.title = content.slice(0, 48) + (content.length > 48 ? "…" : "");
    renderChats(); renderMessages(); await persist(); status("");
    try {
      const result = await requestAssistant(chat.messages, "", activeRequestId);
      chat.messages.push({ role: "assistant", content: result.text || "Keine Antwort erhalten.", sources: result.sources || [] });
    } catch (error) { chat.messages.push({ role: "assistant", content: `Fehler: ${error.message || "Anfrage fehlgeschlagen."}` }); status(""); }
    activity = ""; activeRequestId = null;
    chat.updatedAt = Date.now(); await persist(); renderChats(); renderMessages(); sending = false; $("sidebot-send").disabled = false;
  }
  async function translate() {
    const text = $("sidebot-translate-source").value.trim(); if (!text) return;
    $("sidebot-translate-result").textContent = "Übersetzung läuft …";
    const from = $("sidebot-translate-from").value; const to = $("sidebot-translate-to").value;
    const englishUi = $("language-select")?.value === "en";
    const prompt = englishUi
      ? `Translate the following text ${from === "auto" ? "from its detected language" : `from ${from}`} into ${to}. Return only the translation, without an introduction.\n\n${text}`
      : `Übersetze den folgenden Text ${from === "auto" ? "aus der erkannten Sprache" : `aus dem ${from}`} ins ${to}. Gib nur die Übersetzung aus, ohne Vorrede.\n\n${text}`;
    const translatorInstructions = englishUi
      ? `You are a careful translator. Return only the translation into ${to}.` 
      : `Du bist ein sorgfältiger Übersetzer. Antworte ausschließlich mit der Übersetzung ins ${to}.`;
    try { const result = await requestAssistant([{ role: "user", content: prompt }], translatorInstructions); $("sidebot-translate-result").textContent = result.text; }
    catch (error) { $("sidebot-translate-result").textContent = `Fehler: ${error.message || "Übersetzung fehlgeschlagen."}`; }
  }
  async function init() {
    try { state = { ...state, ...(await window.hilfsanwendung.sideBotGetStore()) }; state.config = { ...defaults, ...(state.config || {}) }; }
    catch (error) { status(error.message || "SideBot-Speicher konnte nicht geöffnet werden.", true); }
    currentChatId = state.chats[0]?.id || null; renderChats(); renderMessages(); fillSettings();
  }
  window.hilfsanwendung.onSideBotProgress?.((update) => {
    if (!sending || !activeRequestId || update?.requestId !== activeRequestId || typeof update.message !== "string") return;
    activity = update.message; renderMessages();
  });
  $("sidebot-new-chat").addEventListener("click", makeChat);
  $("sidebot-settings-open").addEventListener("click", openSettings); $("sidebot-settings-small").addEventListener("click", openSettings);
  $("sidebot-settings-close").addEventListener("click", closeSettings); $("sidebot-settings-backdrop").addEventListener("click", closeSettings);
  $("sidebot-provider-setting").addEventListener("change", () => {
    state.config.provider = $("sidebot-provider-setting").value;
    document.querySelectorAll("[data-provider-fields]").forEach((item) => { item.hidden = item.dataset.providerFields !== state.config.provider; });
  });
  $("sidebot-provider").addEventListener("change", () => { state.config.provider = $("sidebot-provider").value; $("sidebot-provider-setting").value = state.config.provider; updateWebSearchAvailability(); void persist(); });
  $("sidebot-settings-save").addEventListener("click", async () => { collectSettings(); try { state = await window.hilfsanwendung.sideBotSaveStore({ config: state.config, chats: state.chats }); fillSettings(); status("SideBot-Einstellungen sicher gespeichert."); closeSettings(); } catch (error) { status(error.message || "Speichern fehlgeschlagen.", true); } });
  $("sidebot-test-provider").addEventListener("click", async () => {
    collectSettings(); const button = $("sidebot-test-provider"); button.disabled = true; $("sidebot-settings-status").textContent = "Verbindung wird geprüft …";
    try { state = await window.hilfsanwendung.sideBotSaveStore({ config: state.config, chats: state.chats }); const result = await window.hilfsanwendung.sideBotTestProvider(state.config.provider); $("sidebot-settings-status").textContent = result.message; $("sidebot-settings-status").classList.remove("error"); fillSettings(); }
    catch (error) { $("sidebot-settings-status").textContent = error.message || "Verbindung fehlgeschlagen."; $("sidebot-settings-status").classList.add("error"); }
    finally { button.disabled = false; }
  });
  $("sidebot-memory-add").addEventListener("click", () => { state.config.memoryFields = [...(state.config.memoryFields || []), { id: makeId(), label: "", value: "", enabled: true }].slice(0, 25); renderMemoryFields(); });
  $("sidebot-clear-memory").addEventListener("click", () => { state.config.memory = ""; state.config.memoryFields = []; renderMemoryFields(); });
  $("sidebot-clear-chats").addEventListener("click", async () => { state.chats = []; currentChatId = null; renderChats(); renderMessages(); await persist(); $("sidebot-settings-status").textContent = "Alle Chatverläufe wurden gelöscht."; });
  $("sidebot-openai-key-clear").addEventListener("click", async () => { state.config.clear_openaiKey = true; try { state = await window.hilfsanwendung.sideBotSaveStore({ config: state.config, chats: state.chats }); fillSettings(); } catch (error) { status(error.message, true); } });
  $("sidebot-gemini-key-clear").addEventListener("click", async () => { state.config.clear_geminiKey = true; try { state = await window.hilfsanwendung.sideBotSaveStore({ config: state.config, chats: state.chats }); fillSettings(); } catch (error) { status(error.message, true); } });
  $("sidebot-anthropic-key-clear").addEventListener("click", async () => { state.config.clear_anthropicKey = true; try { state = await window.hilfsanwendung.sideBotSaveStore({ config: state.config, chats: state.chats }); fillSettings(); } catch (error) { status(error.message, true); } });
  $("sidebot-nvidia-key-clear").addEventListener("click", async () => { state.config.clear_nvidiaKey = true; try { state = await window.hilfsanwendung.sideBotSaveStore({ config: state.config, chats: state.chats }); fillSettings(); } catch (error) { status(error.message, true); } });
  $("sidebot-compose").addEventListener("submit", (event) => { event.preventDefault(); const text = $("sidebot-prompt").value; if (!text.trim()) return; $("sidebot-prompt").value = ""; void sendMessage(text); });
  $("sidebot-prompt").addEventListener("keydown", (event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); $("sidebot-compose").requestSubmit(); } });
  $("sidebot-translate-open").addEventListener("click", () => { $("sidebot-translate").hidden = false; }); $("sidebot-translate-close").addEventListener("click", () => { $("sidebot-translate").hidden = true; }); $("sidebot-translate-run").addEventListener("click", () => void translate());
  $("sidebot-skill-form").addEventListener("submit", (event) => { event.preventDefault(); const name = $("sidebot-skill-name").value.trim(); const prompt = $("sidebot-skill-prompt").value.trim(); if (!name || !prompt) return; state.config.skills = [...(state.config.skills || []), { id: makeId(), name: name.slice(0, 32), prompt: prompt.slice(0, 500) }].slice(-20); $("sidebot-skill-name").value = ""; $("sidebot-skill-prompt").value = ""; renderSkills(); });
  $("sidebot-ollama-models").addEventListener("click", async () => { try { const models = await window.hilfsanwendung.sideBotOllamaModels(); const select = $("sidebot-ollama-model-list"); select.replaceChildren(...models.map((name) => { const option = document.createElement("option"); option.value = name; option.textContent = name; return option; })); select.hidden = !models.length; select.onchange = () => { $("sidebot-ollama-model").value = select.value; }; if (!models.length) status("Keine installierten Ollama-Modelle gefunden."); } catch (error) { status(error.message || "Ollama nicht erreichbar.", true); } });
  void init();
  window.SideBot = { activate: () => { if (!currentChatId && !state.chats.length) renderMessages(); }, closeSettings, updatePcStatus: (status) => { latestPcStatus = status && typeof status === "object" ? status : null; } };
})();
