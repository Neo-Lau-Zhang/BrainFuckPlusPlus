/* BF++ Studio — application controller: tabs, workspace, run/debug sessions,
   console, native builds and documentation modals. */
(function () {
  'use strict';

  const api = window.bfpp;
  const CORE = window.BFPP;
  const { CodeEditor } = window.BFPP_Editor;
  const { InspectorUI } = window.BFPP_Inspector;
  const { renderMarkdown } = window.BFPP_Markdown;
  const I = window.BFPP_Icons;
  const I18N = window.BFPP_I18N;
  const tr = (zh, en) => I18N.pick(zh, en);
  const esc = window.BFPP_Highlight.escapeHtml;
  const $ = (id) => document.getElementById(id);

  const CHUNK_STEPS = 25000;
  const SETTINGS_KEY = 'bfpp-studio-settings-v1';
  const DEFAULT_SETTINGS = { fontSize: 14, memFormat: 'dec', stepLimit: 2000000, language: I18N.lang };
  const SIDEBAR_META = {
    files: { eyebrow: 'EXPLORER', title: '资源管理器' },
    examples: { eyebrow: 'GALLERY', title: '示例项目' },
    learn: { eyebrow: 'LEARNING', title: '学习中心' },
    settings: { eyebrow: 'PREFERENCES', title: '设置' }
  };
  const BFPP_EXTS = new Set(['.bfpp', '.bpp', '.bf']);
  const ERROR_HINTS = {
    E_NO_MEMORY: '缺少内存声明：程序开头必须用连续的 + 号声明数组大小，例如 ++++++++>。',
    E_NO_ENTRY: '缺少入口指令：声明内存后，第一条真正的指令必须是 >，让指针进入单元格 0。',
    E_MEMORY_LIMIT: '声明的内存单元数量超过了 IDE 支持的上限。',
    E_BAD_CHAR: '出现了 BrainFuck++ 无法识别的字符。',
    E_UNKNOWN_FUNC: '调用了未定义的函数：请检查函数名拼写，或确认 [<函数名> 定义以 [ 顶格开始。',
    E_DUP_FUNC: '同一个函数名被定义了多次。',
    E_FUNC_HEADER: '函数头格式不正确：应写成顶格的 [<函数名>。',
    E_FUNC_NAME: '函数名不合法：只能使用 ASCII 字符，且不能包含 < > + - [ ] , . # /。',
    E_FUNC_UNCLOSED: '函数没有闭合：请为函数定义补上 ]，并确认函数头 [< 顶格书写。',
    E_NESTED_FUNC: '函数定义不能嵌套：请先关闭上一个函数。',
    E_UNMATCHED_OPEN: '循环缺少配对的 ]。',
    E_UNMATCHED_CLOSE: '出现了多余的 ]：它没有对应的 [。',
    E_COMMENT: '块注释 /* 没有闭合：请补上 */。',
    E_NESTING_LIMIT: '循环嵌套层数超过了上限。',
    E_POINTER: '指针不在数组内：使用 , . 或循环前，请先让指针进入有效单元。',
    E_BOUNDS: '指针越界：指针只能停留在已声明的内存单元内。',
    E_CALL_STACK: '调用栈溢出：函数递归层数超过了上限。',
    E_OUTPUT_LIMIT: '程序输出超过了 8 MB 的显示上限。',
    E_CALL_TARGET: '函数调用目标无效。',
    E_INTERNAL: 'IDE 遇到未知的指令。'
  };

  let tabSeq = 0;
  let editor = null;
  let inspector = null;
  let parseTimer = null;
  let docRequestId = 0;
  let terminalOutputEl = null;
  let currentOutputEl = null;
  let lastOutputText = '';
  let draggingSplitter = false;
  let appInfo = null;

  const state = {
    tabs: [],
    activeId: null,
    examples: [],
    workspace: { root: null, name: null, tree: [], expanded: new Set() },
    parseResult: null,
    parsed: null,
    diagnostics: [],
    engine: null,
    session: { mode: 'idle', active: false, running: false, token: 0, pauseReason: null },
    settings: Object.assign({}, DEFAULT_SETTINGS),
    sidebarView: 'files',
    consoleTab: 'terminal',
    activeModal: null,
    docs: { 'tutorial.md': null, 'tutorial.en.md': null, 'README.md': null, 'README.en.md': null },
    docName: 'tutorial.md',
    docSections: [],
    buildLog: [],
    building: false,
    lastBuild: null,
    inputWasWaiting: false
  };

  // ====================================================================== helpers
  function activeTab() {
    return state.tabs.find((t) => t.id === state.activeId) || null;
  }

  function makeTab(data) {
    data = data || {};
    return {
      id: ++tabSeq,
      path: data.path || null,
      name: data.name || tr('未命名.bfpp', 'Untitled.bfpp'),
      content: data.content == null ? '' : String(data.content),
      savedContent: data.content == null ? '' : String(data.content),
      dirty: false,
      breakpoints: new Set(data.breakpoints || []),
      exampleId: data.exampleId || null,
      isExample: !!data.exampleId,
      workspace: data.workspace || null,
      cursor: { line: 1, column: 1 }
    };
  }

  function uniqueUntitledName() {
    const names = new Set(state.tabs.map((t) => t.name));
    let n = 1;
    const stem = tr('未命名', 'Untitled');
    let name = stem + '.bfpp';
    while (names.has(name)) { n++; name = stem + '-' + n + '.bfpp'; }
    return name;
  }

  function isReadmeName(name) { return /^README(?:\.en)?\.md$/i.test(String(name || '')); }
  function docFileName(kind) { return kind === 'readme' ? tr('README.md', 'README.en.md') : tr('tutorial.md', 'tutorial.en.md'); }
  function localizedDocPath(kind) {
    const file = docFileName(kind);
    return kind === 'readme' ? file : 'docs/' + file;
  }
  function displayName(name) {
    return name && I18N.lang === 'en' ? I18N.t(String(name)) : name;
  }

  function normPath(p) {
    return String(p || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  }

  function samePath(a, b) {
    return a && b && normPath(a) === normPath(b);
  }

  function baseName(p) {
    return String(p || '').split(/[\\/]/).pop();
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function formatClock(date) {
    const d = date || new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach((el) => {
      const name = el.dataset.icon;
      if (I.has(name)) el.innerHTML = I.html(name, 15);
    });
  }

  function toast(message, type, timeout) {
    const container = $('toast-container');
    const kind = ['success', 'error', 'warn'].includes(type) ? type : 'info';
    const iconName = kind === 'success' ? 'checkCircle' : kind === 'error' ? 'warning' : kind === 'warn' ? 'warning' : 'info';
    const el = document.createElement('div');
    el.className = 'toast is-' + kind;
    el.innerHTML = '<span class="toast-icon">' + I.html(iconName, 14) + '</span><span>' + esc(String(message)) + '</span>';
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 230);
    }, timeout || 3000);
  }

  // ====================================================================== settings
  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && Number.isFinite(saved.fontSize)) state.settings.fontSize = Math.max(12, Math.min(20, saved.fontSize));
        if (saved && ['dec', 'hex', 'char'].includes(saved.memFormat)) state.settings.memFormat = saved.memFormat;
        if (saved && Number.isFinite(saved.stepLimit)) state.settings.stepLimit = saved.stepLimit;
        if (saved && Number.isFinite(saved.inspectorWidth)) state.settings.inspectorWidth = Math.max(300, Math.min(520, saved.inspectorWidth));
        if (saved && I18N.supported.includes(saved.language)) state.settings.language = saved.language;
      }
    } catch (_) { /* use defaults */ }
    I18N.setLanguage(state.settings.language);
    applySettings(false);
    syncLanguageChrome();
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (_) { /* ignore */ }
  }

  function applySettings(syncControls) {
    const s = state.settings;
    document.documentElement.style.setProperty('--editor-font-size', s.fontSize + 'px');
    if (s.inspectorWidth) document.documentElement.style.setProperty('--inspector-w', s.inspectorWidth + 'px');
    if (syncControls !== false) {
      $('setting-font-size').value = String(s.fontSize);
      $('setting-font-size-value').textContent = s.fontSize + ' px';
      $('setting-mem-format').value = s.memFormat;
      $('setting-step-limit').value = String(s.stepLimit);
    } else {
      const fs = $('setting-font-size');
      if (fs) { fs.value = String(s.fontSize); $('setting-font-size-value').textContent = s.fontSize + ' px'; }
      const mf = $('setting-mem-format');
      if (mf) mf.value = s.memFormat;
      const sl = $('setting-step-limit');
      if (sl) {
        if (!Array.from(sl.options).some((o) => Number(o.value) === s.stepLimit)) {
          const opt = document.createElement('option');
          opt.value = String(s.stepLimit); opt.textContent = s.stepLimit.toLocaleString('en-US') + ' 步';
          sl.appendChild(opt);
        }
        sl.value = String(s.stepLimit);
      }
    }
    const langSelect = $('setting-language');
    if (langSelect) langSelect.value = I18N.lang;
    document.querySelectorAll('#lang-switch [data-lang]').forEach((btn) => {
      const on = btn.dataset.lang === I18N.lang;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  // ====================================================================== tabs & title
  function renderTabs() {
    const tabsEl = $('tabs');
    tabsEl.innerHTML = state.tabs.map((tab) => {
      const active = tab.id === state.activeId;
      const title = tab.path || (tab.isExample ? tr('示例项目 / ', 'Examples / ') + displayName(tab.name) : displayName(tab.name));
      return '<div class="tab' + (active ? ' is-active' : '') + '" role="tab" aria-selected="' + active + '" tabindex="' + (active ? '0' : '-1') + '" data-tab-id="' + tab.id + '" title="' + esc(title) + '">' +
        '<span class="tab-icon">' + I.html('fileCode', 13) + '</span>' +
        '<span class="tab-name">' + esc(displayName(tab.name)) + '</span>' +
        (tab.dirty ? '<span class="tab-dirty" title="' + esc(tr('未保存', 'Unsaved')) + '"></span>' : '') +
        '<button class="tab-close" data-close-tab="' + tab.id + '" title="' + esc(tr('关闭标签页', 'Close tab')) + '" aria-label="' + esc(tr('关闭 ', 'Close ') + displayName(tab.name)) + '">' + I.html('x', 11) + '</button>' +
        '</div>';
    }).join('');
    const activeEl = tabsEl.querySelector('.tab.is-active');
    if (activeEl && activeEl.scrollIntoView) activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function updateTitleBar() {
    const tab = activeTab();
    const shownName = tab ? displayName(tab.name) : '';
    $('titlebar-file').textContent = tab ? shownName : 'BF++ Studio';
    $('titlebar-dirty').hidden = !(tab && tab.dirty);
    document.title = 'BF++ Studio' + (tab ? ' — ' + shownName : '');
    const anyDirty = state.tabs.some((t) => t.dirty);
    if (api && api.app) api.app.setDirty({ dirty: anyDirty, title: tab ? shownName : tr('未命名.bfpp', 'Untitled.bfpp') });
    updateBreadcrumbs();
  }

  function updateBreadcrumbs() {
    const tab = activeTab();
    const el = $('breadcrumbs');
    if (!tab) { el.innerHTML = ''; return; }
    let lead = tr('草稿', 'Draft');
    if (tab.path && state.workspace.root && normPath(tab.path).startsWith(normPath(state.workspace.root) + '/')) lead = state.workspace.name || tr('工作区', 'Workspace');
    else if (tab.path) lead = tr('本地文件', 'Local file');
    else if (tab.isExample) lead = tr('示例项目', 'Examples');
    el.innerHTML = '<span class="crumb">' + I.html(tab.path ? 'folder' : tab.isExample ? 'sparkles' : 'filePlus', 12) + esc(lead) + '</span>' +
      '<span class="crumb-sep">›</span><span class="crumb crumb-current">' + I.html('fileCode', 12) + esc(displayName(tab.name)) + '</span>' +
      (tab.isExample ? '<span class="crumb-badge">EXAMPLE</span>' : '') +
      (tab.dirty ? '<span class="crumb-badge" style="color:#fbbf24;border-color:rgba(251,191,36,.22);background:rgba(251,191,36,.09)">' + esc(tr('未保存', 'Unsaved')) + '</span>' : '');
  }

  function updateTitleAndTabs() {
    renderTabs();
    updateTitleBar();
    updateBreakpointButton();
  }

  // ====================================================================== workspace
  function renderWorkspaceTree() {
    const treeEl = $('workspace-tree');
    const rootLabel = $('workspace-root-label');
    const foot = $('sidebar-foot-text');
    const ws = state.workspace;
    if (!ws.root) {
      rootLabel.hidden = true;
      foot.textContent = '本地模式 · 无需联网';
      treeEl.innerHTML = '<div class="side-empty">' +
        '<div class="side-empty-icon">' + I.html('folderOpen', 17) + '</div>' +
        '<strong>还没有打开工作区</strong>' +
        '<span>选择一个本地文件夹，<br/>在这里浏览和编辑 .bfpp 文件。</span>' +
        '<button data-action="open-folder">打开文件夹</button>' +
        '</div>';
      return;
    }
    rootLabel.hidden = false;
    rootLabel.textContent = ws.root;
    rootLabel.title = ws.root;
    foot.textContent = '工作区 · ' + (ws.name || '');
    if (!ws.tree.length) {
      treeEl.innerHTML = '<div class="side-empty">' +
        '<div class="side-empty-icon">' + I.html('filePlus', 17) + '</div>' +
        '<strong>这个工作区还是空的</strong>' +
        '<span>没有找到 .bfpp 源文件。<br/>新建一个文件，开始编写程序。</span>' +
        '<button data-action="new-file">新建文件</button>' +
        '</div>';
      return;
    }
    treeEl.innerHTML = renderTreeNodes(ws.tree, 0);
  }

  function renderTreeNodes(nodes, depth) {
    return nodes.map((node) => {
      if (node.type === 'dir') {
        const open = state.workspace.expanded.has(node.path);
        return '<div class="tree-row is-dir" data-dir-path="' + esc(node.path) + '" style="padding-left:' + (7 + depth * 13) + 'px" title="' + esc(node.path) + '">' +
          '<span class="tree-chevron' + (open ? ' is-open' : '') + '">' + I.html('chevronRight', 11) + '</span>' +
          '<span class="tree-icon">' + I.html(open ? 'folderOpen' : 'folder', 14) + '</span>' +
          '<span class="tree-label">' + esc(node.name) + '</span></div>' +
          '<div class="tree-children' + (open ? '' : ' is-collapsed') + '">' + renderTreeNodes(node.children || [], depth + 1) + '</div>';
      }
      const ext = (node.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
      const isBfpp = BFPP_EXTS.has(ext);
      const activeTabObj = activeTab();
      const active = !!(activeTabObj && samePath(activeTabObj.path, node.path));
      return '<div class="tree-row' + (isBfpp ? ' is-bfpp' : '') + (active ? ' is-active' : '') + '" data-file-path="' + esc(node.path) + '" style="padding-left:' + (7 + depth * 13 + 12) + 'px" title="' + esc(node.path) + '">' +
        '<span class="tree-chevron"></span>' +
        '<span class="tree-icon">' + I.html(isBfpp ? 'fileCode' : 'book', 14) + '</span>' +
        '<span class="tree-label">' + esc(node.name) + '</span></div>';
    }).join('');
  }

  async function scanWorkspace(root, opts) {
    opts = opts || {};
    let res;
    try { res = await api.files.scanFolder(root); } catch (err) { res = { ok: false, error: err.message }; }
    if (!res || !res.ok) {
      if (!opts.silent) toast((res && res.error) || '无法读取工作区', 'error');
      return false;
    }
    state.workspace.root = res.root;
    state.workspace.name = res.name;
    state.workspace.tree = res.tree || [];
    if (!opts.keepExpanded) {
      const expanded = new Set();
      for (const node of state.workspace.tree) if (node.type === 'dir') expanded.add(node.path);
      state.workspace.expanded = expanded;
    }
    renderWorkspaceTree();
    return true;
  }

  async function openFolderDialog() {
    let res;
    try { res = await api.files.openFolder(); } catch (err) { toast('打开文件夹失败：' + err.message, 'error'); return; }
    if (!res || res.canceled || !res.path) return;
    const ok = await scanWorkspace(res.path);
    if (ok) {
      switchSidebar('files');
      const count = countFiles(state.workspace.tree);
      toast(count ? '已打开工作区：' + state.workspace.name + '（' + count + ' 个文件）' : '已打开工作区：' + state.workspace.name, 'success');
    }
  }

  function countFiles(nodes) {
    let n = 0;
    for (const node of nodes || []) {
      if (node.type === 'dir') n += countFiles(node.children);
      else n++;
    }
    return n;
  }

  async function refreshWorkspace(silent) {
    if (!state.workspace.root) { if (!silent) toast('尚未打开工作区文件夹', 'warn'); return; }
    const ok = await scanWorkspace(state.workspace.root, { keepExpanded: true, silent: !!silent });
    if (ok && !silent) toast('工作区已刷新', 'info', 1600);
  }

  async function openWorkspaceFile(filePath) {
    let res;
    try { res = await api.files.read(filePath); } catch (err) { toast('读取文件失败：' + err.message, 'error'); return; }
    if (!res || !res.ok) { toast((res && res.error) || '无法读取文件', 'error'); return; }
    const tab = addFileTab({ path: res.path || filePath, name: res.name || baseName(filePath), content: res.content || '' });
    activateTab(tab.id, { focus: true });
  }

  function addFileTab(file) {
    const existing = state.tabs.find((t) => t.path && samePath(t.path, file.path));
    if (existing) return existing;
    const root = state.workspace.root;
    const inWorkspace = root && normPath(file.path).startsWith(normPath(root) + '/');
    const tab = makeTab({ path: file.path, name: file.name || baseName(file.path), content: file.content, workspace: inWorkspace ? root : null });
    state.tabs.push(tab);
    return tab;
  }

  async function openFilesDialog() {
    if (state.session.active) stopExecution({ quiet: true });
    let res;
    try { res = await api.files.openDialog(); } catch (err) { toast('打开文件失败：' + err.message, 'error'); return; }
    if (!res || res.canceled) return;
    if (res.error) toast(res.error, 'error', 4200);
    if (!res.files || !res.files.length) return;
    let last = null;
    for (const file of res.files) last = addFileTab(file);
    if (last) activateTab(last.id, { focus: true });
  }

  async function saveActive() {
    const tab = activeTab();
    if (!tab) return false;
    if (tab.path) {
      let res;
      try { res = await api.files.write({ path: tab.path, content: tab.content }); } catch (err) { res = { ok: false, error: err.message }; }
      if (!res || !res.ok) { toast((res && res.error) || '保存失败', 'error'); return false; }
      tab.savedContent = tab.content;
      tab.dirty = false;
      await afterSave(tab);
      toast('已保存 ' + tab.name, 'success', 1800);
      return true;
    }
    let res;
    try { res = await api.files.saveDialog({ defaultName: tab.name, content: tab.content }); } catch (err) { toast('保存失败：' + err.message, 'error'); return false; }
    if (!res || res.canceled) return false;
    if (res.error) { toast(res.error, 'error'); return false; }
    tab.path = res.path;
    tab.name = res.name || baseName(res.path);
    tab.savedContent = tab.content;
    tab.dirty = false;
    tab.isExample = false;
    tab.exampleId = null;
    await afterSave(tab);
    toast('已保存 ' + tab.name, 'success', 1800);
    return true;
  }

  async function afterSave(tab) {
    updateTitleAndTabs();
    renderWorkspaceTree();
    if (state.workspace.root) await scanWorkspace(state.workspace.root, { keepExpanded: true, silent: true });
  }

  // ====================================================================== examples
  async function loadExamples() {
    try {
      const res = await api.examples.list();
      if (res && res.ok && Array.isArray(res.items)) state.examples = res.items;
    } catch (_) { state.examples = []; }
  }

  function renderQuickExamples() {
    const el = $('quick-examples');
    if (!state.examples.length) {
      el.innerHTML = '<div class="empty-hint">示例暂时不可用</div>';
      return;
    }
    el.innerHTML = state.examples.slice(0, 5).map((raw) => {
      const item = I18N.localizeExample(raw);
      return '<button class="quick-example" data-example-id="' + esc(item.id) + '" title="' + esc(tr('打开示例：', 'Open example: ')) + esc(item.title) + '">' +
        '<span class="quick-example-icon" data-accent="' + esc(item.accent || 'violet') + '">' + I.html(item.icon || 'fileCode', 14) + '</span>' +
        '<span class="quick-example-body"><span class="quick-example-title">' + esc(item.title) + '</span><span class="quick-example-sub">' + esc(item.subtitle || '') + '</span></span>' +
        '<span class="quick-example-arrow">' + I.html('arrowRight', 13) + '</span></button>';
    }).join('');
  }

  function renderExampleGallery() {
    const el = $('example-gallery');
    const quickEl = $('quick-examples');
    if (!state.examples.length) {
      el.innerHTML = '<div class="side-empty"><div class="side-empty-icon">' + I.html('sparkles', 17) + '</div><strong>示例暂时不可用</strong><span>请检查安装目录是否完整。</span></div>';
      if (quickEl) quickEl.innerHTML = '<div class="empty-hint">示例暂时不可用</div>';
      return;
    }
    el.innerHTML = state.examples.map((raw) => {
      const item = I18N.localizeExample(raw);
      const difficulty = item.difficulty || tr('入门', 'Beginner');
      return '<button class="example-card" data-example-id="' + esc(item.id) + '" title="' + esc(tr('打开示例：', 'Open example: ')) + esc(item.title) + '">' +
        '<div class="example-card-top"><span class="example-card-icon" data-accent="' + esc(item.accent || 'violet') + '" style="background:rgba(148,163,216,.08)">' + I.html(item.icon || 'fileCode', 15) + '</span>' +
        '<span class="example-card-title">' + esc(item.title) + '</span><span class="example-card-arrow">' + I.html('arrowUpRight', 13) + '</span></div>' +
        '<div class="example-card-desc">' + esc(item.description || '') + '</div>' +
        '<div class="example-card-tags"><span class="example-tag" data-difficulty="' + esc(difficulty) + '">' + esc(difficulty) + '</span>' +
        (item.tags || []).map((tag) => '<span class="example-tag">' + esc(tag) + '</span>').join('') + '</div></button>';
    }).join('');
  }

  function openExample(id, opts) {
    opts = opts || {};
    const raw = state.examples.find((e) => e.id === id);
    if (!raw) { toast('找不到这个示例', 'error'); return; }
    const item = I18N.localizeExample(raw);
    const existing = state.tabs.find((t) => t.exampleId === id);
    if (existing) { activateTab(existing.id, { focus: true }); return; }
    const tab = makeTab({ name: item.file || item.id + '.bfpp', content: item.source, exampleId: item.id, isExample: true });
    state.tabs.push(tab);
    activateTab(tab.id, { focus: true });
    if (!opts.initial) toast('已打开示例：' + item.title, 'info', 1800);
  }

  // ====================================================================== diagnostics / problems
  function refreshDiagnostics() {
    const tab = activeTab();
    let res = null;
    if (tab) res = CORE.tryParse(tab.content || '');
    state.parseResult = res;
    state.parsed = res && res.ok ? res.program : null;
    const diags = [];
    if (res && res.ok) {
      const program = res.program;
      editor.setFunctionNames(new Set(program.functions.slice(1).map((f) => f.name)));
      for (const name of program.unreachableFunctions || []) {
        const def = program.functionMap.get(name);
        diags.push({ severity: 'warning', code: 'W_UNUSED_FUNC', message: '函数 "' + name + '" 已定义，但从未从 main 中被调用。', line: def ? def.line : 1, column: def ? def.column : 1 });
      }
    } else if (res) {
      const e = res.error;
      diags.push({ severity: 'error', code: e.code, message: e.message, line: e.line, column: e.column, length: e.length });
    }
    state.diagnostics = diags;
    renderProblems();
    updateRunUI();
    $('sidebar-foot-text').textContent = state.workspace.root ? '工作区 · ' + (state.workspace.name || '') : '本地模式 · 无需联网';
  }

  function renderProblems() {
    const list = $('problems-list');
    const diags = state.diagnostics;
    const errors = diags.filter((d) => d.severity === 'error').length;
    const countEl = $('problems-count');
    countEl.textContent = String(diags.length);
    countEl.classList.toggle('has-problems', errors > 0);
    const problemBtn = $('status-problem');
    problemBtn.hidden = diags.length === 0;
    if (diags.length) {
      const first = diags[0];
      const firstIsWarning = first.severity === 'warning';
      $('status-problem-text').textContent = '第 ' + first.line + ' 行：' + (firstIsWarning ? first.message : (ERROR_HINTS[first.code] || first.message));
      problemBtn.title = first.message;
      problemBtn.classList.toggle('is-warning', errors === 0);
    } else {
      problemBtn.classList.remove('is-warning');
    }
    if (!diags.length) {
      list.innerHTML = '<div class="problems-empty"><strong>' + I.html('checkCircle', 14) + '没有发现问题</strong><span>语法检查通过，可以按 F6 运行或编译为 EXE。</span></div>';
      return;
    }
    list.innerHTML = diags.map((d, idx) => {
      const isWarning = d.severity === 'warning';
      const title = isWarning ? d.message : (ERROR_HINTS[d.code] || d.message);
      const detail = !isWarning && ERROR_HINTS[d.code] && ERROR_HINTS[d.code] !== d.message ? d.message : '';
      return '<button class="problem-row' + (isWarning ? ' is-warning' : '') + '" data-problem-index="' + idx + '">' +
        '<span class="problem-icon">' + I.html('warning', 14) + '</span>' +
        '<div class="problem-main"><div class="problem-title">' + esc(title) + '</div>' +
        (detail ? '<div class="problem-detail">' + esc(detail) + '</div>' : '') +
        '<div class="problem-meta"><span class="problem-code">' + esc(d.code) + '</span><span class="problem-loc">第 ' + d.line + ' 行，第 ' + d.column + ' 列</span>' +
        (isWarning ? '<span>未调用</span>' : '') + '</div></div></button>';
    }).join('');
  }

  function scheduleParse() {
    if (parseTimer) clearTimeout(parseTimer);
    parseTimer = setTimeout(() => {
      parseTimer = null;
      refreshDiagnostics();
    }, 170);
  }

  // ====================================================================== editor callbacks
  function handleEditorChange(value) {
    const tab = activeTab();
    if (!tab) return;
    tab.content = value;
    tab.dirty = value !== tab.savedContent;
    if (state.engine || state.session.active) invalidateRuntimeForEdit();
    scheduleParse();
    updateTitleAndTabs();
  }

  function handleCursor(cursor) {
    const tab = activeTab();
    if (tab) tab.cursor = { line: cursor.line, column: cursor.column };
    $('status-line').textContent = String(cursor.line);
    $('status-col').textContent = String(cursor.column);
    updateBreakpointButton();
  }

  function updateBreakpointButton() {
    const tab = activeTab();
    const btn = $('btn-toggle-bp');
    if (!tab || !editor) { btn.classList.remove('is-breakpoint'); return; }
    const line = editor.getCursor().line;
    btn.classList.toggle('is-breakpoint', tab.breakpoints.has(line));
    btn.title = '在当前行切换断点 (F9) · 当前文件共 ' + tab.breakpoints.size + ' 个断点';
  }

  function toggleBreakpoint(line) {
    const tab = activeTab();
    if (!tab || !Number.isInteger(line) || line < 1) return;
    if (tab.breakpoints.has(line)) tab.breakpoints.delete(line);
    else tab.breakpoints.add(line);
    editor.setBreakpoints(tab.breakpoints);
    if (state.engine) state.engine.setBreakpoints(tab.breakpoints);
    updateBreakpointButton();
  }

  function toggleCurrentBreakpoint() {
    if (!editor) return;
    toggleBreakpoint(editor.getCursor().line);
  }

  // ====================================================================== tabs flow
  function clearTerminalDisplay() {
    terminalOutputEl = $('terminal-output');
    terminalOutputEl.innerHTML = '<div class="term-placeholder">' + I.html('terminal', 13) + '<span>程序输出会显示在这里。按 F6 运行，或按 F5 开始调试。</span></div>';
    currentOutputEl = null;
    lastOutputText = '';
  }

  function activateTab(id, opts) {
    opts = opts || {};
    if (id == null) return;
    if (id === state.activeId) {
      if (opts.focus !== false && editor) editor.focus();
      return;
    }
    const target = state.tabs.find((t) => t.id === id);
    if (!target) return;
    if (state.session.active) stopExecution({ quiet: true });
    state.session.token++;
    state.session.mode = 'idle';
    state.session.active = false;
    state.session.running = false;
    state.session.pauseReason = null;
    state.engine = null;
    if (inspector) inspector.update(null);
    state.activeId = id;
    const restoreCursor = target.cursor ? { line: target.cursor.line || 1, column: target.cursor.column || 1 } : { line: 1, column: 1 };
    if (editor) {
      editor.setValue(target.content, { silent: true });
      editor.setBreakpoints(target.breakpoints);
      editor.setFunctionNames(new Set());
      editor.setDebugLine(null);
      try { editor.revealLine(restoreCursor.line, restoreCursor.column); } catch (_) { /* ignore */ }
      if (opts.focus === false) { /* keep focus elsewhere */ }
    }
    state.inputWasWaiting = false;
    clearTerminalDisplay();
    state.diagnostics = [];
    refreshDiagnostics();
    updateTitleAndTabs();
    renderWorkspaceTree();
    updateRunUI();
    if (opts.focus !== false && editor) editor.focus();
  }

  function newTab() {
    const tab = makeTab({ name: uniqueUntitledName(), content: '' });
    state.tabs.push(tab);
    activateTab(tab.id, { focus: true });
  }

  async function closeTab(id) {
    const idx = state.tabs.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const tab = state.tabs[idx];
    if (tab.dirty) {
      let choice = 0;
      try {
        choice = await api.files.confirm({
          type: 'warning',
          buttons: [tr('取消', 'Cancel'), tr('不保存并关闭', "Don't Save & Close")],
          defaultId: 0,
          cancelId: 0,
          title: tr('关闭标签页', 'Close tab'),
          message: tr('“', '"') + displayName(tab.name) + tr('”有尚未保存的更改', '" has unsaved changes'),
          detail: tr('关闭这个标签页将丢失尚未保存的修改。', 'Closing this tab will discard the unsaved changes.')
        });
      } catch (_) { choice = 0; }
      if (choice !== 1) return;
    }
    const wasActive = state.activeId === id;
    if (wasActive) stopExecution({ quiet: true });
    state.tabs.splice(idx, 1);
    if (state.tabs.length === 0) {
      state.activeId = null;
      const fresh = makeTab({ name: tr('未命名.bfpp', 'Untitled.bfpp'), content: '' });
      state.tabs.push(fresh);
      activateTab(fresh.id, { focus: true });
      return;
    }
    if (wasActive) {
      state.activeId = null;
      const next = state.tabs[Math.max(0, Math.min(idx, state.tabs.length - 1))];
      activateTab(next.id, { focus: true });
    } else {
      updateTitleAndTabs();
      renderWorkspaceTree();
    }
  }

  // ====================================================================== runtime
  function computeExecutionView() {
    const s = state.session;
    const e = state.engine;
    if (s.active) {
      if (s.running) return { state: 'running', runtime: '运行中', statusText: '运行中', statusKey: 'running' };
      if (e && e.status === 'waiting-input') return { state: 'waiting', runtime: '等待输入', statusText: '等待输入', statusKey: 'waiting' };
      if (s.mode === 'debug') {
        let text = '已暂停';
        if (s.pauseReason === 'breakpoint') text = '已暂停 · 命中第 ' + e.currentLine() + ' 行断点';
        else if (s.pauseReason === 'limit') text = '已暂停 · 达到步数上限';
        else if (s.pauseReason === 'entry') text = '已暂停 · 入口';
        else if (s.pauseReason === 'step') text = '已暂停 · 单步';
        return { state: 'paused', runtime: '调试暂停', statusText: text, statusKey: 'paused' };
      }
      return { state: 'running', runtime: '运行中', statusText: '运行中', statusKey: 'running' };
    }
    if (e) {
      if (e.status === 'done') return { state: 'done', runtime: '已完成', statusText: '程序正常结束', statusKey: 'done' };
      if (e.status === 'error') return { state: 'error', runtime: '运行错误', statusText: '运行时错误', statusKey: 'error' };
      if (e.stopReason === 'stopped') return { state: 'paused', runtime: '已停止', statusText: '已停止', statusKey: 'paused' };
      if (e.stopReason === 'limit') return { state: 'paused', runtime: '已达上限', statusText: '已暂停 · 达到步数上限', statusKey: 'paused' };
      return { state: 'paused', runtime: '已暂停', statusText: '已暂停', statusKey: 'paused' };
    }
    if (state.parseResult && !state.parseResult.ok) return { state: 'error', runtime: '语法错误', statusText: '语法错误', statusKey: 'error' };
    return { state: 'idle', runtime: '就绪', statusText: '就绪', statusKey: 'idle' };
  }

  function computeWaiting() {
    const s = state.session;
    return !!(s.active && state.engine && state.engine.status === 'waiting-input' && !s.running);
  }

  function updateEditorDebugLine() {
    if (!editor) return;
    const e = state.engine;
    if (e) {
      if (e.status === 'done') { editor.setDebugLine(null); return; }
      if (e.status === 'error') { editor.setDebugLine(e.error ? e.error.line : e.currentLine(), 'error'); return; }
      if (state.session.active || e.stopReason === 'limit' || e.stopReason === 'stopped') {
        editor.setDebugLine(e.currentLine(), null);
        return;
      }
      editor.setDebugLine(null);
      return;
    }
    if (state.parseResult && !state.parseResult.ok) editor.setDebugLine(state.parseResult.error.line, 'error');
    else editor.setDebugLine(null);
  }

  function updateRunUI() {
    if (!editor) return;
    const view = computeExecutionView();
    const s = state.session;
    const pill = $('runtime-pill');
    pill.dataset.state = view.state;
    $('runtime-label').textContent = view.runtime;
    const stateEl = $('status-state');
    stateEl.dataset.state = view.statusKey;
    $('status-state-text').textContent = view.statusText;

    const btnRun = $('btn-run'), btnDebug = $('btn-debug'), btnContinue = $('btn-continue'), btnStep = $('btn-step'), btnStop = $('btn-stop');
    const debugActive = s.active && s.mode === 'debug';
    const paused = !!(state.engine && state.engine.status === 'paused' && !s.running);
    btnRun.disabled = s.active || state.building;
    btnDebug.hidden = debugActive;
    btnDebug.disabled = s.active || state.building;
    btnContinue.hidden = !debugActive;
    btnContinue.disabled = !(debugActive && paused);
    btnStep.disabled = !(debugActive && paused);
    btnStop.disabled = !s.active;

    const waiting = computeWaiting();
    const inputField = $('input-field'), btnSend = $('btn-send'), btnEof = $('btn-eof');
    inputField.disabled = !waiting;
    btnSend.disabled = !waiting;
    btnEof.disabled = !waiting;
    inputField.placeholder = waiting ? '程序正在等待输入，输入后按 Enter 发送…' : '运行到 , 指令时，可在这里输入并发送…';
    if (waiting && !state.inputWasWaiting) {
      setTimeout(() => {
        if (computeWaiting()) inputField.focus();
      }, 20);
    }
    state.inputWasWaiting = waiting;

    const parsed = state.parsed;
    $('status-cells').textContent = parsed ? '内存 ' + parsed.memorySize.toLocaleString('en-US') + ' 单元' : (state.parseResult && !state.parseResult.ok ? '语法未通过' : '尚未载入程序');
    $('status-functions').textContent = parsed ? parsed.stats.functions + ' 个函数' : '0 个函数';
    updateEditorDebugLine();
  }

  function stopExecution(opts) {
    opts = opts || {};
    const s = state.session;
    if (!s.active && !s.running) return;
    s.token++;
    s.active = false;
    s.running = false;
    s.mode = 'idle';
    s.pauseReason = null;
    if (state.engine) {
      if (state.engine.status !== 'done' && state.engine.status !== 'error') {
        state.engine.status = 'paused';
        state.engine.stopReason = 'stopped';
        state.engine.waitingForInput = false;
      }
      flushProgramOutput(state.engine);
    }
    if (!opts.quiet) {
      termLog('warn', '已停止执行，可继续检查当前内存快照。', 'STOP');
      toast('已停止当前程序', 'info', 1500);
    }
    if (state.engine) inspector.update(state.engine);
    updateRunUI();
  }

  function invalidateRuntimeForEdit() {
    if (state.session.active) stopExecution({ quiet: true });
    state.session.token++;
    state.engine = null;
    state.inputWasWaiting = false;
    if (editor) editor.setDebugLine(null);
    inspector.update(null);
    updateRunUI();
  }

  async function startRun() {
    if (state.session.active) { toast('当前有程序正在运行或等待输入，请先停止（Shift+F5）。', 'warn'); return; }
    if (parseTimer) { clearTimeout(parseTimer); parseTimer = null; }
    refreshDiagnostics();
    if (!state.parsed) {
      if (state.parseResult && state.parseResult.error) {
        openConsole('problems');
        editor.revealLine(state.parseResult.error.line, state.parseResult.error.column);
      }
      toast('无法运行：请先修复语法错误', 'error');
      return;
    }
    const s = state.session;
    s.token++;
    s.mode = 'run'; s.active = true; s.running = true; s.pauseReason = null;
    state.engine = new CORE.Engine(state.parsed, { callDepthLimit: 1024, outputLimit: 8 * 1024 * 1024 });
    clearTerminalDisplay();
    termLog('system', '运行 ' + activeTab().name + ' · ' + state.parsed.memorySize + ' 个内存单元 · ' + state.parsed.stats.functions + ' 个函数', 'RUN');
    inspector.update(state.engine);
    updateRunUI();
    runLoop();
  }

  async function startDebug() {
    if (state.session.active) { toast('当前有程序正在运行或等待输入，请先停止（Shift+F5）。', 'warn'); return; }
    if (parseTimer) { clearTimeout(parseTimer); parseTimer = null; }
    refreshDiagnostics();
    if (!state.parsed) {
      if (state.parseResult && state.parseResult.error) {
        openConsole('problems');
        editor.revealLine(state.parseResult.error.line, state.parseResult.error.column);
      }
      toast('无法调试：请先修复语法错误', 'error');
      return;
    }
    const s = state.session;
    const tab = activeTab();
    s.token++;
    s.mode = 'debug'; s.active = true; s.running = false; s.pauseReason = 'entry';
    state.engine = new CORE.Engine(state.parsed, { callDepthLimit: 1024, outputLimit: 8 * 1024 * 1024 });
    state.engine.setBreakpoints(tab.breakpoints);
    clearTerminalDisplay();
    termLog('system', '调试会话已启动 · 在入口处暂停，尚未执行任何指令', 'DBG');
    termLog('meta', '按 F10 单步执行 · 按 F5 继续到下一个断点 · 按 F9 在当前行切换断点', 'TIP');
    inspector.update(state.engine);
    updateRunUI();
  }

  async function runLoop() {
    const s = state.session;
    const engine = state.engine;
    if (!engine) return;
    const token = s.token;
    const mode = s.mode;
    const startSteps = engine.steps;
    const limit = state.settings.stepLimit;
    s.running = true;
    updateRunUI();
    try {
      while (true) {
        if (token !== s.token || state.engine !== engine) return;
        const remaining = limit - (engine.steps - startSteps);
        if (remaining <= 0) { handleLimit(); return; }
        const max = Math.min(CHUNK_STEPS, remaining);
        const res = mode === 'debug' ? engine.run(max) : engine.run(max, { ignoreBreakpoints: true });
        flushProgramOutput(engine);
        inspector.update(engine);
        if (token !== s.token) return;
        if (res === 'done') { handleDone(); return; }
        if (res === 'error') { handleRuntimeError(); return; }
        if (res === 'waiting-input') { handleWaitingInput(); return; }
        if (res === 'paused') { handleBreakpointPause(); return; }
        if (res === 'limit') {
          if (engine.steps - startSteps >= limit) { handleLimit(); return; }
          updateRunUI();
          await new Promise((r) => setTimeout(r, 0));
          continue;
        }
        handleRuntimeError('Unknown engine result: ' + res);
        return;
      }
    } catch (err) {
      if (token === s.token) {
        termLog('error', 'IDE 内部错误：' + (err && err.message ? err.message : String(err)), 'ERR');
        s.running = false; s.active = false; s.mode = 'idle'; s.pauseReason = null;
        updateRunUI();
        inspector.update(engine);
      }
    }
  }

  function handleDone() {
    const s = state.session;
    const engine = state.engine;
    s.running = false; s.active = false; s.pauseReason = null; s.mode = 'idle';
    if (engine) {
      flushProgramOutput(engine);
      termLog('success', '程序正常结束 · 已执行 ' + engine.steps.toLocaleString('en-US') + ' 步 · 输出 ' + engine.output.length + ' 字节', 'OK');
      inspector.update(engine);
    }
    updateRunUI();
  }

  function handleRuntimeError(internalMessage) {
    const s = state.session;
    const engine = state.engine;
    s.running = false; s.active = false; s.pauseReason = null; s.mode = 'idle';
    if (engine) {
      flushProgramOutput(engine);
      const err = engine.error;
      const code = err ? err.code : 'E_INTERNAL';
      const hint = ERROR_HINTS[code] || '';
      const msg = internalMessage || (err ? err.message : 'Unknown runtime error');
      const loc = err ? ' · 第 ' + err.line + ' 行，第 ' + err.column + ' 列' + (err.functionName ? ' · 函数 ' + err.functionName : '') : '';
      termLog('error', (hint ? hint + ' ' : '') + (msg && msg !== hint ? '[' + code + '] ' + msg : '[' + code + ']') + loc, 'ERR');
      toast('运行时错误：' + (hint || msg), 'error', 4200);
      inspector.update(engine);
    }
    updateRunUI();
  }

  function handleWaitingInput() {
    const s = state.session;
    s.running = false;
    termLog('accent', '程序正在等待输入，请在下方输入框输入内容并按 Enter 发送。', 'IN');
    if (state.engine) inspector.update(state.engine);
    updateRunUI();
  }

  function handleBreakpointPause() {
    const s = state.session;
    const engine = state.engine;
    s.running = false; s.pauseReason = 'breakpoint';
    if (engine) {
      const line = engine.currentLine();
      const fnName = engine.getState().functionName;
      termLog('warn', '命中断点 · 已暂停在第 ' + line + ' 行 · 函数 ' + fnName + ' · 可单步或继续。', 'BRK');
      inspector.update(engine);
    }
    updateRunUI();
  }

  function handleLimit() {
    const s = state.session;
    const engine = state.engine;
    const limit = state.settings.stepLimit;
    s.running = false;
    if (engine) {
      flushProgramOutput(engine);
      if (s.mode === 'debug') {
        s.active = true; s.pauseReason = 'limit';
        engine.status = 'paused'; engine.stopReason = 'limit';
        termLog('warn', '已执行 ' + limit.toLocaleString('en-US') + ' 步，达到单次调试上限，已暂停。按继续可再运行一段。', 'LIMIT');
      } else {
        s.active = false; s.mode = 'idle'; s.pauseReason = null;
        engine.status = 'paused'; engine.stopReason = 'limit';
        termLog('warn', '已达到单次运行步数上限（' + limit.toLocaleString('en-US') + ' 步），程序已暂停。可在设置中提高上限，或按 F5 调试并逐步检查内存。', 'LIMIT');
        toast('已达到运行步数上限，程序已暂停。', 'warn', 4200);
      }
      inspector.update(engine);
    }
    updateRunUI();
  }

  function continueDebug() {
    const s = state.session;
    const engine = state.engine;
    if (!(s.active && s.mode === 'debug' && engine && engine.status === 'paused' && !s.running)) return;
    if (parseTimer) { clearTimeout(parseTimer); parseTimer = null; }
    engine.setBreakpoints(activeTab().breakpoints);
    engine.suppressedLine = engine.currentLine();
    s.pauseReason = null;
    runLoop();
  }

  function stepDebug() {
    const s = state.session;
    const engine = state.engine;
    if (!(s.active && s.mode === 'debug' && engine && engine.status === 'paused' && !s.running)) return;
    engine.suppressedLine = null;
    s.pauseReason = null;
    const res = engine.step();
    flushProgramOutput(engine);
    inspector.update(engine);
    if (res === 'done') { handleDone(); return; }
    if (res === 'error') { handleRuntimeError(); return; }
    if (res === 'waiting-input') { handleWaitingInput(); return; }
    s.pauseReason = 'step';
    updateRunUI();
  }

  function resumeAfterInput() {
    const s = state.session;
    const engine = state.engine;
    if (!engine || !s.active || s.running) return;
    if (engine.status !== 'paused') return;
    if (s.mode === 'debug') engine.suppressedLine = engine.currentLine();
    s.pauseReason = null;
    runLoop();
  }

  function sendInput() {
    const engine = state.engine;
    if (!engine || !state.session.active || engine.status !== 'waiting-input' || state.session.running) return;
    const field = $('input-field');
    const value = field.value;
    termLog('accent', value.length ? value : '⏎（空行）', 'IN');
    engine.feedInput(value + '\n');
    field.value = '';
    inspector.update(engine);
    resumeAfterInput();
  }

  function sendEOF() {
    const engine = state.engine;
    if (!engine || !state.session.active || engine.status !== 'waiting-input' || state.session.running) return;
    termLog('accent', 'EOF · 输入结束，后续输入字节按 0 处理', 'IN');
    engine.signalEOF();
    inspector.update(engine);
    resumeAfterInput();
  }

  // ====================================================================== terminal
  function terminalScroll() {
    if (terminalOutputEl) terminalOutputEl.scrollTop = terminalOutputEl.scrollHeight;
  }

  function ensureTerminalLive() {
    if (!terminalOutputEl) return;
    const ph = terminalOutputEl.querySelector('.term-placeholder');
    if (ph) ph.remove();
  }

  function termLog(kind, text, badge) {
    if (!terminalOutputEl) terminalOutputEl = $('terminal-output');
    ensureTerminalLive();
    if (currentOutputEl && currentOutputEl.parentNode === terminalOutputEl && !currentOutputEl.textContent.endsWith('\n')) {
      currentOutputEl.textContent += '\n';
    }
    const badgeClass = kind === 'system' ? 'sys' : kind === 'success' ? 'ok' : kind === 'error' ? 'err' : kind === 'accent' ? 'io' : kind === 'warn' ? 'warn' : 'sys';
    const line = document.createElement('div');
    line.className = 'term-line term-' + kind;
    if (badge) {
      const b = document.createElement('span');
      b.className = 'term-badge term-badge-' + badgeClass;
      b.textContent = badge;
      line.appendChild(b);
    }
    const span = document.createElement('span');
    span.textContent = text;
    line.appendChild(span);
    terminalOutputEl.appendChild(line);
    terminalScroll();
  }

  function flushProgramOutput(engine) {
    if (!engine) return;
    let full;
    try { full = new TextDecoder().decode(new Uint8Array(engine.output)); } catch (_) { return; }
    if (full.length <= lastOutputText.length) return;
    const delta = full.slice(lastOutputText.length);
    lastOutputText = full;
    if (!delta) return;
    ensureTerminalLive();
    if (!currentOutputEl || currentOutputEl.parentNode !== terminalOutputEl) {
      currentOutputEl = document.createElement('div');
      currentOutputEl.className = 'term-line term-output';
      terminalOutputEl.appendChild(currentOutputEl);
    }
    currentOutputEl.textContent += delta;
    terminalScroll();
  }

  function setConsoleTab(name) {
    state.consoleTab = name;
    document.querySelectorAll('.console-tab').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.consoleTab === name));
    document.querySelectorAll('.console-view').forEach((view) => view.classList.toggle('is-active', view.dataset.consolePanel === name));
    const clear = $('btn-clear-console');
    clear.title = name === 'terminal' ? '清空终端输出' : name === 'build' ? '清空构建日志' : '刷新问题列表';
  }

  function openConsole(name) {
    $('console-panel').classList.remove('is-collapsed');
    $('btn-toggle-console').classList.remove('is-open');
    setConsoleTab(name);
  }

  function clearActiveConsole() {
    if (state.consoleTab === 'terminal') {
      if (state.engine) {
        try { lastOutputText = new TextDecoder().decode(new Uint8Array(state.engine.output)); } catch (_) { lastOutputText = ''; }
      } else lastOutputText = '';
      clearTerminalDisplay();
      termLog('meta', '终端已清空。', 'SYS');
    } else if (state.consoleTab === 'build') {
      state.buildLog = [];
      renderBuildLog();
    } else {
      renderProblems();
    }
  }

  // ====================================================================== native build
  function addBuildLog(step, text, cls) {
    state.buildLog.push({ time: formatClock(), step, text, cls: cls || '' });
    renderBuildLog();
  }

  function renderBuildLog() {
    const el = $('build-log');
    const badge = $('build-count');
    if (!state.buildLog.length) {
      badge.hidden = true;
      el.innerHTML = '<div class="build-empty">编译日志会显示在这里。点击工具栏中的“编译为 EXE”开始一次原生构建。</div>';
      return;
    }
    badge.hidden = false;
    badge.textContent = String(state.buildLog.length);
    el.innerHTML = state.buildLog.map((line) =>
      '<div class="build-line ' + esc(line.cls) + '"><span class="build-time">' + esc(line.time) + '</span><span class="build-step">' + esc(line.step) + '</span><span class="build-text">' + esc(line.text) + '</span></div>'
    ).join('');
    el.scrollTop = el.scrollHeight;
  }

  async function buildActive() {
    if (state.building) return;
    const tab = activeTab();
    if (!tab) return;
    if (state.session.active) stopExecution({ quiet: true });
    if (parseTimer) { clearTimeout(parseTimer); parseTimer = null; }
    refreshDiagnostics();
    state.building = true;
    state.buildLog = [];
    $('btn-build').classList.add('is-building');
    $('btn-build').disabled = true;
    openConsole('build');
    addBuildLog('01', '开始编译 ' + tab.name + ' → Windows x64 原生可执行文件');
    if (!state.parsed) {
      const err = state.parseResult && state.parseResult.error;
      if (err) {
        addBuildLog('ERR', '语法错误 [ ' + err.code + ' ] · 第 ' + err.line + ' 行，第 ' + err.column + ' 列 · ' + (ERROR_HINTS[err.code] || err.message), 'is-error');
        editor.revealLine(err.line, err.column);
      }
      addBuildLog('END', '构建已取消：请先修复“问题”面板中的语法错误。', 'is-error');
      setConsoleTab('problems');
      state.building = false;
      $('btn-build').classList.remove('is-building');
      $('btn-build').disabled = false;
      updateRunUI();
      toast('无法编译：请先修复语法错误', 'error');
      return;
    }
    try {
      const res = await api.build.exe({ source: tab.content, suggestedName: tab.name });
      if (res && res.canceled) {
        addBuildLog('END', '已取消构建，未生成文件。', 'is-dim');
        return;
      }
      if (!res || !res.ok) {
        const err = (res && res.error) || {};
        const hint = ERROR_HINTS[err.code] || err.message || '未知构建错误';
        addBuildLog('ERR', '构建失败 [ ' + (err.code || 'E_BUILD') + ' ] · ' + hint + (err.message && err.message !== hint ? ' · ' + err.message : '') + (err.line ? ' · 第 ' + err.line + ' 行，第 ' + err.column + ' 列' : ''), 'is-error');
        addBuildLog('END', '未生成可执行文件。', 'is-error');
        if (err.line) editor.revealLine(err.line, err.column);
        setConsoleTab('problems');
        toast('编译失败：' + hint, 'error', 4200);
        return;
      }
      const stats = res.stats || {};
      addBuildLog('02', '语法解析通过 · ' + (stats.cells || 0).toLocaleString('en-US') + ' 个内存单元 · ' + (stats.functions || 0) + ' 个函数 · ' + (stats.sourceInstructions || 0) + ' 条源指令');
      addBuildLog('03', '校验函数调用目标与循环配对');
      addBuildLog('04', '生成原生机器码 · 寄存器机后端 · ' + (stats.bytecodeBytes || 0).toLocaleString('en-US') + ' 字节代码段 · 折叠 ' + (stats.foldedInstructions || 0) + ' 条指令');
      addBuildLog('05', '封装 PE32+（x64）可执行文件 · 内嵌独立运行时 ' + (stats.payloadBytes || 0).toLocaleString('en-US') + ' 字节');
      addBuildLog('OK', res.fileName + ' · ' + formatBytes(res.size) + ' · 用时 ' + res.elapsedMs + ' ms');
      addBuildLog('OUT', res.outputPath, 'is-dim');
      state.lastBuild = res;
      showBuildModal(res);
      toast('构建成功：' + res.fileName, 'success');
    } catch (err) {
      addBuildLog('ERR', '构建异常：' + (err && err.message ? err.message : String(err)), 'is-error');
      addBuildLog('END', '未生成可执行文件。', 'is-error');
      setConsoleTab('build');
      toast('构建异常：' + (err && err.message ? err.message : String(err)), 'error', 4200);
    } finally {
      state.building = false;
      $('btn-build').classList.remove('is-building');
      $('btn-build').disabled = false;
      updateRunUI();
    }
  }

  function showBuildModal(res) {
    $('build-result-name').textContent = res.fileName;
    $('build-result-path').textContent = res.outputPath;
    $('build-result-path').title = res.outputPath;
    $('build-result-size').textContent = formatBytes(res.size);
    $('build-result-cells').textContent = String(res.stats.cells);
    $('build-result-functions').textContent = String(res.stats.functions);
    $('build-result-time').textContent = res.elapsedMs < 1000 ? res.elapsedMs + ' ms' : (res.elapsedMs / 1000).toFixed(2) + ' s';
    $('build-modal').hidden = false;
    state.activeModal = 'build';
  }

  // ====================================================================== sidebar
  function switchSidebar(view) {
    if (!SIDEBAR_META[view]) return;
    state.sidebarView = view;
    $('app').classList.remove('sidebar-collapsed');
    document.querySelectorAll('.activity-btn[data-view]').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.view === view));
    document.querySelectorAll('.sidebar-view').forEach((panel) => panel.classList.toggle('is-active', panel.dataset.viewPanel === view));
    $('sidebar-eyebrow').textContent = SIDEBAR_META[view].eyebrow;
    $('sidebar-title').textContent = SIDEBAR_META[view].title;
    if (view === 'files') renderWorkspaceTree();
    if (view === 'examples') renderExampleGallery();
  }

  // ====================================================================== documentation / modals
  function heroTutorial() {
    if (I18N.lang === 'en') {
      return '<div class="doc-hero">' +
        '<div class="doc-hero-kicker">' + I.html('sparkles', 12) + '<span>OFFICIAL GUIDE · V1.1</span></div>' +
        '<h1 class="doc-hero-title">The BrainFuck++ Language</h1>' +
        '<p class="doc-hero-lead">Start with N <code>+</code> signs and build, debug, and compile your first BrainFuck++ program. This guide covers the memory model, functions, the eight instructions, the debugger, and native EXE builds.</p>' +
        '<div class="doc-hero-badges"><span class="doc-hero-badge">' + I.html('zap', 11) + 'Start from zero</span><span class="doc-hero-badge">' + I.html('code', 11) + 'Native BF++ syntax</span><span class="doc-hero-badge">' + I.html('cpu', 11) + 'Visual debugging</span><span class="doc-hero-badge">' + I.html('package', 11) + '18 KB standalone EXE</span></div>' +
        '</div>';
    }
    return '<div class="doc-hero">' +
      '<div class="doc-hero-kicker">' + I.html('sparkles', 12) + '<span>OFFICIAL GUIDE · V1.1</span></div>' +
      '<h1 class="doc-hero-title">BrainFuck++ 语言教程</h1>' +
      '<p class="doc-hero-lead">从 N 个 <code>+</code> 开始，亲手构建、调试并编译你的第一个 BrainFuck++ 程序。这份指南覆盖内存模型、函数、八种指令、调试器与原生 EXE 构建。</p>' +
      '<div class="doc-hero-badges"><span class="doc-hero-badge">' + I.html('zap', 11) + '从零开始</span><span class="doc-hero-badge">' + I.html('code', 11) + 'BF++ 原生语法</span><span class="doc-hero-badge">' + I.html('cpu', 11) + '可视化调试</span><span class="doc-hero-badge">' + I.html('package', 11) + '18 KB 独立 EXE</span></div>' +
      '</div>';
  }

  function heroReadme() {
    if (I18N.lang === 'en') {
      return '<div class="doc-hero">' +
        '<div class="doc-hero-kicker">' + I.html('book', 12) + '<span>PROJECT README · OPEN SOURCE</span></div>' +
        '<h1 class="doc-hero-title">BrainFuck++ Studio</h1>' +
        '<p class="doc-hero-lead">A modern IDE for the BrainFuck++ language: a syntax-highlighted editor, a pausable step debugger with memory visualization, a native Windows EXE compiler, and a complete bilingual guide.</p>' +
        '<div class="doc-hero-badges"><span class="doc-hero-badge">' + I.html('palette', 11) + 'Thoughtfully designed UI</span><span class="doc-hero-badge">' + I.html('cpu', 11) + 'Memory visualization</span><span class="doc-hero-badge">' + I.html('package', 11) + 'Native EXE compiler</span><span class="doc-hero-badge">' + I.html('shield', 11) + 'Fully offline</span></div>' +
        '</div>';
    }
    return '<div class="doc-hero">' +
      '<div class="doc-hero-kicker">' + I.html('book', 12) + '<span>PROJECT README · OPEN SOURCE</span></div>' +
      '<h1 class="doc-hero-title">BrainFuck++ Studio</h1>' +
      '<p class="doc-hero-lead">一个为 BrainFuck++ 语言打造的现代 IDE：语法高亮编辑器、可暂停与单步的内存可视化调试器、原生 Windows EXE 编译器，以及完整的中英文教程。</p>' +
      '<div class="doc-hero-badges"><span class="doc-hero-badge">' + I.html('palette', 11) + '精心设计的界面</span><span class="doc-hero-badge">' + I.html('cpu', 11) + '内存可视化</span><span class="doc-hero-badge">' + I.html('package', 11) + '原生 EXE 编译器</span><span class="doc-hero-badge">' + I.html('shield', 11) + '完全离线</span></div>' +
      '</div>';
  }

  function renderDocument(name, md) {
    const first = md.search(/^## /m);
    const body = first >= 0 ? md.slice(first) : md;
    const rendered = renderMarkdown(body);
    state.docSections = rendered.sections;
    const readme = isReadmeName(name);
    const hero = readme ? heroReadme() : heroTutorial();
    const nextLabel = readme ? tr('回到语言教程', 'Back to the Language Tutorial') : tr('打开 Hello World 示例', 'Open the Hello World example');
    const nextAction = readme ? 'open-tutorial' : 'open-example';
    const nextLeft = readme ? tr('继续阅读 · 掌握 BrainFuck++ 语法', 'Keep reading · Master BrainFuck++ syntax') : tr('下一步 · 亲手运行你的第一个程序', 'Next · Run your first program');
    $('tutorial-content').innerHTML = hero + rendered.html +
      '<div class="doc-next"><span>' + nextLeft + '</span><button data-doc-action="' + nextAction + '">' + nextLabel + I.html('arrowRight', 13) + '</button></div>';
    $('tutorial-toc').innerHTML = '<div class="toc-label">' + esc(tr('目录 · CONTENTS', 'CONTENTS')) + '</div>' +
      rendered.sections.map((sec) => {
        // The document supplies its own chapter number ("1. ..."); the TOC
        // already renders a styled number badge, so avoid printing it twice.
        const tocTitle = String(sec.title).replace(/^\d+(?:\.\d+)*[.、)]?\s+/, '');
        return '<button class="toc-item" data-toc-id="' + esc(sec.id) + '"><span class="toc-no">' + pad2(sec.index + 1) + '</span><span>' + esc(tocTitle) + '</span></button>';
      }).join('') +
      '<div class="toc-tip"><div class="toc-tip-title">' + I.html('star', 12) + esc(tr('小提示', 'Quick tip')) + '</div><p>' + esc(tr('教程与 IDE 完全离线。按 F6 运行示例，按 F5 进入调试器，点击行号即可设置断点。', 'The tutorial and IDE work fully offline. Press F6 to run, F5 to debug, and click a line number to set a breakpoint.')) + '</p></div>';
    $('tutorial-content').scrollTop = 0;
    setActiveToc(rendered.sections.length ? rendered.sections[0].id : null);
  }

  function setActiveToc(id) {
    document.querySelectorAll('.toc-item').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.tocId === id));
  }

  function jumpToDocSection(index) {
    const sec = state.docSections[index];
    if (!sec) return;
    const el = document.getElementById(sec.id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveToc(sec.id);
  }

  async function openDocModal(name, sectionIndex) {
    name = isReadmeName(name) ? docFileName('readme') : docFileName('tutorial');
    const readme = isReadmeName(name);
    const modal = $('tutorial-modal');
    modal.hidden = false;
    state.activeModal = 'tutorial';
    state.docName = name;
    $('tutorial-modal-title').textContent = readme ? tr('项目 README', 'Project README') : tr('BrainFuck++ 教程', 'BrainFuck++ Tutorial');
    $('tutorial-modal-eyebrow').textContent = readme ? 'PROJECT DOCUMENTATION' : 'DOCUMENTATION';
    const req = ++docRequestId;
    if (!state.docs[name]) {
      $('tutorial-content').innerHTML = '<div class="doc-loading">' + esc(tr('正在加载文档…', 'Loading document…')) + '</div>';
      $('tutorial-toc').innerHTML = '';
      try {
        const res = await api.docs.read(name);
        if (!res || !res.ok) throw new Error((res && res.error) || tr('读取失败', 'Read failed'));
        state.docs[name] = res.content;
      } catch (err) {
        if (req === docRequestId) {
          $('tutorial-content').innerHTML = '<div class="problems-empty"><strong style="color:#fda4af">' + I.html('warning', 14) + esc(tr('无法加载文档', 'Unable to load the document')) + '</strong><span>' + esc(err.message || String(err)) + '</span></div>';
        }
        return;
      }
    }
    if (req !== docRequestId) return;
    if (state.activeModal !== 'tutorial') return;
    renderDocument(name, state.docs[name]);
    if (typeof sectionIndex === 'number' && sectionIndex >= 0) {
      requestAnimationFrame(() => jumpToDocSection(sectionIndex));
    }
  }

  function closeModal() {
    ['tutorial-modal', 'about-modal', 'build-modal'].forEach((id) => { const el = $(id); if (el) el.hidden = true; });
    if (state.activeModal === 'tutorial') docRequestId++;
    state.activeModal = null;
  }

  function openAbout() {
    $('about-modal').hidden = false;
    state.activeModal = 'about';
  }

  // ====================================================================== language
  function syncLanguageChrome() {
    const langSelect = $('setting-language');
    if (langSelect) langSelect.value = I18N.lang;
    document.querySelectorAll('#lang-switch [data-lang]').forEach((btn) => {
      const on = btn.dataset.lang === I18N.lang;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const docPath = $('doc-path-tutorial');
    if (docPath) docPath.textContent = localizedDocPath('tutorial');
  }

  function refreshForLanguage(modalKind, sectionIndex) {
    const active = activeTab();
    const cursor = active && editor ? editor.getCursor() : null;
    let activeExampleChanged = false;

    // Keep pristine example tabs in sync with the newly selected language.
    state.tabs.forEach((tab) => {
      if (!tab.isExample || tab.dirty) return;
      const raw = state.examples.find((e) => e.id === tab.exampleId);
      if (!raw) return;
      const item = I18N.localizeExample(raw);
      const nextName = item.file || tab.exampleId + '.bfpp';
      const nextSource = item.source == null ? '' : String(item.source);
      if (tab.name === nextName && tab.content === nextSource) return;
      tab.name = nextName;
      tab.content = nextSource;
      tab.savedContent = nextSource;
      tab.cursor = { line: 1, column: 1 };
      if (active && tab.id === active.id) activeExampleChanged = true;
    });

    if (activeExampleChanged && active) {
      state.activeId = null;
      activateTab(active.id, { focus: false });
      if (cursor && editor) {
        try { editor.revealLine(cursor.line, cursor.column); } catch (_) { /* ignore */ }
      }
    }

    syncLanguageChrome();
    renderQuickExamples();
    renderExampleGallery();
    renderWorkspaceTree();
    renderTabs();
    updateTitleBar();
    updateBreakpointButton();
    if (state.consoleTab === 'problems') renderProblems();
    if (state.activeModal === 'build' && state.lastBuild) showBuildModal(state.lastBuild);
    if (state.activeModal === 'tutorial' && modalKind) {
      const name = docFileName(modalKind);
      openDocModal(name, Math.max(0, Number(sectionIndex) || 0));
    }
    if (api && api.app && api.app.setLanguage) api.app.setLanguage(I18N.lang).catch(() => {});
  }

  function switchLanguage(next) {
    if (!I18N.supported.includes(next) || next === I18N.lang) return;
    let modalKind = null;
    let sectionIndex = 0;
    if (state.activeModal === 'tutorial') {
      modalKind = isReadmeName(state.docName) ? 'readme' : 'tutorial';
      const activeToc = document.querySelector('#tutorial-toc .toc-item.is-active');
      const idx = activeToc ? state.docSections.findIndex((sec) => sec.id === activeToc.dataset.tocId) : 0;
      sectionIndex = Math.max(0, idx);
    }
    I18N.setLanguage(next);
    state.settings.language = I18N.lang;
    saveSettings();
    applySettings(true);
    refreshForLanguage(modalKind, sectionIndex);
  }

  // ====================================================================== bindings
  function initActivityIcons() {
    const map = { files: 'files', examples: 'sparkles', learn: 'book', settings: 'settings' };
    document.querySelectorAll('.activity-btn[data-view]').forEach((btn) => {
      const holder = btn.querySelector('.activity-icon');
      if (holder) holder.innerHTML = I.html(map[btn.dataset.view] || 'files', 20);
    });
    const about = $('btn-about');
    if (about) about.querySelector('.activity-icon').innerHTML = I.html('heart', 20);
  }

  function bindWindowControls() {
    $('btn-win-min').innerHTML = I.html('minus', 15);
    $('btn-win-max').innerHTML = I.html('square', 15);
    $('btn-win-close').innerHTML = I.html('x', 15);
    const setMaxIcon = (isMax) => { $('btn-win-max').innerHTML = I.html(isMax ? 'restore' : 'square', 15); };
    $('btn-win-min').addEventListener('click', () => api.window.minimize());
    $('btn-win-close').addEventListener('click', () => api.window.close());
    $('btn-win-max').addEventListener('click', async () => {
      try { const isMax = await api.window.toggleMaximize(); setMaxIcon(!!isMax); } catch (_) { /* ignore */ }
    });
    $('btn-win-max').addEventListener('dblclick', (e) => e.stopPropagation());
    if (api.window.onMaximizedChanged) api.window.onMaximizedChanged((v) => setMaxIcon(!!v));
    api.window.isMaximized().then(setMaxIcon).catch(() => {});
  }

  function bindSettings() {
    const fontRange = $('setting-font-size');
    fontRange.addEventListener('input', () => {
      state.settings.fontSize = Number(fontRange.value);
      applySettings(true);
      saveSettings();
    });
    $('setting-mem-format').addEventListener('change', (e) => {
      inspector.setFormat(e.target.value);
    });
    $('setting-step-limit').addEventListener('change', (e) => {
      const v = Number(e.target.value);
      if (Number.isFinite(v) && v > 0) {
        state.settings.stepLimit = v;
        saveSettings();
        toast('单次连续运行上限：' + v.toLocaleString('en-US') + ' 步', 'info', 1600);
      }
    });
    const languageSelect = $('setting-language');
    if (languageSelect) languageSelect.addEventListener('change', (e) => switchLanguage(e.target.value));
    document.querySelectorAll('#lang-switch [data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => switchLanguage(btn.dataset.lang));
    });
  }

  function bindUI() {
    // activity rail
    document.querySelectorAll('.activity-btn[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchSidebar(btn.dataset.view));
    });
    $('btn-about').addEventListener('click', openAbout);
    $('btn-sidebar-collapse').addEventListener('click', () => $('app').classList.add('sidebar-collapsed'));

    // files sidebar
    $('btn-open-folder').addEventListener('click', openFolderDialog);
    $('btn-new-file').addEventListener('click', newTab);
    $('btn-refresh-workspace').addEventListener('click', () => refreshWorkspace(false));
    $('btn-view-examples').addEventListener('click', () => switchSidebar('examples'));
    $('workspace-tree').addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        if (actionBtn.dataset.action === 'open-folder') openFolderDialog();
        else if (actionBtn.dataset.action === 'new-file') newTab();
        return;
      }
      const dir = e.target.closest('[data-dir-path]');
      if (dir) {
        const p = dir.dataset.dirPath;
        if (state.workspace.expanded.has(p)) state.workspace.expanded.delete(p);
        else state.workspace.expanded.add(p);
        renderWorkspaceTree();
        return;
      }
      const file = e.target.closest('[data-file-path]');
      if (file) openWorkspaceFile(file.dataset.filePath);
    });
    $('quick-examples').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-example-id]');
      if (btn) openExample(btn.dataset.exampleId);
    });
    $('example-gallery').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-example-id]');
      if (btn) openExample(btn.dataset.exampleId);
    });

    // learn / docs
    $('btn-open-tutorial').addEventListener('click', () => openDocModal(docFileName('tutorial'), 0));
    $('btn-open-reference').addEventListener('click', () => openDocModal(docFileName('tutorial'), 0));
    $('btn-open-readme').addEventListener('click', () => openDocModal(docFileName('readme'), 0));
    document.querySelectorAll('[data-tutorial-section]').forEach((btn) => {
      btn.addEventListener('click', () => openDocModal(docFileName('tutorial'), Number(btn.dataset.tutorialSection) - 1));
    });

    // tabs
    $('tabs').addEventListener('click', (e) => {
      const close = e.target.closest('.tab-close');
      if (close) { e.stopPropagation(); closeTab(Number(close.dataset.closeTab)); return; }
      const tab = e.target.closest('.tab');
      if (tab) activateTab(Number(tab.dataset.tabId), { focus: true });
    });
    $('tabs').addEventListener('mousedown', (e) => {
      if (e.button !== 1) return;
      const tab = e.target.closest('.tab');
      if (tab) { e.preventDefault(); closeTab(Number(tab.dataset.tabId)); }
    });
    $('btn-new-tab').addEventListener('click', newTab);

    // toolbar
    $('btn-run').addEventListener('click', startRun);
    $('btn-debug').addEventListener('click', startDebug);
    $('btn-continue').addEventListener('click', continueDebug);
    $('btn-step').addEventListener('click', stepDebug);
    $('btn-stop').addEventListener('click', () => stopExecution({ quiet: false }));
    $('btn-build').addEventListener('click', buildActive);
    $('btn-toggle-bp').addEventListener('click', toggleCurrentBreakpoint);
    $('btn-quick-save').addEventListener('click', saveActive);

    // inspector format / settings (inspector handles its own controls)
    inspector = new InspectorUI({
      format: state.settings.memFormat,
      onFormatChange: (format) => {
        state.settings.memFormat = format;
        $('setting-mem-format').value = format;
        saveSettings();
      }
    });

    // console
    document.querySelectorAll('.console-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('console-panel').classList.remove('is-collapsed');
        $('btn-toggle-console').classList.remove('is-open');
        setConsoleTab(btn.dataset.consoleTab);
      });
    });
    $('btn-toggle-console').addEventListener('click', () => {
      const panel = $('console-panel');
      const collapsed = panel.classList.toggle('is-collapsed');
      $('btn-toggle-console').classList.toggle('is-open', collapsed);
    });
    $('btn-clear-console').addEventListener('click', clearActiveConsole);
    $('btn-send').addEventListener('click', sendInput);
    $('btn-eof').addEventListener('click', sendEOF);
    $('input-field').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); sendInput(); }
      if (e.key === 'Escape') e.target.blur();
    });
    $('problems-list').addEventListener('click', (e) => {
      const row = e.target.closest('[data-problem-index]');
      if (!row) return;
      const diag = state.diagnostics[Number(row.dataset.problemIndex)];
      if (!diag) return;
      editor.revealLine(diag.line, diag.column || 1);
      editor.focus();
    });
    $('status-problem').addEventListener('click', () => openConsole('problems'));
    $('status-cursor').addEventListener('click', () => {
      if (!editor) return;
      editor.focus();
      const c = editor.getCursor();
      editor.revealLine(c.line, c.column);
    });

    // modals
    $('btn-close-tutorial').addEventListener('click', closeModal);
    $('btn-close-about').addEventListener('click', closeModal);
    $('btn-about-close-2').addEventListener('click', closeModal);
    $('btn-open-about').addEventListener('click', openAbout);
    $('btn-close-build').addEventListener('click', closeModal);
    ['tutorial-modal', 'about-modal', 'build-modal'].forEach((id) => {
      $(id).addEventListener('mousedown', (e) => { if (e.target === $(id)) closeModal(); });
    });
    $('tutorial-toc').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-toc-id]');
      if (!btn) return;
      const el = document.getElementById(btn.dataset.tocId);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveToc(btn.dataset.tocId);
    });
    $('tutorial-content').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-doc-action]');
      if (!btn) return;
      const action = btn.dataset.docAction;
      if (action === 'open-example') {
        closeModal();
        const hello = state.examples.find((x) => x.id === 'hello-world') || state.examples[0];
        if (hello) openExample(hello.id);
      } else if (action === 'open-tutorial') {
        openDocModal(docFileName('tutorial'), 0);
      }
    });
    $('tutorial-content').addEventListener('scroll', () => {
      if (state.activeModal !== 'tutorial') return;
      const container = $('tutorial-content');
      const heads = Array.from(container.querySelectorAll('h2[id]'));
      if (!heads.length) return;
      const top = container.getBoundingClientRect().top + 92;
      let current = heads[0];
      for (const h of heads) {
        if (h.getBoundingClientRect().top <= top) current = h;
        else break;
      }
      setActiveToc(current.id);
    }, { passive: true });
    $('btn-build-reveal').addEventListener('click', () => {
      if (state.lastBuild && state.lastBuild.outputPath) api.build.reveal(state.lastBuild.outputPath);
    });
    $('btn-build-again').addEventListener('click', () => {
      closeModal();
      buildActive();
    });

    // splitter
    const splitter = $('splitter');
    splitter.addEventListener('mousedown', (e) => {
      draggingSplitter = true;
      const inspectorEl = $('inspector');
      const startX = e.clientX;
      const startW = inspectorEl.getBoundingClientRect().width;
      splitter.classList.add('is-dragging');
      document.body.style.cursor = 'col-resize';
      const onMove = (ev) => {
        if (!draggingSplitter) return;
        const w = Math.max(300, Math.min(520, startW + (startX - ev.clientX)));
        document.documentElement.style.setProperty('--inspector-w', w + 'px');
      };
      const onUp = () => {
        if (!draggingSplitter) return;
        draggingSplitter = false;
        splitter.classList.remove('is-dragging');
        document.body.style.cursor = '';
        const w = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--inspector-w'), 10);
        if (Number.isFinite(w)) { state.settings.inspectorWidth = w; saveSettings(); }
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      e.preventDefault();
    });

    // global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.activeModal) { e.preventDefault(); closeModal(); return; }
      if (state.activeModal) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key;
      if (key === 'F5' && !e.shiftKey) {
        if (e.defaultPrevented) return;
        e.preventDefault();
        if (state.session.active && state.session.mode === 'debug') continueDebug();
        else if (!state.session.active) startDebug();
        return;
      }
      if (key === 'F5' && e.shiftKey) {
        e.preventDefault();
        if (state.session.active) stopExecution({ quiet: false });
        return;
      }
      if (key === 'F6' || (ctrl && key === 'Enter')) {
        e.preventDefault();
        if (state.session.active) toast('当前有程序正在运行或等待输入，请先停止（Shift+F5）。', 'warn');
        else startRun();
        return;
      }
      if (key === 'F10') { e.preventDefault(); stepDebug(); return; }
      if (key === 'F9') {
        if (e.defaultPrevented) return;
        e.preventDefault();
        toggleCurrentBreakpoint();
        return;
      }
      if (ctrl && key.toLowerCase() === 's') { e.preventDefault(); saveActive(); return; }
      if (ctrl && key.toLowerCase() === 'n' && !e.shiftKey) { e.preventDefault(); newTab(); return; }
      if (ctrl && key.toLowerCase() === 'o') { e.preventDefault(); openFilesDialog(); return; }
      if (ctrl && key.toLowerCase() === 'b') { e.preventDefault(); buildActive(); return; }
      if (ctrl && key.toLowerCase() === 'w') { e.preventDefault(); if (state.activeId != null) closeTab(state.activeId); return; }
    });
  }

  // ====================================================================== boot
  async function init() {
    hydrateIcons(document);
    initActivityIcons();
    bindWindowControls();
    loadSettings();
    terminalOutputEl = $('terminal-output');
    editor = new CodeEditor($('editor'), {
      onChange: handleEditorChange,
      onCursor: handleCursor,
      onToggleBreakpoint: (line) => toggleBreakpoint(line)
    });
    bindUI(); // constructs inspector before settings controls are bound
    bindSettings();
    clearTerminalDisplay();
    renderExampleGallery();
    renderQuickExamples();
    renderProblems();
    clearTerminalDisplay();
    renderBuildLog();
    renderWorkspaceTree();
    switchSidebar('files');

    api.app.info().then((info) => { appInfo = info; }).catch(() => {});
    if (api.app.setLanguage) api.app.setLanguage(I18N.lang).catch(() => {});

    await loadExamples();
    renderQuickExamples();
    renderExampleGallery();
    const hello = state.examples.find((x) => x.id === 'hello-world') || state.examples[0];
    if (hello) {
      openExample(hello.id, { initial: true });
    } else {
      const fallback = makeTab({
        name: tr('未命名.bfpp', 'Untitled.bfpp'),
        content: tr(
          '++++++++++>[>++++++++++<-]>+.\n# 内存声明后，用 > 让指针进入数组；这段程序会输出字符 e。\n',
          '++++++++++>[>++++++++++<-]>+.\n# After declaring memory, use > to enter the array. This program prints e.\n'
        )
      });
      state.tabs.push(fallback);
      activateTab(fallback.id, { focus: true });
    }
    // ensure inspector respects the loaded setting
    inspector.setFormat(state.settings.memFormat);
    applySettings(false);
    updateTitleAndTabs();
    updateRunUI();
    renderExampleGallery();
    renderQuickExamples();
    renderWorkspaceTree();
    setTimeout(() => { if (editor) editor.focus(); }, 40);
  }

  window.addEventListener('DOMContentLoaded', () => {
    init().catch((err) => {
      const el = $('terminal-output');
      if (el) el.textContent = tr('IDE 启动失败：', 'IDE failed to start: ') + (err && err.stack ? err.stack : err);
    });
  });
})();
