'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const pkg = require('../../package.json');
const { compileSourceToExe, defaultStubPath } = require('../core/native-compiler.js');

const APP_NAME = 'BF++ Studio';
const BFPP_EXTENSIONS = new Set(['.bfpp', '.bpp', '.bf']);
const SCAN_EXTENSIONS = new Set(['.bfpp', '.bpp', '.bf', '.txt', '.md']);
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'release', 'build', 'out', '.vscode', '.idea', 'runtime', '__pycache__']);

let mainWindow = null;
let lastBuildDir = null;
let dirtyState = { dirty: false, title: '未命名.bfpp' };
let forceClose = false;

function examplesDir() {
  return app.isPackaged ? path.join(process.resourcesPath, 'examples') : path.join(__dirname, '..', '..', 'examples');
}

function docPath(name) {
  const allowed = new Set(['tutorial.md', 'README.md']);
  if (!allowed.has(name)) throw new Error('Document not available: ' + name);
  // In development resolve from the project root rather than app.getAppPath():
  // the latter points at the entry script's folder for alternate entry points
  // such as `electron scripts/capture.js`.
  const base = app.isPackaged ? app.getAppPath() : path.join(__dirname, '..', '..');
  return path.join(base, name === 'README.md' ? 'README.md' : 'docs/' + name);
}

function stubPath() {
  return app.isPackaged ? path.join(process.resourcesPath, 'runtime', 'bfpp-runtime.exe') : defaultStubPath();
}

function relSafeName(name) {
  let base = String(name || 'program').replace(/\.(bfpp|bpp|bf|txt)$/i, '');
  base = base.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim().replace(/\.+$/, '');
  return base || 'program';
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', '..', 'build', 'icon.ico');
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 960,
    minWidth: 1180,
    minHeight: 720,
    center: true,
    show: false,
    frame: false,
    backgroundColor: '#080b16',
    title: APP_NAME,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  });
  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (process.env.BFPP_DEVTOOLS === '1') mainWindow.webContents.openDevTools({ mode: 'detach' });
  });
  mainWindow.on('maximize', () => mainWindow.webContents.send('window:maximized-changed', true));
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('window:maximized-changed', false));
  mainWindow.on('closed', () => { mainWindow = null; });

  mainWindow.on('close', (event) => {
    if (forceClose || !dirtyState.dirty) return;
    forceClose = true; // allow a synchronous dialog while the close is cancelled
    forceClose = false;
    event.preventDefault();
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      buttons: ['取消', '仍然退出'],
      defaultId: 0,
      cancelId: 0,
      title: 'BF++ Studio',
      message: '有尚未保存的更改',
      detail: '“' + dirtyState.title + '”有未保存的修改。现在退出将丢失这些修改。',
      noLink: true
    });
    if (choice === 1) { forceClose = true; mainWindow.destroy(); }
  });

  // External links open in the system browser; never allow in-app navigation.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });
}

// ------------------------------------------------------------------ window controls
ipcMain.on('window:minimize', () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.handle('window:toggle-maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) { mainWindow.unmaximize(); return false; }
  mainWindow.maximize();
  return true;
});
ipcMain.on('window:close', () => { if (mainWindow) mainWindow.close(); });
ipcMain.handle('window:is-maximized', () => !!(mainWindow && mainWindow.isMaximized()));
ipcMain.on('app:set-dirty', (_e, info) => {
  if (!info || !mainWindow) return;
  dirtyState = { dirty: !!info.dirty, title: String(info.title || '未命名.bfpp') };
  mainWindow.setTitle(APP_NAME + ' — ' + dirtyState.title + (dirtyState.dirty ? ' *' : ''));
});

// ------------------------------------------------------------------ dialogs
ipcMain.handle('dialog:open-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '打开 BF++ 源文件',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'BrainFuck++ 源文件', extensions: ['bfpp', 'bpp', 'bf'] },
      { name: '文本文件', extensions: ['txt', 'md'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  });
  if (result.canceled) return { canceled: true, files: [] };
  const files = [];
  for (const file of result.filePaths) {
    try {
      const content = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
      files.push({ path: file, name: path.basename(file), content });
    } catch (err) {
      return { canceled: false, files, error: '无法读取 ' + file + ': ' + err.message };
    }
  }
  return { canceled: false, files };
});

ipcMain.handle('dialog:save-file', async (_e, opts) => {
  opts = opts || {};
  const base = relSafeName(opts.defaultName || '未命名.bfpp').replace(/\.bfpp$/i, '');
  let defaultPath = opts.path || path.join(app.getPath('documents'), (base || 'program') + '.bfpp');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '保存 BF++ 源文件',
    defaultPath,
    filters: [{ name: 'BrainFuck++ 源文件', extensions: ['bfpp'] }, { name: '所有文件', extensions: ['*'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  try {
    fs.writeFileSync(result.filePath, String(opts.content == null ? '' : opts.content), 'utf8');
    return { canceled: false, path: result.filePath, name: path.basename(result.filePath) };
  } catch (err) {
    return { canceled: false, error: '保存失败：' + err.message };
  }
});

ipcMain.handle('fs:write-file', async (_e, opts) => {
  opts = opts || {};
  try {
    fs.writeFileSync(opts.path, String(opts.content == null ? '' : opts.content), 'utf8');
    return { ok: true, path: opts.path };
  } catch (err) {
    return { ok: false, error: '保存失败：' + err.message };
  }
});

ipcMain.handle('fs:read-file', async (_e, filePath) => {
  try {
    const content = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    return { ok: true, path: filePath, name: path.basename(filePath), content };
  } catch (err) {
    return { ok: false, error: '读取失败：' + err.message };
  }
});

ipcMain.handle('dialog:open-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '打开工作区文件夹',
    properties: ['openDirectory']
  });
  return { canceled: result.canceled, path: result.canceled ? null : result.filePaths[0] };
});

ipcMain.handle('dialog:confirm', async (_e, opts) => {
  opts = opts || {};
  const res = await dialog.showMessageBox(mainWindow, {
    type: opts.type || 'question',
    buttons: opts.buttons || ['取消', '确定'],
    defaultId: opts.defaultId == null ? 0 : opts.defaultId,
    cancelId: opts.cancelId == null ? 0 : opts.cancelId,
    title: opts.title || APP_NAME,
    message: opts.message || '',
    detail: opts.detail || '',
    noLink: true
  });
  return res.response;
});

// ------------------------------------------------------------------ workspace scanning
function scanDir(root, relative, depth, budget) {
  if (depth > 5 || budget.count > 800) return [];
  let entries;
  try { entries = fs.readdirSync(path.join(root, relative), { withFileTypes: true }); } catch (_) { return []; }
  const dirs = [];
  const files = [];
  for (const ent of entries) {
    if (ent.isSymbolicLink()) continue;
    const rel = relative ? path.join(relative, ent.name) : ent.name;
    if (ent.isDirectory()) {
      if (IGNORED_DIRS.has(ent.name) || ent.name.startsWith('.')) continue;
      dirs.push({ ent, rel });
    } else if (ent.isFile()) {
      if (SCAN_EXTENSIONS.has(path.extname(ent.name).toLowerCase())) files.push({ ent, rel });
    }
  }
  dirs.sort((a, b) => a.ent.name.localeCompare(b.ent.name, undefined, { numeric: true, sensitivity: 'base' }));
  files.sort((a, b) => a.ent.name.localeCompare(b.ent.name, undefined, { numeric: true, sensitivity: 'base' }));
  const out = [];
  for (const d of dirs) {
    if (budget.count > 800) break;
    const children = scanDir(root, d.rel, depth + 1, budget);
    if (children.length === 0) continue;
    budget.count++;
    out.push({ name: d.ent.name, path: path.join(root, d.rel), type: 'dir', children });
  }
  for (const f of files) {
    if (budget.count > 800) break;
    budget.count++;
    out.push({ name: f.ent.name, path: path.join(root, f.rel), type: 'file' });
  }
  return out;
}

ipcMain.handle('fs:scan-folder', async (_e, root) => {
  try {
    if (!root || !fs.statSync(root).isDirectory()) return { ok: false, error: '文件夹不存在' };
    const tree = scanDir(root, '', 0, { count: 0 });
    return { ok: true, root, name: path.basename(root), tree };
  } catch (err) {
    return { ok: false, error: '无法读取工作区：' + err.message };
  }
});

// ------------------------------------------------------------------ examples / docs
ipcMain.handle('examples:list', async () => {
  try {
    const dir = examplesDir();
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const items = manifest.map((item) => {
      let source = '';
      try { source = fs.readFileSync(path.join(dir, item.file), 'utf8'); } catch (_) { source = ''; }
      return Object.assign({}, item, { source });
    });
    return { ok: true, items };
  } catch (err) {
    return { ok: false, items: [], error: '示例加载失败：' + err.message };
  }
});

ipcMain.handle('docs:read', async (_e, name) => {
  try {
    const content = fs.readFileSync(docPath(name), 'utf8');
    return { ok: true, name, content };
  } catch (err) {
    return { ok: false, error: '文档读取失败：' + err.message };
  }
});

// ------------------------------------------------------------------ native build
ipcMain.handle('build:exe', async (_e, opts) => {
  opts = opts || {};
  const base = relSafeName(opts.suggestedName || 'program');
  const defaultDir = lastBuildDir || app.getPath('documents');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '编译为 Windows 可执行文件',
    defaultPath: path.join(defaultDir, base + '.exe'),
    buttonLabel: '编译并保存',
    filters: [{ name: 'Windows 可执行文件 (*.exe)', extensions: ['exe'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  let outputPath = result.filePath;
  if (path.extname(outputPath).toLowerCase() !== '.exe') outputPath += '.exe';
  try {
    const info = compileSourceToExe(String(opts.source == null ? '' : opts.source), outputPath, { stubPath: stubPath() });
    lastBuildDir = path.dirname(info.outputPath);
    return {
      ok: true,
      outputPath: info.outputPath,
      fileName: path.basename(info.outputPath),
      size: info.size,
      stats: info.stats,
      elapsedMs: info.elapsedMs,
      builtAt: info.builtAt
    };
  } catch (err) {
    return {
      ok: false,
      error: {
        code: err.code || 'E_BUILD',
        name: err.name || 'Error',
        message: err.message || String(err),
        line: err.line || null,
        column: err.column || null,
        offset: err.offset == null ? null : err.offset,
        length: err.length == null ? null : err.length,
        severity: err.severity || 'error'
      }
    };
  }
});

ipcMain.handle('shell:reveal', async (_e, targetPath) => {
  try {
    if (!targetPath) return false;
    if (fs.existsSync(targetPath)) shell.showItemInFolder(targetPath);
    else if (fs.existsSync(path.dirname(targetPath))) shell.openPath(path.dirname(targetPath));
    else return false;
    return true;
  } catch (_) { return false; }
});

ipcMain.handle('shell:open-external', async (_e, url) => {
  if (!/^https?:\/\//i.test(String(url || ''))) return false;
  await shell.openExternal(url);
  return true;
});

ipcMain.handle('app:info', async () => ({
  name: APP_NAME,
  version: pkg.version,
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  node: process.versions.node,
  platform: process.platform,
  arch: process.arch,
  packaged: app.isPackaged,
  versions: { electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node, v8: process.versions.v8 },
  limits: { maxMemory: 1000000, maxNesting: 512, callDepth: 1024 }
}));

// ------------------------------------------------------------------ lifecycle
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => { app.quit(); });
}

module.exports = { APP_NAME };
