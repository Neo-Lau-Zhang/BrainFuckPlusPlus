[English](README.en.md) | 简体中文

<p align="center">
  <img src="build/icon.png" width="112" alt="BF++ Studio 应用图标">
</p>

<h1 align="center">BF++ Studio</h1>

<p align="center">
  <strong>为 BrainFuck++ 打造的高颜值 IDE</strong><br>
  显式内存声明 · 可复用函数 · 实时内存可视化 · 一键编译原生 Windows EXE
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-1.1.0-7c3aed?style=for-the-badge&logo=github&logoColor=white">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%20x64-0284c7?style=for-the-badge&logo=windows11&logoColor=white">
  <img alt="Tests" src="https://img.shields.io/badge/tests-25%20passing-059669?style=for-the-badge&logo=checkmarx&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-d97706?style=for-the-badge">
</p>

<p align="center">
  <img src="docs/screenshots/02-debug.png" width="100%" alt="BF++ Studio 调试界面：断点暂停、指针标量卡片和 16 格内存可视化">
</p>

<p align="center">
  <sub>深色霓虹界面 · 断点调试 · 指针标量卡片 · 实时内存网格 · 原生 EXE 构建 · 离线教程</sub>
</p>

---

## 目录

- [为什么是 BrainFuck++](#为什么是-brainfuck)
- [界面预览](#界面预览)
- [功能亮点](#功能亮点)
- [下载与安装](#下载与安装)
- [快速上手](#快速上手)
- [语言速览](#语言速览)
- [快捷键](#快捷键)
- [命令行工具](#命令行工具)
- [从源码运行与构建](#从源码运行与构建)
- [项目结构](#项目结构)
- [测试](#测试)
- [设计边界](#设计边界)
- [参与贡献](#参与贡献)
- [许可证](#许可证)

## 为什么是 BrainFuck++

**BrainFuck++（BF++）** 保留了经典 Brainfuck 的 8 条指令和“移动指针读写一维内存”的直觉，同时补上了三样让程序真正可读、可复用的能力：

1. **显式内存声明**：数组一开始是空的，大小完全由你在程序开头决定。
2. **函数**：给一段代码起名字，像调用 `void` 函数一样调用，并共享调用者的内存与指针。
3. **注释**：同时支持 `#`、`//` 与 `/* ... */`。

而 **BF++ Studio** 把这一切变成了一件赏心悦目的事：它不只是能运行代码的编辑器，还提供断点、单步、调用栈、指针级内存可视化，以及**不依赖 C 编译器**的 Windows `.exe` 编译能力。

## 界面预览

| 运行 · 实时内存可视化 | 编译 · 原生 Windows EXE |
| :---: | :---: |
| ![运行 Hello World](docs/screenshots/01-run.png) | ![编译成功弹窗](docs/screenshots/03-build.png) |
| **F6 运行**，终端显示输出，右侧同步呈现指针标量与全部 16 个内存单元。 | **Ctrl+B 编译**，无需外部工具链，直接生成可独立运行的 `.exe`。 |

<p align="center">
  <img src="docs/screenshots/04-tutorial.png" width="94%" alt="BF++ Studio 内置的 BrainFuck++ 教程"><br>
  <sub>内置 12 节中文 / 英文教程，断网也能随时查阅。</sub>
</p>

## 功能亮点

### 语言与工具链

- **BrainFuck++ 完整实现**：显式数组声明、严格指针边界、8 位无符号单元、三套注释、列首函数定义与调用、函数前后置、递归调用。
- **一份核心，多端一致**：编辑器里的运行、调试、诊断，命令行工具与编译后的 `.exe` 共用同一套语义。
- **原生 Windows 可执行文件**：把程序编译为紧凑的 x64 PE 文件，面向标准输入/输出，退出码规范，错误写入 `stderr`。双击运行时窗口会停留在 `Press any key to close this window...`，不会一闪而过；在终端、管道或重定向中仍自动退出，适合脚本调用。
- **预编译运行时模板**：内置 `bfpp-runtime.exe`，生成 `.exe` 时无需安装 GCC、Clang 或任何外部编译器。
- **命令行工具**：`check`、`run`、`build` 三个子命令，适合脚本与自动化。

### IDE 体验

- **暗色霓虹视觉**：定制图标、渐变强调色、玻璃质感浮层、精细间距与动效。
- **实时语法诊断**：错误与警告直接出现在“问题”面板和编辑器行内，点击即可跳转。
- **多标签编辑与工作区**：打开文件夹、浏览文件树、保存、另存为，支持未保存状态提示。
- **示例项目**：内置 6 个可直接运行的示例，覆盖 Hello World、乘法字符、字母表、输入回显、函数与递归。
- **集成输入终端**：运行到 `,` 时自动等待输入，可发送文本或 EOF，并在“终端”面板查看输出。
- **构建输出面板**：显示每一步构建日志，完成后弹出美观的构建结果卡片，可一键打开输出目录。
- **中英双语**：工具栏可一键切换简体中文 / English，界面、示例注释、诊断提示与教程同步切换，并会记住你的语言选择，无需重启。
- **离线教程**：完整中文与英文教程内置于应用，并随安装包一起分发，无需联网。

### 可视化调试

- **指针标量卡片**：大号显示当前指针所指单元的值，同时给出 `HEX`、`BIN`、`CHAR` 表示与指针索引。
- **实时内存网格**：展示全部数组单元，当前指针高亮；支持 `DEC` / `HEX` / `ASCII` 显示格式与分页浏览。
- **断点与单步**：点击行号设置断点，`F10` 单步、`F5` 继续、`Shift+F5` 停止。
- **调用栈与运行统计**：查看当前函数链、调用发生的源码行、已执行指令数、输出字节数与调用深度。
- **调试安全阀**：步数上限可调；触顶时程序只是暂停，保留现场以便继续观察，而非直接崩溃。

## 下载与安装

### 系统要求

- Windows 10 / 11 **x64**
- 无需安装 Node.js、Python、GCC 或其他运行时（安装包已包含全部内容）

### 安装步骤

1. 前往 [GitHub Releases](../../releases/latest) 下载最新安装包：
   `BFPlusPlus-Studio-Setup-1.1.0.exe`
2. 双击运行安装程序，按向导选择安装目录。
3. 安装程序会创建 **桌面快捷方式** 与 **开始菜单快捷方式**。
4. 启动 **BF++ Studio**，开箱即用。

> [!NOTE]
> 本项目未购买商业代码签名证书，Windows SmartScreen 可能会提示“未知发布者”。如果你确认安装包来自本仓库的 Releases 页面，可以点击“更多信息 → 仍要运行”。  
> 安装包采用**按用户安装**模式，通常无需管理员权限；也可以选择为所有用户安装。

## 快速上手

1. 启动后会自动打开 Hello World 示例，按 **F6** 即可运行，终端应输出 `Hello World!`。
2. 点击编辑器左侧第 **7** 行的行号设置断点，按 **F5** 开始调试；程序会在断点处暂停，右侧显示当时的内存与指针。
3. 按 **F10** 单步，观察指针标量、内存网格和调用栈的变化。
4. 点击工具栏的 **“编译为 EXE”**（或按 **Ctrl+B**），选择保存位置，即可得到一个可以脱离 IDE 独立运行的 `.exe`。
5. 点击左侧 **“打开完整教程”**，在 IDE 内查看完整的中文或英文语言教程与更多示例。

## 语言速览

### 1. 数组大小由开头的 `+` 声明

数组初始大小为 **0**，必须在程序开头用连续的一串 `+` 声明大小。声明本身不修改任何单元的值：

```bfpp
++++++++          # 声明 8 个内存单元：cell 0 ~ cell 7
>                 # 第一条真正的指令必须是 >，让指针进入 cell 0
++++++++          # 现在才是把 cell 0 的值设为 8
```

如果开头完全没有 `+` 声明，或声明后没有以 `>` 进入数组，解析器会分别报出 `E_NO_MEMORY` / `E_NO_ENTRY` 等错误，并在 IDE 中定位到源码位置。

### 2. 经典指令

| 指令 | 作用 | BF++ 细节 |
| :---: | --- | --- |
| `+` | 当前单元加 1 | 仅声明之后的 `+` 生效；`255 + 1 → 0` |
| `-` | 当前单元减 1 | `0 - 1 → 255` |
| `>` | 指针右移一格 | 不能越过最后一个单元，否则 `E_BOUNDS` |
| `<` | 指针左移一格 | 不能越过 `cell 0`，否则 `E_BOUNDS` |
| `.` | 输出当前单元字节 | 按字节原样输出到标准输出 |
| `,` | 读入一个字节 | 无输入时等待；EOF 写入 `0` |
| `[` | 循环开始 | 当前单元为 `0` 时跳到匹配的 `]` 之后 |
| `]` | 循环结束 | 当前单元非 `0` 时跳回匹配的 `[` 之后 |

### 3. 函数

函数定义的格式如下。**第一个 `[` 必须位于所在行的第一列**，函数名写在 `<` 与 `>` 之间，函数体直到匹配的 `]` 结束：

```bfpp
++++++++          # 8 个单元
>                 # 指针进入 cell 0
printBang         # 调用函数
>                 # 移到 cell 1
printBang         # 再次调用

[<printBang>
  +++++++++++++++++++++++++++++++++.
]
```

上面的程序输出 `!!`。函数可以定义在主程序之前或之后；调用时直接写出函数名。函数没有独立的参数列表和返回值——**当前指针、当前内存数组以及指针所指的值，就是它的“初始对象”**；函数直接共享并修改调用者的内存，返回后不恢复现场。函数支持互相调用与递归。

函数名可使用任意可打印 ASCII 字符（33–126），但以下字符除外：

```text
<  >  +  -  [  ]  ,  .  #  /  以及所有空白字符
```

推荐使用字母、数字和下划线。未定义就调用会得到 `E_UNKNOWN_FUNC`；重复定义得到 `E_DUP_FUNC`。

### 4. 注释

```bfpp
# 井号注释：直到行尾
// 双斜杠注释：直到行尾
/* 块注释：
   可以跨越多行，
   但不能嵌套。 */
```

### 5. 一个完整示例

```bfpp
++++++++          # 声明：8 个 + 号 = 分配 8 个内存单元
>                 # 入口：让指针落到 cell 0
++++++++++        # cell 0 = 10
[>+++++++++<-]    # 循环 10 次，每次让 cell 1 加 9
>.                # 指针移到 cell 1，输出 90 → 大写字母 Z
```

运行结果：

```text
Z
```

想继续深入？请阅读完整的 [BrainFuck++ 中文语言教程](docs/tutorial.md)、[English tutorial](docs/tutorial.en.md)，或在 IDE 中打开内置教程。

## 快捷键

| 操作 | 快捷键 |
| --- | :---: |
| 运行程序 | `F6` |
| 开始调试 / 继续运行 | `F5` |
| 单步执行 | `F10` |
| 停止调试 | `Shift+F5` |
| 在当前行切换断点 | `F9` |
| 编译为 EXE | `Ctrl+B` |

## 命令行工具

仓库内置了与 IDE 共用核心的 CLI（需要 Node.js 22.12+）：

```powershell
# 只做解析与检查
node scripts/bfpp.js check examples/hello-world.bfpp

# 在 BF++ 虚拟机中运行
node scripts/bfpp.js run examples/hello-world.bfpp

# 编译成原生 Windows 可执行文件
node scripts/bfpp.js build examples/hello-world.bfpp -o hello-world.exe
```

使用 `,` 读取输入的程序可以直接接入管道：

```powershell
"BrainFuck++" | node scripts/bfpp.js run examples/echo.bfpp
```

`run` 默认单次步数上限为 10,000,000，可用 `--max-steps <N>` 调整。退出码约定：`0` 成功、`1` 编译或运行时错误、`2` 用法错误、`124` 达到步数上限。

## 从源码运行与构建

### 环境要求

- Windows 10 / 11 x64
- Node.js **22.12 或更新版本**（开发与测试使用 Node.js 26）
- npm（随 Node.js 安装）

### 启动开发版

```powershell
npm install
npm start
```

### 运行测试与界面巡检

```powershell
npm test               # 语言核心 + 原生编译测试（25 项）
npm run screenshots    # 启动真实应用巡检 UI 并重新生成 4 张截图
```

> 如果终端设置了 `ELECTRON_RUN_AS_NODE=1`，请先执行 `Remove-Item Env:ELECTRON_RUN_AS_NODE`，否则 Electron 会以纯 Node 模式启动。

### 重新编译原生运行时

运行时模板的源码位于 `runtime/bfpp-runtime.c`，仓库已包含构建好的 `runtime/bfpp-runtime.exe`。只有修改运行时时才需要重新生成（Windows 下需要 `gcc`）：

```powershell
npm run build:runtime
```

### 打包 Windows 安装包

```powershell
npm run dist            # NSIS 安装包 → dist/BFPlusPlus-Studio-Setup-1.1.0.exe
npm run dist:portable   # 免安装便携版 → dist/BFPlusPlus-Studio-Portable-1.1.0.exe
```

打包由 `electron-builder` 完成，会自动收集 `src/`、`README.md`、`README.en.md`、`docs/`、`runtime/bfpp-runtime.exe`、`examples/` 与图标，生成带安装向导、桌面快捷方式和开始菜单快捷方式的 Windows x64 安装程序。

> [!TIP]
> 如果 `electron-builder` 在下载 Electron 或 NSIS 工具时卡住，可让打包器直接复用 `node_modules/electron/dist`，并使用国内镜像下载其余工具：
>
> ```powershell
> $env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
> $env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
> $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
> npm run dist -- --config.electronDist=node_modules/electron/dist
> ```
>
> 本项目发布的安装包即使用上述配置构建；未配置代码签名证书时会自动跳过签名。

## 项目结构

```text
BrainFuckPlusPlus/
├─ src/
│  ├─ core/
│  │  ├─ bfpp-core.js          # BF++ 解析器、诊断、虚拟机、调试器
│  │  └─ native-compiler.js    # 字节码/载荷生成 + 原生 EXE 封装
│  ├─ main/main.js             # Electron 主进程：窗口、文件、IPC、原生构建
│  ├─ preload/preload.js       # 安全的 contextBridge API
│  └─ renderer/
│     ├─ index.html            # IDE 骨架
│     ├─ css/app.css           # 完整视觉系统
│     └─ js/
│        ├─ app.js             # IDE 状态、运行/调试/构建、文档渲染
│        ├─ editor.js          # 带行号、断点、语法高亮的编辑器
│        ├─ inspector.js       # 指针标量、内存网格、调用栈、统计
│        ├─ i18n.js            # 中英双语界面、示例与提示词翻译层
│        ├─ icons.js           # 内联 SVG 图标
│        └─ markdown.js        # 零依赖 Markdown 渲染器
├─ runtime/
│  ├─ bfpp-runtime.c           # 原生 VM 运行时源码
│  └─ bfpp-runtime.exe         # 预编译模板（18 KB，静态链接）
├─ examples/                   # 6 个 BF++ 示例 + manifest.json
├─ docs/
│  ├─ tutorial.md              # 完整中文语言教程（12 节）
│  ├─ tutorial.en.md           # 完整英文语言教程（12 节）
│  └─ screenshots/             # README 截图（由真实应用生成）
├─ scripts/
│  ├─ bfpp.js                  # check / run / build 命令行工具
│  ├─ build-runtime.js         # 编译运行时模板
│  ├─ build-icon.js            # SVG 应用图标 → PNG / 多尺寸 ICO
│  └─ capture.js               # UI 冒烟测试 + 截图生成
├─ tests/                      # Node 内置测试运行器测试
├─ build/                      # 应用图标源文件与生成资源
├─ package.json
├─ LICENSE
├─ README.md                  # 简体中文说明
└─ README.en.md               # English README
```

## 测试

| 测试 | 覆盖内容 |
| --- | --- |
| `tests/core.test.js`（17 项） | 声明与入口规则、模 256 回绕、指针越界、三类注释、函数定义/调用/递归/重名/非法名、输入等待与 EOF、输出限制 |
| `tests/native.test.js`（8 项） | 运行时模板、6 个示例全部编译并运行、运行时错误退出码与错误信息、净位移为零但中途越界的检测、stdin 等待与 EOF、独立控制台结束时等待按键、编译失败不落盘、示例清单一致性 |
| `npm run screenshots` | 真实 Electron 应用：启动、F6 运行、标量/内存网格、断点、单步入口暂停、原生构建与编译产物执行、离线教程 12 节、无渲染进程错误 |

当前状态：**25 / 25 测试通过**，UI 巡检全部通过。

## 设计边界

- 指针被严格要求停留在声明范围内；即使一次移动的“净位移”为 0，中途越界也会报错。
- 单元为 8 位无符号整数（0–255），溢出回绕；保留经典 Brainfuck 的字节语义。
- BF++ Studio 的内存声明上限为 **1,000,000** 个单元，循环嵌套上限 **512** 层，函数调用深度约 **1024** 帧。
- BF++ Studio 的默认步数上限是 **2,000,000** 条指令（可在设置中调整）；触顶会暂停而不是丢弃现场。
- 函数体与代码区域只接受 ASCII 指令与已定义函数名；中文可用于注释。
- 当一行的 `[` 顶格且紧跟 `<` 时会被优先识别为函数定义；循环以 `<` 开头时请缩进书写。
- 编译后的 `.exe` 面向 Windows x64；`.bfpp` 源码文件本身是纯文本 UTF-8。

## 参与贡献

1. Fork 本仓库。
2. 创建特性分支：`git checkout -b feature/amazing-idea`。
3. 提交修改并确保 `npm test` 全部通过。
4. 发起 Pull Request，附上清晰的说明与测试结果。

发现 Bug 或有新想法？欢迎在 GitHub Issues 中提出，最好附上最小复现代码、预期输出与实际输出。

## 许可证

本项目使用 [MIT License](LICENSE) 开源。

<p align="center">
  <sub>用 <strong>BF++ Studio</strong> 写出你的第一行 <code>++++++++</code>，让指针落进内存，让字符跃上屏幕。</sub>
</p>
