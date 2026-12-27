'use strict';

/*
 * Rebuild runtime/bfpp-runtime.exe from runtime/bfpp-runtime.c.
 * Requires a MinGW-w64 gcc on PATH. End users never need this: the compiled
 * stub is checked into the repository and shipped inside the installer.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'runtime', 'bfpp-runtime.c');
const output = path.join(root, 'runtime', 'bfpp-runtime.exe');

function main() {
  if (process.platform !== 'win32') {
    console.error('The BF++ native runtime targets Windows x64; rebuild it on Windows with MinGW-w64 gcc on PATH.');
    process.exit(1);
  }
  if (!fs.existsSync(source)) {
    console.error('Runtime source not found: ' + source);
    process.exit(1);
  }
  const probe = spawnSync('gcc', ['--version'], { stdio: 'ignore' });
  if (probe.error || probe.status !== 0) {
    console.error('gcc was not found on PATH. Install MinGW-w64 (for example MSYS2) and reopen the terminal.');
    process.exit(1);
  }
  console.log('Compiling ' + path.relative(root, source) + ' → ' + path.relative(root, output));
  const result = spawnSync('gcc', [
    '-O2', '-s', '-static', '-Wall', '-Wextra',
    '-o', output, source
  ], { stdio: 'inherit' });
  if (result.error) {
    console.error('Failed to start gcc: ' + result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error('gcc exited with code ' + result.status + '. The existing runtime was not replaced successfully.');
    process.exit(result.status || 1);
  }
  const bytes = fs.statSync(output).size;
  console.log('Runtime rebuilt successfully: ' + path.relative(root, output) + ' (' + bytes + ' bytes)');
}

main();
