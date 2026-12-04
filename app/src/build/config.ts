/* ============================================================================
   build/config.ts —— 造物层全部可调参数，一处管理
   ============================================================================ */

export const BUILD = {
  /** 总开关 */
  ENABLED: true,
  /** 首次进工作区是否自动演（sessionStorage 记着，一台机器只演一次） */
  AUTO_ON_FIRST_ENTER: true,
  /** 光标数量自适应：每只手平均负责 2.5~3 块时观感最好 */
  AGENTS_PER_TASKS: 3,
  AG_MIN: 4,
  AG_MAX: 22,
  /** 额外备用光标（接下一块时不用等） */
  AG_SPARE: 2,
  /** 全局节奏倍数 */
  TEMPO: 1.5,
  /** 每字揭示时长（秒） */
  CHAR_MIN: 0.010,
  CHAR_MAX: 0.028,
  /** 拖框 / 复制 / 参考线速度 */
  SPEED_BOX: 1.05,
  SPEED_DUP: 0.95,
  SPEED_GUIDE: 0.9,
  /** 块完成到翻页/收场的静置（毫秒） */
  IDLE_MS: 500,
  /** 单个任务看门狗（毫秒），超时强制收尾防死锁 */
  WATCHDOG_MS: 9000,
  /** 画图像素比上限 */
  DPR_CAP: 2,
  /** 降低动效偏好直接跳过 */
  RESPECT_REDUCED_MOTION: true,
} as const

/** 按这一页的任务数决定派几只光标 */
export function agentsFor(taskCount: number): number {
  const want = Math.round(taskCount / BUILD.AGENTS_PER_TASKS)
  return Math.max(BUILD.AG_MIN, Math.min(BUILD.AG_MAX, want))
}
