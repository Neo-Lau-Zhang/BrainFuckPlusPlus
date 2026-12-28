/*
 * BF++ Studio — end-to-end UI smoke test + README screenshot generator.
 *
 *   npm run screenshots
 *
 * This is a separate Electron entry point. It boots the real application
 * (same main process, preload, renderer and native compiler), drives the real
 * buttons, checks the visible results, compiles a real .exe and captures PNGs
 * into docs/screenshots. Only the native save dialog is stubbed, so the run
 * can be automated unattended.
 */
'use strict';

const { app, BrowserWindow, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'docs', 'screenshots');
// Use a neutral, public location for the screenshot build so README images
// never expose a contributor's Windows user name. Fall back to the repo root.
const PUBLIC_DOCS = path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Documents');
const EXE_DIR = fs.existsSync(PUBLIC_DOCS) ? PUBLIC_DOCS : ROOT;
const EXE_PATH = path.join(EXE_DIR, 'hello-world.exe');
const consoleErrors = [];

fs.mkdirSync(OUT_DIR, { recursive: true });

// Stub only the native Save dialog; everything after it is the production path.
dialog.showSaveDialog = async () => ({ canceled: false, filePath: EXE_PATH });

require('../src/main/main.js');
const { app: electronApp } = require('electron');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(win, label, expression, timeout = 20000) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeout) {
    try {
      last = await win.webContents.executeJavaScript(expression, true);
      if (last) return last;
    } catch (err) {
      last = String(err && err.message ? err.message : err);
    }
    await sleep(120);
  }
  throw new Error('Timed out waiting for ' + label + ' (last=' + JSON.stringify(last) + ')');
}

async function js(win, code) {
  return win.webContents.executeJavaScript(code, true);
}

async function capture(win, name) {
  await sleep(350);
  const image = await win.webContents.capturePage();
  const file = path.join(OUT_DIR, name);
  fs.writeFileSync(file, image.toPNG());
  console.log('  saved docs/screenshots/' + name + ' (' + image.getSize().width + '×' + image.getSize().height + ')');
}

function removeTestExe() {
  try { fs.rmSync(EXE_PATH, { force: true }); } catch (_) { /* ignore */ }
}

function check(condition, message) {
  if (!condition) throw new Error('CHECK FAILED: ' + message);
  console.log('  ok  ' + message);
}

electronApp.whenReady().then(async () => {
  let win;
  try {
    const started = Date.now();
    while (!win && Date.now() - started < 15000) {
      win = BrowserWindow.getAllWindows()[0];
      if (!win) await sleep(100);
    }
    if (!win) throw new Error('Main window was not created');

    win.webContents.on('console-message', (event) => {
      if (event.level === 'error') consoleErrors.push(String(event.message));
    });
    win.webContents.on('render-process-gone', (_e, details) => consoleErrors.push('renderer gone: ' + JSON.stringify(details)));

    console.log('BF++ Studio UI smoke test');
    // ------------------------------------------------------------- boot
    await waitFor(win, 'initial example', "document.querySelector('.editor-input') && document.querySelector('.editor-input').value.includes('指针进入 cell 0') && document.querySelectorAll('.example-card').length > 0");
    check(await js(win, "window.BFPP && Boolean(window.BFPP.Engine) && Boolean(window.BFPP_Editor) && Boolean(window.BFPP_Inspector)"),
      'language core, editor and inspector modules loaded');
    check(await js(win, "document.querySelector('.editor-input').scrollTop === 0"), 'editor opens at the top of the file');
    check(await js(win, `(() => {
      const ta = document.querySelector('.editor-input');
      const code = document.querySelector('.editor-highlight code');
      if (!ta || !code) return false;
      const a = getComputedStyle(ta);
      const b = getComputedStyle(code);
      const ctx = document.createElement('canvas').getContext('2d');
      const width = (style) => {
        ctx.font = style.fontStyle + ' ' + style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
        return ctx.measureText('++++++++++  # Hello 你好').width;
      };
      return a.fontFamily === b.fontFamily && a.fontSize === b.fontSize &&
        a.fontWeight === b.fontWeight && a.fontStyle === b.fontStyle &&
        a.lineHeight === b.lineHeight && a.letterSpacing === b.letterSpacing &&
        a.whiteSpace === b.whiteSpace && a.textRendering === b.textRendering &&
        a.fontFeatureSettings === b.fontFeatureSettings &&
        Math.abs(width(a) - width(b)) < 0.01;
    })()`), 'highlight layer shares the textarea font, line height and glyph widths');
    check(await js(win, "document.querySelector('#problems-count').textContent.trim() === '0'"), 'hello world has no diagnostics');

    // ------------------------------------------------------------- run
    await js(win, "document.querySelector('#btn-run').click(); true");
    await waitFor(win, 'the Hello World run to finish', "document.querySelector('#terminal-output').textContent.includes('Hello World!') && document.querySelector('#stat-steps').textContent !== '0' && document.querySelector('#runtime-pill').dataset.state !== 'running'");
    check((await js(win, "document.querySelector('#terminal-output').textContent")).includes('Hello World!'), 'Run prints Hello World!');
    check(await js(win, "document.querySelector('#scalar-value').textContent.trim() === '10'"), 'scalar inspector shows pointer value 10');
    check(await js(win, "document.querySelector('#ptr-index').textContent.trim() === '#6'"), 'scalar inspector shows pointer index #6');
    check((await js(win, "document.querySelectorAll('#memory-grid .mem-cell:not(.is-ghost)').length")) === 16, 'memory grid shows all 16 cells');
    check(await js(win, "document.querySelector('#runtime-pill').dataset.state === 'done'"), 'runtime badge switches to done');
    await capture(win, '01-run.png');

    console.log('Debugger');
    // ------------------------------------------------------------- debug
    check(await js(win, "Boolean(document.querySelector('.gutter-line[data-line=\"7\"]'))"), 'breakpoint gutter renders source lines');
    await js(win, "document.querySelector('.gutter-line[data-line=\"7\"]').click(); true");
    check(await js(win, "document.querySelectorAll('.gutter-line.has-bp').length === 1"), 'clicking the gutter adds a breakpoint');
    await js(win, "document.querySelector('#btn-debug').click(); true");
    await waitFor(win, 'debug entry pause', "!document.querySelector('#btn-continue').hidden && !document.querySelector('#btn-step').disabled && document.querySelector('#terminal-output').textContent.includes('调试会话')");
    check(await js(win, "document.querySelector('#btn-step').disabled === false && document.querySelector('#btn-continue').hidden === false"), 'debugger pauses at entry with step/continue enabled');
    await js(win, "document.querySelector('#btn-continue').click(); true");
    await waitFor(win, 'breakpoint pause at line 7', "document.querySelector('#terminal-output').textContent.includes('命中断点') && document.querySelector('#btn-step').disabled === false && document.querySelector('#btn-continue').disabled === false");
    check(await js(win, "document.querySelectorAll('#memory-grid .mem-cell:not(.is-ghost)').length === 16"), 'memory grid is live while paused at a breakpoint');
    check(await js(win, "document.querySelector('#inspector-badge').dataset.state !== 'idle'"), 'inspector badge reflects paused debug state');
    check((await js(win, "document.querySelector('#stat-steps').textContent")).trim() !== '0', 'debugger reports executed instructions before the breakpoint');
    await capture(win, '02-debug.png');
    await js(win, "document.querySelector('#btn-stop').click(); true");
    await waitFor(win, 'debug stop', "document.querySelector('#btn-debug').hidden === false && document.querySelector('#status-state-text').textContent === '已停止'");

    // ------------------------------------------------------------- build
    console.log('Native EXE build');
    await waitFor(win, 'build button enabled', "!document.querySelector('#btn-build').disabled");
    await js(win, "document.querySelector('#btn-build').click(); true");
    await waitFor(win, 'build success modal', "!document.querySelector('#build-modal').hidden", 30000);
    check(fs.existsSync(EXE_PATH), 'the IDE wrote a real .exe next to the stubbed save path');
    const modalPath = await js(win, "document.querySelector('#build-result-path').textContent");
    check(modalPath === EXE_PATH, 'build result modal shows the output path');
    check(await js(win, "/^\\d+(\\.\\d+)? (B|KB|MB)$/.test(document.querySelector('#build-result-size').textContent.trim())"), 'build modal reports the final PE size');
    const exe = spawnSync(EXE_PATH, [], { encoding: 'utf8', timeout: 8000 });
    check(exe.status === 0, 'compiled EXE exits with code 0');
    check(exe.stdout.replace(/\r\n/g, '\n') === 'Hello World!\n', 'compiled EXE prints the same output as the IDE');
    check(fs.statSync(EXE_PATH).size < 64 * 1024, 'compiled EXE is a self-contained, small native binary');
    await capture(win, '03-build.png');

    // ------------------------------------------------------------- tutorial
    console.log('Tutorial');
    await js(win, "document.querySelector('#btn-close-build').click(); true");
    await waitFor(win, 'build modal closed', "document.querySelector('#build-modal').hidden === true");
    await js(win, "document.querySelector('#btn-open-tutorial').click(); true");
    await waitFor(win, 'tutorial modal', "!document.querySelector('#tutorial-modal').hidden && document.querySelectorAll('#tutorial-toc .toc-item').length >= 8 && document.querySelector('#tutorial-content h1') !== null");
    // Let the build/stop notifications fade before the clean tutorial capture.
    await waitFor(win, 'toasts to clear', "document.querySelectorAll('#toast-container .toast').length === 0", 6000);
    await sleep(300);
    const toc = await js(win, "document.querySelectorAll('#tutorial-toc .toc-item').length");
    check(toc >= 8, 'rendered tutorial exposes its table of contents (' + toc + ' sections)');
    check((await js(win, "document.querySelector('#tutorial-content').textContent")).includes('BrainFuck++ 语言教程'), 'tutorial hero renders');
    await capture(win, '04-tutorial.png');

    await sleep(250);
    if (consoleErrors.length) {
      console.log('Renderer console errors captured:');
      for (const line of consoleErrors) console.log('  ! ' + line);
    }
    check(consoleErrors.length === 0, 'no renderer errors during the walkthrough');

    console.log('\nAll UI checks passed. Screenshots written to docs/screenshots.');
    removeTestExe();
    app.exit(0);
  } catch (err) {
    if (win) {
      try {
        console.error('DOM state at failure:', JSON.stringify(await win.webContents.executeJavaScript("({ modalHidden: document.querySelector('#tutorial-modal') ? document.querySelector('#tutorial-modal').hidden : null, tocItems: document.querySelectorAll('#tutorial-toc .toc-item').length, content: document.querySelector('#tutorial-content') ? document.querySelector('#tutorial-content').textContent.slice(0, 300) : null, activeModal: document.querySelector('#tutorial-modal') ? document.querySelector('#tutorial-modal').hidden : null })", true)));
      } catch (_) { /* ignore */ }
    }
    console.error('\nUI smoke test FAILED: ' + (err && err.stack ? err.stack : err));
    if (consoleErrors.length) console.error('Renderer errors:\n  ' + consoleErrors.join('\n  '));
    removeTestExe();
    app.exit(1);
  }
});
