const fs = require("fs");
const path = require("path");

function getPowerShellExecutable() {
  const executableRoot = path.win32.parse(process.execPath).root;
  const windowsRoots = [...new Set([
    process.env.SystemRoot,
    process.env.WINDIR,
    process.env.SystemDrive && `${process.env.SystemDrive}\\Windows`,
    executableRoot && path.win32.join(executableRoot, "Windows"),
  ].filter(Boolean))];
  const names = ["powershell.exe", "pwsh.exe"];
  const candidates = [];

  for (const windowsRoot of windowsRoots) {
    if (process.arch === "ia32") {
      candidates.push(path.win32.join(windowsRoot, "Sysnative", "WindowsPowerShell", "v1.0", "powershell.exe"));
    }
    candidates.push(path.win32.join(windowsRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"));
    candidates.push(path.win32.join(windowsRoot, "SysWOW64", "WindowsPowerShell", "v1.0", "powershell.exe"));
  }

  for (const name of names) {
    for (const directory of (process.env.PATH || "").split(path.delimiter).filter(Boolean)) {
      candidates.push(path.join(directory.replace(/^"|"$/g, ""), name));
    }
  }

  return candidates.find((candidate) => {
    try { return fs.statSync(candidate).isFile(); } catch { return false; }
  }) || "powershell.exe";
}

function ensurePowerShellOnPath() {
  const executable = getPowerShellExecutable();
  if (path.isAbsolute(executable)) {
    const directory = path.dirname(executable);
    const existing = (process.env.PATH || "").split(path.delimiter).map((entry) => entry.replace(/^"|"$/g, "").toLowerCase());
    if (!existing.includes(directory.toLowerCase())) {
      process.env.PATH = `${directory}${path.delimiter}${process.env.PATH || ""}`;
    }
  }
  return executable;
}

module.exports = { getPowerShellExecutable, ensurePowerShellOnPath };
