/* ============================================================================
   build/mark.ts —— 给真实页面元素打标记的辅助

   为什么要集中：17 页要打标记，如果每页各写一遍 `data-k` / `data-say`，
   文案和工具名必然漂移。这里统一规定"哪类元素说什么话、对应哪个工具"。

   用法（在页面 JSX 里）：
     {...k('标题', 'list_subjects', '把课程名摆上去')}
     {...x()}                        // 文字节点：会被揭幕/打字
     {...dup(2)}                     // 第 2 行起：由上一行复制出来
     {...grow()}                     // 大标题：字号逐级放大
     {...guide()}                    // 这一块施工前先拉参考线
   ============================================================================ */

export type MarkAttrs = Record<string, string>

/** 一块元素：给 key、真工具名、施工时 HUD 上的一句话 */
export function k(key: string, tool: string, say: string): MarkAttrs {
  return { 'data-k': key, 'data-tool': tool, 'data-say': say }
}

/** 文字节点：造物层用遮罩从左往右揭开，不改文本 */
export function x(): MarkAttrs { return { 'data-x': '' } }

/** 重复型行：第 i 行（i>0）由上一行 alt-drag 复制 */
export function dup(i: number): MarkAttrs { return i > 0 ? { 'data-dup': '1' } : {} }

/** 大标题：字号 24→32→…→目标 逐级放大 */
export function grow(): MarkAttrs { return { 'data-grow': '1' } }

/** 施工前先从标尺拉一条参考线，吸到这块的边 */
export function guide(): MarkAttrs { return { 'data-guide': '1' } }

/** 编辑型：双击全选再重打（遮罩重扫，不改文本） */
export function edit(): MarkAttrs { return { 'data-edit': '1' } }

/** 把多个 attrs 合并（JSX 里 {...merge(k(...), grow())}） */
export function merge(...xs: MarkAttrs[]): MarkAttrs {
  return Object.assign({}, ...xs)
}
