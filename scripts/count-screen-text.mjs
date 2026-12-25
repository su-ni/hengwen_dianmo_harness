// 设计稿减法检查：数每屏可见文字，超过预算就失败
// 用法：node scripts/count-screen-text.mjs designs/ui-refactor-v2
import fs from 'node:fs'
import path from 'node:path'

const root = process.argv[2] || 'designs/ui-refactor-v2'
const BUDGET = { work: 30, film: 30, drill: 80, other: 30 }

const dirs = fs.existsSync(root)
  ? fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory())
  : []

if (dirs.length === 0) {
  console.error(`没有找到设计目录：${root}`)
  process.exit(1)
}

let failed = 0
console.log('屏  预算  实际  字符数  文件')
console.log('─'.repeat(64))

for (const d of dirs.sort()) {
  const file = path.join(root, d, 'index.html')
  if (!fs.existsSync(file)) {
    console.log(`${d}  缺少 index.html`)
    failed += 1
    continue
  }
  const html = fs.readFileSync(file, 'utf8')

  // 取所有 <section data-screen="xxx" ...> ... </section>
  const re = /<section\b[^>]*data-screen="([a-z]+)"[^>]*>([\s\S]*?)<\/section>/g
  const screens = [...html.matchAll(re)]
  if (screens.length === 0) {
    console.log(`${d}  没有 data-screen 标注的 <section>`)
    failed += 1
    continue
  }

  for (const m of screens) {
    const kind = m[1]
    const inner = m[2]
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z]+;/gi, ' ')
      .replace(/\s+/g, '')
    const cjk = (inner.match(/[\u4e00-\u9fa5]/g) || []).length
    const latin = (inner.match(/[A-Za-z]+/g) || []).length
    const digits = (inner.match(/\d+/g) || []).length
    const chars = cjk + latin + digits
    const budget = BUDGET[kind] ?? BUDGET.other
    const ok = chars <= budget
    if (!ok) failed += 1
    console.log(
      `${d}/${kind.padEnd(6)} ${String(budget).padStart(3)}  ${String(chars).padStart(4)}  ${ok ? 'OK  ' : 'FAIL'}    ${path.relative(process.cwd(), file)}`,
    )
  }
}

console.log('─'.repeat(64))
if (failed) {
  console.log(`结论：${failed} 屏超出文字预算，减法没做够`)
  process.exit(1)
}
console.log('结论：全部在预算内')
