import { fields } from '../domain/records'
import type {
  ConflictDecision, InputValue, Item, ManuscriptChange, ManuscriptFile,
  Proposal, ProposalStatus, ReceivedManuscript, Tone,
} from './types'

/** 来稿 JSON 的格式标识（可省略，解析时宽容处理） */
export const MANUSCRIPT_FORMAT = 'duye-manuscript/v1'

export type MergeData = {
  manuscripts: ReceivedManuscript[]
  proposals: Proposal[]
  decisions: Record<string, ConflictDecision>
}

export type Write = { recordId: string; field: string; value: InputValue }
export type ImportOutcome = { ok: boolean; duplicate: boolean; message: string }

/* ------------------------------------------------------------------ */
/* 字段展示与值比较                                                     */
/* ------------------------------------------------------------------ */

export function slotKey(recordId: string, field: string) {
  return `${recordId}::${field}`
}

export function parseSlotKey(key: string): { recordId: string; field: string } {
  const index = key.indexOf('::')
  return { recordId: key.slice(0, index), field: key.slice(index + 2) }
}

export function fieldLabel(field: string): string {
  if (field === 'name') return '记录名称'
  if (field === 'group') return '分组'
  if (field === 'note') return '备注'
  return fields.find(item => item.key === field)?.label ?? field
}

const codeNorm = (value: unknown) => String(value ?? '').normalize('NFKC').trim().toUpperCase()

/** 编号 / 互见目标按 NFKC + 大写比较；数值字段按数字比较；其余按去空格文本比较 */
export function valuesEqual(field: string, a: InputValue | '', b: InputValue | ''): boolean {
  if (a === '' || b === '') return String(a ?? '') === String(b ?? '')
  const definition = fields.find(item => item.key === field)
  if (definition?.type === 'number') {
    const na = Number(a)
    const nb = Number(b)
    return Number.isFinite(na) && Number.isFinite(nb) && na === nb
  }
  if (field === 'key' || field === 'link') return codeNorm(a) === codeNorm(b)
  return String(a).trim() === String(b).trim()
}

export function displayValue(field: string, value: InputValue | ''): string {
  if (value === '' || value === undefined || value === null) return '（空）'
  const definition = fields.find(item => item.key === field)
  if (definition?.type === 'number') {
    const number = Number(value)
    return Number.isFinite(number) ? `${number}${definition.unit ? ' ' + definition.unit : ''}` : String(value)
  }
  return String(value)
}

export function itemField(item: Item | undefined, field: string): InputValue | '' {
  if (!item) return ''
  if (field === 'name' || field === 'group' || field === 'note') return item[field]
  const value = item.values[field]
  return value === undefined ? '' : value
}

/* ------------------------------------------------------------------ */
/* 互见编号分词与改号连带改写                                            */
/* ------------------------------------------------------------------ */

const LINK_SEPARATORS = /([\s,，、;；]+)/u

export function linkTokens(link: unknown): string[] {
  return String(link ?? '')
    .split(LINK_SEPARATORS)
    .map(part => part.trim())
    .filter(part => part && !/^[\s,，、;；]+$/.test(part))
}

/** 把 link 中归一化等于 oldNorm 的编号令牌替换为 replacement，保留原有分隔符 */
export function rewriteLink(link: string, oldNorm: string, replacement: string): string {
  return String(link ?? '').split(LINK_SEPARATORS).map(part => {
    if (/^[\s,，、;；]+$/.test(part)) return part
    return codeNorm(part) === oldNorm ? replacement : part
  }).join('')
}

/* ------------------------------------------------------------------ */
/* 指纹与解析                                                           */
/* ------------------------------------------------------------------ */

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']'
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return '{' + Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',') + '}'
  }
  return JSON.stringify(value)
}

export function hashText(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function fingerprintManuscript(file: ManuscriptFile): string {
  return hashText(canonicalJson({ id: file.manuscriptId, changes: file.changes }))
}

const FIELD_ALIASES: Record<string, string> = {
  key: 'key', '条目编号': 'key', '编号': 'key', '条目号': 'key', '正条编号': 'key',
  kind: 'kind', '索引类型': 'kind', '类型': 'kind',
  edition: 'edition', '排印卷次': 'edition', '卷次': 'edition', '卷': 'edition',
  page: 'page', '正文页码': 'page', '正文页码（互见填 0）': 'page', '页码': 'page',
  link: 'link', '互见编号': 'link', '互见编号（正条填无）': 'link', '目标编号': 'link',
  '目标': 'link', '指向编号': 'link', 'target': 'link', 'to': 'link',
  name: 'name', '名称': 'name', '词头': 'name', '词头名称': 'name',
  group: 'group', '分组': 'group', '组别': 'group',
  note: 'note', '备注': 'note', '说明': 'note',
}

function resolveFieldKey(raw: unknown): string {
  const key = String(raw ?? '').trim()
  if (fields.some(field => field.key === key) || ['name', 'group', 'note'].includes(key)) return key
  return FIELD_ALIASES[key] ?? key
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? value as Record<string, unknown> : undefined
}

/** 把宽容的来稿对象归一化为 ManuscriptFile；返回错误字符串或稿件 */
function normalizeManuscript(raw: unknown, index: number): ManuscriptFile | string {
  const object = asRecord(raw)
  if (!object) return `第 ${index + 1} 份来稿不是有效 JSON 对象。`

  const rawChanges: unknown[] = []
  const direct = object.changes ?? object.edits ?? object.changelist
  if (Array.isArray(direct)) rawChanges.push(...direct)
  const entries = object.entries ?? object.records ?? object.items ?? object.rows
  if (Array.isArray(entries)) {
    for (const entry of entries) {
      const record = asRecord(entry)
      if (!record) continue
      const recordId = String(record.recordId ?? record.itemId ?? record.entryId ?? record.id ?? '').trim()
      const values = asRecord(record.values)
      if (values) {
        for (const [fieldRaw, after] of Object.entries(values)) {
          rawChanges.push({ recordId, field: resolveFieldKey(fieldRaw), after, summary: record.note })
        }
      } else if (record.key !== undefined || record.link !== undefined || record.page !== undefined) {
        for (const fieldRaw of ['key', 'kind', 'edition', 'page', 'link']) {
          if (record[fieldRaw] !== undefined) {
            rawChanges.push({ recordId: recordId || String(record.key), field: fieldRaw, after: record[fieldRaw] })
          }
        }
      }
    }
  }

  if (!rawChanges.length) {
    return `来稿「${String(object.code ?? object.manuscriptId ?? object.id ?? index + 1)}」没有可核对的改动（changes 为空）。`
  }

  const changes: ManuscriptChange[] = []
  const usedChangeIds = new Set<string>()
  for (const [changeIndex, rawChange] of rawChanges.entries()) {
    const change = asRecord(rawChange)
    if (!change) return `第 ${index + 1} 份来稿的第 ${changeIndex + 1} 条改动格式无效。`
    const recordId = String(change.recordId ?? change.itemId ?? change.entryId ?? change.record ?? change.id ?? '').trim()
    const field = resolveFieldKey(change.field ?? change.fieldKey ?? change.key)
    const rawAfter = change.after ?? change.value ?? change.to
    if (rawAfter === undefined || rawAfter === null) {
      return `第 ${index + 1} 份来稿的第 ${changeIndex + 1} 条改动缺少改后值。`
    }
    if (!recordId) return `第 ${index + 1} 份来稿的第 ${changeIndex + 1} 条改动缺少 recordId（底稿记录编号）。`
    if (!field) return `第 ${index + 1} 份来稿的第 ${changeIndex + 1} 条改动缺少 field（字段键）。`

    const definition = fields.find(item => item.key === field)
    let after: InputValue
    if (definition?.type === 'number') {
      const number = typeof rawAfter === 'number' ? rawAfter : Number(String(rawAfter).trim())
      if (!Number.isFinite(number)) return `第 ${changeIndex + 1} 条改动的「${definition.label}」需要有效数值。`
      after = number
    } else {
      after = String(rawAfter)
      if (!after.trim()) return `第 ${changeIndex + 1} 条改动的「${fieldLabel(field)}」不能为空。`
    }

    let changeId = String(change.changeId ?? change.id ?? `c${changeIndex + 1}`).trim() || `c${changeIndex + 1}`
    if (usedChangeIds.has(changeId)) changeId = `${changeId}-${changeIndex + 1}`
    usedChangeIds.add(changeId)
    const summary = typeof change.summary === 'string' ? change.summary : typeof change.note === 'string' ? change.note : undefined
    changes.push({ changeId, recordId, field, after, summary })
  }

  const manuscriptId = String(object.manuscriptId ?? object.id ?? object.code ?? '').trim()
  const fallbackId = `MS-${hashText(canonicalJson({ code: object.code ?? null, changes })).slice(0, 10)}`
  return {
    format: typeof object.format === 'string' ? object.format : MANUSCRIPT_FORMAT,
    manuscriptId: manuscriptId || fallbackId,
    code: typeof object.code === 'string' ? object.code : undefined,
    author: typeof object.author === 'string' ? object.author : typeof object.editor === 'string' ? object.editor : undefined,
    title: typeof object.title === 'string' ? object.title : typeof object.name === 'string' ? object.name : undefined,
    receivedAt: typeof object.receivedAt === 'string' ? object.receivedAt : undefined,
    base: typeof object.base === 'string' ? object.base : typeof object.baseDraft === 'string' ? object.baseDraft : undefined,
    changes,
  }
}

export type ParseResult = { files: ManuscriptFile[]; error: string }

export function parseManuscriptPayload(raw: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { files: [], error: 'JSON 解析失败：请选择本系统导出的来稿 JSON，或检查文件是否完整。' }
  }
  const candidates: unknown[] = []
  if (Array.isArray(data)) {
    candidates.push(...data)
  } else {
    const object = asRecord(data)
    if (object && Array.isArray(object.manuscripts)) candidates.push(...object.manuscripts)
    else if (object && asRecord(object.manuscript)) candidates.push(object.manuscript)
    else candidates.push(data)
  }
  const files: ManuscriptFile[] = []
  for (const [index, candidate] of candidates.entries()) {
    const normalized = normalizeManuscript(candidate, index)
    if (typeof normalized === 'string') return { files: [], error: normalized }
    files.push(normalized)
  }
  if (!files.length) return { files: [], error: '来稿中没有可导入的稿件。' }
  return { files, error: '' }
}

/* ------------------------------------------------------------------ */
/* 入稿准备：生成提案，并为“正条改编号”生成连带词头提案（同单元）          */
/* ------------------------------------------------------------------ */

export type PreparedImport = {
  manuscript: ReceivedManuscript
  proposals: Proposal[]
  cascadeCount: number
}

function baseValueForSlot(current: StateLike, recordId: string, field: string, fallback: InputValue | ''): InputValue | '' {
  const earlier = current.proposals
    .filter(p => p.recordId === recordId && p.field === field)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
  return earlier.length ? earlier[0].before : fallback
}

type StateLike = { items: Item[]; proposals: Proposal[] }

export function prepareImport(current: StateLike, file: ManuscriptFile, now: string): PreparedImport {
  const fingerprint = fingerprintManuscript(file)
  const proposals: Proposal[] = file.changes.map(change => {
    const item = current.items.find(candidate => candidate.id === change.recordId)
    const liveBefore = itemField(item, change.field)
    const before = baseValueForSlot(current, change.recordId, change.field, liveBefore)
    const id = `${file.manuscriptId}::${change.changeId}`
    return {
      id,
      manuscriptId: file.manuscriptId,
      changeId: change.changeId,
      recordId: change.recordId,
      field: change.field,
      before,
      after: change.after,
      status: 'pending' as ProposalStatus,
      unitId: `u_${id}`,
      summary: change.summary,
      createdAt: now,
    }
  })

  // 正条改编号：把引用旧编号的互见词头并入同一生效单元，保证一起生效
  let cascadeCount = 0
  for (const rename of proposals.filter(p => p.field === 'key')) {
    const oldNorm = codeNorm(rename.before)
    const newRaw = String(rename.after)
    if (!oldNorm || oldNorm === '无' || codeNorm(rename.after) === oldNorm) continue
    rename.unitId = `unit_${rename.manuscriptId}_${rename.changeId}`
    for (const item of current.items) {
      if (item.id === rename.recordId) continue
      const link = String(item.values.link ?? '')
      if (!linkTokens(link).some(token => codeNorm(token) === oldNorm)) continue
      const explicit = proposals.find(p => p.recordId === item.id && p.field === 'link')
      if (explicit && codeNorm(explicit.after) === codeNorm(newRaw)) {
        explicit.unitId = rename.unitId
        continue
      }
      cascadeCount += 1
      const cascadeId = `${rename.id}::cascade_${item.id}`
      proposals.push({
        id: cascadeId,
        manuscriptId: file.manuscriptId,
        changeId: `${rename.changeId}::cascade_${item.id}`,
        recordId: item.id,
        field: 'link',
        before: link,
        after: rewriteLink(link, oldNorm, newRaw),
        status: 'pending',
        unitId: rename.unitId,
        cascade: true,
        cascadeOf: rename.id,
        summary: `连带更新：「${item.name}」引用的目标编号随正条 ${displayValue('key', rename.before)} → ${displayValue('key', rename.after)} 一起生效。`,
        createdAt: now,
      })
    }
  }

  return {
    manuscript: {
      file,
      fingerprint,
      importedAt: now,
      retryCount: 0,
      proposalIds: proposals.map(p => p.id),
    },
    proposals,
    cascadeCount,
  }
}

/* ------------------------------------------------------------------ */
/* 分歧视图                                                            */
/* ------------------------------------------------------------------ */

export type ConflictAlternative = {
  value: InputValue
  label: string
  proposalIds: string[]
  representativeId: string
  unitId: string
  unitProposalIds: string[]
  manuscriptIds: string[]
  authors: string[]
  compound: string[]
}

export type ConflictGroupView = {
  key: string
  recordId: string
  field: string
  fieldLabel: string
  recordName: string
  recordKey: string
  baseValue: InputValue | ''
  currentValue: InputValue | ''
  alternatives: ConflictAlternative[]
  decision?: ConflictDecision
  resolved: boolean
}

function manuscriptLabel(data: MergeData, manuscriptId: string): string {
  const received = data.manuscripts.find(m => m.file.manuscriptId === manuscriptId)
  return received?.file.code || received?.file.author || manuscriptId
}

export function selectGroups(data: MergeData, items: Item[]): ConflictGroupView[] {
  const bySlot = new Map<string, Proposal[]>()
  for (const proposal of data.proposals) {
    const list = bySlot.get(slotKey(proposal.recordId, proposal.field)) ?? []
    list.push(proposal)
    bySlot.set(slotKey(proposal.recordId, proposal.field), list)
  }
  const groups: ConflictGroupView[] = []
  for (const [key, slotProposals] of bySlot) {
    const { recordId, field } = parseSlotKey(key)
    const buckets: { value: InputValue; list: Proposal[] }[] = []
    for (const proposal of slotProposals) {
      const bucket = buckets.find(candidate => valuesEqual(field, candidate.value, proposal.after))
      if (bucket) bucket.list.push(proposal)
      else buckets.push({ value: proposal.after, list: [proposal] })
    }
    const decision = data.decisions[key]
    if (buckets.length < 2 && !decision) continue

    const item = items.find(candidate => candidate.id === recordId)
    const baseValue = slotBase(slotProposals)
    const alternatives: ConflictAlternative[] = buckets.map(bucket => {
      const representative = bucket.list[0]
      const unitProposals = data.proposals.filter(p => p.unitId === representative.unitId)
      const manuscriptIds = [...new Set(bucket.list.map(p => p.manuscriptId))]
      const compound = unitProposals
        .filter(p => p.id !== representative.id || p.field !== field)
        .map(p => `${itemName(items, p.recordId)} · ${fieldLabel(p.field)} ${displayValue(p.field, p.before)} → ${displayValue(p.field, p.after)}${p.cascade ? '（连带）' : ''}`)
      return {
        value: bucket.value,
        label: displayValue(field, bucket.value),
        proposalIds: bucket.list.map(p => p.id),
        representativeId: representative.id,
        unitId: representative.unitId,
        unitProposalIds: unitProposals.map(p => p.id),
        manuscriptIds,
        authors: manuscriptIds.map(id => manuscriptLabel(data, id)),
        compound,
      }
    })

    groups.push({
      key,
      recordId,
      field,
      fieldLabel: fieldLabel(field),
      recordName: item?.name ?? recordId,
      recordKey: item ? displayValue('key', item.values.key ?? '') : '',
      baseValue,
      currentValue: itemField(item, field),
      alternatives,
      decision,
      resolved: Boolean(decision),
    })
  }
  return groups.sort((a, b) => Number(a.resolved) - Number(b.resolved) || a.key.localeCompare(b.key))
}

function itemName(items: Item[], recordId: string): string {
  return items.find(item => item.id === recordId)?.name ?? recordId
}

function slotBase(slotProposals: Proposal[]): InputValue | '' {
  const earliest = [...slotProposals].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))[0]
  return earliest?.before ?? ''
}

/* ------------------------------------------------------------------ */
/* 协调：按分歧/选定结果把补丁原子写入 items，并回写提案状态               */
/* ------------------------------------------------------------------ */

export type ReconcileResult = {
  items: Item[]
  proposals: Proposal[]
  groups: ConflictGroupView[]
  writes: Write[]
}

export function reconcile(items: Item[], data: MergeData, now = new Date().toISOString()): ReconcileResult {
  const nextProposals = data.proposals.map(p => ({ ...p }))
  const byId = new Map(nextProposals.map(p => [p.id, p]))
  const bySlot = new Map<string, Proposal[]>()
  for (const proposal of nextProposals) {
    const key = slotKey(proposal.recordId, proposal.field)
    const list = bySlot.get(key) ?? []
    list.push(proposal)
    bySlot.set(key, list)
  }
  const groups = selectGroups(data, items)
  const groupByKey = new Map(groups.map(group => [group.key, group]))
  const unresolvedKeys = new Set(groups.filter(group => !group.resolved).map(group => group.key))

  // 单元胜负：未决分歧中的单元整体持有；选定方整单元生效；落败方整单元回退。
  // 同一单元牵涉多个槽位时，held > lose > win，保证改号包不会半生效。
  const rank = { win: 0, lose: 1, held: 2 } as const
  const unitOutcome = new Map<string, 'win' | 'lose' | 'held'>()
  const markUnit = (unitId: string, outcome: 'win' | 'lose' | 'held') => {
    const previous = unitOutcome.get(unitId)
    if (!previous || rank[outcome] > rank[previous]) unitOutcome.set(unitId, outcome)
  }
  for (const key of unresolvedKeys) {
    for (const p of bySlot.get(key) ?? []) markUnit(p.unitId, 'held')
  }
  for (const group of groups.filter(group => group.resolved && group.decision)) {
    const chosen = byId.get(group.decision!.proposalId)
    if (!chosen) continue
    markUnit(chosen.unitId, 'win')
    for (const p of bySlot.get(group.key) ?? []) {
      if (p.unitId !== chosen.unitId) markUnit(p.unitId, 'lose')
    }
  }

  const writes: Write[] = []
  const writeBySlot = new Map<string, Write>()

  for (const [key, slotProposals] of bySlot) {
    const { recordId, field } = parseSlotKey(key)
    const group = groupByKey.get(key)
    const decision = data.decisions[key]
    const outcome = slotProposals.length ? unitOutcome.get(slotProposals[0].unitId) : undefined

    let desired: InputValue | '' | undefined
    if (decision) {
      const chosen = byId.get(decision.proposalId) ?? slotProposals.find(p => p.id === decision.proposalId)
      if (chosen) desired = chosen.after
    } else if (unresolvedKeys.has(key)) {
      desired = slotBase(slotProposals)
    } else if (outcome === 'lose' || outcome === 'held') {
      desired = slotBase(slotProposals)
    } else {
      desired = slotProposals[0].after
    }
    if (desired !== undefined) writeBySlot.set(key, { recordId, field, value: desired })

    for (const p of slotProposals) {
      let status: ProposalStatus
      if (decision) {
        const chosen = byId.get(decision.proposalId)
        const sameChoice = chosen && (p.unitId === chosen.unitId || valuesEqual(p.field, p.after, chosen.after))
        if (sameChoice) status = 'applied'
        else status = p.createdAt > decision.at ? 'sticky' : 'kept'
      } else if (unresolvedKeys.has(key) || unitOutcome.get(p.unitId) === 'held') {
        status = 'conflict'
      } else if (unitOutcome.get(p.unitId) === 'lose') {
        status = 'kept'
      } else {
        status = 'applied'
      }
      p.status = status
      if (status === 'applied') p.appliedAt = p.appliedAt ?? now
      else delete p.appliedAt
    }
  }

  // 字段级补丁在同一次提交中落到 items（改号正条与引用词头因此同时生效）
  const nextItems = items.map(item => {
    const slotWrites = [...writeBySlot.values()].filter(write => write.recordId === item.id)
    if (!slotWrites.length) return item
    const values = { ...item.values }
    let name = item.name
    let group = item.group
    let note = item.note
    for (const write of slotWrites) {
      if (write.field === 'name') name = String(write.value)
      else if (write.field === 'group') group = String(write.value)
      else if (write.field === 'note') note = String(write.value)
      else values[write.field] = write.value
      if (!valuesEqual(write.field, itemField(item, write.field), write.value)) writes.push(write)
    }
    return { ...item, name, group, note, values }
  })

  return { items: nextItems, proposals: nextProposals, groups: selectGroups({ manuscripts: data.manuscripts, proposals: nextProposals, decisions: data.decisions }, nextItems), writes }
}

/* ------------------------------------------------------------------ */
/* 条目页面的排字就绪状态                                                */
/* ------------------------------------------------------------------ */

export type RecordMergeState = {
  tone: Tone
  label: string
  detail: string
  groupKey?: string
  ready: boolean
}

export function summarizeRecord(data: MergeData, groups: ConflictGroupView[], item: Item): RecordMergeState {
  const proposals = data.proposals.filter(p => p.recordId === item.id)
  const recordGroups = groups.filter(group => group.recordId === item.id)
  const openGroups = recordGroups.filter(group => !group.resolved)

  if (openGroups.length) {
    const group = openGroups[0]
    const options = group.alternatives.map(alt => `${alt.authors[0] ?? alt.manuscriptIds[0]}→${alt.label}`).join('；')
    return {
      tone: 'warn', label: '目标分歧·待选', ready: false, groupKey: group.key,
      detail: `${group.recordName} 的${group.fieldLabel}存在分歧：${options}。选定前该改动不进入排字。`,
    }
  }
  const applied = proposals.filter(p => p.status === 'applied')
  if (applied.length) {
    const detail = applied
      .map(p => `${fieldLabel(p.field)} ${displayValue(p.field, p.before)}→${displayValue(p.field, p.after)}${p.cascade ? '（连带）' : ''}`)
      .join('；')
    return { tone: 'good', label: '来稿已生效·可排字', ready: true, detail: detail || '该条来稿改动已生效。' }
  }
  if (proposals.some(p => p.status === 'conflict')) {
    return { tone: 'warn', label: '改动待定', ready: false, detail: '该条涉及的来稿改动尚未选定。' }
  }
  if (proposals.some(p => p.status === 'sticky')) {
    return { tone: 'neutral', label: '选定后留档', ready: false, detail: '该槽位此前已选定目标，迟到的来稿改法只留档、不覆盖。' }
  }
  if (proposals.some(p => p.status === 'kept')) {
    return { tone: 'neutral', label: '改法未采用', ready: false, detail: '该条的来稿改法在分歧选定中未被采用，已留档核对。' }
  }
  return { tone: 'neutral', label: '底稿', ready: false, detail: '该条尚未收到来稿改动。' }
}

export type MergeStats = {
  manuscripts: number
  changes: number
  applied: number
  conflictGroups: number
  resolvedGroups: number
  readyRecords: number
}

export function proposalStatusMeta(status: ProposalStatus): { label: string; tone: Tone } {
  switch (status) {
    case 'applied': return { label: '可排字·已生效', tone: 'good' }
    case 'conflict': return { label: '分歧待选', tone: 'warn' }
    case 'kept': return { label: '未选留档', tone: 'neutral' }
    case 'sticky': return { label: '选定后不覆盖', tone: 'neutral' }
    default: return { label: '待合并', tone: 'neutral' }
  }
}

export function mergeStats(data: MergeData, items: Item[]): MergeStats {
  const groups = selectGroups(data, items)
  const readyRecordIds = new Set<string>()
  for (const item of items) {
    if (summarizeRecord(data, groups, item).ready) readyRecordIds.add(item.id)
  }
  return {
    manuscripts: data.manuscripts.length,
    changes: data.proposals.length,
    applied: data.proposals.filter(p => p.status === 'applied').length,
    conflictGroups: groups.filter(g => !g.resolved).length,
    resolvedGroups: groups.filter(g => g.resolved).length,
    readyRecords: readyRecordIds.size,
  }
}
