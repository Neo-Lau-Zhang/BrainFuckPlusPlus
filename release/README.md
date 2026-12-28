# BF++ Studio v1.1.0 · Windows x64

BrainFuck++ 的桌面 IDE：把一门为「小而可控」而设计的 Brainfuck 方言，装进一个好看、能调试、能直接产出 `.exe` 的工作台。

**v1.1.0 新增完整英文版**：简体中文 / English 一键切换，界面、示例注释、诊断提示、内置教程与 README 全部双语可用，语言选择会被记住。

> 当前安装包**未做商业代码签名**，Windows SmartScreen 首次运行时可能提示「Windows 已保护你的电脑」。这是未签名安装包的正常现象；可先按下方步骤校验 SHA-256，再选择「更多信息 → 仍要运行」。

## 下载

| 文件 | 大小 | 说明 |
| --- | ---: | --- |
| [BFPlusPlus-Studio-Setup-1.1.0.exe](./BFPlusPlus-Studio-Setup-1.1.0.exe) | 118.27 MiB | Windows x64 安装包。**超过 100 MB，请上传到 GitHub Releases 附件，不要直接提交到 Git** |
| [BFPlusPlus-Studio-1.1.0-win-x64.7z](./BFPlusPlus-Studio-1.1.0-win-x64.7z) | 97.48 MiB | **完整免安装版**（解压即用），低于 GitHub 单文件 100 MB 硬限制，可直接提交到仓库 |
| [SHA256SUMS.txt](./SHA256SUMS.txt) | <1 KiB | 上面两个文件的 SHA-256 校验值 |

### 发布包校验值

```text
setup     3C9502ABB74C42BF5F3421AA022D05705711680D2895C0DE146417F35EFBDCD1  BFPlusPlus-Studio-Setup-1.1.0.exe
portable  8AA1F40E8A1F3774AD8DE1466BB4D04A19C06FD343725EB2C5A56CD2B355F408  BFPlusPlus-Studio-1.1.0-win-x64.7z
```

在 PowerShell 中校验：

```powershell
Get-FileHash .\BFPlusPlus-Studio-Setup-1.1.0.exe -Algorithm SHA256
Get-FileHash .\BFPlusPlus-Studio-1.1.0-win-x64.7z -Algorithm SHA256
```

也可以直接与 `SHA256SUMS.txt` 对照（文件内为小写十六进制）。

## 安装与运行

### 方式 A：安装版（推荐给普通用户）

1. 下载并双击 `BFPlusPlus-Studio-Setup-1.1.0.exe`。
2. 按向导选择安装目录；安装器会创建桌面快捷方式与开始菜单项。
3. 启动 **BF++ Studio**。首次打开会自动载入内置 Hello World 示例。

支持 Windows 10 / 11 x64。安装包内已包含 Electron 运行时、语言核心、中英文教程、示例和原生 `.exe` 编译所需的运行模板，**离线即可使用**，不需要安装 Node.js 或编译器。

静默安装（可选）：

```powershell
.\BFPlusPlus-Studio-Setup-1.1.0.exe /S
```

卸载可通过「设置 → 应用」或安装目录中的 `Uninstall BF++ Studio.exe` 完成。

### 方式 B：免安装绿色版（可直接放进 Git 仓库的 `.7z`）

1. 下载 `BFPlusPlus-Studio-1.1.0-win-x64.7z`，解压到任意目录。
2. 双击根目录下的 `BF++ Studio.exe` 即可运行，无需安装。
3. 该压缩包由 v1.1.0 的完整 `win-unpacked` 应用目录以 7-Zip LZMA2 极限压缩生成：原始目录约 360.45 MiB，压缩后 **97.48 MiB**。它低于 GitHub 的 100 MB 单文件硬限制，因此可以随源码一起提交。

> 为什么有两个包？安装包（NSIS）内部已经采用 7z 压缩，再次压缩仍约 118 MiB，无法变成低于 100 MB 的 `.7z`。因此：**安装包放 Releases 附件**；**绿色版 `.7z` 放 Git 仓库**。两个包包含的是同一个经过验证的 v1.1.0 应用。

## 包含内容

- **中英双语界面**：工具栏一键切换「中 / EN」，界面文字、诊断、终端提示、示例项目、内置教程与 README 同步切换，重启后保持选择。
- **BrainFuck++ 语言核心**：数组大小由开头 `+` 数量声明、严格越界检查、行首 `[<name> ... ]` 函数、`#` / `//` / `/* */` 注释；保留经典 8 条指令。
- **BF++ Studio 编辑器**：语法高亮、错误诊断、多标签、工作区、示例库、可切换主题。
- **可视化调试器**：断点、单步、继续；标量面板显示当前指针指向的单元值（十进制 / 十六进制 / 二进制 / 字符），内存条与单元网格同步高亮。
- **编译为 Windows EXE**：把 BF++ 源码编译并封装成独立的 Windows x64 可执行文件。
- **内置教程**：12 章中文教程与 12 章英文教程，以及完整的语法速查和常见错误说明。
- **命令行工具（源码仓库）**：在源码目录中通过 `npm run cli -- check|run|build` 使用与 IDE 共用核心的 CLI（需要 Node.js 22.12+）。

## 三步上手

1. 启动后按 **F6** 运行 Hello World，底部终端应输出 `Hello World!`。
2. 在行号区域点击设置断点，按 **F5** 开始调试；右侧标量与内存视图会随执行更新。
3. 点击 **编译为 EXE**（English UI: **Compile to EXE**），选择保存位置，即可得到一个可独立分发的 `.exe`。

语言细节与完整入门请阅读 [中文 README](../README.md)、[English README](../README.en.md)、[中文教程](../docs/tutorial.md) 与 [English Tutorial](../docs/tutorial.en.md)。

## v1.1.0 更新日志

- 新增完整英文界面与英文语言包（`src/renderer/js/i18n.js`，支持简体中文 / English 即时切换）。
- 新增 6 个英文示例源码与双语示例清单；英文模式下打开 `hello-world.en.bfpp` 等英文示例。
- 新增内置英文教程 `docs/tutorial.en.md`（12 章）与 `README.en.md`。
- 主进程保存窗口、原生对话框、内置教程与 README 的读取逻辑支持按语言选择文件；英文模式下显示 English 窗口标题。
- 语言偏好写入设置并持久化；切换语言不会重启，刷新界面后自动保留当前教程章节。
- 版本号统一更新为 **1.1.0**（应用、语言核心、安装包、About 面板）。
- 重新生成 NSIS 安装包、免安装绿色版 `.7z`、SHA-256 校验值与发布说明。
- 修复编辑器叠加高亮层：`<code>` 不再套用浏览器默认的 `monospace`，而是继承输入层的 JetBrains Mono 字体、字号、字距与制表符度量。输入、中文注释、光标与选区现在严格对齐，并加入了 UI 自动回归检查。

### v1.0.0 修订：修复编译产物双击闪退

- 此前运行时在程序输出完成后立即返回，资源管理器为双击新建的控制台会随之关闭，快速程序看起来像“闪退”。
- 新运行时仅在“独立的新控制台”（控制台内只有当前进程，且标准输入输出都是真实控制台句柄）中显示 `Press any key to close this window...` 并等待按键；从已有终端启动、输入输出重定向或通过管道测试时不会暂停。
- 该修复包含在 v1.1.0 中。

## 本次验证

- 核心与原生编译自动测试：**25 项全部通过**（含独立控制台停顿回归测试）。
- 开发版与打包版均完成英文界面检查：设置页、示例库、编辑器、调试器、教程与 README 在英文模式下无遗留中文界面文案。
- 安装包静默安装到测试目录成功；安装后的 `BF++ Studio.exe` 产品版本为 **1.1.0**。
- 从安装后的应用完成端到端验证：切换英文后示例 `hello-world.en.bfpp` 正常显示，按 F6 运行输出 `Hello World!`，中文 / 英文教程与 README 均从打包资源正常读取，语言设置重载后保持。
- 修复编辑器对齐问题后重新构建并再次静默安装验证：输入层与高亮层的字体度量完全一致；在已安装应用中实际键入字符后，高亮文本同步更新；重新加载后按 F6 输出 `Hello World!`（907 步、13 字节）。
- 安装包 SHA-256：`3c9502abb74c42bf5f3421aa022d05705711680d2895c0de146417f35efbdcd1`。
- `.7z` 已通过 7-Zip 完整性测试并解包校验：解出的 `BF++ Studio.exe` 与打包目录一致，内置 `resources/runtime/bfpp-runtime.exe` 与源码编译的运行时 SHA-256 一致。

## 上传到 GitHub

安装包与 `dist/` 已被 `.gitignore` 忽略，**不要**把 118.27 MiB 的安装包直接提交到 Git。推荐流程：

1. 在 GitHub 网页端以 `v1.1.0` 为标签创建 Release，标题填写 `BF++ Studio v1.1.0`。
2. 将本目录的 `BFPlusPlus-Studio-Setup-1.1.0.exe` 与 `BFPlusPlus-Studio-Setup-1.1.0.exe.sha256` 作为 Release 附件上传。
3. 将更新日志与校验值粘贴到 Release 说明中，发布即可。

如果希望把安装包也放进 Git 仓库，请先把大文件保存在 Release 或外部存储；仓库内保留 **97.48 MiB 的绿色版 `.7z`** 即可满足 GitHub 的单文件大小限制。GitHub 对超过 50 MiB 的文件会给出提示但仍允许推送，超过 100 MiB 会直接拒绝。

```powershell
# 仅提交源码与绿色版归档（安装包被 .gitignore 忽略）
git add README.md README.en.md docs/tutorial.en.md examples release/BFPlusPlus-Studio-1.1.0-win-x64.7z release/SHA256SUMS.txt release/README.md
git commit -m "release: BF++ Studio v1.1.0 with English edition"
git tag v1.1.0
git push origin main --tags
```

主仓库 [README](../README.md) 的下载按钮指向 Releases 最新版本页面。

## 许可证

[MIT](../LICENSE) © 2026 BF++ Studio Contributors
