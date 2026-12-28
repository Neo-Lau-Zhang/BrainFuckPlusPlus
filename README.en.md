[简体中文](README.md) | English

<p align="center">
  <img src="build/icon.png" width="112" alt="BF++ Studio app icon">
</p>

<h1 align="center">BF++ Studio</h1>

<p align="center">
  <strong>A beautiful IDE built for BrainFuck++</strong><br>
  Explicit memory declarations · Reusable functions · Real-time memory visualization · One-click native Windows EXE builds
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-1.1.0-7c3aed?style=for-the-badge&logo=github&logoColor=white">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%20x64-0284c7?style=for-the-badge&logo=windows11&logoColor=white">
  <img alt="Tests" src="https://img.shields.io/badge/tests-25%20passing-059669?style=for-the-badge&logo=checkmarx&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-d97706?style=for-the-badge">
</p>

<p align="center">
  <img src="docs/screenshots/02-debug.png" width="100%" alt="BF++ Studio debugging interface: paused at a breakpoint, with the pointer scalar card and a 16-cell memory visualization">
</p>

<p align="center">
  <sub>Dark neon UI · Breakpoint debugging · Pointer scalar card · Live memory grid · Native EXE builds · Offline tutorial</sub>
</p>

---

## Table of Contents

- [Why BrainFuck++](#why-brainfuck)
- [Interface Preview](#interface-preview)
- [Feature Highlights](#feature-highlights)
- [Download and Installation](#download-and-installation)
- [Quick Start](#quick-start)
- [Language at a Glance](#language-at-a-glance)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Command-Line Tool](#command-line-tool)
- [Running and Building from Source](#running-and-building-from-source)
- [Project Structure](#project-structure)
- [Tests](#tests)
- [Design Boundaries](#design-boundaries)
- [Contributing](#contributing)
- [License](#license)

## Why BrainFuck++

**BrainFuck++ (BF++)** keeps classic Brainfuck's 8 instructions and its intuition — "move the pointer to read and write a one-dimensional memory" — while adding three capabilities that make programs genuinely readable and reusable:

1. **Explicit memory declarations**: The array starts out empty, and its size is entirely up to you, decided at the beginning of the program.
2. **Functions**: Give a piece of code a name and call it like a `void` function; it shares the caller's memory and pointer.
3. **Comments**: Supports `#`, `//`, and `/* ... */`.

And **BF++ Studio** turns all of this into something visually delightful: it is more than an editor that runs code — it also provides breakpoints, single-stepping, a call stack, pointer-level memory visualization, and the ability to compile Windows `.exe` files **without relying on a C compiler**.

## Interface Preview

| Run · Live memory visualization | Build · Native Windows EXE |
| :---: | :---: |
| ![Running Hello World](docs/screenshots/01-run.png) | ![Build success dialog](docs/screenshots/03-build.png) |
| **F6 to run**: the terminal shows the output, while the right side displays the pointer scalar and all 16 memory cells in sync. | **Ctrl+B to build**: no external toolchain needed — directly produces a standalone `.exe`. |

<p align="center">
  <img src="docs/screenshots/04-tutorial.png" width="94%" alt="The built-in BrainFuck++ tutorial in BF++ Studio"><br>
  <sub>12 built-in tutorial lessons in Chinese and English, available offline at any time.</sub>
</p>

## Feature Highlights

### Language and Toolchain

- **Complete BrainFuck++ implementation**: explicit array declarations, strict pointer bounds, 8-bit unsigned cells, three comment styles, function definitions and calls starting at column one, functions defined before or after the caller, and recursive calls.
- **One core, consistent everywhere**: running, debugging, and diagnostics in the editor, the command-line tool, and the compiled `.exe` all share the same semantics.
- **Native Windows executables**: compiles programs into compact x64 PE files, targeting standard input/output, with well-defined exit codes and errors written to `stderr`. When double-clicked, the window stays open at `Press any key to close this window...` instead of flashing and disappearing; in a terminal, pipe, or redirection it still exits automatically, making it suitable for scripting.
- **Prebuilt runtime template**: includes `bfpp-runtime.exe`, so generating an `.exe` needs no GCC, Clang, or any other external compiler.
- **Command-line tool**: three subcommands — `check`, `run`, and `build` — suitable for scripting and automation.

### IDE Experience

- **Dark neon visuals**: custom icons, gradient accent colors, glass-textured overlays, refined spacing, and animations.
- **Live syntax diagnostics**: errors and warnings appear directly in the "Problems" panel and inline in the editor; click one to jump to it.
- **Multi-tab editing and workspace**: open folders, browse the file tree, save, save as, and see indicators for unsaved state.
- **Sample projects**: 6 ready-to-run examples covering Hello World, constructing characters with multiplication, the alphabet, input echo, functions, and recursion.
- **Integrated input terminal**: when execution reaches `,`, it waits for input automatically; you can send text or EOF and view output in the "Terminal" panel.
- **Build output panel**: shows the build log step by step, then presents a polished build result card with one-click access to the output directory.
- **Bilingual by design**: switch between 简体中文 and English from the toolbar. The interface, example comments, diagnostics, and tutorial documents update together, and your choice is remembered without a restart.
- **Offline tutorials**: complete Chinese and English tutorials are built into the app and bundled with the installer; no internet connection is required.

### Visual Debugging

- **Pointer scalar card**: displays the value of the cell the pointer points to in large type, along with its `HEX`, `BIN`, and `CHAR` representations and the pointer index.
- **Live memory grid**: displays all array cells with the current pointer highlighted; supports `DEC` / `HEX` / `ASCII` display formats and paged browsing.
- **Breakpoints and single-stepping**: click a line number to set a breakpoint; `F10` steps, `F5` continues, `Shift+F5` stops.
- **Call stack and run statistics**: view the current function chain, the source lines where calls occurred, the number of executed instructions, the number of output bytes, and the call depth.
- **Debug safety valve**: the step limit is adjustable; when it is reached, the program simply pauses and keeps its state for further inspection instead of crashing outright.

## Download and Installation

### System Requirements

- Windows 10 / 11 **x64**
- No need to install Node.js, Python, GCC, or any other runtime (the installer includes everything)

### Installation Steps

1. Go to [GitHub Releases](../../releases/latest) and download the latest installer:
   `BFPlusPlus-Studio-Setup-1.1.0.exe`
2. Double-click the installer and follow the wizard to choose an installation directory.
3. The installer creates a **Desktop shortcut** and a **Start Menu shortcut**.
4. Launch **BF++ Studio** and you're ready to go.

> [!NOTE]
> This project has not purchased a commercial code-signing certificate, so Windows SmartScreen may warn about an "Unknown publisher". If you are confident the installer came from this repository's Releases page, you can click "More info → Run anyway".  
> The installer uses a **per-user installation** mode and usually does not need administrator privileges; you can also choose to install for all users.

## Quick Start

1. On launch, the Hello World example opens automatically. Press **F6** to run it; the terminal should output `Hello World!`.
2. Click the line number of **line 7** on the left side of the editor to set a breakpoint, then press **F5** to start debugging; the program pauses at the breakpoint, and the right side shows the memory and pointer at that moment.
3. Press **F10** to step and watch the pointer scalar, memory grid, and call stack update.
4. Click **"Compile to EXE"** in the toolbar (or press **Ctrl+B**) and choose where to save; you get an `.exe` that runs independently of the IDE.
5. Click **"Open Full Tutorial"** on the left to browse the complete Chinese or English tutorial and more examples inside the IDE.

## Language at a Glance

### 1. Array Size Is Declared by the Leading `+`s

The array's initial size is **0**; its size must be declared at the beginning of the program with a consecutive run of `+`s. The declaration itself does not change the value of any cell:

```bfpp
++++++++          # declare 8 memory cells: cell 0 ~ cell 7
>                 # the first real instruction must be >, moving the pointer into cell 0
++++++++          # only now are we setting cell 0 to 8
```

If there is no `+` declaration at the beginning at all, or if the declaration is not followed by `>` to enter the array, the parser reports errors such as `E_NO_MEMORY` / `E_NO_ENTRY` respectively, and points to the source location in the IDE.

### 2. Classic Instructions

| Instruction | Effect | BF++ Details |
| :---: | --- | --- |
| `+` | Increment the current cell by 1 | Only `+` after the declaration takes effect; `255 + 1 → 0` |
| `-` | Decrement the current cell by 1 | `0 - 1 → 255` |
| `>` | Move the pointer one cell right | Cannot move past the last cell, otherwise `E_BOUNDS` |
| `<` | Move the pointer one cell left | Cannot move past `cell 0`, otherwise `E_BOUNDS` |
| `.` | Output the current cell's byte | Written as a raw byte to standard output |
| `,` | Read one byte | Waits when there is no input; EOF writes `0` |
| `[` | Loop start | If the current cell is `0`, jump to after the matching `]` |
| `]` | Loop end | If the current cell is non-`0`, jump back to after the matching `[` |

### 3. Functions

Function definitions use the following format. **The first `[` must be in the first column of its line**; the function name goes between `<` and `>`, and the function body runs until the matching `]`:

```bfpp
++++++++          # 8 cells
>                 # move the pointer into cell 0
printBang         # call the function
>                 # move to cell 1
printBang         # call it again

[<printBang>
  +++++++++++++++++++++++++++++++++.
]
```

The program above outputs `!!`. Functions can be defined before or after the main program; call them by writing the function name directly. Functions have no separate parameter lists or return values — **the current pointer, the current memory array, and the value under the pointer are its "initial objects"**; a function directly shares and modifies the caller's memory and does not restore state on return. Functions can call one another and recurse.

Function names may use any printable ASCII character (33–126), except for the following:

```text
<  >  +  -  [  ]  ,  .  #  /  and all whitespace characters
```

Letters, digits, and underscores are recommended. Calling an undefined function yields `E_UNKNOWN_FUNC`; defining one twice yields `E_DUP_FUNC`.

### 4. Comments

```bfpp
# hash comment: to the end of the line
// double-slash comment: to the end of the line
/* block comment:
   may span multiple lines,
   but cannot be nested. */
```

### 5. A Complete Example

```bfpp
++++++++          # declaration: 8 + signs = allocate 8 memory cells
>                 # entry: move the pointer to cell 0
++++++++++        # cell 0 = 10
[>+++++++++<-]    # loop 10 times, adding 9 to cell 1 each time
>.                # move the pointer to cell 1 and output 90 → uppercase Z
```

Result:

```text
Z
```

Want to go deeper? Read the full [English BrainFuck++ tutorial](docs/tutorial.en.md), the [中文语言教程](docs/tutorial.md), or open the built-in tutorial in the IDE.

## Keyboard Shortcuts

| Action | Shortcut |
| --- | :---: |
| Run program | `F6` |
| Start debugging / continue | `F5` |
| Step | `F10` |
| Stop debugging | `Shift+F5` |
| Toggle breakpoint on the current line | `F9` |
| Compile to EXE | `Ctrl+B` |

## Command-Line Tool

The repository includes a CLI that shares the same core as the IDE (requires Node.js 22.12+):

```powershell
# Parse and check only
node scripts/bfpp.js check examples/hello-world.bfpp

# Run in the BF++ virtual machine
node scripts/bfpp.js run examples/hello-world.bfpp

# Compile to a native Windows executable
node scripts/bfpp.js build examples/hello-world.bfpp -o hello-world.exe
```

Programs that read input with `,` can be piped to directly:

```powershell
"BrainFuck++" | node scripts/bfpp.js run examples/echo.bfpp
```

`run` has a default per-run step limit of 10,000,000, adjustable with `--max-steps <N>`. Exit codes: `0` success, `1` compilation or runtime error, `2` usage error, `124` step limit reached.

## Running and Building from Source

### Requirements

- Windows 10 / 11 x64
- Node.js **22.12 or newer** (developed and tested on Node.js 26)
- npm (installed with Node.js)

### Start the Development Version

```powershell
npm install
npm start
```

### Run Tests and UI Inspection

```powershell
npm test               # language core + native compiler tests (25 tests)
npm run screenshots    # launch the real app to inspect the UI and regenerate the 4 screenshots
```

> If your terminal has `ELECTRON_RUN_AS_NODE=1` set, run `Remove-Item Env:ELECTRON_RUN_AS_NODE` first; otherwise Electron starts in plain Node mode.

### Rebuild the Native Runtime

The runtime template's source is at `runtime/bfpp-runtime.c`; the repository already includes the built `runtime/bfpp-runtime.exe`. You only need to rebuild it if you modify the runtime (requires `gcc` on Windows):

```powershell
npm run build:runtime
```

### Package the Windows Installer

```powershell
npm run dist            # NSIS installer → dist/BFPlusPlus-Studio-Setup-1.1.0.exe
npm run dist:portable   # no-install portable edition → dist/BFPlusPlus-Studio-Portable-1.1.0.exe
```

Packaging is handled by `electron-builder`, which automatically collects `src/`, `README.md`, `README.en.md`, `docs/`, `runtime/bfpp-runtime.exe`, `examples/`, and the icons, producing a Windows x64 installer with a setup wizard, desktop shortcut, and Start Menu shortcut.

> [!TIP]
> If `electron-builder` hangs while downloading Electron or the NSIS tools, you can have the packager reuse `node_modules/electron/dist` directly and download the remaining tools from a China mirror:
>
> ```powershell
> $env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
> $env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
> $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
> npm run dist -- --config.electronDist=node_modules/electron/dist
> ```
>
> The installers published for this project were built with exactly the configuration above; signing is skipped automatically when no code-signing certificate is configured.

## Project Structure

```text
BrainFuckPlusPlus/
├─ src/
│  ├─ core/
│  │  ├─ bfpp-core.js          # BF++ parser, diagnostics, virtual machine, debugger
│  │  └─ native-compiler.js    # bytecode/payload generation + native EXE wrapper
│  ├─ main/main.js             # Electron main process: windows, files, IPC, native build
│  ├─ preload/preload.js       # secure contextBridge API
│  └─ renderer/
│     ├─ index.html            # IDE shell
│     ├─ css/app.css           # complete visual system
│     └─ js/
│        ├─ app.js             # IDE state, run/debug/build, documentation rendering
│        ├─ editor.js          # editor with line numbers, breakpoints, syntax highlighting
│        ├─ inspector.js       # pointer scalar, memory grid, call stack, statistics
│        ├─ i18n.js            # Chinese/English UI, example, and message translation layer
│        ├─ icons.js           # inline SVG icons
│        └─ markdown.js        # zero-dependency Markdown renderer
├─ runtime/
│  ├─ bfpp-runtime.c           # native VM runtime source
│  └─ bfpp-runtime.exe         # prebuilt template (18 KB, statically linked)
├─ examples/                   # 6 BF++ examples + manifest.json
├─ docs/
│  ├─ tutorial.md              # full Chinese language tutorial (12 sections)
│  ├─ tutorial.en.md           # full English language tutorial (12 sections)
│  └─ screenshots/             # README screenshots (generated from the real app)
├─ scripts/
│  ├─ bfpp.js                  # check / run / build command-line tool
│  ├─ build-runtime.js         # build the runtime template
│  ├─ build-icon.js            # SVG app icon → PNG / multi-size ICO
│  └─ capture.js               # UI smoke test + screenshot generation
├─ tests/                      # tests using Node's built-in test runner
├─ build/                      # app icon source and generated assets
├─ package.json
├─ LICENSE
├─ README.md                  # 简体中文 README
└─ README.en.md               # English README
```

## Tests

| Test | Coverage |
| --- | --- |
| `tests/core.test.js` (17 tests) | declaration and entry rules, modulo-256 wraparound, pointer out-of-bounds, the three comment styles, function definition/call/recursion/duplicate names/invalid names, input waiting and EOF, output limits |
| `tests/native.test.js` (8 tests) | runtime template, all 6 examples compile and run, runtime error exit codes and error messages, detection of out-of-bounds mid-way despite zero net displacement, stdin waiting and EOF, standalone console waits for a keypress on exit, failed builds write nothing to disk, example manifest consistency |
| `npm run screenshots` | the real Electron app: launch, F6 run, scalar/memory grid, breakpoints, pause at debugger entry with stepping available, native build and execution of the compiled artifact, 12 offline tutorial sections, no renderer process errors |

Current status: **25 / 25 tests passing**, and all UI inspections pass.

## Design Boundaries

- The pointer is strictly required to stay within the declared range; even if a move has a "net displacement" of 0, going out of bounds mid-way still raises an error.
- Cells are 8-bit unsigned integers (0–255) and wrap on overflow, preserving classic Brainfuck's byte semantics.
- BF++ Studio's memory declaration limit is **1,000,000** cells, the loop nesting limit is **512** levels, and the function call depth is about **1024** frames.
- BF++ Studio's default step limit is **2,000,000** instructions (adjustable in settings); reaching it pauses execution rather than discarding the state.
- Function bodies and code regions accept only ASCII instructions and defined function names; Chinese may be used in comments.
- When a line's `[` starts in column one and is immediately followed by `<`, it is recognized first as a function definition; indent loops that begin with `<`.
- Compiled `.exe` files target Windows x64; `.bfpp` source files themselves are plain UTF-8 text.

## Contributing

1. Fork this repository.
2. Create a feature branch: `git checkout -b feature/amazing-idea`.
3. Commit your changes and make sure `npm test` passes completely.
4. Open a Pull Request with a clear description and test results.

Found a bug or have a new idea? Feel free to open an issue on GitHub Issues, ideally with a minimal reproducer, the expected output, and the actual output.

## License

This project is open source under the [MIT License](LICENSE).

<p align="center">
  <sub>With <strong>BF++ Studio</strong>, write your first line of <code>++++++++</code>, let the pointer land in memory, and let the characters leap onto the screen.</sub>
</p>
