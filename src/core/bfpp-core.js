/*
 * BF++ Studio — language core
 * ---------------------------------------------------------------------------
 * One dependency-free module powers the editor diagnostics, the visual
 * debugger, the command line runner and the native EXE compiler.
 *
 * BF++ in one paragraph
 *   • A program starts with a run of '+' characters. That run is the memory
 *     declaration, not data: N plus signs allocate N cells (0..N-1).
 *   • The pointer starts just before cell 0. The first real instruction must
 *     be '>' which moves it onto cell 0: "++++++++>".
 *   • Cells are unsigned 8-bit integers that wrap modulo 256.
 *   • > < + - [ ] , . behave like classic Brainfuck, with strict bounds checks.
 *   • [<name> ... ] starting in column 1 declares a void function. Its name
 *     may use any printable ASCII character except < > + - [ ] , . # / and
 *     whitespace. A bare word in code calls that function. Calls share the
 *     caller's tape and pointer; the current cell value is their initial
 *     object. Recursion is allowed (1024 frames).
 *   • # line comments, // line comments and slash-star block comments.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.BFPP = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '1.1.0';
  const MAX_MEMORY = 1000000;
  const MAX_NESTING = 512;
  const DEFAULT_CALL_DEPTH = 1024;
  const NAME_FORBIDDEN = new Set(['<', '>', '+', '-', '[', ']', ',', '.', '#', '/']);
  const SIMPLE_OPS = { '+': 'ADD', '-': 'SUB', '>': 'RIGHT', '<': 'LEFT', '.': 'OUT', ',': 'IN' };
  const OP_LABELS = {
    ADD: '当前单元 +1', SUB: '当前单元 -1', RIGHT: '指针右移', LEFT: '指针左移',
    OUT: '输出字符', IN: '读取输入', JZ: '循环入口 [', JNZ: '循环出口 ]', CALL: '函数调用'
  };

  class BFPPError extends Error {
    constructor(code, message, offset, length, line, column, severity) {
      super(message);
      this.name = 'BFPPError';
      this.code = code;
      this.offset = offset;
      this.length = length || 1;
      this.line = line;
      this.column = column;
      this.severity = severity || 'error';
    }
    toJSON() {
      return {
        name: this.name, code: this.code, message: this.message, offset: this.offset,
        length: this.length, line: this.line, column: this.column, severity: this.severity
      };
    }
  }

  function lineIndexAt(source) {
    const starts = [0];
    for (let i = 0; i < source.length; i++) {
      if (source.charCodeAt(i) === 10) starts.push(i + 1);
    }
    return starts;
  }

  function locate(lineStarts, sourceLength, offset) {
    const clamped = Math.max(0, Math.min(offset, Math.max(0, sourceLength)));
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lineStarts[mid] <= clamped) lo = mid + 1; else hi = mid - 1;
    }
    const line = Math.max(0, hi);
    return { line: line + 1, column: clamped - lineStarts[line] + 1 };
  }

  function isNameChar(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return code >= 33 && code <= 126 && !NAME_FORBIDDEN.has(ch);
  }

  function validateName(name) {
    if (!name) return 'A function name cannot be empty.';
    for (let i = 0; i < name.length; i++) {
      if (!isNameChar(name[i])) {
        return 'Invalid character ' + JSON.stringify(name[i]) +
          '. Names may use printable ASCII characters except < > + - [ ] , . # / and whitespace.';
      }
    }
    return '';
  }

  function levenshtein(a, b) {
    const rows = a.length + 1;
    const cols = b.length + 1;
    const dp = new Array(rows);
    for (let i = 0; i < rows; i++) dp[i] = new Array(cols).fill(0);
    for (let i = 0; i < rows; i++) dp[i][0] = i;
    for (let j = 0; j < cols; j++) dp[0][j] = j;
    for (let i = 1; i < rows; i++) {
      for (let j = 1; j < cols; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return dp[rows - 1][cols - 1];
  }

  function farthestReachable(functions) {
    // Returns the name of a function that can never be reached from main.
    // Used only for friendly, non-fatal build hints.
    const called = new Set();
    const visit = (fn) => {
      for (const op of fn.ops) {
        if (op.type === 'CALL' && op.target != null) {
          const target = functions[op.target];
          if (target && !called.has(target.name)) {
            called.add(target.name);
            visit(target);
          }
        }
      }
    };
    visit(functions[0]);
    return functions.slice(1).filter((fn) => !called.has(fn.name)).map((fn) => fn.name);
  }

  function parseProgram(source) {
    if (typeof source !== 'string') throw new TypeError('Source must be a string.');
    // Normalize BOM and CRLF without changing character offsets for diagnostics.
    if (source.charCodeAt(0) === 0xfeff) source = source.slice(1);
    const len = source.length;
    const lineStarts = lineIndexAt(source);
    const makeError = (code, message, offset, length) => {
      const p = locate(lineStarts, len, offset);
      return new BFPPError(code, message, offset, length || 1, p.line, p.column, 'error');
    };
    const fail = (code, message, offset, length) => { throw makeError(code, message, offset, length); };

    function skipTrivia(start) {
      let j = start;
      while (j < len) {
        const c = source[j];
        const cc = source.charCodeAt(j);
        if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f' || c === '\v' || cc === 0xa0 || cc === 0xfeff) {
          j++;
          continue;
        }
        if (c === '#') {
          j++;
          while (j < len && source[j] !== '\n') j++;
          continue;
        }
        if (c === '/' && source[j + 1] === '/') {
          j += 2;
          while (j < len && source[j] !== '\n') j++;
          continue;
        }
        if (c === '/' && source[j + 1] === '*') {
          const close = source.indexOf('*/', j + 2);
          if (close < 0) {
            fail('E_COMMENT', 'Block comment is not closed. Add */ to finish it.', j, 2);
          }
          j = close + 2;
          continue;
        }
        if (/\s/.test(c)) { j++; continue; }
        break;
      }
      return j;
    }

    function instr(type, offset, length) {
      const p = locate(lineStarts, len, offset);
      return { type, offset, line: p.line, column: p.column, length: length || 1 };
    }

    // ------------------------------------------------------------------ memory
    let cursor = skipTrivia(0);
    if (cursor >= len || source[cursor] !== '+') {
      if (cursor >= len) {
        fail('E_NO_MEMORY', 'A BF++ program must declare its memory first. Start with N plus signs, e.g. ++++++++> for 8 cells.', 0, Math.max(1, Math.min(1, len)));
      }
      fail('E_NO_MEMORY', 'Memory is not declared. The first code token must be a run of plus signs: N plus signs allocate N cells.', cursor, 1);
    }
    const declaration = { offset: cursor, plusOffsets: [], count: 0, endOffset: cursor };
    while (cursor < len) {
      const next = skipTrivia(cursor);
      if (next >= len || source[next] !== '+') { cursor = next; break; }
      declaration.plusOffsets.push(next);
      declaration.count++;
      cursor = next + 1;
      declaration.endOffset = cursor;
    }
    if (declaration.count > MAX_MEMORY) {
      fail('E_MEMORY_LIMIT', 'BF++ Studio supports at most ' + MAX_MEMORY.toLocaleString('en-US') + ' memory cells.', declaration.offset, 1);
    }

    const functions = [];
    const functionMap = new Map();
    let nesting = 0;

    function parseFunctionDef(start) {
      // start points at '[' in column 1, followed by '<'
      const gt = source.indexOf('>', start + 2);
      const newline = source.indexOf('\n', start + 2);
      if (gt < 0 || (newline >= 0 && gt > newline)) {
        fail('E_FUNC_HEADER', 'Function header is missing its closing >. Use [<name> ... ] with the opening [ in column 1.', start, 2);
      }
      const rawName = source.slice(start + 2, gt);
      const nameIssue = validateName(rawName);
      if (nameIssue) {
        const p = locate(lineStarts, len, start + 2);
        const badAt = nameIssue.startsWith('Invalid character') ? rawName.search(/[^!-~]|[<>+\-\[\],.#/]/) : 0;
        const errOffset = badAt >= 0 ? start + 2 + badAt : start + 2;
        throw new BFPPError(rawName.trim() === '' ? 'E_FUNC_NAME' : 'E_FUNC_NAME', 'Invalid function name: ' + nameIssue, errOffset, 1, locate(lineStarts, len, errOffset).line, locate(lineStarts, len, errOffset).column, 'error');
      }
      if (functionMap.has(rawName)) {
        const old = functionMap.get(rawName);
        fail('E_DUP_FUNC', 'Function "' + rawName + '" is already declared at line ' + old.line + ', column ' + old.column + '.', start, gt - start + 1);
      }
      const defStart = start;
      const declLoc = locate(lineStarts, len, start);
      const defMeta = {
        name: rawName, line: declLoc.line, column: declLoc.column, offset: start,
        headerLength: gt - start + 1, nameStart: start + 2, nameEnd: gt,
        bodyStart: gt + 1, end: -1, bodyEnd: -1, ops: [], id: -1
      };
      // Reserve the name before parsing the body so duplicate detection sees it.
      functionMap.set(rawName, defMeta);
      functions.push(defMeta);
      const seq = parseSequence(gt + 1, { top: true, inLoop: false, allowDefs: false, defStart: start, entering: rawName });
      if (!seq.closed) {
        const inner = seq.missing === 'function' ? 'Function "' + rawName + '" is not closed. Add ] on its own line or after the body.' : 'Remember that the opening [ must be the first character on its line.';
        fail('E_FUNC_UNCLOSED', inner, start, gt - start + 1);
      }
      defMeta.ops = seq.ops;
      defMeta.end = seq.end;
      defMeta.bodyEnd = seq.end - 1;
      return seq.end;
    }

    function parseSequence(start, opts) {
      let i = start;
      const ops = [];
      const allowDefs = !!opts.allowDefs;
      const top = !!opts.top;
      const inLoop = !!opts.inLoop;

      while (true) {
        i = skipTrivia(i);
        if (i >= len) {
          if (inLoop) return { ops, end: i, closed: false, missing: 'loop' };
          if (top) return { ops, end: i, closed: false, missing: 'function' };
          return { ops, end: i, closed: false, missing: 'eof' };
        }
        const c = source[i];

        if (c === ']') {
          if (inLoop || top) return { ops, end: i + 1, closed: true };
          fail('E_UNMATCHED_CLOSE', 'Unexpected ]. There is no matching [ for this loop.', i, 1);
        }

        if (c === '[') {
          const atLineStart = i === 0 || source[i - 1] === '\n';
          if (allowDefs && atLineStart && source[i + 1] === '<') {
            i = parseFunctionDef(i);
            continue;
          }
          if (top && atLineStart && source[i + 1] === '<' && opts.defStart != null) {
            fail('E_NESTED_FUNC', 'Function definitions cannot be nested. Close the current function first; a BF loop inside a function must not begin with [< in column 1.', i, 2);
          }
          if (nesting >= MAX_NESTING) {
            fail('E_NESTING_LIMIT', 'Loops are nested too deeply (limit ' + MAX_NESTING + ').', i, 1);
          }
          const openOffset = i;
          nesting++;
          const inner = parseSequence(i + 1, { top: false, inLoop: true, allowDefs: false });
          nesting--;
          if (!inner.closed) {
            fail('E_UNMATCHED_OPEN', 'Loop is not closed. Add ] to match this [.', openOffset, 1);
          }
          const closeOffset = inner.end - 1;
          const jz = instr('JZ', openOffset, 1);
          const jnz = instr('JNZ', closeOffset, 1);
          const jzIndex = ops.length;
          const jnzIndex = ops.length + 1 + inner.ops.length;
          jz.match = jnzIndex;
          jnz.match = jzIndex;
          ops.push(jz);
          // Nested jumps were resolved against the inner slice. Shift them by
          // the position where the slice lands inside this parent sequence.
          const innerBase = jzIndex + 1;
          for (const innerOp of inner.ops) {
            if (innerOp.type === 'JZ' || innerOp.type === 'JNZ') innerOp.match += innerBase;
            ops.push(innerOp);
          }
          ops.push(jnz);
          i = inner.end;
          continue;
        }

        if (Object.prototype.hasOwnProperty.call(SIMPLE_OPS, c)) {
          ops.push(instr(SIMPLE_OPS[c], i, 1));
          i++;
          continue;
        }

        if (isNameChar(c)) {
          let j = i + 1;
          while (j < len && isNameChar(source[j])) j++;
          const word = source.slice(i, j);
          const call = instr('CALL', i, j - i);
          call.name = word;
          call.target = null;
          ops.push(call);
          i = j;
          continue;
        }

        const display = c === '\r' ? '\\r' : c === '\t' ? '\\t' : c;
        fail('E_BAD_CHAR', 'Unexpected character "' + display + '" at line ' + locate(lineStarts, len, i).line + ', column ' + locate(lineStarts, len, i).column + '.', i, 1);
      }
    }

    // ---------------------------------------------------------------- main code
    let mainStart = cursor;
    const mainSeq = parseSequence(mainStart, { top: false, inLoop: false, allowDefs: true });
    if (mainSeq.closed) fail('E_UNMATCHED_CLOSE', 'Unexpected ].', mainSeq.end - 1, 1);
    const mainOps = mainSeq.ops;

    if (mainOps.length === 0) {
      fail('E_NO_ENTRY', 'Memory is declared (' + declaration.count + ' cells), but the program has no instructions. Write > right after the declaration to enter cell 0.', declaration.offset, Math.max(1, declaration.endOffset - declaration.offset));
    }
    if (mainOps[0].type !== 'RIGHT') {
      fail('E_NO_ENTRY', 'The pointer starts just before cell 0. The first instruction must be > to enter the array. Example: ' + '+'.repeat(Math.min(declaration.count, 8)) + '>', mainOps[0].offset, mainOps[0].length);
    }

    // Assign runtime ids: main = 0, functions = 1..N in declaration order.
    functions.forEach((fn, idx) => fn.id = idx + 1);

    const allFns = [{ id: 0, name: 'main', isMain: true, ops: mainOps, line: mainOps[0].line, column: mainOps[0].column, offset: mainOps[0].offset }].concat(functions);

    for (const fn of allFns) {
      for (const op of fn.ops) {
        if (op.type !== 'CALL') continue;
        const target = functionMap.get(op.name);
        if (!target) {
          const names = functions.map((f) => f.name);
          names.sort((a, b) => levenshtein(a, op.name) - levenshtein(b, op.name));
          const best = names[0];
          const hint = best && levenshtein(best, op.name) <= Math.max(2, Math.floor(op.name.length / 2)) ? ' Did you mean "' + best + '"?' : '';
          fail('E_UNKNOWN_FUNC', 'Unknown function "' + op.name + '". Declare it as [<name> ... ] with [ in column 1, or check the spelling.' + hint, op.offset, op.length);
        }
        op.target = target.id;
      }
    }

    let instructionCount = 0;
    for (const fn of allFns) instructionCount += fn.ops.length;

    const program = {
      version: VERSION,
      memorySize: declaration.count,
      declaration,
      functions: allFns,
      functionMap,
      mainOps,
      entryLine: mainOps[0].line,
      entryColumn: mainOps[0].column,
      stats: {
        cells: declaration.count,
        instructions: instructionCount,
        functions: functions.length,
        userInstructions: instructionCount - mainOps.length
      },
      unreachableFunctions: farthestReachable(allFns)
    };
    return program;
  }

  function tryParse(source) {
    try {
      return { ok: true, program: parseProgram(source), error: null };
    } catch (err) {
      if (err instanceof BFPPError) return { ok: false, program: null, error: err };
      throw err;
    }
  }

  // --------------------------------------------------------------------- engine
  function describeInstr(op) {
    if (!op) return '';
    if (op.type === 'CALL') return '调用函数 ' + op.name + '()';
    return OP_LABELS[op.type] || op.type;
  }

  class Engine {
    constructor(program, options) {
      if (!program || !Array.isArray(program.functions)) throw new TypeError('Engine needs a parsed BF++ program.');
      options = options || {};
      this.program = program;
      this.callDepthLimit = options.callDepthLimit || DEFAULT_CALL_DEPTH;
      this.outputLimit = options.outputLimit || 8 * 1024 * 1024;
      this.breakpoints = new Set();
      this.suppressedLine = null;
      this.reset();
    }

    reset() {
      this.memory = new Uint8Array(this.program.memorySize);
      this.pointer = -1;
      this.frames = [{ fn: 0, ip: 0, callLine: null }];
      this.output = [];
      this.input = [];
      this.inputPos = 0;
      this.eof = false;
      this.waitingForInput = false;
      this.status = 'paused';
      this.error = null;
      this.steps = 0;
      this.lastInstruction = null;
      this.suppressedLine = null;
      this.stopReason = null;
      return this;
    }

    setBreakpoints(lines) {
      this.breakpoints = new Set(Array.from(lines || []).map(Number).filter((n) => Number.isFinite(n) && n > 0));
    }

    get topFrame() { return this.frames[this.frames.length - 1]; }

    _function(frame) { return this.program.functions[frame.fn]; }

    _currentOp() {
      const frame = this.topFrame;
      if (!frame) return null;
      const fn = this._function(frame);
      return frame.ip < fn.ops.length ? fn.ops[frame.ip] : null;
    }

    _unwind() {
      // Completed functions return immediately without costing a debug step.
      while (true) {
        const frame = this.topFrame;
        if (!frame) return 'done';
        const fn = this._function(frame);
        if (frame.ip < fn.ops.length) return 'ok';
        if (this.frames.length > 1) {
          this.frames.pop();
          continue;
        }
        // main has run off the end
        this.status = 'done';
        this.stopReason = 'done';
        return 'done';
      }
    }

    _fail(code, message, op) {
      const frame = this.topFrame;
      const fn = frame ? this._function(frame) : null;
      this.status = 'error';
      this.stopReason = 'error';
      this.error = {
        code, message,
        line: op ? op.line : (this.lastInstruction ? this.lastInstruction.line : 1),
        column: op ? op.column : (this.lastInstruction ? this.lastInstruction.column : 1),
        offset: op ? op.offset : 0,
        functionName: fn ? fn.name : 'main',
        step: this.steps + 1
      };
      return 'error';
    }

    _checkPointer(op) {
      if (this.pointer < 0 || this.pointer >= this.memory.length) {
        return this._fail('E_POINTER', 'The pointer is not inside the memory array. Move onto cell 0 with > before using ' + op.type + '.', op);
      }
      return null;
    }

    feedInput(data) {
      if (data == null) return;
      let bytes;
      if (typeof data === 'string') {
        bytes = Array.from(new TextEncoder().encode(data));
      } else if (data instanceof Uint8Array) {
        bytes = Array.from(data);
      } else if (Array.isArray(data)) {
        bytes = data.map((b) => b & 0xff);
      } else {
        bytes = Array.from(new TextEncoder().encode(String(data)));
      }
      for (const b of bytes) this.input.push(b);
      if (this.waitingForInput) {
        this.waitingForInput = false;
        this.status = 'paused';
      }
    }

    signalEOF() {
      this.eof = true;
      if (this.waitingForInput) {
        this.waitingForInput = false;
        this.status = 'paused';
      }
    }

    get inputBuffered() { return this.input.length - this.inputPos; }

    step() {
      if (this.status === 'done' || this.status === 'error') return this.status;
      if (this.waitingForInput) return 'waiting-input';
      let status = this._unwind();
      if (status !== 'ok') return status;

      const frame = this.topFrame;
      const fn = this._function(frame);
      const op = fn.ops[frame.ip];
      this.lastInstruction = op;
      const p = this.pointer;

      switch (op.type) {
        case 'ADD':
        case 'SUB':
          if (this._checkPointer(op)) return 'error';
          this.memory[p] = (this.memory[p] + (op.type === 'ADD' ? 1 : -1)) & 0xff;
          frame.ip++;
          break;
        case 'RIGHT':
          if (p + 1 < 0 || p + 1 >= this.memory.length) {
            return this._fail('E_BOUNDS', 'Pointer moved right past the last cell (' + (this.memory.length - 1) + '). Declare enough memory with leading + signs.', op);
          }
          this.pointer = p + 1;
          frame.ip++;
          break;
        case 'LEFT':
          if (p - 1 < 0) {
            return this._fail('E_BOUNDS', 'Pointer moved left before cell 0. BF++ has no cells to the left of the array.', op);
          }
          this.pointer = p - 1;
          frame.ip++;
          break;
        case 'OUT':
          if (this._checkPointer(op)) return 'error';
          if (this.output.length >= this.outputLimit) {
            return this._fail('E_OUTPUT_LIMIT', 'Output exceeded the IDE limit of ' + this.outputLimit + ' bytes.', op);
          }
          this.output.push(this.memory[p]);
          frame.ip++;
          break;
        case 'IN':
          if (this._checkPointer(op)) return 'error';
          if (this.inputPos >= this.input.length) {
            if (!this.eof) {
              this.waitingForInput = true;
              this.status = 'waiting-input';
              this.stopReason = 'waiting-input';
              return 'waiting-input';
            }
            this.memory[p] = 0;
          } else {
            this.memory[p] = this.input[this.inputPos++] & 0xff;
          }
          frame.ip++;
          break;
        case 'JZ':
          if (this._checkPointer(op)) return 'error';
          frame.ip = this.memory[p] === 0 ? op.match + 1 : frame.ip + 1;
          break;
        case 'JNZ':
          if (this._checkPointer(op)) return 'error';
          frame.ip = this.memory[p] !== 0 ? op.match + 1 : frame.ip + 1;
          break;
        case 'CALL': {
          if (this.frames.length >= this.callDepthLimit) {
            return this._fail('E_CALL_STACK', 'Call stack overflow: recursion exceeded ' + this.callDepthLimit + ' frames in function "' + fn.name + '".', op);
          }
          const target = this.program.functions[op.target];
          if (!target) return this._fail('E_CALL_TARGET', 'Invalid call target for "' + op.name + '".', op);
          frame.ip++;
          this.frames.push({ fn: op.target, ip: 0, callLine: op.line });
          break;
        }
        default:
          return this._fail('E_INTERNAL', 'Unknown instruction "' + op.type + '".', op);
      }

      this.steps++;
      const result = this._unwind();
      if (result === 'done') return 'done';
      this.status = 'paused';
      return 'ok';
    }

    /**
     * Run up to maxSteps instructions.
     * Returns 'limit' | 'paused' | 'waiting-input' | 'done' | 'error'.
     * Breakpoints are honoured unless ignoreBreakpoints is true.
     */
    run(maxSteps, options) {
      options = options || {};
      const limit = maxSteps == null ? Infinity : maxSteps;
      const ignoreBreakpoints = !!options.ignoreBreakpoints;
      let executed = 0;
      if (this.status === 'done' || this.status === 'error') return this.status;

      while (executed < limit) {
        if (this.waitingForInput) return 'waiting-input';
        const frame = this.topFrame;
        const fn = frame ? this._function(frame) : null;
        const op = frame && fn && frame.ip < fn.ops.length ? fn.ops[frame.ip] : null;

        if (!op) {
          const un = this._unwind();
          if (un !== 'ok') return un;
          continue;
        }

        if (!ignoreBreakpoints) {
          if (this.suppressedLine !== null && op.line !== this.suppressedLine) this.suppressedLine = null;
          if (this.breakpoints.has(op.line) && this.suppressedLine !== op.line) {
            this.status = 'paused';
            this.stopReason = 'breakpoint';
            return 'paused';
          }
        }

        const before = this.steps;
        const result = this.step();
        executed += this.steps - before;
        if (result === 'done' || result === 'error' || result === 'waiting-input') return result;
        if (result === 'paused' && this.stopReason === 'breakpoint') return 'paused';
      }
      if (this.status !== 'done' && this.status !== 'error') {
        this.status = 'running';
        this.stopReason = 'limit';
      }
      return 'limit';
    }

    currentLine() {
      const op = this._currentOp() || this.lastInstruction;
      return op ? op.line : (this.program.entryLine || 1);
    }

    currentColumn() {
      const op = this._currentOp() || this.lastInstruction;
      return op ? op.column : 1;
    }

    getState() {
      const op = this._currentOp();
      const frames = this.frames.map((f, idx) => {
        const fn = this.program.functions[f.fn];
        return { depth: idx, fn: f.fn, name: fn.isMain ? 'main' : fn.name, ip: f.ip, callLine: f.callLine };
      });
      return {
        status: this.status,
        stopReason: this.stopReason,
        pointer: this.pointer,
        pointerValue: this.pointer >= 0 && this.pointer < this.memory.length ? this.memory[this.pointer] : null,
        memorySize: this.memory.length,
        steps: this.steps,
        inputBuffered: this.inputBuffered,
        waitingForInput: this.waitingForInput,
        eof: this.eof,
        currentLine: this.currentLine(),
        currentColumn: this.currentColumn(),
        currentInstruction: op ? { type: op.type, text: describeInstr(op), line: op.line, column: op.column } : null,
        frames,
        callDepth: frames.length,
        error: this.error,
        outputBytes: this.output.length,
        functionName: frames.length ? frames[frames.length - 1].name : 'main'
      };
    }

    outputText() {
      return new TextDecoder().decode(new Uint8Array(this.output));
    }
  }

  function describeError(err) {
    if (!err) return 'Unknown error';
    if (err instanceof BFPPError) return 'Line ' + err.line + ', column ' + err.column + ': ' + err.message;
    return err.message || String(err);
  }

  return {
    VERSION, MAX_MEMORY, MAX_NESTING, DEFAULT_CALL_DEPTH,
    NAME_FORBIDDEN, SIMPLE_OPS, OP_LABELS,
    BFPPError, parseProgram, tryParse, Engine, describeInstr, describeError,
    validateName, isNameChar, locate, lineIndexAt, levenshtein
  };
});
