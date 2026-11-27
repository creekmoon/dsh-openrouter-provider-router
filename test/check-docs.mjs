/**
 * 文档检查：中英 README 必须面向使用者、互相可达并引用同一组真实截图，
 * 同时拦截配置参考、排障、开发命令和维护者章节混入根 README。
 * AGENTS.md 必须路由到 rules/ 下带 frontmatter 说明的真实规范文件。
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('..', import.meta.url)
const read = name => readFileSync(fileURLToPath(new URL(name, root)), 'utf8')
const manifest = JSON.parse(read('package.json'))
const zh = read('README.md')
const en = read('README.en.md')
const agents = read('AGENTS.md')
const screenshotsOf = text => [...text.matchAll(/\]\((docs\/screenshots\/[^)]+)\)/g)].map(match => match[1])
const ruleFiles = [...agents.matchAll(/rules\/([^`\s|]+\.md)/g)].map(match => match[1])
const maintainerOnlyContent = [
  'git clone ',
  'node test/',
  '$DSH_HOME',
  'openrouter-provider-router.json',
  '## 规则文件',
  '## 故障排查',
  '## 实现与开发',
  '## 发版',
  '## 仓库标签',
  '## Rules file',
  '## Troubleshooting',
  '## Implementation and development',
  '## Releasing',
  '## Repository tags',
]

const zhShots = screenshotsOf(zh)
const enShots = screenshotsOf(en)
const checks = [
  ['中文 README 链到英文版', zh.includes('[English](README.en.md)')],
  ['英文 README 链到中文版', en.includes('[中文](README.md)')],
  ['两份都写了 npm 包名', [zh, en].every(text => text.includes(manifest.name))],
  ['两份都未混入配置、排障、开发命令或维护者章节', [zh, en].every(text => maintainerOnlyContent.every(marker => !text.includes(marker)))],
  ['两份引用同一组截图', zhShots.length === 3 && enShots.length === 3 && zhShots.every((shot, index) => shot === enShots[index])],
  ['引用的截图都真实存在', [...zhShots, ...enShots].every(shot => existsSync(fileURLToPath(new URL(shot, root))))],
  ['AGENTS.md 指向 rules/ 下真实存在的规范', ruleFiles.length > 0 && ruleFiles.every(file => existsSync(fileURLToPath(new URL('rules/' + file, root))))],
  ['规范文件带 frontmatter 说明', ruleFiles.every(file => read('rules/' + file).startsWith('---\ndescription:'))],
]

for (const [name, ok] of checks) console.log((ok ? 'PASS ' : 'FAIL ') + name)
if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1
} else {
  console.log('ALL DOC CHECKS PASSED')
}
