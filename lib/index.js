// dsh-flutter-plugin：Host 半边。
//
// 只做一件事：把插件自带的 skills/ 注册进 DSH 的技能目录（ctx.skills）。
// 注册进的是 global 层，所以**任何预设的会话**都能看到这 5 个技能，包括「标准」模式；
// 用户自己 ~/.dsh/skills 或项目 .dsh/skills 里的同名技能优先（见 lib/skills.js 的 rank 600）。
//
// 预设（Flutter 跨平台，含两个 MCP 行）是同一份 cordis.patch.yml 里的另一条声明，
// 只有选了那个预设的会话才会挂 MCP；技能不受预设影响。
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSkillProvider } from './skills.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SKILLS_DIR = join(ROOT, 'skills')

export const name = 'flutter-plugin'

// 技能目录是硬依赖：没有注册表就没有这个插件的存在意义。
// 其余能力（工具、UI）以后再加时再补 inject。
export const inject = ['skills']

export function apply(ctx) {
  ctx.effect(() => ctx.skills.registerProvider(() => createSkillProvider(SKILLS_DIR, ROOT)))
}
