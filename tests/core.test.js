'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { tryParse, parseProgram, Engine } = require('../src/core/bfpp-core.js');

function parseError(source) {
  const result = tryParse(source);
  assert.equal(result.ok, false, 'expected a parse error for: ' + JSON.stringify(source));
  return result.error;
}

function run(source, options) {
  const engine = new Engine(parseProgram(source), options && options.engine);
  if (options && options.input !== undefined) engine.feedInput(options.input);
  if (options && options.eof) engine.signalEOF();
  const status = engine.run(500000, { ignoreBreakpoints: true });
  return { engine, status, output: Array.from(engine.output) };
}

test('declaration allocates exactly N cells, all zero, and > enters cell 0', () => {
  const program = parseProgram('++++++++>');
  assert.equal(program.memorySize, 8);
  assert.equal(program.stats.cells, 8);
  const engine = new Engine(program);
  assert.equal(engine.run(100, { ignoreBreakpoints: true }), 'done');
  assert.equal(engine.pointer, 0);
  assert.deepEqual(Array.from(engine.memory), [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(engine.steps, 1);
});

test('declaration size is chosen by the user, not fixed', () => {
  assert.equal(parseProgram('+>').memorySize, 1);
  assert.equal(parseProgram('++++++++++++>').memorySize, 12);
  assert.equal(parseError('++++').code, 'E_NO_ENTRY');
});

test('missing declaration is an error (E_NO_MEMORY)', () => {
  for (const source of ['[>]', '>', '.', '// just a comment', '/* block */', '', '   ']) {
    assert.equal(parseError(source).code, 'E_NO_MEMORY', JSON.stringify(source));
  }
});

test('declaration followed by real code must enter the array first (E_NO_ENTRY)', () => {
  assert.equal(parseError('++++[>]').code, 'E_NO_ENTRY');
  assert.equal(parseError('++++.').code, 'E_NO_ENTRY');
  assert.equal(parseError('++++<').code, 'E_NO_ENTRY');
  assert.equal(parseError('++++,').code, 'E_NO_ENTRY');
});

test('declaration plusses are not data increments', () => {
  const { engine } = run('++++++++>');
  assert.equal(engine.memory[0], 0);
});

test('cells wrap modulo 256', () => {
  assert.deepEqual(run('++++++++>-.').output, [255]);
  assert.deepEqual(run('++++++++>-+.').output, [0]);
});

test('loops and multi-cell arithmetic', () => {
  assert.deepEqual(run('++++++++>+++++++++[>+++++++++<-]>.').output, [81]);
  assert.deepEqual(run('++++++++>++++++++[>++++++++[>+++<-]<-]>>+.').output, [193]);
});

test('pointer cannot leave the declared array in either direction', () => {
  const right = run('++++>>>>>.');
  assert.equal(right.status, 'error');
  assert.equal(right.engine.error.code, 'E_BOUNDS');
  const left = run('++++><');
  assert.equal(left.status, 'error');
  assert.equal(left.engine.error.code, 'E_BOUNDS');
});

test('#, // and /* */ comments are ignored, including across lines', () => {
  const source = [
    '++++++++>',
    '# hash comment',
    '// slash comment',
    '/* block',
    '   comment */',
    '+.',
    '// trailing'
  ].join('\n');
  const { engine, output } = run(source);
  assert.deepEqual(output, [1]);
  assert.equal(engine.steps, 3);
});

test('column-1 [<name>...] definitions are callable by bare name and share memory', () => {
  const source = [
    '++++++++>',
    '[<printBang>',
    '+++++++++++++++++++++++++++++++++',
    '.',
    ']',
    'printBang',
    '>',
    'printBang',
    ''
  ].join('\n');
  const program = parseProgram(source);
  assert.equal(program.stats.functions, 1);
  assert.deepEqual(program.functions.map((f) => f.name), ['main', 'printBang']);
  const result = run(source);
  assert.deepEqual(Buffer.from(result.output).toString('latin1'), '!!');
  assert.equal(result.engine.pointer, 1);
  assert.equal(result.engine.memory[0], 33);
  assert.equal(result.engine.memory[1], 33);
});

test('functions may be defined before or after main instructions, and empty bodies are legal', () => {
  const before = run('++++++++>\n[<noop>]\nnoop\n+.').output;
  assert.deepEqual(before, [1]);
  const after = run('++++++++>\nnoop\n+.\n[<noop>]').output;
  assert.deepEqual(after, [1]);
});

test('unknown function is a compile-time error, and an indented definition does not count', () => {
  assert.equal(parseError('++++++++>\nmissing').code, 'E_UNKNOWN_FUNC');
  assert.equal(parseError('++++++++>\n [<f>+]').code, 'E_UNKNOWN_FUNC');
  assert.equal(parseError('++++++++> [<f>+]').code, 'E_UNKNOWN_FUNC');
});

test('duplicate function names are rejected', () => {
  const err = parseError('++++++++>\n[<f>+]\n[<f>-]\n');
  assert.equal(err.code, 'E_DUP_FUNC');
});

test('function names exclude reserved instructions and comment markers', () => {
  for (const name of ['f+', 'f-', 'f.', 'f,', 'f[', 'f]', 'f#', 'f/', 'a b']) {
    const result = tryParse('++++++++>\n[<' + name + '>]');
    assert.equal(result.ok, false, 'name should be rejected: ' + name);
  }
});

test('input waits until bytes arrive, then resumes; EOF supplies zero', () => {
  const program = parseProgram('++++++++>,.');
  const engine = new Engine(program);
  assert.equal(engine.run(100, { ignoreBreakpoints: true }), 'waiting-input');
  engine.feedInput('Z');
  assert.equal(engine.run(100, { ignoreBreakpoints: true }), 'done');
  assert.deepEqual(Array.from(engine.output), [90]);

  const eofEngine = new Engine(program);
  eofEngine.signalEOF();
  assert.equal(eofEngine.run(100, { ignoreBreakpoints: true }), 'done');
  assert.deepEqual(Array.from(eofEngine.output), [0]);
});

test('recursion uses the call stack and unwinds back to main', () => {
  const fs = require('fs');
  const path = require('path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'examples', 'recursion.bfpp'), 'utf8');
  const program = parseProgram(source);
  const engine = new Engine(program);
  assert.equal(engine.run(100000, { ignoreBreakpoints: true }), 'done');
  assert.equal(Buffer.from(engine.output).toString('utf8'), '***\n');
  assert.equal(engine.frames.length, 1);
});

test('output limit is enforced as a runtime error', () => {
  const engine = new Engine(parseProgram('++++++++>.....'), { outputLimit: 4 });
  const status = engine.run(100, { ignoreBreakpoints: true });
  assert.equal(status, 'error');
  assert.equal(engine.error.code, 'E_OUTPUT_LIMIT');
});
