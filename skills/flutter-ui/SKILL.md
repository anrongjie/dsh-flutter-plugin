---
name: flutter-ui
description: Flutter 界面实现：Widget 拆分与 const 约定、Row/Column 溢出与约束、响应式断点、主题与设计 token、深色模式、动画、表单与焦点、无障碍、图片与字体、国际化与 RTL、多平台适配样式。写或改界面、还原设计稿、修溢出与布局抖动、做响应式或多端适配时使用。
whenToUse: 任务是做界面、还原设计、改主题、加动画、修布局溢出/抖动、适配深色模式或不同屏幕、处理表单键盘与焦点、补无障碍标签、接国际化时读本技能。只涉及业务逻辑、状态或测试时不必读。
---

# Flutter 界面实现

## 一、先读，再画

```
lib/app/theme*        颜色、字号、圆角从哪来
lib/features/...      同模块已有页面的结构与命名
assets/              已有图片、图标、字体
pubspec.yaml         flutter: 段声明了哪些资源与字体
```

三条硬约定，违反它们比写得丑更麻烦：

1. **颜色、字号、间距从 `Theme.of(context)` 或项目的 design token 取**，不在 widget 里散落 `Color(0xFF...)` / `fontSize: 13`。项目还没有 token 时，先加一层（`ThemeExtension` 或常量文件），再写页面。
2. **不按单一机型写死像素**。手机宽度下不能横向溢出，桌面窗口拉宽后不能一条巨长的行。
3. **同一个组件只写一套**。同一个按钮在 A 页面圆角 8、B 页面圆角 12，最后没人知道哪个是对的——要变就改 token。

## 二、Widget 拆分

- 抽屉式 `build` 是主要坏味道：一个 `build` 超过 ~80 行或嵌套超过 6 层就拆。
- 拆出来的是**独立 `StatelessWidget` 类**，不是 `_buildHeader()` 方法——方法无法被 `const`、无法被单独测试、重建时整棵父树一起算。
- `const` 构造 + `super.key`；字段 `final`；不要在 `build` 里 new 出常量对象。
- 需要局部重建时把状态下沉到最小子树（`ValueListenableBuilder` / `AnimatedBuilder` / `ref.watch` 放在叶子），不要让整页跟着一个计数器重建。
- 复用与参数：把「可变的部分」做成参数，把「样式」留在内部；参数超过 6 个通常说明该拆成两个组件。

## 三、布局与溢出

| 问题 | 解法 |
|---|---|
| `RenderFlex overflowed by N pixels` | 横排里给可伸缩的孩子 `Expanded` / `Flexible`；文字加 `maxLines` + `overflow: TextOverflow.ellipsis` |
| 长列表卡顿 | `ListView.builder` / `SliverList` / `itemExtent`；不要在 `itemBuilder` 里做重活 |
| 需要固定比例 | `AspectRatio`；需要限制最大宽 | `ConstrainedBox` + `BoxConstraints(maxWidth:)` |
| 内容可能比屏幕高 | 外层 `SingleChildScrollView`，或整页换成 `CustomScrollView` + slivers |
| 键盘弹起遮住输入框 | `Scaffold(resizeToAvoidBottomInset: true)`（默认）＋ 可滚动容器；`SafeArea` 处理刘海与手势区 |
| 文字被裁 / 缩放后溢出 | 见第六节的大字体自检 |

- `Expanded` 与 `Flexible` 的区别：前者强制占满剩余空间，后者允许孩子更小。文字用 `Flexible`，分隔线/占位用 `Expanded`。
- `FittedBox` 能「看起来不溢出」，但它会缩放文字，破坏字号体系——只用在图标或数字这类明确允许缩放的场景。
- 布局决策放 `LayoutBuilder`（拿 `constraints.maxWidth`），不要在 `build` 里用 `MediaQuery.of(context).size` 判断宽度：后者在键盘弹起、旋转、桌面拉窗口时都会触发整树重建，且拿到的不是当前父级约束。

## 四、响应式断点

项目已有断点就沿用。没有时用这套起步（宽度，逻辑像素）：

| 区间 | 典型布局 |
|---|---|
| `< 600` | 单列；底部导航；抽屉菜单 |
| `600 – 1023` | 双列网格；侧边 rail；列表 + 详情并列 |
| `>= 1024` | 三列或列表 + 详情 + 辅助面板；内容最大宽度限制（`maxWidth: 1200` 左右）避免一行文字过长 |

实现方式二选一，不要混：

- `LayoutBuilder` + 一个 `Breakpoints` 常量类（推荐，能拿到局部约束）；
- 或 Material 3 的 `NavigationBar` / `NavigationRail` 按宽度切换。

平板/桌面还需要：鼠标 hover 态（`InkWell(onHover:)` 或 `MouseRegion`）、窗口最小尺寸、键盘快捷键不冲突。

## 五、主题与深色模式

- 用 `ColorScheme.fromSeed(seedColor: ...)` 起步，页面里通过 `Theme.of(context).colorScheme` 取色；不要自己维护第二套色板。
- 自定义语义色（成功、警告、品牌）走 `ThemeExtension`，随主题切换一起变。
- 深色模式不是「反色」：背景 `surface`、卡片 `surfaceContainer`、文字 `onSurface`，逐层验证对比度；纯黑 `#000` 大面积通常过重，用深灰。
- 同时提供 `theme` 与 `darkTheme`，并显式设 `themeMode`；只在 `theme` 里改颜色、忘了 `darkTheme`，是「切换后看不见字」的常见原因。
- 平台观感：`Theme.of(context).platform` 决定用 Material 还是 Cupertino 风格控件；`pageTransitionsTheme` 可统一页面转场。

## 六、动画

- 能用隐式动画就别写控制器：`AnimatedContainer` / `AnimatedOpacity` / `AnimatedSwitcher` / `AnimatedAlign` / `TweenAnimationBuilder`。
- 需要编排、重复、可中断时才用 `AnimationController`：`SingleTickerProviderStateMixin`（多控制器用 `TickerProviderStateMixin`），**必须在 `dispose` 里 `controller.dispose()`**，否则测试里会报 `A Ticker was still active` 并在真机上泄漏。
- 页面间共享元素用 `Hero`，tag 必须全局唯一；列表页与详情页 tag 不一致时动画静默失效。
- 动画时长 150–300ms 起步；做「可被无障碍设置关掉」的处理：读 `MediaQuery.disableAnimationsOf(context)`（旧版本用 `MediaQuery.of(context).disableAnimations`）时降到 0 或直接切换。
- 动画期间不要放会阻塞主 isolate 的计算，否则掉帧比没动画更明显。

## 七、表单、焦点与键盘

- `TextEditingController` / `FocusNode` / `ScrollController` 一律在 `dispose` 里释放。
- 提交前校验放 `Form` + `GlobalKey<FormState>`，错误信息贴在对应字段下，不要汇总到顶部。
- 键盘动作用 `textInputAction`（`next` / `done` / `search`），最后一项 `onFieldSubmitted` 收起键盘并提交。
- 输入类型与 `autofillHints` 决定移动端键盘与自动填充体验；密码字段加 `obscureText` + 可见切换。
- 长表单放进 `SingleChildScrollView` 并用 `Scrollable.ensureVisible` 把焦点字段滚进视野。

## 八、无障碍与国际化

- 图标按钮必须有语义标签：`IconButton(tooltip: ...)` 或外层 `Semantics(label: ...)`；纯装饰图片 `ExcludeSemantics`。
- 点击区域不小于 48×48 逻辑像素（Material 指南）；视觉小图标用 `SizedBox` + `InkWell` 撑开热区。
- 正文对比度至少 4.5:1，大字号 3:1；不要只靠颜色传达状态（错误同时给图标或文字）。
- 大字体：把系统字号调到 1.3 与 2.0 各看一遍主要页面，`Row` 里的文字几乎一定会溢出——提前用 `Flexible` + `maxLines`。
- 国际化：`flutter_localizations` + `l10n.yaml` + `AppLocalizations.of(context)`；日期、数字、货币走 `intl` 的 locale 格式化，不要手拼。
- RTL：用 `EdgeInsetsDirectional` / `AlignmentDirectional` / `start|end`，不要在需要镜像的地方写 `left|right`。
- 所有用户可见文案进资源文件；直接写在 widget 里的中文字符串，是后面做多语言时最大的返工点。

## 九、资源与图片

- 图片放 `assets/images/`、字体放 `assets/fonts/`，在 `pubspec.yaml` 的 `flutter:` 段声明，目录声明以 `/` 结尾。加完资源记得 `pub get`。
- 大图必须给 `cacheWidth` / `cacheHeight`（按显示尺寸 × 设备像素比算），否则一张 4000px 的图会以原尺寸解码进内存。
- 常用图在首屏前 `precacheImage`；列表里用 `Image.network` 时配 `loadingBuilder` 与 `errorBuilder`，不要出现半屏灰块。
- 自定义字体给 `fontFamilyFallback`，避免中文落到系统默认字体导致字重不一致。

## 十、交付前的自检清单

- [ ] 三个宽度（≈360 / 768 / 1280）各看一遍，无横向溢出、无拉伸变形。
- [ ] 深色模式逐页看一遍，文字与背景对比度够。
- [ ] 系统字号 1.3 / 2.0 下主要页面不裁字。
- [ ] 键盘弹起时输入框可见、可滚动。
- [ ] 空态、加载态、错误态、超长文本各有一个样例（而不是只有理想数据）。
- [ ] 动画结束态与静态态一致（热重载后不会停在中间帧）。
- [ ] 屏幕阅读器能读出主要操作（至少 `flutter run` 后用控件的语义树确认一遍）。

界面类的改动要在真机/模拟器上跑过再报完成；分辨率和字重的问题只在纸面上推理不出来。像素级回归用 golden 测试，见 `flutter-testing`。
