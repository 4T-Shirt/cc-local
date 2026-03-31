#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

function isVersionArgs(args) {
  return (
    args.length === 1 &&
    (args[0] === '--version' || args[0] === '-v' || args[0] === '-V')
  );
}

function isExecutable(filePath) {
  try {
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveRealClaudeBin() {
  if (process.env.CLAUDE_REAL_BIN) {
    return process.env.CLAUDE_REAL_BIN;
  }

  const ownDir = fs.realpathSync(__dirname);
  const pathEntries = (process.env.PATH || '').split(path.delimiter);
  const binaryName = process.platform === 'win32' ? 'claude.cmd' : 'claude';

  for (const entry of pathEntries) {
    if (!entry) continue;

    let realEntry;
    try {
      realEntry = fs.realpathSync(entry);
    } catch {
      continue;
    }

    if (realEntry === ownDir) continue;

    const candidate = path.join(entry, binaryName);
    if (!isExecutable(candidate)) continue;

    return candidate;
  }

  return null;
}

function printVersion(realBin) {
  if (realBin) {
    const result = spawnSync(realBin, ['--version'], {
      encoding: 'utf8',
      stdio: ['inherit', 'pipe', 'inherit'],
    });

    if (result.status === 0 && result.stdout.trim()) {
      process.stdout.write(result.stdout);
      return;
    }
  }

  const fallbackVersion = process.env.CLAUDE_SHIM_VERSION || '0.0.0-dev';
  process.stdout.write(`${fallbackVersion} (Claude Code)\n`);
}

function main() {
  const args = process.argv.slice(2);
  const realBin = resolveRealClaudeBin();

  if (isVersionArgs(args)) {
    printVersion(realBin);
    return;
  }

  if (!realBin) {
    process.stderr.write(
      'No runnable Claude binary found in PATH. This archive only contains source files, so install Claude or set CLAUDE_REAL_BIN.\n',
    );
    process.exitCode = 1;
    return;
  }

  const child = spawn(realBin, args, {
    stdio: 'inherit',
    env: process.env,
  });

  child.on('error', error => {
    process.stderr.write(`Failed to launch Claude: ${error.message}\n`);
    process.exitCode = 1;
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }

    process.exitCode = code ?? 1;
  });
}

module.exports = {
  main,
};

if (require.main === module) {
  main();
}
