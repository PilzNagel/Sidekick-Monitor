const SYSTEM_WARNING_DEFINITIONS = Object.freeze([
  {
    id: "cpuLoad",
    label: "CPU-Auslastung",
    description: "Hohe Prozessorlast",
    defaultThreshold: 90,
    minThreshold: 50,
    maxThreshold: 100,
    unit: "%",
    read: (data) => [{ label: "CPU-Auslastung", value: data?.cpu?.load }],
  },
  {
    id: "cpuTemperature",
    label: "CPU-Temperatur",
    description: "Hohe Prozessortemperatur",
    defaultThreshold: 90,
    minThreshold: 60,
    maxThreshold: 110,
    unit: "°C",
    read: (data) => [{ label: "CPU-Temperatur", value: data?.cpu?.temperature }],
  },
  {
    id: "gpuLoad",
    label: "GPU-Auslastung",
    description: "Hohe Grafikkartenlast",
    defaultThreshold: 95,
    minThreshold: 50,
    maxThreshold: 100,
    unit: "%",
    read: (data) => (Array.isArray(data?.graphics) ? data.graphics : []).map((gpu, index) => ({ label: `GPU ${index + 1}-Auslastung`, value: gpu?.utilizationGpu })),
  },
  {
    id: "gpuTemperature",
    label: "GPU-Temperatur",
    description: "Hohe Grafikkartentemperatur",
    defaultThreshold: 85,
    minThreshold: 60,
    maxThreshold: 110,
    unit: "°C",
    read: (data) => [{ label: "GPU-Temperatur", value: data?.graphics?.[0]?.temperatureGpu }],
  },
  {
    id: "vramUsage",
    label: "VRAM-Auslastung",
    description: "Knapp werdender Grafikspeicher",
    defaultThreshold: 90,
    minThreshold: 50,
    maxThreshold: 100,
    unit: "%",
    read: (data) => {
      const gpu = data?.graphics?.[0];
      const total = finiteNumber(gpu?.memoryTotal) ?? finiteNumber(gpu?.vram);
      const used = finiteNumber(gpu?.memoryUsed);
      const free = finiteNumber(gpu?.memoryFree);
      if (total === null || total <= 0) return [];
      const usedMemory = used ?? (free === null ? null : total - free);
      if (usedMemory === null || usedMemory < 0) return [];
      return [{ label: "VRAM-Auslastung", value: (usedMemory / total) * 100 }];
    },
  },
  {
    id: "memoryUsage",
    label: "Arbeitsspeicher (RAM)",
    description: "Knapp werdender Arbeitsspeicher",
    defaultThreshold: 90,
    minThreshold: 50,
    maxThreshold: 100,
    unit: "%",
    read: (data) => [{ label: "RAM-Auslastung", value: data?.memory?.usedPercent }],
  },
  {
    id: "diskUsage",
    label: "Datenträger",
    description: "Fast vollständig belegter Speicherplatz",
    defaultThreshold: 90,
    minThreshold: 50,
    maxThreshold: 100,
    unit: "%",
    read: (data) => (Array.isArray(data?.disk) ? data.disk : []).map((disk) => ({
      label: `Datenträger ${disk.mount || disk.fs || ""}`.trim(),
      value: disk.use,
    })),
  },
]);

function finiteNumber(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeWarningThreshold(value, definition) {
  const parsed = finiteNumber(value);
  const threshold = parsed === null ? definition.defaultThreshold : Math.round(parsed);
  return Math.max(definition.minThreshold, Math.min(definition.maxThreshold, threshold));
}

function getSystemWarnings(data, settings = {}) {
  if (!data || typeof data !== "object") return [];
  const safeSettings = settings && typeof settings === "object" ? settings : {};
  const warnings = [];

  for (const definition of SYSTEM_WARNING_DEFINITIONS) {
    const setting = safeSettings[definition.id];
    if (setting?.enabled === false) continue;
    const threshold = normalizeWarningThreshold(setting?.threshold, definition);
    for (const reading of definition.read(data)) {
      const value = finiteNumber(reading.value);
      if (value === null || value < threshold) continue;
      warnings.push({
        id: definition.id,
        label: reading.label,
        value,
        threshold,
        unit: definition.unit,
      });
    }
  }
  return warnings;
}

const systemWarnings = {
  definitions: SYSTEM_WARNING_DEFINITIONS,
  getSystemWarnings,
  normalizeWarningThreshold,
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = systemWarnings;
} else if (typeof window !== "undefined") {
  window.SidekickSystemWarnings = systemWarnings;
}
