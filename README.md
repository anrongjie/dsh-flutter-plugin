# dsh-flutter-plugin

A DeepSeek Harness plugin for Flutter work. It ships a set of Flutter skills that **every** agent
preset can use, plus an opt-in **Flutter 跨平台** preset with the Dart MCP and a HarmonyOS MCP.

## What you get

**Skills from `skills/`, registered on the host side** (so they are visible from any preset, not
just the bundled one). Five of them are hand-written for Flutter work; the official Dart/Flutter
skill pack rides along in the same directory. The provider loads every subdirectory that has a
`SKILL.md`, so the count is whatever is on disk (30 at the moment):

The five Flutter entry points:

| Skill | Covers |
|---|---|
| `flutter-dev` | entry point: toolchain facts, project layout, commands, platform channels, Dart MCP workflow, verification order, troubleshooting |
| `flutter-ui` | tokens and theming, widget decomposition, layout/overflow, breakpoints, animation lifecycle, forms, a11y, i18n/RTL, assets |
| `flutter-testing` | unit/widget/golden/integration layering, `flutter test` flags, pumping and async, fakes, platform-channel mocks, flaky-failure catalog |
| `flutter-release` | versioning, `--dart-define`, obfuscation, Android signing/aab, iOS certs/ipa, web base-href/CanvasKit, desktop, permissions, pre-flight checklist |
| `flutter-harmonyos` | three routes: OpenHarmony Flutter (`hap`), `harmonyos-mcp`, raw `hdc`; signing gate, install/launch/screenshot/logs, Android-vs-OHOS differences |

`flutter-dev` is the router: it points at the other four instead of inlining all of them.

**One preset** (`config.id: flutter`, name `Flutter 跨平台`): a cross-platform Flutter engineer
persona, the five skills, file/bash/jobs/plan/subagent/web tools, and two MCP servers:

- `dart mcp-server` — official Dart/Flutter MCP (connect to a running app, hot reload, inspect).
- `harmonyos-mcp@0.3.0` — HarmonyOS emulator/device control.

Both are lazy and `failOnStartupError: false`: without a HarmonyOS setup the preset still works,
just without `mcp__harmonyos__*` tools.

## Install

Local link install (current setup):

```bash
dsh plugin add /path/to/dsh-flutter-plugin
```

or add `"dsh-flutter-plugin": "link:/path/to/dsh-flutter-plugin"` to the profile's
`package.json` dependencies and list the package name in `dsh.profile.bundles`, then restart.

Remove it from the plugin page (or drop the name from `dsh.profile.bundles`). **Do not delete the
directory** while it is linked: `node_modules` holds a symlink to it.

## Layout

```text
cordis.patch.yml        # plugin row + preset-flutter row
lib/index.js            # host-side skill registration (ctx.skills.registerProvider)
lib/skills.js           # reads skills/*/SKILL.md and implements the provider
skills/<name>/SKILL.md  # YAML frontmatter: name + description (block scalar | / > ok)
skills/<name>/references/*.md
locale/{zh,en}.json     # meta.title / meta.description / meta.detail
icon.svg
docs/DETAIL.md          # plugin page content
```

`<SKILL_ROOT>` in a skill body is replaced by that skill's directory, `<PLUGIN_ROOT>` by this
package root. Skills carry `rank: 600` (bundled tier), so user-level skills in `~/.dsh/skills`
with the same name win.

## Develop

- Edit `skills/**/SKILL.md` and ask again in a new turn — bodies come from disk on every `get()`.
  Reordering/reparsing metadata (`lib/*.js`) needs a plugin reload (restart DSH).
- `cordis.patch.yml` changes need a bundle reinstall / restart to take effect.
- Skills must have frontmatter; without it the provider still lists the file but `name` falls back
  to the directory name and the description is empty — check with a quick `list()` call.

## Notes

- Machine-specific paths (Flutter install, nvm node, HarmonyOS SDK) live in
  `skills/flutter-dev/references/toolchain.md` and were captured on macOS in Dec 2026. Re-check
  them after upgrades.
- The HarmonyOS skill documents that the standard Flutter SDK has no `ohos` target; do not expect
  `flutter build hap` from it.

## License

MIT
