# 各目标平台的构建、权限与发布细节

只列容易踩的点；命令以当前 Flutter 版本 `flutter build <platform> -h` 为准。

## Android

- 构建：`flutter build apk --release` / `--debug`；上架 Play 用 `flutter build appbundle`；减体积用 `--split-per-abi`。
- 工具链：JDK 17、AGP、Gradle、Kotlin、`compileSdk` 必须成组对齐；Flutter 升级后第一个报错通常来自这里。
- 权限：`AndroidManifest.xml` 里加 `uses-permission`；Android 13+ 的 `POST_NOTIFICATIONS`、`READ_MEDIA_IMAGES` 要运行时申请，别忘了 `compileSdk >= 33`。
- 混淆与体积：`--analyze-size` 看构成；R8 规则放 `android/app/proguard-rules.pro`，插件混淆崩溃多来自这里。
- 签名：`android/key.properties` + `build.gradle` 的 `signingConfigs`，不要提交 keystore。
- 没有 adb 时：装 platform-tools 或把 `~/Library/Android/sdk/platform-tools` 加进 PATH，`flutter devices` 才能看到真机。

## iOS / macOS

- iOS 编译验证：`flutter build ios --release --no-codesign`；分发：`flutter build ipa`（需要证书 + provisioning profile）。
- 权限文案全在 `ios/Runner/Info.plist`：相机 `NSCameraUsageDescription`、相册 `NSPhotoLibraryUsageDescription`、定位、麦克风、通知；缺一条会被拒审或直接闪退。
- ATS：需要 http 时在 Info.plist 里加 `NSAppTransportSecurity`（尽量只开 `NSAllowsLocalNetworking` 或按域名例外）。
- Pod 问题：`cd ios && pod install --repo-update`；老工程 `Podfile` 的 `platform :ios` 低于依赖最低版本时先抬版本。
- macOS：网络访问要同时在 `macos/Runner/DebugProfile.entitlements` 与 `Release.entitlements` 开 `com.apple.security.network.client`；读写文件要对应 entitlement；沙盒 App 访问 `~/Documents` 等目录会静默失败。
- `flutter build macos` 产物是 `.app`；分发改成 notarize + dmg（Flutter 不代劳）。

## Web

- 构建：`flutter build web --release`；子路径部署加 `--base-href /app/`，否则资源 404 白屏。
- 渲染器：新版用 `--wasm`（可配 `--wasm-dry-run` 先验证兼容）；`--web-renderer` 在新版本已移除，以 `flutter build web -h` 为准。
- CanvasKit 默认从 CDN 拉，离线/内网要自托管并设 `FLUTTER_WEB_CANVASKIT_URL`（或 `--no-web-resources-cdn`）。
- 网络：浏览器 fetch 受 CORS 约束，服务端必须回 CORS 头；`Access-Control-Allow-Origin: *` 不能与 credentials 同用。
- 不能用 `dart:io`：文件、socket、进程全部走 `package:web` 或服务端。
- 首屏体积：字体子集化、延迟加载（`deferred as`）、拆多个 web 入口。

## 桌面（Windows / Linux）

- Windows：开「开发者模式」（插件需要符号链接权限）；`flutter build windows` 产物在 `build/windows/x64/runner/Release`。
- Linux：`clang cmake ninja-build pkg-config libgtk-3-dev` 缺一不可（Debian/Ubuntu 系对应 `apt install`）。
- 窗口/菜单/托盘等桌面能力用插件（`window_manager`、`tray_manager` 等），不是 Flutter 核心 API。
- 桌面端默认没有移动端的生命周期语义：后台/焦点切换要自己处理。

## 通用

- 新增平台目录后检查 `.gitignore` 是否已忽略 `build/`、`.dart_tool/`、`ios/Pods/`、`android/.gradle/`。
- `flutter clean` 后必须重新 `flutter pub get`，否则 `.dart_tool/package_config.json` 缺失导致 analyze 全红。
- 多平台构建矩阵放 CI 时，每个平台跑独立 job，不要串在一条命令里。
