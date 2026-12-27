# BF++ Studio v1.0.0 · Windows x64

BrainFuck++ 的桌面 IDE：把一门为「小而可控」而设计的 Brainfuck 方言，装进一个好看、能调试、能直接产出 `.exe` 的工作台。

> 当前安装包**未做商业代码签名**，Windows SmartScreen 首次运行时可能提示「Windows 已保护你的电脑」。这是未签名安装包的正常现象；可先按下方步骤校验 SHA-256，再选择「更多信息 → 仍要运行」。

## 下载

| 文件 | 说明 |
| --- | --- |
| [BFPlusPlus-Studio-Setup-1.0.0.exe](./BFPlusPlus-Studio-Setup-1.0.0.exe) | Windows x64 安装包，约 118 MB |
| [BFPlusPlus-Studio-Setup-1.0.0.exe.sha256](./BFPlusPlus-Studio-Setup-1.0.0.exe.sha256) | 安装包 SHA-256 校验值 |

**SHA-256**

```text
4CBC714C7F029425B5DABDF06AA731E50841C1637FFCEC5589F9C5D7842EB109
```

在 PowerShell 中校验：

```powershell
Get-FileHash .\BFPlusPlus-Studio-Setup-1.0.0.exe -Algorithm SHA256
# 或使用校验文件
Get-FileHash .\BFPlusPlus-Studio-Setup-1.0.0.exe -Algorithm SHA256 | ForEach-Object {
  "$($_.Hash.ToLower())  BFPlusPlus-Studio-Setup-1.0.0.exe"
} | Compare-Object (Get-Content .\BFPlusPlus-Studio-Setup-1.0.0.exe.sha256)
```

## 安装

1. 下载并双击 `BFPlusPlus-Studio-Setup-1.0.0.exe`。
2. 按向导选择安装目录；安装器会创建桌面快捷方式与开始菜单项。
3. 启动 **BF++ Studio**。首次打开会自动载入内置 Hello World 示例。

支持 Windows 10 / 11 x64。安装包内已包含 Electron 运行时、语言核心、教程、示例和原生 `.exe` 编译所需的运行模板，**离线即可使用**，不需要安装 Node.js 或编译器。

进行静默安装（可选）：

```powershell
.\BFPlusPlus-Studio-Setup-1.0.0.exe /S
```

卸载可通过「设置 → 应用」或安装目录中的 `Uninstall BF++ Studio.exe` 完成。

## 包含内容

- **BrainFuck++ 语言核心**：数组大小由开头 `+` 数量声明、严格越界检查、行首 `[<name> ... ]` 函数、`#` / `//` / `/* */` 注释；保留经典 8 条指令。
- **BF++ Studio 编辑器**：语法高亮、错误诊断、多标签、工作区、示例库、可切换主题。
- **可视化调试器**：断点、单步、继续；标量面板显示当前指针指向的单元值（十进制 / 十六进制 / 二进制 / 字符），内存条与单元网格同步高亮。
- **编译为 Windows EXE**：把 BF++ 源码编译并封装成独立的 Windows x64 可执行文件。
- **内置教程**：12 章 BrainFuck++ 教程，以及完整的语法速查和常见错误说明。
- **命令行工具（源码仓库）**：在源码目录中通过 `npm run cli -- check|run|build` 使用与 IDE 共用核心的 CLI（需要 Node.js 22.12+）；安装包本身已自带 IDE 的全部功能。

## 三步上手

1. 启动后按 **F6** 运行 Hello World，底部终端应输出 `Hello World!`。
2. 在行号区域点击设置断点，按 **F5** 开始调试；右侧标量与内存视图会随执行更新。
3. 点击 **编译为 EXE**，选择保存位置，即可得到一个可独立分发的 `.exe`。

语言细节与完整入门请阅读 [README](../README.md) 和 [BrainFuck++ 教程](../docs/tutorial.md)。

## 本次验证

- 核心与原生编译自动测试：25 项全部通过。
- 已实测独立控制台运行编译产物：控制台保持打开并显示程序输出与 `Press any key to close this window...`，按任意键后正常退出；在已有终端中启动、管道与重定向场景仍直接退出。
- 安装包构建成功；已校验 `win-unpacked` 与安装包内嵌的 `resources/runtime/bfpp-runtime.exe`，两者均与重新编译的运行时 SHA-256 一致。
- 已从 `win-unpacked` 启动打包后的应用验证：核心模块、6 个示例、更新后的教程与 README 均正常加载。原始 1.0.0 构建曾完成测试目录静默安装、运行、断点与内存可视化端到端验证并卸载；本次修订沿用同一打包配置重新打包。

### 1.0.0 修订：修复编译产物双击闪退

- 此前的运行时在程序输出完成后立即返回，资源管理器为双击新建的控制台会随之关闭，快速程序看起来像“闪退”。
- 新运行时仅在“独立的新控制台”（控制台内只有当前进程，且标准输入输出都是真实控制台句柄）中显示 `Press any key to close this window...` 并等待按键；从已有终端启动、输入输出重定向或通过管道测试时不会暂停。
- `runtime/bfpp-runtime.exe` 已重新编译并打入本安装包；请重新下载并安装本修订版。

## 上传到 GitHub Releases

`dist/` 与安装包二进制已被 `.gitignore` 忽略，**不要**把 118 MB 的安装包直接提交到 Git 仓库。推荐在 GitHub 网页端创建 Release：

1. 打标签 `v1.0.0`，标题填写 `BF++ Studio v1.0.0`。
2. 将本目录的 `BFPlusPlus-Studio-Setup-1.0.0.exe` 与 `BFPlusPlus-Studio-Setup-1.0.0.exe.sha256` 拖入附件区域。
3. 将上面的 SHA-256 与更新内容粘贴到 Release 说明中，发布即可。

主仓库 [README](../README.md) 的下载按钮指向 Releases 最新版本页面。

## 许可证

[MIT](../LICENSE) © 2026 BF++ Studio Contributors
