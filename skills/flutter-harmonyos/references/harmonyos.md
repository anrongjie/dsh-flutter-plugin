# HarmonyOS / OpenHarmony 详细参考

## 一、本机 SDK 与工具（standalone 命令行版）

```text
~/Library/Huawei/Sdk/
├── default/                      # 指向当前选中的 SDK 根，里面是 sdk-pkg.json
├── hmscore/3.1.0/                # HMOS 扩展（部分 API 与签名工具在此）
└── openharmony/9/                # OpenHarmony SDK 9
    ├── ets/                      # ArkTS 声明
    ├── js/                       # 模块定义（api/@ohos.xxx.d.ts）
    ├── native/                   # C/C++ 头与库
    ├── previewer/                # 预览器
    └── toolchains/               # hdc、hvigor 等
~/Library/Huawei/ohpm/            # ohpm 包管理器（bin/ohpm）
```

- 只装了 standalone SDK，**没有 DevEco Studio**：`/Applications/DevEco-Studio.app` 不存在，`/Applications/DevEco-Studio Preview.app` 也没有。因此没有 hvigorw 的默认工程模板、没有签名证书管理界面，`hvigor` 相关能力只能靠 SDK 自带的那份。
- `hdc` 版本 1.2.0a（`hdc -v`），偏旧。
- 本机 `adb` 不存在：鸿蒙 web 模拟器与 Android 调试都用不了，只能走真机或原生模拟器。

更新链：OpenHarmony 版 Flutter 官方文档要求 DevEco Studio 的 SDK + hvigor；只有 standalone SDK 时通常能编译 ArkTS 工程，但签名工具缺 UI 入口，需要手写 `build-profile.json5` 并准备 `.p12` / `.cer` / `.p7b`。

## 二、路线 A：OpenHarmony 版 Flutter

仓库：`https://gitcode.com/openharmony-sig/flutter_flutter`

```bash
git clone https://gitcode.com/openharmony-sig/flutter_flutter.git ohos-flutter
cd ohos-flutter && git branch -a          # 分支/标签与上游 Flutter 版本绑定，形如 3.22.0-ohos
git checkout 3.22.0-ohos                  # 换成与本机工程匹配的那个
export PATH="$HOME/ohos-flutter/bin:$PATH"
"$HOME/ohos-flutter/bin/flutter" doctor -v
```

预期 `doctor -v` 里出现：

```text
[✓] HarmonyOS toolchain - develop for HarmonyOS devices
    • OpenHarmony SDK at ...
    • hvigor at ...
```

没有这一行 = 用的还是标准 Flutter（PATH 没生效，或 shell 缓存了旧的 flutter 路径；用 `which -a flutter` 确认）。

工程侧：

```bash
"$HOME/ohos-flutter/bin/flutter" create --platforms=ohos .
"$HOME/ohos-flutter/bin/flutter" pub get
"$HOME/ohos-flutter/bin/flutter" build hap --release
"$HOME/ohos-flutter/bin/flutter" devices
"$HOME/ohos-flutter/bin/flutter" run -d <ohos-device-id>
```

生成物：`ohos/` 下 `entry/`、`build-profile.json5`、`oh-package.json5`、`hvigorfile.ts`。

签名（`ohos/build-profile.json5`）：

```json5
{
  "app": {
    "signingConfigs": [
      {
        "name": "default",
        "type": "HarmonyOS",
        "material": {
          "certpath": "signing/xxx.cer",
          "storePassword": "******",     // 加密后的密文，不是明文口令
          "keyAlias": "debugKey",
          "keyPassword": "******",
          "profile": "signing/xxx.p7b",
          "signAlg": "SHA256withECDSA",
          "storeFile": "signing/xxx.p12"
        }
      }
    ]
  }
}
```

失败时的典型原文：

- `Failed to install the HAP because the signature is invalid` —— 证书/profile 与设备不匹配，或 profile 里没包含该设备 UDID。
- `hvigor not found` —— PATH 里没有 DevEco/SDK 的 hvigor，或 `HVIGOR_PATH` 未设。
- `The SDK version is not supported` —— 工程 `compileSdkVersion` 高于本机 SDK（本机 OpenHarmony SDK 是 9）。

分支与版本对应关系以仓库 README 为准，不要凭记忆写版本号；错误的组合通常在 `flutter pub get` 或第一次 `build hap` 时炸，报错信息会指向 SDK 版本不匹配。

## 三、路线 B：harmonyos-mcp

启动方式（本插件预设里的写法）：

```yaml
- id: mcp-harmonyos
  name: '@deepseek-ai/dsh-mcp-client'
  config:
    serverName: harmonyos
    transport: stdio
    command: /bin/sh
    args:
      - -c
      - |
        export PATH="/Users/anrongjie/.nvm/versions/node/v22.21.1/bin:/Users/anrongjie/flutter/bin:$HOME/Library/Huawei/Sdk/openharmony/9/toolchains:$PATH"
        exec npx -y harmonyos-mcp@0.3.0
    failOnStartupError: false
    toolCallTimeoutMs: 300000
```

工具分组（0.3.0，名字可能随版本变）：

| 分组 | 工具 |
|---|---|
| 会话 | `session_show_defaults`、`session_set_defaults`、`session_clear_defaults` |
| 设备/模拟器 | `device_list`、`emu_list`、`emu_start`、`emu_stop`、`device_connect` |
| 工程与构建 | `project_create`、`build`、`build_install_launch`、`install`、`uninstall` |
| 运行控制 | `launch`、`stop`、`restart` |
| 观测 | `screenshot`、`ui_dump`、`find_ui`、`app_state`、`logs_dump`、`wait_for_log`、`pull_file` |
| 输入 | `tap`、`swipe`、`input_text`、`press_key` |

常见坑：

- **会话默认值要显式设**：不 `session_set_defaults` 时每条命令都要带 SDK/设备参数，模型容易漏。
- **模拟器要先起**：`emu_start` 之后等 `device_list` 出现目标再构建，否则 `build_install_launch` 报设备不存在。
- **超时**：首次构建可能几分钟，`toolCallTimeoutMs` 给了 300000（5 分钟）；再长就拆成 `build` 与 `install` 两步。
- **收尾**：`emu_stop` + `session_clear_defaults`，否则模拟器进程常驻，下次 `emu_list` 状态脏。

## 四、路线 C：hdc 命令行

```bash
export PATH="$HOME/Library/Huawei/Sdk/openharmony/9/toolchains:$PATH"
hdc -v
hdc list targets
```

连接：

```bash
hdc tconn 127.0.0.1:5555            # 模拟器（端口以实际为准）
hdc tconn 192.168.1.20:5555         # 无线真机
hdc kill                            # 卡住时重启 hdc 服务
```

装包与启动：

```bash
hdc install ./entry-default-signed.hap
hdc shell aa start -a EntryAbility -b com.example.app
hdc shell aa force-stop com.example.app
hdc shell bm uninstall -n com.example.app
hdc shell bm dump -n com.example.app          # 查已安装包信息
```

截图与 UI：

```bash
hdc shell snapshot_display -f /data/local/tmp/s.jpeg && hdc file recv /data/local/tmp/s.jpeg ./s.jpeg
hdc shell uitest screenCap -p /data/local/tmp/s.jpeg     # 老固件
hdc shell uitest dumpLayout -p /data/local/tmp/layout.json
hdc shell uitest uiInput click 500 1200                   # 按坐标点
hdc shell uitest uiInput swipe 500 1500 500 500 300       # 滑动
hdc shell uitest uiInput keyEvent 2                        # 返回键（keycode 2）
```

日志：

```bash
hdc shell hilog -x                     # 清空并持续打印
hdc shell hilog -x | grep -i flutter   # 只留 Flutter 相关
hdc shell hilog -T app                 # 按 tag 过滤（tag 名以应用为准）
hdc shell hilog -r                     # 清空缓冲
```

文件：

```bash
hdc file send ./app.hap /data/local/tmp/
hdc file recv /data/local/tmp/s.jpeg ./s.jpeg
```

失败原文对照：

| 原文 | 含义 |
|---|---|
| `[Fail]ExecuteCommand need connect-key` | 没有设备连接，或 hdc 与服务端协议不匹配（版本不配套） |
| `[Fail]Error opening ... permission denied` | 路径不可写，换 `/data/local/tmp/` |
| `error: failed to install bundle. code:9568289` | 签名校验失败 |
| `error: failed to install bundle. code:9568320` | 已存在更高版本 / 降级安装被拒（先 `bm uninstall`） |
| `hb install` 超时 | 设备存储或 hdc 服务卡住，`hdc kill` 后重试 |

## 五、权限与工程配置

- 权限声明在 `ohos/entry/src/main/module.json5` 的 `requestPermissions`，运行时申请用 `abilityAccessCtrl`。
- 需要联网：`ohos.permission.INTERNET`；读相册、定位、通知各有独立权限名。
- `module.json5` 里 `abilities` 定义 `EntryAbility`（`srcEntry: "./ets/entryability/EntryAbility.ets"`），启动参数 `-a EntryAbility` 与它对应。
- 应用标识是 bundleName（`com.example.app`），与 Android 的 applicationId 概念对应但格式不同（至少三段）。

## 六、可选：dsh-hdc-bridge

`dsh-hdc-bridge` 是另一个插件（12 个设备工具：设备列表、安装、启动、日志、截图、文件等），要求 **hdc 3.x**；本机 1.2.0a 不满足，装了也用不了。要上它得先把 SDK 里的 toolchains 升到 3.x，并确认与真机固件匹配。

## 七、不要把标准 Flutter 的结论套到鸿蒙

- 标准 `flutter doctor` 全绿 ≠ 能出 hap；两者是不同 SDK。
- 标准 Flutter 的 `dart mcp-server` / DTD 不驱动 ohos 设备。
- `flutter build apk` 成功与 ohos 无关。
- 报告里要写清「用的是哪条路线、哪个 Flutter、哪个设备」，否则「跑通了」无法复现。
