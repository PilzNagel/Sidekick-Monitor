const { execFile } = require("child_process");
const { promisify } = require("util");
const { createHash } = require("crypto");
const { getPowerShellExecutable } = require("./windows-process");

const execFileAsync = promisify(execFile);

async function scanQuickLaunchItems() {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "$roots = @(\"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\", \"$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\")",
    "$shell = New-Object -ComObject WScript.Shell",
    "$items = foreach ($root in $roots) { if (Test-Path -LiteralPath $root) { Get-ChildItem -LiteralPath $root -Filter '*.lnk' -Recurse -File | ForEach-Object { try { $item = $shell.CreateShortcut($_.FullName); if ($item.TargetPath) { [PSCustomObject]@{ name = $_.BaseName; path = $_.FullName; target = $item.TargetPath; iconLocation = $item.IconLocation } } } catch {} } } }",
    "$items | ConvertTo-Json -Depth 3 -Compress",
  ].join("; ");

  const { stdout } = await execFileAsync(getPowerShellExecutable(), [
    "-NoProfile",
    "-WindowStyle",
    "Hidden",
    "-NonInteractive",
    "-Command",
    script,
  ], {
    timeout: 20000,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (!stdout.trim()) return [];

  const parsed = JSON.parse(stdout);
  const entries = Array.isArray(parsed) ? parsed : [parsed];
  const items = [];
  const seen = new Set();
  for (const entry of entries) {
    if (!entry.name || !entry.path || !entry.target) continue;
    if (/^(uninstall|deinstall|readme|manual|help)$/i.test(entry.name)) continue;
    const identity = entry.path.toLowerCase();
    if (seen.has(identity)) continue;
    seen.add(identity);
    items.push({
      id: createHash("sha256").update(identity).digest("hex").slice(0, 24),
      name: String(entry.name).slice(0, 100),
      path: entry.path,
      target: entry.target,
      iconLocation: String(entry.iconLocation || "").split(",")[0].trim(),
      type: /\.exe$/i.test(entry.target) ? "app" : "file",
    });
  }
  return items.sort((left, right) => left.name.localeCompare(right.name, "de", { sensitivity: "base" }));
}

module.exports = { scanQuickLaunchItems };
