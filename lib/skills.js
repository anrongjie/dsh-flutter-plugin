// 技能提供方：把插件自带的 skills/<name>/SKILL.md 注册进 DSH 的技能目录（ctx.skills）。
//
// 为什么用 provider 而不是把正文塞进 JS：技能是 Markdown，加一个技能＝加一个目录，
// 改一行不用重新构建；references/*.md 也留在 skill 目录里，模型用 read 直接读。
//
// 优先级：本提供方按「随包提供」的 rank 600 排在最后。用户在 ~/.dsh/skills、
// 项目 .dsh/skills 或自定义 customSkillDirs 里放了同名技能时，那一份胜出。
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const RANK = 600
const PROVIDER = 'flutter-plugin'
const INVOCATION = { modelInvocable: true, userInvocable: true }

// SKILL.md 的 frontmatter 只要 name / description；tags 之类的结构化字段由正文
// 承担，不在这里解析——规则越窄，模型手改技能时越不容易整坏。
// 但 description 允许写成 YAML 块标量（`description: >-` / `|` 换行续写），官方
// Dart/Flutter 技能里很常见；只认单行会把正文吞掉，技能目录里只剩一个 ">-"。
function blockScalar(lines, start, style) {
  const body = []
  let i = start
  while (i < lines.length && (/^\s/.test(lines[i]) || lines[i].trim() === '')) body.push(lines[i++])
  const indents = body.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length)
  const indent = indents.length ? Math.min(...indents) : 0
  const clean = body.map((l) => l.slice(indent))
  if (style === '|') return clean.join('\n').trim()
  let out = ''
  for (const line of clean) {
    if (line.trim() === '') out += '\n'
    else out += (out && !out.endsWith('\n') ? ' ' : '') + line.trim()
  }
  return out.trim()
}

function parse(file) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return null
  }
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/)
  if (!m) return null
  const lines = m[1].split('\n')
  const fields = {}
  for (let i = 0; i < lines.length; i++) {
    const hit = lines[i].match(/^([A-Za-z][\w-]*):[ \t]*(.*)$/)
    if (!hit) continue
    const [, key, rest] = hit
    if (/^[|>][+-]?$/.test(rest.trim())) {
      fields[key] = blockScalar(lines, i + 1, rest.trim()[0])
      while (i + 1 < lines.length && (/^\s/.test(lines[i + 1]) || lines[i + 1].trim() === '')) i++
      continue
    }
    fields[key] = rest.trim().replace(/^(["'])([\s\S]*)\1$/, '$2')
  }
  const name = fields.name
  const description = fields.description
  if (!name || !description) return null
  return { name, description, body: text.slice(m[0].length) }
}

function readDir(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'SKILL.md')))
    .map((d) => ({ dir: join(dir, d.name), file: join(dir, d.name, 'SKILL.md'), ...parse(join(dir, d.name, 'SKILL.md')) }))
    .filter((s) => s.name)
}

export function readSkills(dirs) {
  return [].concat(dirs ?? []).flatMap(readDir)
}

export function createSkillProvider(dirs, pluginRoot) {
  const roots = [].concat(dirs ?? [])
  const candidate = (s) => ({
    name: s.name,
    description: s.description,
    path: s.file,
    invocation: INVOCATION,
    source: 'bundled',
    provider: PROVIDER,
    rank: RANK,
    locator: s.dir,
    resourceBase: { kind: 'directory', path: s.dir },
  })
  return {
    name: PROVIDER,
    async list() {
      return readSkills(roots).map(candidate)
    },
    async get(c) {
      const loc = typeof c === 'string' ? c : c?.locator
      const nm = typeof c === 'string' ? c : c?.name
      const s = readSkills(roots).find((x) => x.dir === loc || x.file === loc || x.name === nm)
      if (!s) return undefined
      const content = s.body.replaceAll('<SKILL_ROOT>', s.dir).replaceAll('<PLUGIN_ROOT>', pluginRoot)
      const { rank, locator, ...summary } = candidate(s)
      return { ...summary, content }
    },
  }
}
