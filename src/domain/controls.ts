import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key:'locale', label:'排序语区', type:'select', options:['法语', '简体中文', '西班牙语'] },
  { key:'mode', label:'词头比较', type:'select', options:['保留重音和标点', '忽略重音和标点'] },
  { key:'volume1', label:'沿水Ⅰ末页', type:'number', min:1, max:1800, unit:'页' },
  { key:'volume2', label:'沿水Ⅱ末页', type:'number', min:1, max:1800, unit:'页' },
]

export const scenarios: Scenario[] = [
  { name:'渡页带重音清样', description:'按法语规则排序，保留词头的重音和标点。', values:{locale:'法语',mode:'保留重音和标点',volume1:280,volume2:300} },
  { name:'书商简化检索档', description:'校查去掉重音、空格和标点后的词头冲突。', values:{locale:'法语',mode:'忽略重音和标点',volume1:280,volume2:300} },
  { name:'中文版短页样', description:'中文按拼音排序并复核卷一缩排到 265 页之后的越界项。', values:{locale:'简体中文',mode:'保留重音和标点',volume1:265,volume2:300} },
]
