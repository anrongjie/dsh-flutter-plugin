---
name: flutter-testing
description: Flutter 测试策略与实操：单元 / Widget / golden / 集成测试各自该测什么，flutter test 的命令与参数，pump 与异步、MockClient 与假实现、平台通道 mock、golden 的字体与平台差异、常见假失败与顺序依赖。写测试、修红测、补覆盖率、给界面加像素回归时使用。
whenToUse: 任务是新增或修复测试、判断该写哪一层测试、测试在本机过但在 CI 挂、需要给 UI 加 golden 回归、mock 平台通道或网络、或要解释覆盖率数字时读本技能。
---

# Flutter 测试

## 一、先选层，再写

| 层 | 测什么 | 代价 | 位置 |
|---|---|---|---|
| 单元 | 纯逻辑、序列化、状态机、格式化 | 毫秒级，最该多写 | `test/**/*_test.dart` |
| Widget | 一棵子树在给定状态下的渲染与交互（找元素、点、输入、断言文案） | 百毫秒级 | `test/**/*_test.dart` |
| golden | 像素/布局锁定，回归时人眼可 diff | 受字体与平台影响，易假红 | `test/goldens/` + 测试文件 |
| 集成 | 真机/模拟器上的端到端流程、权限、原生通道 | 分钟级，需要设备 | `integration_test/` |

写测试的顺序建议：**先给能复现 bug 的单元/Wedget 测试，再改代码**。修完 bug 没有测试，等于下次还会回来。

## 二、命令

```bash
flutter test                                    # 全部（单元 + Widget）
flutter test test/foo_test.dart                 # 单文件
flutter test test/foo_test.dart --plain-name "登录失败"   # 按测试名过滤
flutter test --coverage                         # 产出 coverage/lcov.info
flutter test --update-goldens                   # 重新生成基准图（改完必须看 diff）
flutter test --test-randomize-ordering-seed=random  # 抓顺序依赖
flutter test --concurrency=1                    # 排查并发导致的偶发失败
flutter test integration_test/app_test.dart -d <device-id>   # 集成测试要设备
```

- CI 上加 `--reporter expanded`（或 `json`）方便定位；本地默认 reporter 就够。
- 覆盖率只用来看「哪块完全没测」：100% 行覆盖不等于行为正确，别为了数字写空断言。

## 三、Widget 测试

```dart
testWidgets('点击后显示错误文案', (tester) async {
  await tester.pumpWidget(const MaterialApp(home: LoginPage()));
  await tester.enterText(find.byKey(const Key('email')), 'a@b.c');
  await tester.tap(find.widgetWithText(FilledButton, '登录'));
  await tester.pump();                       // 触发一帧
  expect(find.text('密码不能为空'), findsOneWidget);
});
```

要点：

- 被测页面依赖 Provider / Bloc / 路由时，包一层真实的壳（`ProviderScope`、`BlocProvider`、`MaterialApp`），不要为了测试改造生产代码。
- `pump()` 推一帧；`pump(Duration)` 推指定时间；`pumpAndSettle()` 反复推直到没有帧排队。**有无限动画（`CircularProgressIndicator`、循环 `AnimationController`）时 `pumpAndSettle` 会超时**，改用 `pump(const Duration(milliseconds: 300))` 或先把加载态替掉。
- 断言优先用可见文案、`Key`、语义标签；少用 `find.byType` 直接点（同类型元素一多就脆）。
- 交互要 `await`；`tap` 之后不 `pump` 就断言，是「本地过了 CI 挂」的常见原因。
- 平台通道在测试里没有原生实现：用
  `TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(channel, handler)`
  返回假数据，否则调用挂起或抛 `MissingPluginException`。
- 测试环境里 `HttpClient` 被替换成返回 400 的假实现，真网络请求一定失败——这不是 bug，是要 mock 的信号。

## 四、假实现与依赖注入

- 简单接口优先手写 fake（`class FakeClock implements Clock`），比引 mockito + 生成代码轻。
- 需要 stub 网络：给被测代码注入 `http.Client`，测试里传 `MockClient((req) async => http.Response('{}', 200))`（`package:http/testing.dart`）。
- 不要 mock 单例/静态方法：那说明设计上没留接缝，先把依赖改成构造注入，再测。
- 时间相关逻辑注入 `Clock`（`package:clock`），测试里 `withClock(Clock.fixed(...))`；直接 `DateTime.now()` 的代码在跨时区/跨月边界上必有偶发失败。
- 每个测试清理自己创建的东西：`addTearDown(() => controller.dispose())`；`setUp` 里建的全局状态在 `tearDown` 里还原。

## 五、golden 测试

```dart
testWidgets('卡片在窄屏不溢出', (tester) async {
  await tester.binding.setSurfaceSize(const Size(360, 640));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  await tester.pumpWidget(const MaterialApp(home: ReportCard()));
  await expectLater(find.byType(ReportCard), matchesGoldenFile('goldens/report_card_360.png'));
});
```

- golden 对**字体、平台、像素比**敏感：默认测试字体是 Ahem（方块），要看真实排版必须加载字体（`golden_toolkit` 的 `loadAppFonts`，或自己用 `FontLoader` 读 `assets/fonts`）。
- 只在固定环境跑 golden（同一个 CI 镜像），本地 macOS 生成的图与 CI Linux 的图经常不同像素。
- `--update-goldens` 之后必须真的看图：它是二进制 diff，自动更新会把错误也一起「修正」掉。
- 用例本身要固定尺寸、固定主题、固定语言，避免同一张图因为系统深色模式或 locale 变样。
- 适合 golden 的：图标集、复杂布局、空/错误态。不适合的：动画中间帧、网络图片。

## 六、集成测试

- 依赖 `integration_test`（dev_dependencies，来自 SDK），入口 `IntegrationTestWidgetsFlutterBinding.ensureInitialized()`。
- 用 `flutter test integration_test/... -d <device>` 跑；`flutter drive` 是老路线，新项目优先 `integration_test`。
- 集成测试适合验：启动流程、登录、权限弹窗、平台通道、深链；不适合验业务分支（那些放单元测试）。
- 设备上的失败要留下截图或日志，否则「CI 上偶发失败」无法定位。

## 七、常见假失败

| 现象 | 原因 |
|---|---|
| `pumpAndSettle timed out` | 有无限动画或一直有帧排队；改用定长 `pump`，或检查 `setState` 是否在 build 里触发 |
| 本机过、CI 挂 | 依赖了时区/locale/字体/顺序/真实网络；用 `--test-randomize-ordering-seed` 与 `--concurrency=1` 复现 |
| `A Ticker was still active` | 测试结束时 `AnimationController` 没 dispose，或动画没停 |
| `MissingPluginException` | 平台通道没 mock；或该逻辑不该在 Widget 测试里跑 |
| golden 只在 CI 红 | 字体未加载 / 平台渲染差异 / 缩放比不同 |
| 测试之间互相影响 | 全局单例、静态缓存、未 await 的异步任务跨用例泄漏 |
| `Timer is still pending` | 用了真实定时器且测试结束前没跑完；用 `fakeAsync` 或推进时间 |

## 八、交付

- 报告里写清楚：跑了哪条命令、多少用例、哪些是新增的、失败了什么原文。
- 新增行为必须有测试；纯文案/样式改动可以只有 golden 或手动验证——但要说明你验证了什么。
- 不要为了让测试变绿去改断言或加 `skip`；先确认是代码错还是测试错。
