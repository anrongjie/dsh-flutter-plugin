---
name: flutter-harmonyos
description: 把 Flutter 应用带上 HarmonyOS / OpenHarmony：三条路线（OpenHarmony 版 Flutter 出 hap、harmonyos-mcp 驱动模拟器与真机、hdc 命令行直连）、本机 SDK 现状、hap 构建与签名门槛、hdc 装包启动与截图取日志、鸿蒙与 Android 的语义差异、插件适配与验证清单。目标是鸿蒙设备、要出 hap、要用 hdc 或 MCP 操作鸿蒙模拟器/真机时使用。
whenToUse: 任务涉及 HarmonyOS/OpenHarmony 目标（hap、ohos 平台目录、DevEco、hdc、鸿蒙模拟器）、鸿蒙上跑不起来的排查、或需要区分「标准 Flutter 构建失败」与「鸿蒙环境缺失」时读本技能。纯 Android/iOS/Web 任务不要读。
---

# Flutter 上鸿蒙

## 先认清本机现状

标准 Flutter（`/Users/anrongjie/flutter`，3.50.0 stable）**没有 ohos 目标**：`flutter build hap` 会直接报未知子命令。鸿蒙能力来自下面三条独立路线，不要指望在标准工具链里出 hap。

已确认的本机事实（2026-12 实测）：

| 项 | 值 |
|---|---|
| Flutter | 3.50.0 stable，`/Users/anrongjie/flutter/bin/flutter`（标准版，无 ohos） |
| HarmonyOS SDK | `~/Library/Huawei/Sdk`（standalone 命令行版：`openharmony/9`、`hmscore/3.1.0`） |
| hdc | 1.2.0a，`~/Library/Huawei/Sdk/openharmony/9/toolchains` |
| ohpm | `~/Library/Huawei/ohpm` |
| DevEco Studio | **未安装**（`/Applications/DevEco-Studio.app` 不存在） |
| adb | **未安装**（web 模拟器要用，见下） |

先跑一遍确认没变：

```bash
"$HOME/flutter/bin/flutter" --version
"$HOME/Library/Huawei/Sdk/openharmony/9/toolchains/hdc" -v
"$HOME/Library/Huawei/ohpm/bin/ohpm" -v
ls -d /Applications/DevEco-Studio.app 2>/dev/null || echo "no DevEco"
```

## 三条路线怎么选

| 路线 | 能做什么 | 代价 |
|---|---|---|
| A. OpenHarmony 版 Flutter | 编译出 `.hap`、`flutter run -d <ohos-device>`、ohos 平台目录 | 要换整条工具链（单独 clone 一份 SDK），分支与 Flutter 版本强绑定，签名门槛高 |
| B. `harmonyos-mcp`（本插件预设已内置） | 驱动鸿蒙模拟器/真机：建工程、构建、装包、启动、截图、UI 树、点按输入、日志 | 要有后端环境（模拟器镜像或真机），工具名随版本变 |
| C. `hdc` 直连 | 装包、启动、截图、拉日志、传文件；CI 里最可控 | 只能操作已构建好的产物，不含构建 |

- 只是「装个包看看效果、取截图日志」→ C，最省事。
- 要做成 LLM 可调用的调试闭环（找元素、点按、断言）→ B。
- 真的要出 hap、要 ohos 原生插件 → A。
- 三条路线可以混用：A 构建 → C 或 B 装包调试。

## 路线 A：OpenHarmony 版 Flutter

```bash
git clone https://gitcode.com/openharmony-sig/flutter_flutter.git ohos-flutter
cd ohos-flutter
git checkout <与本地 Flutter 版本匹配的 ohos 分支或标签>   # 历史标签形如 3.22.0-ohos、3.7.12-ohos
export PATH="$HOME/ohos-flutter/bin:$PATH"
```

步骤：

1. `flutter doctor -v`：**必须**看到 ohos toolchain 一行。看不到就检查 PATH 是否真的指向 ohos-flutter，以及 DevEco/SDK 路径是否配好。
2. 已有工程加平台：`flutter create --platforms=ohos .`（会生成 `ohos/` 目录，别手抄别的工程的）。
3. 构建：`flutter build hap --release`（调试用 `--debug`）。
4. 运行：`flutter run -d <device-id>`，设备 id 从 `flutter devices` 里取（ohos 设备会单独列出）。
5. 产物：`ohos/entry/build/**/outputs/**/*.hap`（路径随 Flutter/DevEco 版本略有差异，以构建日志末尾的 `EntryPoint` 行为准）。

约束（踩过才知道）：

- **分支与 Flutter 版本绑定**：ohos-flutter 的每个分支对应一个上游 Flutter 版本，工程 `environment.sdk` 与依赖版本要一起对齐；换分支后必须 `flutter clean` 再构建，混用缓存会出现找不到 `dart:ui` 之类的怪错。
- **依赖 DevEco 的工具链**：hvigor、SDK、签名工具都由 DevEco 提供。只有 standalone SDK、没装 DevEco 时，`flutter build hap` 通常卡在 hvigor 或签名步骤。
- **签名是硬门槛**：`ohos/build-profile.json5` 的 `signingConfigs`（证书 / profile / keystore）没配好，debug 包装不上设备。证书要能通过真机校验，模拟器相对宽松。
- **插件生态**：pub 上的插件默认不含 ohos 实现，需要 OpenHarmony SIG 适配版（依赖里换 fork 或用 `dependency_overrides`）。不支持的插件在 ohos 上会编译失败或运行时 missing plugin。
- **代码里的平台判断**：ohos 上 `Platform.isAndroid` 为 false、`Platform.isIOS` 也为 false。用显式探测或编译期常量，别靠 `isAndroid` 兜底。
- 标准工具链的 Dart MCP（`dart mcp-server`）连的是标准 Flutter 的 DTD，**不能**给 ohos 版热重载；ohos 调试用 `flutter run` 的交互键或路线 B。

## 路线 B：harmonyos-mcp

本插件的 Flutter 预设已把 `harmonyos-mcp@0.3.0` 注册为 MCP（`npx -y` 启动，启动失败不阻塞预设）。工具名前缀 `mcp__harmonyos__`，与 `session_show_defaults` / `session_set_defaults` 配合使用：

1. `mcp__harmonyos__session_show_defaults` —— 先看当前会话默认值（SDK 路径、设备、bundle），别猜。
2. `mcp__harmonyos__emu_list` / `mcp__harmonyos__device_list` —— 找可用目标；`emu_start` 起模拟器。
3. `mcp__harmonyos__session_set_defaults` —— 固定 SDK 路径与默认设备，后续命令不用重复传。
4. `mcp__harmonyos__build_install_launch`（或分步 `build` → `install` → `launch`）—— 构建并部署。
5. 调试：`screenshot`、`ui_dump`、`find_ui`、`tap`、`swipe`、`input_text`；诊断：`app_state`、`logs_dump`、`wait_for_log`、`pull_file`。
6. 收尾：`emu_stop`、`session_clear_defaults`（不留后台进程与默认值）。

注意：

- 工具表随 `harmonyos-mcp` 版本变（0.3.0 实测约 33 个），别硬编码数量，先看工具列表。
- 它自己报的 `serverInfo` 版本可能是 0.1.1，与包版本不一致，属正常。
- web 模拟器需要 adb，本机没装；真机走 hdc 通道。
- 需要 node 16+：本机 node 只在 nvm 下（`/Users/anrongjie/.nvm/versions/node/v22.21.1/bin`），插件补丁已把它拼进 PATH。

## 路线 C：hdc 直连（装包 / 截图 / 日志）

```bash
export PATH="$HOME/Library/Huawei/Sdk/openharmony/9/toolchains:$PATH"

hdc list targets                                  # 设备列表（有 serial 才算连上）
hdc tconn 127.0.0.1:5555                          # 连模拟器（端口以实际为准）
hdc install ./entry-default-signed.hap            # 装包
hdc file send ./app.hap /data/local/tmp/          # 或先传再装
hdc shell aa start -a EntryAbility -b com.example.app   # 启动（ability/bundle 名换成自己的）
hdc shell ps -ef | grep com.example.app           # 进程是否活着
hdc shell hilog -x                                # 取日志（-x 是清空后打印，按需）
hdc shell bm uninstall -n com.example.app         # 卸载
```

取截图（首选系统快照，不依赖 uitest）：

```bash
hdc shell snapshot_display -f /data/local/tmp/s.jpeg
hdc file recv /data/local/tmp/s.jpeg ./s.jpeg
```

老固件没有 `snapshot_display` 时退回 uitest（注意 `-p` 参数与版本相关，先 `hdc shell uitest --help`）：

```bash
hdc shell uitest screenCap -p /data/local/tmp/s.jpeg
hdc shell uitest dumpLayout -p /data/local/tmp/layout.json
hdc file recv /data/local/tmp/layout.json ./layout.json
```

验证顺序（缺一步就别下结论）：

1. `hdc list targets` 有目标，且 `hdc shell echo ok` 能执行。
2. 装包返回成功（失败先看签名与设备 API 版本）。
3. 进程存活（`ps` 里有 bundle 名）——只有装包成功但启动崩溃时这一步才暴露。
4. 截图/UI 树能看到预期界面。
5. `hilog` 里没有 `FATAL` / 未捕获异常。

hdc 版本必须与设备固件匹配，否则会报 `[Fail]ExecuteCommand need connect-key` 或协议错误；本机 1.2.0a 偏旧，连新版模拟器可能要先升 SDK 里的 toolchains。

## 鸿蒙与 Android 的语义差异

- `Platform.isAndroid` 在 ohos 为 false；`dart:io` 的路径、进程、socket 在 ohos 上行为不同，权限模型也不同（需要 `ohos.permission.*` 并在 `module.json5` 的 `requestPermissions` 声明）。
- 应用入口是 `EntryAbility`（Stage 模型），不是 Activity；`module.json5` 声明 ability 与权限。
- 后台/长任务、通知、定位都要单独的鸿蒙权限与 API，Android 代码不能直接复用。
- 返回键、手势、安全区、字体缩放与 Android 不完全一致，UI 要在真机上看。

## 交付前检查

- 说清楚用的是哪条路线、哪个 Flutter（标准版还是 ohos-flutter）、哪个设备 id。
- 构建产物路径、安装结果、启动结果、截图或日志，至少给两项实证。
- 没真机时明确写「未在鸿蒙设备上验证」，不要把编译通过说成跑通。

## 参考

- `<SKILL_ROOT>/references/harmonyos.md`：本机 SDK 目录与版本、三条路线的完整命令、hdc 参数变更与失败原文、权限与 profile 说明。
