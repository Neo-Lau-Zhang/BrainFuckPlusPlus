/*
 * BF++ Studio — bilingual presentation layer (简体中文 / English).
 *
 * The controller keeps a single source of truth in Chinese.  This module
 * translates visible DOM text and user-facing attributes in place, remembers
 * the original strings, and can switch the whole interface back and forth
 * without reloading or losing editor state.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'bfpp-studio-language';
  const SUPPORTED = ['zh', 'en'];
  const listeners = new Set();
  const missing = new Set();
  const textRecords = new WeakMap();
  const attrRecords = new WeakMap();
  const ATTRS = ['title', 'placeholder', 'aria-label', 'data-tip'];
  const SKIP_SELECTOR = '.term-output, [data-i18n-ignore], script, style';

  let language = 'zh';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (SUPPORTED.includes(saved)) language = saved;
  } catch (_) { /* private mode */ }

  const PHRASES = {
    // Shell / title bar / activity rail
    '未命名.bfpp': 'Untitled.bfpp',
    '未保存': 'Unsaved',
    '最小化': 'Minimize',
    '最大化 / 还原': 'Maximize / Restore',
    '最大化或还原': 'Maximize / Restore',
    '关闭': 'Close',
    '主导航': 'Main navigation',
    '资源管理器': 'Explorer',
    '示例项目': 'Examples',
    '学习中心': 'Learn',
    '设置': 'Settings',
    '关于 BF++ Studio': 'About BF++ Studio',
    '折叠侧栏': 'Collapse sidebar',
    '打开文件夹': 'Open Folder',
    '新建': 'New',
    '工作区': 'Workspace',
    '刷新工作区': 'Refresh workspace',
    '查看全部': 'View all',
    '默认值': 'Default',
    '草稿': 'Draft',
    '本地文件': 'Local file',
    '示例项目 / ': 'Examples / ',
    '浏览工作区': 'Browse workspace',

    // Files sidebar
    '从经典程序到函数与递归，每一个示例都可以直接运行，或者编译为独立 EXE。': 'From classic programs to functions and recursion, every example runs instantly or compiles to a standalone EXE.',
    '十分钟，': 'Learn BrainFuck++',
    '学会 BrainFuck++': 'in 10 minutes',
    '从内存声明到自定义函数，再到一步步调试你的第一个程序。': 'From memory declarations to custom functions, and step-by-step debugging of your first program.',
    '打开完整教程': 'Open Full Tutorial',
    '快速参考': 'Quick Reference',
    '语言速览': 'Language at a Glance',
    '一段最小程序的结构': 'Anatomy of a minimal program',
    '内存模型': 'Memory Model',
    '为什么开头要写 ++++++++>': 'Why start with ++++++++>',
    '函数': 'Functions',
    '定义、调用与共享数组': 'Definitions, calls, and shared memory',
    '指令与错误': 'Instructions & Errors',
    '八种指令与常见报错': 'The eight instructions and common errors',
    '编译为 EXE': 'Compile to EXE',
    '把程序分享给任何人': 'Share your program with anyone',
    '文档': 'Documentation',
    '语言参考手册': 'Language Reference',
    '项目 README': 'Project README',
    '快速开始与构建说明': 'Quick start and build guide',
    '还没有打开工作区': 'No workspace open',
    '选择一个本地文件夹，': 'Choose a local folder',
    '在这里浏览和编辑 .bfpp 文件。': 'to browse and edit .bfpp files here.',
    '这个工作区还是空的': 'This workspace is empty',
    '没有找到 .bfpp 源文件。': 'No .bfpp source files found.',
    '新建一个文件，开始编写程序。': 'Create a file and start coding.',
    '新建文件': 'New File',
    '关闭标签页': 'Close tab',
    '无法读取工作区': 'Unable to read workspace',
    '尚未打开工作区文件夹': 'No workspace folder is open yet',
    '工作区已刷新': 'Workspace refreshed',
    '无法读取文件': 'Unable to read file',
    '保存失败': 'Save failed',
    '示例暂时不可用': 'Examples are temporarily unavailable',
    '请检查安装目录是否完整。': 'Check that the installation is complete.',
    '找不到这个示例': 'Example not found',

    // Settings
    '编辑器': 'Editor',
    '字体大小': 'Font size',
    '内存显示格式': 'Memory display format',
    '十进制': 'Decimal',
    '十六进制': 'Hexadecimal',
    'ASCII 字符': 'ASCII character',
    '调试器': 'Debugger',
    '单次连续运行步数上限': 'Max steps per run',
    '用于防止死循环卡住界面。停止后可继续运行或单步继续。': 'Prevents infinite loops from freezing the UI. You can continue or step through after a pause.',
    '关于': 'About',
    'BrainFuck++ 的离线 IDE、调试器与原生编译器。': 'The offline IDE, debugger, and native compiler for BrainFuck++.',
    '本地模式 · 无需联网': 'Local mode · No network needed',
    '界面语言': 'Interface language',
    '跟随系统': 'Follow system',
    '选择应用与教程语言': 'App and tutorial language',
    '简体中文': 'Simplified Chinese',
    '即时切换界面语言、示例注释与教程文档，无需重新启动。': 'Switch the interface language, example comments, and tutorial documents instantly — no restart needed.',

    // Tabs / toolbar / editor chrome
    '新建文件 (Ctrl+N)': 'New file (Ctrl+N)',
    '本地工作区': 'Local workspace',
    '运行': 'Run',
    '运行: 从头执行程序 (F6)': 'Run: execute from the start (F6)',
    '调试': 'Debug',
    '调试: 在入口处暂停并检查内存 (F5)': 'Debug: pause at entry and inspect memory (F5)',
    '继续': 'Continue',
    '继续运行到下一个断点 (F5)': 'Continue to next breakpoint (F5)',
    '单步': 'Step',
    '单步执行一条指令 (F10)': 'Step one instruction (F10)',
    '停止': 'Stop',
    '停止调试 (Shift+F5)': 'Stop debugging (Shift+F5)',
    '编译为原生 Windows 可执行文件 (Ctrl+B)': 'Compile to a native Windows executable (Ctrl+B)',
    '就绪': 'Ready',
    '在当前行切换断点 (F9)': 'Toggle breakpoint on current line (F9)',
    '断点': 'Breakpoint',
    '保存 (Ctrl+S)': 'Save (Ctrl+S)',
    '保存': 'Save',
    '算术': 'Arithmetic',
    '指针': 'Pointer',
    '循环': 'Loops',
    '输入输出': 'I/O',
    '注释': 'Comment',
    '点击行号设置断点': 'Click a line number to set a breakpoint',
    '行号与断点': 'Line numbers and breakpoints',
    'BF++ 源代码编辑器': 'BF++ source code editor',
    '拖动调整检查器宽度': 'Drag to resize inspector',

    // Inspector
    '内存检查器': 'Memory Inspector',
    '空闲': 'Idle',
    '指针标量': 'Pointer scalar',
    '等待载入程序': 'Waiting for program',
    '当前指针': 'Current pointer',
    '指针在数组内': 'Pointer in array',
    '等待进入数组': 'Waiting to enter array',
    '内存视图': 'Memory View',
    '跟随指针': 'Follow pointer',
    '回到指针': 'Back to pointer',
    '上一页': 'Previous page',
    '下一页': 'Next page',
    '调用栈': 'Call Stack',
    '运行统计': 'Runtime Stats',
    '已执行指令': 'Instructions executed',
    '输出字节': 'Output bytes',
    '调用深度': 'Call depth',
    '内存单元': 'Memory cells',
    '入口': 'Entry',
    '尚未开始调试': 'Not debugging yet',
    '调用栈为空': 'Call stack is empty',
    '不可打印': 'Non-printable',
    '运行或调试程序后，这里会实时显示指针所指单元的标量值。': 'Run or debug a program to see the scalar value at the pointer here in real time.',
    '指针位于第 -1 格（数组之前）。执行第一条 > 后进入单元格 0。': 'The pointer is at cell -1 (before the array). The first > moves it into cell 0.',

    // Console / status bar
    '终端': 'Terminal',
    '问题': 'Problems',
    '构建输出': 'Build Output',
    '清空当前面板': 'Clear current panel',
    '清空终端输出': 'Clear terminal output',
    '清空构建日志': 'Clear build log',
    '刷新问题列表': 'Refresh problems',
    '折叠 / 展开面板': 'Collapse / expand panel',
    '运行到 , 指令时，可在这里输入并发送…': 'When execution reaches a , instruction, type input here and send…',
    '程序正在等待输入，输入后按 Enter 发送…': 'The program is waiting for input. Type and press Enter to send…',
    '发送': 'Send',
    '向程序发送 EOF（输入结束）': 'Send EOF (end of input) to the program',
    '尚未载入程序': 'No program loaded',
    '语法未通过': 'Syntax error',
    '无法读取工作区': 'Unable to read workspace',
    'F5 调试 · F6 运行 · F10 单步': 'F5 Debug · F6 Run · F10 Step',
    '跳转行 / 列': 'Go to line / column',
    '行': 'Line',
    '列': 'Col',
    '没有发现问题': 'No problems found',
    '语法检查通过，可以按 F6 运行或编译为 EXE。': 'Syntax check passed. Press F6 to run or compile to EXE.',
    '未调用': 'Unused',
    '程序输出会显示在这里。按 F6 运行，或按 F5 开始调试。': 'Program output appears here. Press F6 to run, or F5 to start debugging.',
    '⏎（空行）': '⏎ (empty line)',
    '编译日志会显示在这里。点击工具栏中的“编译为 EXE”开始一次原生构建。': 'Build logs appear here. Click “Compile to EXE” in the toolbar to start a native build.',

    // Runtime states, toasts and terminal log lines
    '运行中': 'Running',
    '等待输入': 'Waiting for input',
    '已暂停': 'Paused',
    '调试暂停': 'Debug paused',
    '已完成': 'Completed',
    '程序正常结束': 'Program finished',
    '运行错误': 'Runtime error',
    '运行时错误': 'Runtime error',
    '已停止': 'Stopped',
    '已达上限': 'Limit reached',
    '语法错误': 'Syntax error',
    '已结束': 'Finished',
    '程序输出会显示在这里。按 F6 运行，或按 F5 开始调试。': 'Program output appears here. Press F6 to run, or F5 to start debugging.',
    '已停止当前程序': 'Program stopped',
    '已停止执行，可继续检查当前内存快照。': 'Execution stopped. You can keep inspecting the current memory snapshot.',
    '当前有程序正在运行或等待输入，请先停止（Shift+F5）。': 'A program is running or waiting for input. Stop it first (Shift+F5).',
    '无法运行：请先修复语法错误': 'Cannot run: fix the syntax errors first',
    '无法调试：请先修复语法错误': 'Cannot debug: fix the syntax errors first',
    '调试会话已启动 · 在入口处暂停，尚未执行任何指令': 'Debug session started · Paused at entry, no instructions executed yet',
    '按 F10 单步执行 · 按 F5 继续到下一个断点 · 按 F9 在当前行切换断点': 'F10 Step · F5 Continue to next breakpoint · F9 Toggle breakpoint on current line',
    '程序正在等待输入，请在下方输入框输入内容并按 Enter 发送。': 'The program is waiting for input. Type in the box below and press Enter to send it.',
    '已达到运行步数上限，程序已暂停。': 'Step limit reached. The program is paused.',
    'EOF · 输入结束，后续输入字节按 0 处理': 'EOF · End of input; further input bytes are read as 0',
    '终端已清空。': 'Terminal cleared.',
    '单次连续运行上限：': 'Max steps per run: ',
    '已打开工作区：': 'Workspace opened: ',
    '无法编译：请先修复语法错误': 'Cannot compile: fix the syntax errors first',
    '构建已取消：请先修复“问题”面板中的语法错误。': 'Build canceled: fix the syntax errors in the Problems panel first.',
    '已取消构建，未生成文件。': 'Build canceled. No file was generated.',
    '校验函数调用目标与循环配对': 'Validate call targets and loop pairing',
    '未生成可执行文件。': 'No executable was generated.',
    '构建成功：': 'Build succeeded: ',
    '编译失败：': 'Compilation failed: ',
    '构建异常：': 'Build error: ',
    '构建失败：': 'Build failed: ',
    '目标位置不存在。': 'The target no longer exists.',
    '只能打开本地 .bfpp 源文件。': 'Only local .bfpp source files can be opened.',
    '未找到可用的示例。': 'No examples were available.',
    '无法加载文档': 'Unable to load the document',
    '正在加载文档…': 'Loading document…',
    '读取失败': 'Read failed',
    '已打开示例：': 'Example opened: ',
    '运行 ': 'Run ',
    '未定义': 'Undefined',
    '内存声明缺少入口 >。': 'Memory declaration is missing the entry >.',

    // Documentation chrome
    'BrainFuck++ 教程': 'BrainFuck++ Tutorial',
    '关闭教程': 'Close tutorial',
    '约 12 分钟': 'About 12 min',
    '教程目录': 'Tutorial contents',
    '目录 · CONTENTS': 'CONTENTS',
    '小提示': 'Quick tip',
    '教程与 IDE 完全离线。按 F6 运行示例，按 F5 进入调试器，点击行号即可设置断点。': 'The tutorial and IDE work completely offline. Press F6 to run an example, F5 to open the debugger, or click a line number to set a breakpoint.',
    '回到语言教程': 'Back to Language Tutorial',
    '打开 Hello World 示例': 'Open Hello World Example',
    '继续阅读 · 掌握 BrainFuck++ 语法': 'Continue reading · Master BrainFuck++ syntax',
    '下一步 · 亲手运行你的第一个程序': 'Next · Run your first program',
    '从零开始': 'Start from zero',
    'BF++ 原生语法': 'Native BF++ syntax',
    '可视化调试': 'Visual debugging',
    '18 KB 独立 EXE': '18 KB standalone EXE',
    '精心设计的界面': 'Carefully crafted UI',
    '内存可视化': 'Memory visualization',
    '原生 EXE 编译器': 'Native EXE compiler',
    '完全离线': 'Fully offline',
    'BrainFuck++ 语言教程': 'The BrainFuck++ Language',
    '一个为 BrainFuck++ 语言打造的现代 IDE：语法高亮编辑器、可暂停与单步的内存可视化调试器、原生 Windows EXE 编译器，以及完整的中英文教程。': 'A modern IDE for BrainFuck++: a syntax-highlighted editor, a pausable and steppable visual memory debugger, a native Windows EXE compiler, and a complete bilingual tutorial.',
    '从 N 个 + 开始，亲手构建、调试并编译你的第一个 BrainFuck++ 程序。这份指南覆盖内存模型、函数、八种指令、调试器与原生 EXE 构建。': 'Start with N + signs and build, debug, and compile your first BrainFuck++ program. This guide covers the memory model, functions, the eight instructions, the debugger, and native EXE builds.',
    '指令 ': 'IP ',
    '· 调用自 L': ' · called from L',

    // About modal
    '为 BrainFuck++ 打造的现代 IDE': 'The modern IDE built for BrainFuck++',
    '纯离线运行。内置语法高亮编辑器、可视化内存调试器、原生 Windows EXE 编译器与完整中英文教程。所有代码都在你的电脑上。': 'Fully offline. A syntax-highlighted editor, visual memory debugger, native Windows EXE compiler, and complete bilingual tutorials. All of your code stays on your computer.',
    '原生 EXE': 'Native EXE',
    '双语教程': 'Bilingual tutorials',
    '本地离线': 'Local & offline',
    '开始编码': 'Start Coding',

    // Build success modal
    '构建成功': 'Build succeeded',
    '原生可执行文件已生成': 'Native executable created',
    '程序已编译并封装为独立的 Windows x64 可执行文件，无需安装任何运行环境。': 'Your program was compiled and packaged as a standalone Windows x64 executable. No runtime needs to be installed.',
    '文件大小': 'File size',
    '函数数量': 'Functions',
    '编译耗时': 'Build time',
    '打开所在文件夹': 'Open Folder',
    '再构建一次': 'Build Again'
  };

  // Dynamic strings.  Earlier rules are more specific.
  const RULES = [
    [/^未命名-(\d+)\.bfpp$/, (m) => 'Untitled-' + m[1] + '.bfpp'],
    [/^示例项目 \/ (.+)$/, (m) => 'Examples / ' + m[1]],
    [/^关闭 (.+)$/, (m) => 'Close ' + m[1]],
    [/^工作区 · (.*)$/, (m) => m[1] ? 'Workspace · ' + m[1] : 'Workspace'],
    [/^已打开工作区：(.+)（(\d+) 个文件）$/, (m) => 'Workspace opened: ' + m[1] + ' (' + m[2] + ' files)'],
    [/^已打开工作区：(.+)$/, (m) => 'Workspace opened: ' + m[1]],
    [/^打开文件夹失败：(.+)$/, (m) => 'Failed to open folder: ' + trCore(m[1])],
    [/^打开文件失败：(.+)$/, (m) => 'Failed to open file: ' + trCore(m[1])],
    [/^读取文件失败：(.+)$/, (m) => 'Failed to read file: ' + trCore(m[1])],
    [/^保存失败：(.+)$/, (m) => 'Save failed: ' + trCore(m[1])],
    [/^已保存 (.+)$/, (m) => 'Saved ' + m[1]],
    [/^找不到这个示例$/, () => 'Example not found'],
    [/^已打开示例：(.+)$/, (m) => 'Example opened: ' + m[1]],
    [/^函数 "(.+)" 已定义，但从未从 main 中被调用。$/, (m) => 'Function "' + m[1] + '" is defined but never called from main.'],
    [/^第 (\d+) 行：(.*)$/, (m) => 'Line ' + m[1] + ': ' + trCore(m[2])],
    [/^第 (\d+) 行，第 (\d+) 列$/, (m) => 'Line ' + m[1] + ', column ' + m[2]],
    [/^在当前行切换断点 \(F9\) · 当前文件共 (\d+) 个断点$/, (m) => 'Toggle breakpoint on current line (F9) · ' + m[1] + ' breakpoint(s) in this file'],
    [/^已暂停 · 命中第 (\d+) 行断点$/, (m) => 'Paused · Breakpoint hit at line ' + m[1]],
    [/^已暂停 · 达到步数上限$/, () => 'Paused · Step limit reached'],
    [/^已暂停 · 入口$/, () => 'Paused · Entry'],
    [/^已暂停 · 单步$/, () => 'Paused · Step'],
    [/^内存 ([\d,]+) 单元$/, (m) => m[1] + ' memory cells'],
    [/^([\d,]+) 个函数$/, (m) => m[1] + ' function(s)'],
    [/^([\d,]+) 步$/, (m) => m[1] + ' steps'],
    [/^单次连续运行上限：([\d,]+) 步$/, (m) => 'Max steps per run: ' + m[1] + ' steps'],
    [/^运行 (.+) · (\d+) 个内存单元 · (\d+) 个函数$/, (m) => 'Run ' + m[1] + ' · ' + m[2] + ' memory cells · ' + m[3] + ' functions'],
    [/^程序正常结束 · 已执行 ([\d,]+) 步 · 输出 (\d+) 字节$/, (m) => 'Program finished · ' + m[1] + ' steps executed · ' + m[2] + ' bytes output'],
    [/^IDE 内部错误：(.+)$/, (m) => 'IDE internal error: ' + m[1]],
    [/^命中断点 · 已暂停在第 (\d+) 行 · 函数 (.+) · 可单步或继续。$/, (m) => 'Breakpoint hit · Paused at line ' + m[1] + ' · function ' + m[2] + ' · Step or continue.'],
    [/^已执行 ([\d,]+) 步，达到单次调试上限，已暂停。按继续可再运行一段。$/, (m) => 'Executed ' + m[1] + ' steps and reached the debug step limit. Paused. Press Continue to run another segment.'],
    [/^已达到单次运行步数上限（([\d,]+) 步），程序已暂停。可在设置中提高上限，或按 F5 调试并逐步检查内存。$/, (m) => 'Reached the single-run step limit (' + m[1] + ' steps). The program is paused. Raise the limit in Settings, or press F5 to debug and inspect memory step by step.'],
    [/^已打开工作区：(.+)$/, (m) => 'Workspace opened: ' + m[1]],
    [/^开始编译 (.+) → Windows x64 原生可执行文件$/, (m) => 'Building ' + m[1] + ' → native Windows x64 executable'],
    [/^语法错误 \[ (.+) \] · 第 (\d+) 行，第 (\d+) 列 · (.*)$/, (m) => 'Syntax error [ ' + m[1] + ' ] · line ' + m[2] + ', column ' + m[3] + ' · ' + trCore(m[4])],
    [/^构建失败 \[ (.+) \] · (.*)$/, (m) => 'Build failed [ ' + m[1] + ' ] · ' + trCore(m[2])],
    [/^构建异常：(.+)$/, (m) => 'Build error: ' + trCore(m[1])],
    [/^编译失败：(.+)$/, (m) => 'Compilation failed: ' + trCore(m[1])],
    [/^构建成功：(.+)$/, (m) => 'Build succeeded: ' + m[1]],
    [/^语法解析通过 · ([\d,]+) 个内存单元 · (\d+) 个函数 · ([\d,]+) 条源指令$/, (m) => 'Syntax check passed · ' + m[1] + ' memory cells · ' + m[2] + ' functions · ' + m[3] + ' source instructions'],
    [/^生成原生机器码 · 寄存器机后端 · ([\d,]+) 字节代码段 · 折叠 ([\d,]+) 条指令$/, (m) => 'Generate native machine code · register-machine backend · ' + m[1] + ' bytes of code · ' + m[2] + ' instructions folded'],
    [/^封装 PE32\+（x64）可执行文件 · 内嵌独立运行时 ([\d,]+) 字节$/, (m) => 'Package PE32+ (x64) executable · embedded standalone runtime: ' + m[1] + ' bytes'],
    [/^(\d+)–(\d+) \/ (\d+) 格$/, (m) => m[1] + '–' + m[2] + ' / ' + m[3] + ' cells'],
    [/^— \/ — 格$/, () => '— / — cells'],
    [/^内存指针落在第 (\d+) 格，当前值 (\d+)（无符号 8 位）$/, (m) => 'Memory pointer is at cell ' + m[1] + ', current value ' + m[2] + ' (unsigned 8-bit)'],
    [/^单元格 (\d+) · 十进制 (\d+) · 0x([0-9A-Fa-f]+) · 二进制 ([01]+)$/, (m) => 'Cell ' + m[1] + ' · decimal ' + m[2] + ' · 0x' + m[3] + ' · binary ' + m[4]],
    [/^指令 (\d+)(?: · 调用自 L(\d+))?$/, (m) => 'IP ' + m[1] + (m[2] ? ' · called from L' + m[2] : '')],
    [/^ · 第 (\d+) 行，第 (\d+) 列(?: · 函数 (.+))?$/, (m) => ' · line ' + m[1] + ', column ' + m[2] + (m[3] ? ' · function ' + m[3] : '')],
    [/^IDE 启动失败：(.+)$/, (m) => 'IDE failed to start: ' + m[1]],
    [/^正在加载文档…$/, () => 'Loading document…'],
    [/^读取失败$/, () => 'Read failed']
  ];

  // Used only to translate dictionary hints embedded inside larger log lines.
  const FRAGMENT_KEYS = Object.keys(PHRASES)
    .filter((key) => /[\u3400-\u9fff]/.test(key) && key.length >= 4)
    .sort((a, b) => b.length - a.length);
  const HAN = /[\u3400-\u9fff]/;

  function trCore(text) {
    if (!text || !HAN.test(text)) return text;
    if (Object.prototype.hasOwnProperty.call(PHRASES, text)) return PHRASES[text];
    for (const [pattern, replacement] of RULES) {
      const match = pattern.exec(text);
      if (match) return typeof replacement === 'function' ? replacement(match) : text.replace(pattern, replacement);
    }
    let out = text;
    for (const key of FRAGMENT_KEYS) {
      if (out.includes(key)) out = out.split(key).join(PHRASES[key]);
    }
    if (HAN.test(out)) missing.add(text);
    return out;
  }

  function tr(text) {
    if (typeof text !== 'string' || !text || !HAN.test(text)) return text;
    const lead = (text.match(/^\s*/) || [''])[0];
    const trail = (text.match(/\s*$/) || [''])[0];
    const end = text.length - trail.length;
    if (lead.length >= end) return text;
    return lead + trCore(text.slice(lead.length, end)) + trail;
  }

  function isSkipped(node) {
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    return !!(el && el.closest && el.closest(SKIP_SELECTOR));
  }

  function processText(node) {
    if (!node || node.nodeType !== 3 || isSkipped(node)) return;
    const current = node.nodeValue;
    if (language !== 'en') {
      const rec = textRecords.get(node);
      if (rec && current === rec.translated && current !== rec.source) node.nodeValue = rec.source;
      return;
    }
    if (!current || !HAN.test(current) && !textRecords.has(node)) return;
    let rec = textRecords.get(node);
    if (!rec || current !== rec.translated) {
      rec = { source: current, translated: tr(current) };
      textRecords.set(node, rec);
    }
    const desired = language === 'en' ? rec.translated : rec.source;
    if (current !== desired) node.nodeValue = desired;
  }

  function processAttrs(el) {
    if (!el || el.nodeType !== 1 || isSkipped(el)) return;
    for (const attr of ATTRS) {
      if (!el.hasAttribute(attr)) continue;
      const current = el.getAttribute(attr);
      let map = attrRecords.get(el);
      if (language !== 'en') {
        const rec = map && map.get(attr);
        if (rec && current === rec.translated && current !== rec.source) el.setAttribute(attr, rec.source);
        continue;
      }
      if (!map) { map = new Map(); attrRecords.set(el, map); }
      let rec = map.get(attr);
      if (!rec || current !== rec.translated) {
        rec = { source: current, translated: tr(current) };
        map.set(attr, rec);
      }
      const desired = language === 'en' ? rec.translated : rec.source;
      if (current !== desired) el.setAttribute(attr, desired);
    }
  }

  function processElement(el) {
    if (!el || el.nodeType !== 1 || isSkipped(el)) return;
    processAttrs(el);
    for (let child = el.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 3) processText(child);
      else if (child.nodeType === 1) processElement(child);
    }
  }

  let observer = null;
  function startObserver() {
    if (observer || typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach((node) => {
            if (node.nodeType === 3) processText(node);
            else if (node.nodeType === 1) processElement(node);
          });
        } else if (m.type === 'characterData') {
          processText(m.target);
        } else if (m.type === 'attributes') {
          processAttrs(m.target);
        }
      }
    });
    observer.observe(document.documentElement, {
      subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: ATTRS
    });
  }

  function apply(root) {
    if (root && root.nodeType === 3) processText(root);
    else if (root && root.nodeType === 1) processElement(root);
    else if (document.body) processElement(document.body);
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
  }

  function setLanguage(next) {
    if (!SUPPORTED.includes(next) || next === language) return language;
    language = next;
    try { localStorage.setItem(STORAGE_KEY, language); } catch (_) { /* ignore */ }
    apply(document.body);
    listeners.forEach((fn) => { try { fn(language); } catch (err) { console.error(err); } });
    return language;
  }

  function onLanguageChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  // Public helper for app.js: pick the localized variant of a data record.
  function pick(zh, en) {
    return language === 'en' && en != null ? en : zh;
  }

  function localizeExample(item) {
    if (!item) return item;
    if (language !== 'en') return item;
    const copy = Object.assign({}, item, {
      title: item.title_en || item.title,
      subtitle: item.subtitle_en || item.subtitle,
      description: item.description_en || item.description,
      difficulty: item.difficulty_en || item.difficulty,
      tags: item.tags_en || item.tags,
      source: item.source_en != null ? item.source_en : item.source,
      file: item.file_en || item.file
    });
    return copy;
  }

  window.BFPP_I18N = {
    get lang() { return language; },
    get missing() { return Array.from(missing); },
    supported: SUPPORTED,
    t: tr,
    pick,
    setLanguage,
    onLanguageChange,
    localizeExample,
    apply,
    startObserver,
    translateAll() { apply(document.body); },
    _trCore: trCore
  };

  startObserver();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => apply(document.body), { once: true });
  } else {
    apply(document.body);
  }
})();
