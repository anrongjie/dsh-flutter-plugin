---
name: flutter-release
description: Flutter 发布与构建：版本号与构建号、--dart-define 与混淆、Android 签名与 App Bundle、iOS 证书与 ipa、Web 子路径与 CanvasKit、macOS/Windows/Linux 桌面打包、各平台权限文案与 entitlements、发布前检查清单。要给各平台出安装包、配签名、加权限、上架或排查构建产物问题时使用。
whenToUse: 任务涉及 flutter build 任一目标、签名与证书、应用权限与隐私说明、版本号/构建号、上架包（apk / aab / ipa / web 产物 / 桌面安装包）、产物体积或混淆时读本技能。日常开发运行用 flutter-dev，不读这里。
---

# Flutter 构建与发布

## 一、版本号与构建标识

- `pubspec.yaml` 的 `version: 1.2.3+45` 是唯一来源：`1.2.3` 是版本名，`45` 是构建号（Android `versionCode`、iOS `CFBundleVersion`）。
- 临时覆盖：`flutter build apk --build-name=1.2.3 --build-number=46`。
- 构建号**只能递增**：商店拒收同号包，回滚时也要用更大的号。
- 环境差异用 `--dart-define` / `--dart-define-from-file=config/prod.json`，不要把 key 写进源码；代码里用 `String.fromEnvironment('API_BASE')` 读。
- 需要防逆向时加 `--obfuscate --split-debug-info=build/symbols`，**symbols 目录必须留存**，否则线上崩溃栈无法还原。

## 二、构建矩阵

| 目标 | 命令 | 产物 |
|---|---|---|
| Android APK | `flutter build apk --release` | `build/app/outputs/flutter-apk/app-release.apk` |
| Android 分架构 | `flutter build apk --release --split-per-abi` | 同目录 `app-armeabi-v7a` / `app-arm64-v8a` / `app-x86_64` |
| Android 上架 | `flutter build appbundle --release` | `build/app/outputs/bundle/release/app-release.aab` |
| iOS 编译验证 | `flutter build ios --release --no-codesign` | `build/ios/iphoneos/Runner.app` |
| iOS 分发 | `flutter build ipa` | `build/ios/ipa/*.ipa`（要证书 + provisioning profile） |
| Web | `flutter build web --release --base-href /app/` | `build/web/` |
| macOS | `flutter build macos --release` | `build/macos/Build/Products/Release/*.app` |
| Windows | `flutter build windows --release` | `build/windows/x64/runner/Release/` |
| Linux | `flutter build linux --release` | `build/linux/x64/release/bundle/` |
| 体积分析 | `flutter build apk --release --analyze-size` | 终端输出各库占用 |

- 参数随版本变化（尤其 Web 渲染器、ipa 导出方式），不确定时先 `flutter build <target> -h`。
- 构建前跑一遍 `flutter analyze` 与 `flutter test`；构建能过不代表逻辑对。
- 同一份代码多平台构建放 CI 时，每个平台一个独立 job，不要串在一条命令里。

## 三、Android

- 签名：`android/key.properties` 存 `storeFile` / `storePassword` / `keyAlias` / `keyPassword`，`build.gradle(.kts)` 里读它并配 `signingConfigs`；**keystore 与 key.properties 都不进仓库**，用 CI secret 注入。丢了 keystore 等于丢了这个应用的更新权。
- 工具链：JDK 17、AGP、Gradle、Kotlin、`compileSdk` 要成组对齐；Flutter 升级后第一个报错通常来自这里。`minSdk` 低于插件要求时抬 `minSdk`，不要降插件。
- 权限与 targetSdk：Android 13+ 的通知（`POST_NOTIFICATIONS`）、媒体读取（`READ_MEDIA_IMAGES` / `VIDEO` / `AUDIO`）要运行时申请，且 `compileSdk >= 33`；未声明权限直接调用会静默失败。
- 上架：`aab` 是 Play 要求的格式；国内渠道多用 `apk`，渠道差异用 `--dart-define` 或 flavor 处理，不要为每个渠道改代码。
- 混淆：R8 规则放 `android/app/proguard-rules.pro`；插件相关崩溃（反射、序列化）多来自这里，加 keep 规则前先确认是 R8 删的。

## 四、iOS / macOS

- 编译验证不需要证书：`flutter build ios --release --no-codesign`。能过说明 Dart 与 Pod 依赖没问题，签不上是另一层问题。
- 分发要三样：开发者证书、App ID、provisioning profile；Xcode 里配好或用 `--export-method`（development / ad-hoc / app-store，具体取值见 `flutter build ipa -h`）。
- 权限文案全在 `ios/Runner/Info.plist`：相机、相册、定位、麦克风、通知、追踪……**缺一条要么闪退要么被拒审**；文案要说明用途，不能写「需要此权限」。
- ATS：要请求 http 时加 `NSAppTransportSecurity`，尽量只开 `NSAllowsLocalNetworking` 或按域名例外，不要全局 `NSAllowsArbitraryLoads`。
- Pod：`cd ios && pod install --repo-update`；`Podfile` 里 `platform :ios` 低于依赖最低版本时先抬版本。
- macOS：网络要同时在 `macos/Runner/DebugProfile.entitlements` 与 `Release.entitlements` 开 `com.apple.security.network.client`；文件访问要对应 entitlement；沙盒 App 访问 `~/Documents` 会静默失败。
- macOS 分发的 `.app` 还要签名 + notarize + 打 dmg，Flutter 不代劳。

## 五、Web

- 子路径部署必须 `--base-href /app/`，否则首屏白屏、资源 404。
- 渲染：新版用 `--wasm`（可先 `--wasm-dry-run` 验证兼容性）；`--web-renderer` 在新版本已移除，以 `-h` 为准。
- CanvasKit 默认从 CDN 加载，内网/离线要自托管并设 `FLUTTER_WEB_CANVASKIT_URL`（或 `--no-web-resources-cdn`）。
- 部署：`build/web/` 是纯静态目录，需要服务端回正确 MIME（`.wasm` 必须是 `application/wasm`），并开 gzip/brotli；入口 `index.html` 与 `flutter_service_worker.js` 要禁缓存或用 `--pwa-strategy` 控制。
- CORS：浏览器侧请求受服务端 CORS 约束；`Access-Control-Allow-Origin: *` 不能与 credentials 同用。
- Web 上 `dart:io` 不可用：文件、socket、进程要走 `package:web` 或服务端。

## 六、Windows / Linux 桌面

- Windows：开「开发者模式」（插件需要符号链接权限），否则 `flutter build windows` 会失败；产物需要连同 `data/` 目录一起分发。
- Linux：`clang cmake ninja-build pkg-config libgtk-3-dev` 缺一不可。
- 桌面没有移动端的生命周期语义：后台、焦点、退出确认都要自己处理。
- 安装包（msix / dmg / deb / AppImage）不是 Flutter 自带能力，用第三方打包工具，且要在真机上验证安装后能启动。

## 七、发布前检查清单

1. `flutter analyze` 无新告警、`flutter test` 全绿（记录命令与结果）。
2. 版本名与构建号已递增，且与商店后台一致。
3. 目标平台真实构建过一次，安装到设备/打开网页冒烟一遍——不是只看编译成功。
4. 权限：新增的每个权限都有运行时申请与用户可见的理由；iOS 每条 `Info.plist` 文案都写全。
5. 环境：`--dart-define` 指向正确环境（生产别连测试后端）；密钥不在包里明文中。
6. 体积：`--analyze-size` 看有没有意外引入的大资源；图片/字体是否已子集化。
7. 回滚方案：前一版可重装，数据迁移（数据库/本地存储）向后兼容。
8. 鸿蒙目标另算，见 `flutter-harmonyos`。

## 参考

- `<SKILL_ROOT>/references/platforms.md`：各平台的构建、权限与发布细节补充。
