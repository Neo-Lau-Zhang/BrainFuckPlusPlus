'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { compileSourceToExe, defaultStubPath } = require('../src/core/native-compiler.js');
const { parseProgram } = require('../src/core/bfpp-core.js');

const ROOT = path.resolve(__dirname, '..');
const EXAMPLES = path.join(ROOT, 'examples');
const WINDOWS = process.platform === 'win32';

const EXPECTED = {
  'hello-world.bfpp': { input: '', output: 'Hello World!\n' },
  'character.bfpp': { input: '', output: 'A\n' },
  'alphabet.bfpp': { input: '', output: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ\n' },
  'echo.bfpp': { input: 'BrainFuck++\n', output: 'BrainFuck++\n' },
  'functions.bfpp': { input: '', output: 'Hi!\n' },
  'recursion.bfpp': { input: '', output: '***\n' }
};

test('the checked-in runtime stub exists and looks executable', () => {
  const stub = defaultStubPath();
  assert.equal(stub, path.join(ROOT, 'runtime', 'bfpp-runtime.exe'));
  const bytes = fs.readFileSync(stub);
  assert.ok(bytes.length > 1024, 'runtime stub should not be empty');
  assert.equal(bytes[0], 0x4d, 'PE image should start with M');
  assert.equal(bytes[1], 0x5a, 'PE image should start with Z');
});

test('every example compiles to a native EXE with the expected output', { skip: !WINDOWS && 'native EXE tests require Windows' }, (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bfpp-native-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const [file, expected] of Object.entries(EXPECTED)) {
    const source = fs.readFileSync(path.join(EXAMPLES, file), 'utf8');
    const outputPath = path.join(tmp, file.replace(/\.bfpp$/, '.exe'));
    const info = compileSourceToExe(source, outputPath);
    assert.ok(fs.statSync(outputPath).size > 16384, file + ' EXE should contain runtime + payload');
    assert.equal(info.size, fs.statSync(outputPath).size);
    assert.equal(info.payloadOffset, info.stubSize);
    const run = spawnSync(outputPath, [], {
      input: Buffer.from(expected.input, 'utf8'),
      encoding: 'buffer',
      timeout: 10000,
      windowsHide: true
    });
    assert.equal(run.error, undefined, file + ' failed to start: ' + (run.error && run.error.message));
    assert.equal(run.status, 0, file + ' exit status; stderr=' + run.stderr.toString('utf8'));
    assert.equal(run.stdout.toString('utf8'), expected.output, file + ' stdout');
  }
});

test('a compiled program reports bounds errors on stderr and exits with status 1', { skip: !WINDOWS && 'native EXE tests require Windows' }, (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bfpp-native-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const outputPath = path.join(tmp, 'bounds.exe');
  compileSourceToExe('++++>>>>>.', outputPath);
  const run = spawnSync(outputPath, [], { encoding: 'buffer', timeout: 10000, windowsHide: true });
  assert.equal(run.status, 1);
  assert.match(run.stderr.toString('utf8'), /BF\+\+ runtime error/);
  assert.match(run.stderr.toString('utf8'), /memory pointer moved outside the array/i);
});

test('net-zero pointer runs still fault when they leave the array mid-run', { skip: !WINDOWS && 'native EXE tests require Windows' }, (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bfpp-native-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const invalidPath = path.join(tmp, 'net-zero-invalid.exe');
  compileSourceToExe('++++><', invalidPath);
  const invalid = spawnSync(invalidPath, [], { encoding: 'buffer', timeout: 10000, windowsHide: true });
  assert.equal(invalid.status, 1, 'stderr=' + invalid.stderr.toString('utf8'));
  assert.match(invalid.stderr.toString('utf8'), /memory pointer moved outside the array/i);

  // Net movement is +4 (a valid final cell), but the run steps left of cell 0 first.
  const mixedPath = path.join(tmp, 'mixed-invalid.exe');
  compileSourceToExe('++++><>>>+.', mixedPath);
  const mixed = spawnSync(mixedPath, [], { encoding: 'buffer', timeout: 10000, windowsHide: true });
  assert.equal(mixed.status, 1, 'stderr=' + mixed.stderr.toString('utf8'));
  assert.match(mixed.stderr.toString('utf8'), /memory pointer moved outside the array/i);

  const validPath = path.join(tmp, 'net-zero-valid.exe');
  compileSourceToExe('++++>><>+.', validPath);
  const valid = spawnSync(validPath, [], { encoding: 'buffer', timeout: 10000, windowsHide: true });
  assert.equal(valid.status, 0, 'stderr=' + valid.stderr.toString('utf8'));
  assert.equal(valid.stdout.toString('utf8'), '\u0001');
});

test('a compiled input program waits for stdin data and EOF', { skip: !WINDOWS && 'native EXE tests require Windows' }, (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bfpp-native-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const outputPath = path.join(tmp, 'echo.exe');
  compileSourceToExe(fs.readFileSync(path.join(EXAMPLES, 'echo.bfpp'), 'utf8'), outputPath);
  const empty = spawnSync(outputPath, [], { input: Buffer.alloc(0), encoding: 'buffer', timeout: 10000, windowsHide: true });
  assert.equal(empty.status, 0);
  assert.equal(empty.stdout.length, 0, 'EOF immediately should produce no echoed bytes');
  const answer = spawnSync(outputPath, [], { input: Buffer.from('abc\n'), encoding: 'buffer', timeout: 10000, windowsHide: true });
  assert.equal(answer.status, 0);
  assert.equal(answer.stdout.toString('utf8'), 'abc\n');
});

test('a compiled program launched in its own console waits for a key before closing', { skip: !WINDOWS && 'native EXE tests require Windows' }, (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bfpp-native-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const outputPath = path.join(tmp, 'console-hold.exe');
  compileSourceToExe(fs.readFileSync(path.join(EXAMPLES, 'hello-world.bfpp'), 'utf8'), outputPath);

  // Start-Process gives the EXE a fresh console (the same situation as a
  // double-click in Explorer). A redirected/piped run is covered by every
  // test above and must exit without waiting for a key.
  const quotedPath = outputPath.replace(/'/g, "''");
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$p = $null',
    'try {',
    "  $p = Start-Process -FilePath '" + quotedPath + "' -PassThru -WindowStyle Hidden",
    '  Start-Sleep -Milliseconds 800',
    '  $p.Refresh()',
    '  if ($p.HasExited) { Write-Output ("EXITED:" + $p.ExitCode); exit 3 }',
    "  Write-Output 'PAUSED'",
    '  exit 0',
    '} finally {',
    '  if ($p -and -not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }',
    '}'
  ].join('\n');
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    encoding: 'utf8',
    timeout: 15000,
    windowsHide: true
  });
  assert.equal(run.error, undefined, 'console probe failed to start: ' + (run.error && run.error.message));
  assert.equal(run.status, 0, 'standalone console should stay open; stdout=' + run.stdout + ' stderr=' + run.stderr);
  assert.match(run.stdout, /PAUSED/);
});

test('compile errors are raised before any EXE is written', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bfpp-native-'));
  try {
    const outputPath = path.join(tmp, 'invalid.exe');
    assert.throws(
      () => compileSourceToExe('++++[>]', outputPath),
      (err) => err && err.code === 'E_NO_ENTRY'
    );
    assert.equal(fs.existsSync(outputPath), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('example manifest stays in sync with the .bfpp files', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXAMPLES, 'manifest.json'), 'utf8'));
  assert.equal(manifest.length, Object.keys(EXPECTED).length);
  assert.deepEqual(new Set(manifest.map((e) => e.file)), new Set(Object.keys(EXPECTED)));
  for (const entry of manifest) {
    const source = fs.readFileSync(path.join(EXAMPLES, entry.file), 'utf8');
    const program = parseProgram(source);
    assert.ok(program.memorySize > 0, entry.file + ' has usable memory');
    for (const key of ['id', 'title', 'subtitle', 'description', 'difficulty', 'accent', 'icon']) {
      assert.ok(entry[key], entry.file + ' manifest field ' + key);
    }
  }
});
