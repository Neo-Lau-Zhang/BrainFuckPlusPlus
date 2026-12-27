#!/usr/bin/env node
'use strict';

/*
 * BF++ command line tool.
 *
 *   node scripts/bfpp.js check <file.bfpp>
 *   node scripts/bfpp.js run   <file.bfpp> [--input "text"] [--max-steps N]
 *   node scripts/bfpp.js build <file.bfpp> [-o output.exe]
 *
 * The same core and native compiler used by the IDE power this tool, so a
 * program behaves identically in the editor, the terminal and a compiled EXE.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { tryParse, Engine } = require('../src/core/bfpp-core.js');
const { compileSourceToExe } = require('../src/core/native-compiler.js');
const pkg = require('../package.json');

const HELP = [
  'BF++ Studio CLI v' + pkg.version,
  '',
  '用法:',
  '  node scripts/bfpp.js check <file.bfpp>',
  '      仅解析并检查程序，打印内存大小、函数数量和指令数。',
  '  node scripts/bfpp.js run <file.bfpp> [--input <text>] [--max-steps <N>]',
  '      在 BF++ 虚拟机里直接运行。--input 指定输入文本（逐字节送入 ,）；',
  '      未指定时，管道输入会被读取，交互终端则按行提示输入（Ctrl+Z 后回车表示 EOF）。',
  '  node scripts/bfpp.js build <file.bfpp> [-o <output.exe>]',
  '      编译成独立的 Windows x64 可执行文件，默认输出到源文件旁边。',
  '  node scripts/bfpp.js version',
  '',
  '示例:',
  '  node scripts/bfpp.js run examples/hello-world.bfpp',
  '  node scripts/bfpp.js build examples/hello-world.bfpp -o hello.exe',
  '  "hi" | node scripts/bfpp.js run examples/echo.bfpp',
  '',
  'run 默认单次运行上限为 10,000,000 步，可用 --max-steps 调整。',
  '退出码: 0 成功；1 编译或运行时错误；2 用法错误；124 达到步数上限。'
].join('\n');

function parseArgs(argv) {
  const opts = { maxSteps: 10000000 };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') { opts.help = true; continue; }
    if (arg === '-o' || arg === '--output') {
      if (i + 1 >= argv.length) throw new Error('缺少 ' + arg + ' 的路径参数');
      opts.output = argv[++i];
      continue;
    }
    if (arg === '--input') {
      if (i + 1 >= argv.length) throw new Error('缺少 --input 的文本参数');
      opts.input = argv[++i];
      continue;
    }
    if (arg === '--max-steps') {
      if (i + 1 >= argv.length) throw new Error('缺少 --max-steps 的数值');
      const value = Number(argv[++i]);
      if (!Number.isFinite(value) || value <= 0) throw new Error('--max-steps 必须是正数');
      opts.maxSteps = Math.floor(value);
      continue;
    }
    if (arg.startsWith('-')) throw new Error('未知选项: ' + arg);
    positional.push(arg);
  }
  return { command: positional[0] || '', file: positional[1] || '', opts, extra: positional.slice(2) };
}

function formatParseError(err) {
  const where = err.line ? ' (第 ' + err.line + ' 行' + (err.column ? '，第 ' + err.column + ' 列' : '') + ')' : '';
  return '[' + err.code + '] ' + err.message + where;
}

function loadProgram(file) {
  if (!file) throw new Error('缺少 .bfpp 源文件路径');
  const source = fs.readFileSync(path.resolve(file), 'utf8');
  const result = tryParse(source);
  if (!result.ok) {
    const err = new Error(formatParseError(result.error));
    err.isBfpp = true;
    throw err;
  }
  return { source, program: result.program };
}

function printWarnings(program) {
  const unreachable = program.unreachableFunctions || [];
  for (const fn of unreachable) {
    process.stderr.write('warning[W_UNUSED_FUNC]: 函数 "' + fn.name + '" 未被调用。\n');
  }
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function promptLineFromTTY() {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      rl.close();
      resolve(value);
    };
    rl.once('close', () => finish(null));
    rl.question('', (answer) => finish(answer));
  });
}

function reportRuntimeError(engine) {
  const err = engine.error || {};
  process.stderr.write('\n[' + (err.code || 'E_RUNTIME') + '] ' + (err.message || '未知运行时错误') + '\n');
  if (err.line) {
    process.stderr.write('  位置: 第 ' + err.line + ' 行，第 ' + (err.column || 1) + ' 列');
    if (err.functionName) process.stderr.write('，函数 ' + err.functionName + '()');
    process.stderr.write('\n');
  }
  process.stderr.write('  已执行 ' + engine.steps + ' 步\n');
}

async function cmdRun(file, opts) {
  const { program } = loadProgram(file);
  const engine = new Engine(program, { outputLimit: 8 * 1024 * 1024 });
  printWarnings(program);

  if (opts.input !== undefined) {
    engine.feedInput(opts.input);
    engine.signalEOF();
  } else if (!process.stdin.isTTY) {
    engine.feedInput(await readStdin());
    engine.signalEOF();
  }

  let printed = 0;
  let exitCode = 0;
  const flushOutput = () => {
    if (engine.output.length > printed) {
      const chunk = Buffer.from(engine.output.slice(printed));
      printed = engine.output.length;
      process.stdout.write(chunk);
    }
  };

  for (;;) {
    const remaining = opts.maxSteps - engine.steps;
    if (remaining <= 0 && engine.status !== 'done' && engine.status !== 'error') {
      flushOutput();
      process.stderr.write('\n[步数上限] 已达到 ' + opts.maxSteps + ' 步，程序仍未结束。可能存在死循环，或可用 --max-steps 提高上限。\n');
      exitCode = 124;
      break;
    }
    const status = engine.run(Math.max(1, Math.min(250000, remaining)));
    flushOutput();
    if (status === 'done') break;
    if (status === 'error') {
      reportRuntimeError(engine);
      exitCode = 1;
      break;
    }
    if (status === 'waiting-input') {
      if (!process.stdin.isTTY) {
        engine.signalEOF();
        continue;
      }
      process.stdout.write('input> ');
      const line = await promptLineFromTTY();
      if (line === null) engine.signalEOF();
      else engine.feedInput(line + '\n');
      continue;
    }
    // 'limit' or 'paused' without breakpoints: keep going until done/limit budget.
  }
  process.exitCode = exitCode;
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write('参数错误: ' + err.message + '\n\n' + HELP + '\n');
    process.exitCode = 2;
    return;
  }
  const { command, file, opts, extra } = parsed;
  if (!command || opts.help) {
    process.stdout.write(HELP + '\n');
    return;
  }
  if (command === 'version' || command === '--version') {
    process.stdout.write(pkg.version + '\n');
    return;
  }
  if (extra.length > 0) {
    process.stderr.write('参数错误: 多余的位置参数 "' + extra.join(' ') + '"\n');
    process.exitCode = 2;
    return;
  }

  try {
    if (command === 'check') {
      const { program } = loadProgram(file);
      printWarnings(program);
      process.stdout.write('OK  ' + path.basename(file) + '\n');
      process.stdout.write('  内存: ' + program.stats.cells + ' 个 8 位单元\n');
      process.stdout.write('  函数: ' + program.stats.functions + ' 个（用户定义，不含 main）\n');
      process.stdout.write('  指令: ' + program.stats.instructions + ' 条（主机指令，已折叠连续 + / - / < / > 并跳过注释）\n');
      return;
    }
    if (command === 'run') {
      await cmdRun(file, opts);
      return;
    }
    if (command === 'build') {
      const { source, program } = loadProgram(file);
      printWarnings(program);
      const sourcePath = path.resolve(file);
      const outputPath = path.resolve(opts.output || path.join(
        path.dirname(sourcePath),
        path.basename(sourcePath, path.extname(sourcePath)) + '.exe'
      ));
      const info = compileSourceToExe(source, outputPath);
      process.stdout.write('编译成功: ' + outputPath + '\n');
      process.stdout.write('  EXE 大小: ' + info.size + ' 字节（运行时存根 ' + info.stubSize + ' 字节 + BF++ 字节码 ' + info.payloadSize + ' 字节）\n');
      process.stdout.write('  内存: ' + program.stats.cells + ' 单元；用户函数: ' + program.stats.functions + ' 个\n');
      return;
    }
    process.stderr.write('未知命令: ' + command + '\n\n' + HELP + '\n');
    process.exitCode = 2;
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      process.stderr.write('找不到文件: ' + (err.path || file) + '\n');
    } else if (err && err.isBfpp) {
      process.stderr.write('编译错误: ' + err.message + '\n');
    } else {
      process.stderr.write('错误: ' + (err && err.message ? err.message : String(err)) + '\n');
    }
    process.exitCode = 1;
  }
}

main();
