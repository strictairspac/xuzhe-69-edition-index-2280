import { meta } from './workspace'
import type { State } from './types'

const key = meta.slug + ':workspace:v1'

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<State> | null
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    const role = data.role
    if (role !== 'operator' && role !== 'reviewer' && role !== 'reader') return
    // 旧版本状态缺少来稿合并字段时补齐默认值，保留已有记录与演算
    return {
      items: data.items,
      runs: data.runs,
      handoffs: data.handoffs,
      role,
      manuscripts: Array.isArray(data.manuscripts) ? data.manuscripts : [],
      proposals: Array.isArray(data.proposals) ? data.proposals : [],
      decisions: data.decisions && typeof data.decisions === 'object' ? data.decisions : {},
    }
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
