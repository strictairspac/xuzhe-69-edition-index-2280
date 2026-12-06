import type { Item, Parameters, Result } from '../core/types'

type Row = { item: Item; key: string; links: string[]; issues: string[]; resolution: string; depth: number }

const locale = (key: unknown) => key === '简体中文' ? 'zh-u-co-pinyin' : key === '西班牙语' ? 'es' : 'fr'
const normalized = (value: unknown) => String(value ?? '').normalize('NFKC').trim().replace(/\s+/gu, ' ')
const identifier = (value: unknown) => normalized(value).toUpperCase()

function sortedName(name: string, folded: boolean) {
  const value = normalized(name)
  return folded ? value.replace(/[\p{P}\p{Z}]/gu, '') : value
}

function auditLinks(row: Row, index: Map<string, Row[]>): void {
  let current = row
  const visited = new Set<Row>([row])
  while (current.item.values.kind === '互见') {
    if (current.links.length !== 1) {
      row.issues.push('互见条目须填写唯一的目标编号')
      return
    }
    const targetKey = current.links[0]
    const matches = index.get(targetKey) ?? []
    if (matches.length !== 1) {
      row.issues.push(matches.length ? `目标 ${targetKey} 有重复编号` : `找不到目标 ${targetKey}`)
      return
    }
    current = matches[0]
    if (visited.has(current)) {
      row.issues.push(`互见循环经过 ${targetKey}`)
      return
    }
    visited.add(current)
    row.depth++
  }
  if (current.issues.length) {
    row.issues.push(`目标正条 ${current.key} 待修`)
    return
  }
  row.resolution = `${current.item.name} · ${current.item.values.edition} p.${current.item.values.page}`
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const folded = parameters.mode === '忽略重音和标点'
  const collator = new Intl.Collator(locale(parameters.locale), { sensitivity: folded ? 'base' : 'accent', numeric: true })
  const last1 = Number(parameters.volume1)
  const last2 = Number(parameters.volume2)
  const rows: Row[] = items.map(item => {
    const link = identifier(item.values.link)
    return {
      item, key: identifier(item.values.key),
      links: link && link !== '无' ? link.split(/[\s,，、;；]+/).filter(Boolean) : [], issues: [], resolution: '', depth: 0,
    }
  }).sort((a, b) => collator.compare(sortedName(a.item.name, folded), sortedName(b.item.name, folded)) || a.key.localeCompare(b.key))
  const index = new Map<string, Row[]>()
  for (const row of rows) {
    if (!row.key || row.key === '无') row.issues.push('缺少可引用编号')
    const existing = index.get(row.key) ?? []
    existing.push(row)
    index.set(row.key, existing)
    if (!sortedName(row.item.name, folded)) row.issues.push('词头在当前规则下无有效字符')
    const page = Number(row.item.values.page)
    const last = row.item.values.edition === '沿水Ⅰ' ? last1 : last2
    if (row.item.values.kind === '正条') {
      if (!Number.isInteger(page) || !Number.isInteger(last) || page < 1 || page > last) row.issues.push('页码超出本卷范围')
      if (row.links.length) row.issues.push('正条直接填页码，互见栏应填无')
    } else if (page !== 0) {
      row.issues.push('互见条目的页码应填 0')
    }
  }
  for (const list of index.values()) if (list.length > 1) for (const row of list) row.issues.push('索引编号重复')
  let collisions = 0
  for (let start = 0; start < rows.length;) {
    let end = start + 1
    const key = sortedName(rows[start].item.name, folded)
    while (end < rows.length && collator.compare(key, sortedName(rows[end].item.name, folded)) === 0) end++
    const bucket = rows.slice(start, end)
    if (bucket.length > 1) {
      collisions++
      const label = new Set(bucket.map(row => row.item.values.edition)).size > 1 ? '跨卷同名，需加卷次识别' : '本卷词头在当前排序规则下重复'
      for (const row of bucket) row.issues.push(label)
    }
    start = end
  }
  const aliases = rows.filter(row => row.item.values.kind === '互见')
  for (const row of aliases) auditLinks(row, index)
  const warned = rows.filter(row => row.issues.length).length
  const maximum = Math.max(0, ...rows.map(row => row.depth))
  return {
    headline: !rows.length ? '待录入索引词头' : warned ? `${warned} 条索引待校` : '当前索引可出清样',
    summary: `${parameters.locale ?? '法语'}排序 · ${folded ? '折叠重音、空格与标点' : '比较重音与标点'}。显示顺序按本次清样重算。`,
    metrics: [
      { label:'有效条目', value:`${rows.length - warned} / ${rows.length}`, detail:'无重名、误链或页码问题' },
      { label:'可落页互见', value:`${aliases.filter(row => row.resolution && !row.issues.length).length} / ${aliases.length}`, detail:'通过最终正条可以找到正文' },
      { label:'重合词头组', value:`${collisions} 组`, detail:'按当前排序规则视为同一词头' },
      { label:'最长路径', value:`${maximum} 跳`, detail:'一次互见校核中到达的链接层数' },
    ],
    findings: rows.map((row, position) => ({ id:row.item.id, title:`${position + 1}. ${row.item.name}`,
      detail:`${row.key} · ${row.issues.join('；') || row.resolution || `${row.item.values.edition} p.${row.item.values.page}`}`,
      value:row.issues.length ? `${row.issues.length} 处待校` : row.item.values.kind === '互见' ? `${row.depth} 跳互见` : '正条有效',
      tone:row.issues.length ? 'warn' : 'good' })),
    plot: { title:'词头校刊中的问题数与互见层数', unit:'处', variant:'bars', marks:rows.map(row => ({
      label:row.item.name, value:row.issues.length, limit:row.depth || undefined, group:row.item.group,
    })) },
  }
}
