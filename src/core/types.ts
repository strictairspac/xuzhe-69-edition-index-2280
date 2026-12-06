export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

/** 来稿中的一条字段改动，recordId 对应底稿记录的稳定 Item.id */
export type ManuscriptChange = {
  changeId: string
  recordId: string
  /** Item 字段：name / group / note，或 fields 中的 key（key/kind/edition/page/link） */
  field: string
  after: InputValue
  summary?: string
}

/** 两位录入员从同一份底稿离线交回的整份来稿 */
export type ManuscriptFile = {
  format?: string
  /** 同一份来稿的稳定标识；重试去重的首要依据 */
  manuscriptId: string
  code?: string
  author?: string
  title?: string
  receivedAt?: string
  /** 所依据的底稿标识或版本 */
  base?: string
  changes: ManuscriptChange[]
}

/** 提案生命周期：待合并 / 已生效 / 分歧待选 / 选定方 / 未选留档 / 选定后迟到不覆盖 */
export type ProposalStatus = 'pending' | 'applied' | 'conflict' | 'kept' | 'sticky'
export type Proposal = {
  id: string
  manuscriptId: string
  changeId: string
  recordId: string
  field: string
  before: InputValue | ''
  after: InputValue
  status: ProposalStatus
  /** 同一生效单元（改编号正条 + 连带词头）共用 */
  unitId: string
  /** 由正条改编号连带生成的词头更新 */
  cascade?: boolean
  cascadeOf?: string
  summary?: string
  createdAt: string
  appliedAt?: string
}

export type ReceivedManuscript = {
  file: ManuscriptFile
  fingerprint: string
  importedAt: string
  retryCount: number
  proposalIds: string[]
}

/** 分歧槽位的人工选定记录，key 为 slotKey(recordId, field) */
export type ConflictDecision = { groupKey: string; proposalId: string; at: string }

export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  role: Role
  manuscripts: ReceivedManuscript[]
  proposals: Proposal[]
  decisions: Record<string, ConflictDecision>
}
