---
name: flutter-dev
description: Flutter / Dart 跨平台开发的入口技能：本机 SDK 与工具链实测位置、flutter 与 dart 命令矩阵、验证顺序（format → analyze → test → 实机）、条件导入与原生通道、Dart/Flutter MCP 的调用顺序、常见故障速查。任务涉及 pubspec.yaml、lib/、test/、android|ios|web|macos|windows|linux|ohos 目录，或要跑 flutter/dart 命令时先读它；UI 见 flutter-ui，测试见 flutter-testing，发布签名见 flutter-release，鸿蒙见 flutter-harmonyos。
whenToUse: 开始任何 Flutter 或 Dart 项目相关的工作——新建工程、加依赖、改 Widget、调平台通道、跑 analyze/test、连真机或排查构建错误——先读本技能，再按工作区里的实际输出动手。
---

# Flutter 跨平台开发（入口）

本技能只装**会变的事实**：这台机器的 SDK 在哪、哪个命令能做什么、改完怎么验证、哪些报错是环境问题而不是代码问题。通用的 Flutter 知识只保留会踩坑的部分，细节分给四个专门技能：

| 任务 | 该读 |
|---|---|
| Widget、布局、主题、响应式、动画、无障碍 | `flutter-ui` |
| 单元 / Widget / golden / 集成测试 | `flutter-testing` |
| 签名、各平台构建、权限、上架 | `flutter-release` |
| 鸿蒙 / OpenHarmony 目标 | `flutter-harmonyos` |

## 一、动手前先确认环境

```bash
export PATH="$HOME/flutter/bin:$PATH"
flutter --version && dart --version
flutter doctor -v | head -40
flutter devices
flutter config --list
```

- 项目里有 `.fvmrc` 就一律 `fvm flutter ...`，不要和全局 SDK 混用。
- 只做单个平台时，先确认 `flutter config` 里那个平台已启用，否则构建会静默跳过。
- 输出以实际为准。别凭记忆断言版本、API 或某平台是否支持——本技能的实测数据会过期。

本机的路径、版本、沙箱坑和 MCP 工具集：读 `<SKILL_ROOT>/references/toolchain.md`。最容易误判的三条：

1. 只读沙箱下 `flutter --version` 报 `Operation not permitted`，是它写不了 `~/flutter/bin/cache`，不是 SDK 损坏。
2. `node` / `npx` 只在 nvm 下，系统 PATH 里没有；需要 npx 的命令得先把 nvm 的 bin 目录拼进 PATH。
3. 本机没有 adb、没有 DevEco Studio。需要 Android 真机或依赖 IDE 的鸿蒙流程时，先补工具链或换路线，而不是改代码绕。

## 二、命令矩阵

| 目的 | 命令 | 备注 |
|---|---|---|
| 新建工程 | `flutter create --org com.example --project-name my_app --platforms=ios,android,web,macos my_app` | 只生成需要的平台，避免把无用目录带进仓库 |
| 给已有工程补平台 | `flutter create --platforms=linux .` | 会新增平台目录；不要对已有工程整体重跑 create |
| 加依赖 | `flutter pub add dio go_router` / `flutter pub add --dev flutter_lints` | 写入 pubspec 并解析 |
| 移除依赖 | `flutter pub remove <pkg>` | 改 pubspec 后仍要 `pub get` |
| 同步依赖 | `flutter pub get` | 生成/更新 `.dart_tool/package_config.json` |
| 查可升级 | `flutter pub outdated` | |
| 查冲突来源 | `flutter pub deps --style=compact` | 版本冲突先看这里，别急着 `dependency_overrides` |
| 代码生成 | `dart run build_runner build --delete-conflicting-outputs` | 开发期用 `watch --delete-conflicting-outputs` |
| 运行 | `flutter run -d <device-id>` | 调试构建；`--profile` / `--release` 验证性能与真实行为 |
| 设备清单 | `flutter devices --machine` | 需要 id、平台、模拟器标记时用它 |
| 清理 | `flutter clean && flutter pub get` | 改过原生代码或 Pod/Gradle 状态异常后 |
| 生成国际化 | `flutter gen-l10n` | 有 `l10n.yaml` 时 |

- 国内网络：`export PUB_HOSTED_URL=https://pub.flutter-io.cn`、`export FLUTTER_STORAGE_BASE_URL=https://storage.flutter-io.cn`。
- 条件依赖：`flutter pub add foo --platforms=android,ios` 能让只有移动端实现的插件不拖累 Web/桌面构建；参数与写法以 `flutter pub add -h` 为准。
- 在线查包与 API 优先用 MCP 的 `pub_dev_search` / `pub`，比翻网页快。

## 三、项目结构与既有约定

- 先读现有目录再决定放哪里。常见分层：`lib/main.dart` → `lib/app/`（App、路由、主题）→ `lib/features/<feature>/`（presentation / application / data）→ `lib/core/`（网络、存储、常量）。
- 状态管理跟随项目：Riverpod（`ProviderScope` + `ref.watch`）、Bloc（`BlocProvider` + `emit`）、Provider、GetX 或纯 `setState`。不要在 Bloc 项目里强行引入 Riverpod。
- 路由跟随项目：Navigator 1.0、`go_router`、`auto_route`；新增页面走同一套注册方式，不混用两套。
- 资源在 `pubspec.yaml` 的 `flutter:` 段声明；声明目录以 `/` 结尾。新增资源后必须 `pub get` 或重启，否则运行时报 asset not found。
- 先看 `analysis_options.yaml`：启用了哪些 lint、是否 `treat-warnings-as-errors`，决定了「新告警算不算失败」。

## 四、平台差异与原生通道

- 不要假设 `dart:io` 在 Web 可用。用条件导入把实现分开：

  ```dart
  // lib/platform/http_client.dart
  export 'http_client_io.dart' if (dart.library.js_interop) 'http_client_web.dart';
  ```

  老 SDK 的条件键是 `dart.library.html`。按当前 Dart 版本二选一，必要时两条 `if` 都写，并用 `flutter analyze` 确认选中的是想要的分支。

- 平台判断：`kIsWeb`（来自 `package:flutter/foundation.dart`）优先；需要区分 Android/iOS 桌面时用 `defaultTargetPlatform`，它比 `Platform.isAndroid` 更安全（后者在 Web 上根本不可用）。
- 原生能力优先用成熟插件；必须自写通道时：
  - 方法调用用 `MethodChannel`，复杂接口用 `Pigeon` 生成两端代码，事件流用 `EventChannel`。
  - 通道名带包名前缀（如 `com.example.my_app/battery`），Dart 与原生两端字符串必须完全一致——不一致的典型症状是调用挂起或 `MissingPluginException`。
  - `setMethodCallHandler` 里统一把错误映射成 `FlutterError(code, message, details)`，不要在 Dart 侧吞掉异常。
- **改原生代码（Kotlin/Swift/C++/Gradle/Podfile）后必须 `flutter clean` 再 `flutter run`**：热重载只重编译 Dart，原生侧不会跟着变，这是「我改了怎么没生效」的第一大来源。
- 平台目录职责：`ios/Runner/Info.plist`（权限文案）、`ios/Podfile`；`android/app/src/main/AndroidManifest.xml`（权限与 Activity）、`android/app/build.gradle(.kts)`（minSdk/compileSdk/签名）；`macos/Runner/*.entitlements`（网络、文件访问）；`windows/`、`linux/` 的 CMake。后四者的细节在 `flutter-release`。
- 鸿蒙是另一条工具链，不是加个目录的事：见 `flutter-harmonyos`。

## 五、Dart / Flutter MCP 的调用顺序

模式里预接了 `dart mcp-server`（工具名前缀 `mcp__dart__*`）。**顺序错了会拿不到东西**：

1. `dtd` → `listDtdUris` 列出运行中 App 暴露的 DTD URI；
2. `dtd` → `connect` 连上其中一个；
3. 之后 `listConnectedApps` 才返回 App，`hot_reload` / `hot_restart` / `get_runtime_errors` / `widget_inspector` / `vm_service` 才能用。

其余常用：`pub`（项目内增删依赖）、`pub_dev_search`（搜包）、`read_package_uris` 与 `rip_grep_packages`（读依赖源码，API 不确定时用它而不是猜）、`analyze_files` / `lsp`（对单文件分析、走 LSP 拿定义与引用）。

- 工具集随 SDK 版本与客户端能力变化，遇到 `unknown tool` 就退回 CLI，不要反复重试。
- **格式化与测试没有 MCP 工具**，一律走 CLI（见第六节）。
- 改完 Dart 代码，验证的默认动作是热重载/重启并确认 `get_runtime_errors` 干净；只说「改好了」不算验证。

## 六、验证顺序（每次改完都跑）

```bash
dart format <改动的文件>                          # 只格式化自己改的
dart format --output=none --set-exit-if-changed . # CI 式检查
flutter analyze                                   # 新告警按失败处理
flutter test                                      # 单元 + Widget
flutter test test/foo_test.dart                   # 单文件
```

- 改公共 API、路由表、主题或状态层后补测试；修 bug 先写能复现的测试。测试策略与常见假失败见 `flutter-testing`。
- 构建验证按目标平台跑（命令见 `flutter-release`）。
- UI 或平台相关的改动：启动 App，用 MCP 热重载 + 运行时错误 + 控件检查确认，而不是推理「应该没问题」。
- 交付时说明：改了哪些文件、跑了哪些命令、真实结果、**哪些平台真跑过、哪些只推理过**。

## 七、故障速查

| 症状 | 先查 |
|---|---|
| `flutter --version` 报 `Operation not permitted` | 文件沙箱不允许写 `~/flutter/bin/cache`，不是 SDK 坏 |
| `flutter analyze` 全红但代码没动 | `.dart_tool/package_config.json` 缺失：`flutter clean && flutter pub get` |
| pub 解析超时或 403 | 网络与镜像变量；公司代理下的证书 |
| `MissingPluginException` | 通道名两端不一致；加插件后没重启（不是热重载）；原生侧没注册 |
| 改了原生没生效 | `flutter clean && flutter pub get` 后完全重启 App |
| iOS 编译失败 / 找不到 Pod | `cd ios && pod install --repo-update`；再看 `Podfile` 的 `platform :ios` 是否低于依赖要求 |
| Android Gradle 报错 | JDK 17、AGP、Gradle、Kotlin、`compileSdk` 成组对齐；`org.gradle.jvmargs=-Xmx4g` |
| Web 白屏 / 资源 404 | 子路径部署缺 `--base-href`；CanvasKit 从 CDN 拉失败 |
| 热重载没反应 | 是否 debug 构建、是否有编译错误未修、DTD 是否已连接 |
| Impeller 渲染异常 | 临时 `flutter run --no-enable-impeller` 对照，确认是渲染后端问题 |

某个平台特有的构建/权限/签名细节，看 flutter-release 技能的 references/platforms.md。

## 八、收尾与提交纪律

- 不提交 `build/`、`.dart_tool/`、`.flutter-plugins*`、`ios/Pods/`、`android/.gradle/`、`*.iml`；应用（非 library）要提交 `pubspec.lock`。
- 不把 `--dart-define` 的密钥写进源码或仓库。
- 不要声称「应该能跑通」。没跑过就说没跑过，并把失败命令与原始错误贴出来。

## 参考

- `<SKILL_ROOT>/references/toolchain.md`：本机 SDK/工具实测位置、版本、沙箱限制、MCP 服务与工具集。
