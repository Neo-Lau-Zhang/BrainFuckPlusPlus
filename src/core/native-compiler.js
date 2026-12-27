'use strict';

/*
 * BF++ native executable builder
 * ---------------------------------------------------------------------------
 * Turns a parsed BF++ program into a compact bytecode image, appends it to
 * the prebuilt runtime stub, and writes a standalone Windows x64 .exe.
 *
 * Layout of a produced executable:
 *   [ runtime stub ][ payload ][ 32-byte footer ]
 *
 * Payload (little endian):
 *   0   "BFP1"
 *   4   u32 version (1)
 *   8   u32 memory size
 *   12  u32 function count (includes main as id 0)
 *   16  u32 entry function id (0)
 *   20  u32 bytecode length
 *   24  u32 starts[function count]
 *   ..  bytecode
 *
 * Footer (32 bytes):
 *   0   "BFPPEND!"
 *   8   u32 version (1)
 *   12  u32 payload offset in file
 *   16  u32 payload size
 *   20  u32 FNV-1a checksum of payload
 *   24  u32 reserved
 *   28  u32 0x42465050
 */

const fs = require('fs');
const path = require('path');
const { parseProgram, BFPPError } = require('./bfpp-core.js');

const FOOTER_SIZE = 32;
const FOOTER_MAGIC = Buffer.from('BFPPEND!', 'ascii');
const PAYLOAD_MAGIC = Buffer.from('BFP1', 'ascii');
const OP = { ADD: 1, MOVE: 2, OUT: 3, IN: 4, JZ: 5, JNZ: 6, CALL: 7, RET: 8, HALT: 9 };

function fnv1a(buffer) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < buffer.length; i++) {
    h ^= buffer[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Compile one function's flat instruction list into bytecode.
 * Adjacent +/- and </> are folded, loop jumps are patched in a second pass.
 * baseOffset is the byte offset of this function inside the whole program's
 * code section: native jumps are absolute, so loop targets must include it.
 */
function compileFunction(fn, baseOffset) {
  const base = baseOffset || 0;
  const chunks = [];
  const loopStack = [];
  let length = 0;
  let i = 0;
  const ops = fn.ops;
  const push = (buffer) => { chunks.push(buffer); length += buffer.length; };

  while (i < ops.length) {
    const op = ops[i];
    if (op.type === 'ADD' || op.type === 'SUB') {
      let delta = 0;
      while (i < ops.length && (ops[i].type === 'ADD' || ops[i].type === 'SUB')) {
        delta += ops[i].type === 'ADD' ? 1 : -1;
        i++;
      }
      const value = ((delta % 256) + 256) % 256;
      if (value !== 0) push(Buffer.from([OP.ADD, value]));
      continue;
    }
    if (op.type === 'RIGHT' || op.type === 'LEFT') {
      const runStart = i;
      const firstType = ops[i].type;
      let delta = 0;
      let uniform = true;
      while (i < ops.length && (ops[i].type === 'RIGHT' || ops[i].type === 'LEFT')) {
        if (ops[i].type !== firstType) uniform = false;
        delta += ops[i].type === 'RIGHT' ? 1 : -1;
        i++;
      }
      if (uniform) {
        if (delta > 2147483647 || delta < -2147483648) throw new BFPPError('E_MOVE_RANGE', 'Pointer movement in one block is too large for the native format.', op.offset, op.length, op.line, op.column, 'error');
        const b = Buffer.alloc(5);
        b[0] = OP.MOVE;
        b.writeInt32LE(delta, 1);
        push(b);
      } else {
        // A run that mixes directions can dip out of the array and come back
        // (for example <>>> from cell 0). Faulting at the first out-of-bounds
        // step is part of the language, so keep mixed runs unfolded.
        for (let k = runStart; k < i; k++) {
          const b = Buffer.alloc(5);
          b[0] = OP.MOVE;
          b.writeInt32LE(ops[k].type === 'RIGHT' ? 1 : -1, 1);
          push(b);
        }
      }
      continue;
    }
    switch (op.type) {
      case 'OUT': push(Buffer.from([OP.OUT])); break;
      case 'IN': push(Buffer.from([OP.IN])); break;
      case 'CALL': {
        if (!Number.isInteger(op.target) || op.target < 0 || op.target >= 0x1000000) throw new BFPPError('E_CALL_TARGET', 'Invalid call target for "' + op.name + '".', op.offset, op.length, op.line, op.column, 'error');
        const b = Buffer.alloc(5);
        b[0] = OP.CALL;
        b.writeUInt32LE(op.target, 1);
        push(b);
        break;
      }
      case 'JZ': {
        const b = Buffer.alloc(5);
        b[0] = OP.JZ;
        loopStack.push({ jzOperandOffset: length + 1 });
        push(b);
        break;
      }
      case 'JNZ': {
        const open = loopStack.pop();
        if (!open) throw new Error('Unbalanced loop in parsed program.');
        const startOfJnz = length;
        const afterJnz = base + startOfJnz + 5;
        const afterJz = base + open.jzOperandOffset - 1 + 5;
        const jnzOperandOffset = startOfJnz + 1;
        const b = Buffer.alloc(5);
        b[0] = OP.JNZ;
        b.writeUInt32LE(afterJz, 1);
        push(b);
        patchU32(chunks, open.jzOperandOffset, afterJnz);
        patchU32(chunks, jnzOperandOffset, afterJz);
        break;
      }
      default:
        throw new Error('Unknown instruction type: ' + op.type);
    }
    i++;
  }
  if (loopStack.length !== 0) throw new Error('Unbalanced loop in parsed program.');
  // Main halts; functions return to their caller.
  push(Buffer.from([fn.isMain ? OP.HALT : OP.RET]));
  return Buffer.concat(chunks);
}

/** Patch a little-endian u32 inside a list of immutable chunks at a byte offset. */
function patchU32(chunks, targetOffset, value) {
  let cursor = 0;
  for (let c = 0; c < chunks.length; c++) {
    const chunk = chunks[c];
    if (targetOffset >= cursor && targetOffset + 4 <= cursor + chunk.length) {
      chunk.writeUInt32LE(value >>> 0, targetOffset - cursor);
      return;
    }
    cursor += chunk.length;
  }
  throw new Error('Bytecode patch offset out of range: ' + targetOffset);
}

/**
 * @param {object} program A program returned by parseProgram().
 * @returns {{payload: Buffer, codeLength: number, functionCount: number, stats: object}}
 */
function buildNativePayload(program) {
  // Jump targets are absolute program addresses, so first lay out every
  // function to learn its start offset, then compile it for real at that base.
  const sized = program.functions.map((fn) => compileFunction(fn, 0));
  const fnCount = program.functions.length;
  const headerSize = 24 + 4 * fnCount;
  let codeLength = 0;
  const starts = [];
  for (const code of sized) {
    starts.push(codeLength);
    codeLength += code.length;
  }
  const functionCodes = program.functions.map((fn, idx) => compileFunction(fn, starts[idx]));
  const payload = Buffer.alloc(headerSize + codeLength);
  PAYLOAD_MAGIC.copy(payload, 0);
  payload.writeUInt32LE(1, 4);
  payload.writeUInt32LE(program.memorySize, 8);
  payload.writeUInt32LE(fnCount, 12);
  payload.writeUInt32LE(0, 16);
  payload.writeUInt32LE(codeLength, 20);
  for (let i = 0; i < fnCount; i++) payload.writeUInt32LE(starts[i], 24 + 4 * i);
  let offset = headerSize;
  for (const code of functionCodes) {
    code.copy(payload, offset);
    offset += code.length;
  }
  return {
    payload,
    codeLength,
    functionCount: fnCount,
    stats: {
      cells: program.memorySize,
      functions: fnCount - 1,
      bytecodeBytes: codeLength,
      payloadBytes: payload.length,
      foldedInstructions: codeLength,
      sourceInstructions: program.stats.instructions
    }
  };
}

/** Append payload + footer to a copy of the runtime stub. */
function buildExecutableBuffer(program, stubBuffer) {
  if (!Buffer.isBuffer(stubBuffer) || stubBuffer.length < 1024) throw new Error('Runtime stub is missing or invalid.');
  const built = buildNativePayload(program);
  const footer = Buffer.alloc(FOOTER_SIZE);
  FOOTER_MAGIC.copy(footer, 0);
  footer.writeUInt32LE(1, 8);
  footer.writeUInt32LE(stubBuffer.length, 12);
  footer.writeUInt32LE(built.payload.length, 16);
  footer.writeUInt32LE(fnv1a(built.payload), 20);
  footer.writeUInt32LE(0, 24);
  footer.writeUInt32LE(0x42465050, 28);
  return {
    buffer: Buffer.concat([stubBuffer, built.payload, footer]),
    payloadOffset: stubBuffer.length,
    payloadSize: built.payload.length,
    checksum: fnv1a(built.payload),
    stats: built.stats
  };
}

function defaultStubPath() {
  return path.resolve(__dirname, '..', '..', 'runtime', 'bfpp-runtime.exe');
}

/**
 * Compile source text straight to a Windows .exe on disk.
 * @param {string} source
 * @param {string} outputPath
 * @param {{stubPath?: string}} [options]
 */
function compileSourceToExe(source, outputPath, options) {
  options = options || {};
  const started = process.hrtime.bigint();
  const program = parseProgram(source);
  const stubPath = options.stubPath || defaultStubPath();
  if (!fs.existsSync(stubPath)) {
    const err = new Error('Native runtime is missing: ' + stubPath + '. Run "npm run build:runtime" first.');
    err.code = 'E_NO_RUNTIME';
    throw err;
  }
  const stub = fs.readFileSync(stubPath);
  const built = buildExecutableBuffer(program, stub);
  fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
  fs.writeFileSync(outputPath, built.buffer);
  const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
  return {
    outputPath: path.resolve(outputPath),
    size: built.buffer.length,
    stubSize: stub.length,
    payloadSize: built.payloadSize,
    payloadOffset: built.payloadOffset,
    checksum: built.checksum,
    stats: built.stats,
    programStats: program.stats,
    elapsedMs,
    builtAt: new Date().toISOString()
  };
}

module.exports = {
  FOOTER_SIZE, FOOTER_MAGIC, PAYLOAD_MAGIC, OP, fnv1a,
  compileFunction, buildNativePayload, buildExecutableBuffer,
  defaultStubPath, compileSourceToExe
};
