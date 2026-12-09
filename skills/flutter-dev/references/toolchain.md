# 本机工具链实测清单（2026-12）

会随环境变化，用前先按下面的命令复核；与实际不符时以实际为准，并顺手更新本文件。

## 路径与版本

| 工具 | 实测位置 / 版本 | 说明 |
|---|---|---|
| Flutter | `/Users/anrongjie/flutter/bin/flutter`，3.50.0 stable | `dart` 在同目录 `bin/dart`，内置 Dart 3.14.0 |
| Dart SDK | `/Users/anrongjie/flutter/bin/cache/dart-sdk` | `dart mcp-server` 由它提供 |
| Node / npm / npx | `/Users/anrongjie/.nvm/versions/node/v22.21.1/bin/` | 系统 PATH 里没有；只在 nvm 下 |
| HarmonyOS SDK | `~/Library/Huawei/Sdk`（standalone） | `openharmony/9/toolchains/hdc`（hdc 1.2.0a）、`hmscore/3.1.0/toolchains/hdc` |
| ohpm | `~/Library/Huawei/ohpm` | 鸿蒙包管理器 |
| DevEco Studio | **未安装**（无 `/Applications/DevEco-Studio.app`） | 只有 standalone SDK；依赖 IDE 的流程要另想办法 |
| adb | **未安装** | Android 真机调试先装 platform-tools 并加进 PATH |

命令前缀约定：shell 里 `flutter` / `dart` 可能不在 PATH，优先写绝对路径，或在命令开头 `export PATH="$HOME/flutter/bin:$PATH"`。

## 沙箱限制（会伪装成工具损坏）

只读文件沙箱下：

- `flutter` 失败并报 `Operation not permitted` —— 它要写 `~/flutter/bin/cache/engine.stamp.tmp.*`。
- `dart pub` 与 `dart mcp-server` 失败并报 `PathAccessException: Creation of temporary directory failed` —— 需要可写的 `~/.pub-cache` 与临时目录。

先确认是不是文件策略限制，不要误判成 SDK 坏了。临时可用 `PUB_CACHE=/tmp/pubcache`，但会失去依赖缓存。

## MCP 服务

两个 stdio 服务由本插件的 `cordis.patch.yml` 预设行提供，工具名前缀 `mcp__<serverName>__`。

### Dart & Flutter MCP（`mcp__dart__*`）

`dart mcp-server`，随 SDK 提供，不需要联网。

| 工具 | 用途 |
|---|---|
| `dtd` | 发现/连接运行中 App 的 DTD URI：先 `listDtdUris`，再 `connect`；之后 `listConnectedApps` 才返回 App |
| `hot_reload` / `hot_restart` | 改完 Dart 代码立刻热重载/重启（需 DTD 已连接） |
| `get_runtime_errors` | 拉运行中 App 的运行时异常与堆栈 |
| `widget_inspector` | 取控件树、定位布局问题 |
| `vm_service` | 直接查 VM Service：isolate、堆、性能 |
| `flutter_driver_command` | 驱动 `flutter drive` 场景 |
| `pub` / `pub_dev_search` | 项目内增删依赖、搜索 pub.dev |
| `read_package_uris` / `rip_grep_packages` | 读依赖源码（支持 `package:` / `package-root:` URI） |
| `analyze_files` | 对指定文件跑分析（有它时可替代一部分 `flutter analyze`） |
| `lsp` | 走 LSP 拿定义/引用/诊断，比 grep 更准 |
| `roots` | 查看/设置工作区根（客户端声明 workspace 能力时才出现） |

实测（SDK 1.2.2）`tools/list` 返回 14 个工具，但工具集随 SDK 版本与客户端能力变化——同一版本曾观察到只暴露 11 个（无 `analyze_files` / `lsp` / `roots`）。先按上表调用，遇到 `unknown tool` 退回 CLI。

### 鸿蒙 MCP（`mcp__harmonyos__*`）

`npx -y harmonyos-mcp@0.3.0`，实测 `serverInfo` 报 0.1.1、33 个工具。启动需要联网下载/校验，`failOnStartupError: false` 所以起不来只是丢工具。用法见 `flutter-harmonyos` 技能。

## 复核命令

```bash
export PATH="$HOME/flutter/bin:$PATH"
flutter --version; dart --version
which -a flutter dart node hdc adb || true
ls ~/Library/Huawei/Sdk 2>/dev/null
```
