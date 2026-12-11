const test = require("node:test");
const assert = require("node:assert/strict");
const { getSystemWarnings, normalizeWarningThreshold } = require("../src/hardware-alerts");

test("warns when available readings reach their default thresholds", () => {
  const data = {
    cpu: { load: 90 },
    graphics: [{ temperatureGpu: 85, memoryUsed: 900, memoryTotal: 1000 }],
    memory: { usedPercent: 91 },
    disk: [{ mount: "C:", use: 95 }],
  };

  const warnings = getSystemWarnings(data);

  assert.deepEqual(warnings.map(({ id }) => id), [
    "cpuLoad",
    "gpuTemperature",
    "vramUsage",
    "memoryUsage",
    "diskUsage",
  ]);
});

test("honors per-warning settings and custom thresholds", () => {
  const warnings = getSystemWarnings(
    {
      cpu: { load: 89 },
      memory: { usedPercent: 80 },
    },
    {
      cpuLoad: { enabled: false, threshold: 70 },
      memoryUsage: { enabled: true, threshold: 75 },
    }
  );

  assert.deepEqual(warnings.map(({ id, threshold }) => ({ id, threshold })), [
    { id: "memoryUsage", threshold: 75 },
  ]);
});

test("does not warn for unavailable GPU sensors and reports each full drive", () => {
  const warnings = getSystemWarnings({
    graphics: [{ temperatureGpu: null, memoryUsed: null, memoryTotal: 0 }],
    disk: [
      { mount: "C:", use: 91 },
      { mount: "D:", use: 40 },
    ],
  });

  assert.deepEqual(warnings.map(({ label }) => label), ["Datenträger C:"]);
});

test("clamps malformed or out-of-range thresholds to safe values", () => {
  const definition = { defaultThreshold: 90, minThreshold: 50, maxThreshold: 100 };

  assert.equal(normalizeWarningThreshold("invalid", definition), 90);
  assert.equal(normalizeWarningThreshold(120, definition), 100);
  assert.equal(normalizeWarningThreshold(25, definition), 50);
});