# Flutter 跨平台

一个 DSH 插件，做两件事：**给所有会话装一套 Flutter 技能**，**顺手提供一个开箱能用的 Flutter 开发预设**。两件事在同一个包、同一次安装里完成。

## 为什么是「插件 + 预设」而不是二选一

- **插件（bundle）**是 DSH 的安装单位：装一次、能在插件页看到、能停用和卸载。
- **预设（agent preset）**是使用单位：插件里声明一个预设行，就多出一个可选的工作模式。

技能放在插件这一层（host 半边注册），所以**任何预设的会话都能用**——标准预设、你自己建的预设、别的插件带的预设，问「帮我看这个 Flutter 报错」时都能命中。用户 `~/.dsh/skills` 下若有同名技能，按 DSH 的就近规则优先，不会被本插件覆盖。

## 技能

`skills/` 下每个带 `SKILL.md` 的目录都会被注册（目录里有几个就加载几个）。下面五个是手写的 Flutter 入口；官方 Dart/Flutter 技能包也放在同一层，名字以 `dart-` / `flutter-` 开头，按需命中。

| 技能 | 什么时候命中 |
|---|---|
| `flutter-dev` | 日常开发入口：环境与工具链确认、`flutter create/get/run`、项目结构约定、平台差异与原生通道、Dart MCP 控制运行中的应用、验证顺序、故障速查 |
| `flutter-ui` | 界面与动效：设计 token、Widget 拆分、布局与溢出、响应式断点、主题与深色、动画生命周期、表单与无障碍、国际化与 RTL、资源与图片 |
| `flutter-testing` | 测试策略与实操：单元 / Widget / golden / 集成各自测什么、`flutter test` 参数、pump 与异步、MockClient 与假实现、平台通道 mock、golden 的字体与平台差异、常见假失败 |
| `flutter-release` | 构建与发布：版本号与构建号、`--dart-define` 与混淆、Android 签名与 aab、iOS 证书与 ipa、Web 子路径与 CanvasKit、桌面打包、权限与隐私文案、发布前清单 |
| `flutter-harmonyos` | 鸿蒙目标：三条路线（OpenHarmony 版 Flutter 出 hap、harmonyos-mcp、hdc 直连）、本机 SDK 现状、签名门槛、装包启动截图取日志、与 Android 的语义差异、验证清单 |

`flutter-dev` 是入口，会按任务把其余四个指过去；不相关的任务不会把五份长文全塞进上下文。

## 预设里有什么

预设 id 是 `flutter`，名字「Flutter 跨平台」，排在预设列表第 5 位。它的组成：

- 人设：跨平台 Flutter 工程师，先摸环境再动手，改完要跑验证，不把「编译通过」当「跑通」。
- 技能：点名 `skills/` 里的五个 Flutter 入口技能（技能本身由插件全局提供，预设只是点名）。
- 工具：文件读写与搜索、Bash、后台任务、待办、计划、子代理、Web 搜索与抓取、插件管理、定时任务。
- 技能扫描：项目 `.dsh/skills` / `.agents/skills` 照常生效。
- MCP：`dart mcp-server`（官方 Dart/Flutter MCP，控制运行中的 app）与 `harmonyos-mcp`（鸿蒙模拟器/真机）。

两个 MCP 都是懒启动、启动失败不阻塞预设：没装鸿蒙环境时，预设照常可用，只是没有 `mcp__harmonyos__*` 工具。

## 技能与预设的关系（排查用）

- 插件页看到的这一项 = 安装单位。
- 预设下拉里的「Flutter 跨平台」= 本插件声明出来的模式。
- 两者同名，但**不是重复安装**。停用插件 → 预设一起消失；只切换预设 → 插件还在，技能仍在别的预设里可用。
- 技能改了不生效：先确认没有第二份同名单技能（`~/.dsh/skills/<name>/SKILL.md` 或项目 `.dsh/skills/`），就近层会盖掉包内版本。

## 本机环境基线

技能里的路径与版本来自 2026-12 的实测，写进技能是为了少走弯路，不是硬性要求：

- Flutter 3.50.0 stable：`/Users/anrongjie/flutter/bin/flutter`（Dart 3.14.0）
- Node：只有 nvm 的 v22.21.1（`/Users/anrongjie/.nvm/versions/node/v22.21.1/bin`），系统 PATH 里没有
- HarmonyOS：standalone SDK `~/Library/Huawei/Sdk`，hdc 1.2.0a，ohpm 已装；**没有 DevEco Studio、没有 adb**

换机器或升级后，按 `flutter-dev` 的「先确认环境」小节重跑一遍，再把差异补进 `skills/flutter-dev/references/toolchain.md`。

## 安装 / 卸载

本包按可发布标准打包（`files`、`exports`、`locale`、`icon`、`docs` 齐全），但当前是本地 link 安装：

```bash
# 在 profile 目录里把本包加进 dsh.profile.bundles（或让 DSH 的插件管理做）
dsh plugin add /path/to/dsh-flutter-plugin
```

卸载走插件页的「移除」，或从 `dsh.profile.bundles` 里去掉这一项。**不要直接删目录**：link 安装的 node_modules 是指向它的软链，删了会断链。

## 包结构

```text
dsh-flutter-plugin/
├── cordis.patch.yml          # 插件行 + preset-flutter 行
├── lib/
│   ├── index.js              # 注册技能（host 半边）
│   └── skills.js             # 读 skills/*/SKILL.md，实现 skills provider
├── skills/
│   ├── flutter-dev/          # SKILL.md + references/toolchain.md
│   ├── flutter-ui/
│   ├── flutter-testing/
│   ├── flutter-release/      # SKILL.md + references/platforms.md
│   └── flutter-harmonyos/    # SKILL.md + references/harmonyos.md
├── locale/{zh,en}.json
├── icon.svg
└── docs/DETAIL.md
```

技能文件的约束：`SKILL.md` 开头是一段 YAML frontmatter，读 `name` 与 `description`；`description` 既可以写单行，也可以用块标量（`description: >-` / `|` 换行续写，官方技能包就是这么写的）。其余字段（如 `whenToUse`）写在正文里。`<SKILL_ROOT>` 会被替换成该技能目录的绝对路径，`<PLUGIN_ROOT>` 是包根目录——引用 references 时用前者。

## 后续可加（尚未实现）

- 四个工具：`flutter_devices` / `flutter_create` / `flutter_build` / `flutter_doctor`。价值是把「本机状态」变成结构化返回值，而不是让模型读几屏文本；暂缓是因为 Dart MCP 已覆盖「控制运行中的应用」，先避免重复。
- 技能侧的 `flutter-package`（发布 pub 包）与 `flutter-ci`（GitHub Actions 矩阵）可以按需再拆。
