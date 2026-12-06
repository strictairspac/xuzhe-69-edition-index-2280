import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import {
  prepareImport, reconcile, selectGroups, fingerprintManuscript, parseManuscriptPayload,
} from './manuscripts'
import type { ImportOutcome } from './manuscripts'
import type { Item, ManuscriptFile, Parameters, Role, Snapshot, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? {
    items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator',
    manuscripts: [], proposals: [], decisions: {},
  }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  function ingest(file: ManuscriptFile): ImportOutcome {
    if (current.role === 'reader') return { ok: false, duplicate: false, message: '访客仅可查看来稿合并结果，不能导入来稿。' }
    const fingerprint = fingerprintManuscript(file)
    const duplicate = current.manuscripts.find(
      manuscript => manuscript.file.manuscriptId === file.manuscriptId || manuscript.fingerprint === fingerprint,
    )
    if (duplicate) {
      // 同一份来稿重试：只累计重试次数，不新增稿件/提案，也不触碰已选定的目标
      const manuscripts = current.manuscripts.map(manuscript =>
        manuscript === duplicate ? { ...manuscript, retryCount: manuscript.retryCount + 1 } : manuscript)
      const error = commit({ ...current, manuscripts })
      if (error) return { ok: false, duplicate: true, message: error }
      const code = duplicate.file.code || duplicate.file.manuscriptId
      return {
        ok: true,
        duplicate: true,
        message: `来稿「${code}」此前已经入稿，本次重试未重复入稿；已选定的目标编号保持不变。`,
      }
    }

    const now = new Date().toISOString()
    const prepared = prepareImport(current, file, now)
    const merged: State = {
      ...current,
      manuscripts: [...current.manuscripts, prepared.manuscript],
      proposals: [...current.proposals, ...prepared.proposals],
    }
    const result = reconcile(merged.items, merged, now)
    const error = commit({ ...merged, items: result.items, proposals: result.proposals })
    if (error) return { ok: false, duplicate: false, message: error }
    const code = file.code || file.manuscriptId
    const conflictCount = result.groups.filter(group => !group.resolved).length
    const cascadeText = prepared.cascadeCount ? `，并连带更新 ${prepared.cascadeCount} 条引用词头` : ''
    const conflictText = conflictCount ? `；当前有 ${conflictCount} 处目标分歧等待选定` : '；无分歧改动已生效，可拿去排字'
    return {
      ok: true,
      duplicate: false,
      message: `来稿「${code}」已按整份入稿：${file.changes.length} 项改动${cascadeText}${conflictText}。`,
    }
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    /* ---------------- 来稿合并工作流 ---------------- */
    importManuscript(file: ManuscriptFile): ImportOutcome {
      return ingest(file)
    },
    importManuscriptText(raw: string): ImportOutcome[] {
      const parsed = parseManuscriptPayload(raw)
      if (parsed.error) return [{ ok: false, duplicate: false, message: parsed.error }]
      return parsed.files.map(file => ingest(file))
    },
    resolveConflict(groupKey: string, proposalId: string): string {
      if (current.role === 'reader') return '访客仅可查看分歧与选定结果。'
      const groups = selectGroups(current, current.items)
      const group = groups.find(candidate => candidate.key === groupKey)
      if (!group) return '这处分歧已经不存在，请刷新后重试。'
      if (!current.proposals.some(proposal => proposal.id === proposalId && proposal.recordId === group.recordId && proposal.field === group.field)) {
        return '请选择一份有效的改法。'
      }
      const now = new Date().toISOString()
      const next: State = {
        ...current,
        decisions: { ...current.decisions, [groupKey]: { groupKey, proposalId, at: now } },
      }
      const result = reconcile(next.items, next, now)
      return commit({ ...next, items: result.items, proposals: result.proposals })
    },
  }
}

export const workspace = createWorkspace()
