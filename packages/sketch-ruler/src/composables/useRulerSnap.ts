/**
 * useRulerSnap - 智能吸附引擎（M3 W13）
 * 通过 @sketch-ruler/core 的 SnapEngine 实现刻度、参考线、自定义目标、
 * 网格、等距分布与自定义规则吸附
 */

import type { Ref } from 'vue'
import { SnapEngine } from '@sketch-ruler/core'
import type { GuideLine, SnapTarget, SnapRule, SnapContext, SnapResult } from '@sketch-ruler/core'

export type { SnapTarget, SnapResult, SnapRule, SnapContext }

export interface SnapOptions {
  threshold: Ref<number>
  scale: Ref<number>
  tickTargets?: Ref<number[]>
  guideLineTargets?: Ref<number[]>
  customTargets?: Ref<number[]>
  strength?: Ref<number>
  gridSize?: Ref<number>
  enableEquidistant?: Ref<boolean>
  customRules?: Ref<SnapRule[]>
  lines?: Ref<GuideLine[]>
  viewportSize?: Ref<{ width: number; height: number }>
}

export function useRulerSnap(options: SnapOptions) {
  const {
    threshold,
    scale,
    tickTargets,
    guideLineTargets,
    customTargets,
    strength,
    gridSize,
    enableEquidistant,
    customRules,
    lines,
    viewportSize
  } = options

  /** 检测单个数值的吸附 */
  function snap(position: number, direction: 'h' | 'v'): SnapResult | null {
    const s = scale.value
    if (s <= 0) return null

    return new SnapEngine({
      threshold: threshold.value,
      scale: s,
      tickTargets: tickTargets?.value,
      guideLineTargets: guideLineTargets?.value,
      customTargets: customTargets?.value,
      strength: strength?.value,
      gridSize: gridSize?.value,
      enableEquidistant: enableEquidistant?.value,
      customRules: customRules?.value,
      lines: lines?.value,
      viewportSize: viewportSize?.value
    }).snap(position, direction)
  }

  return { snap }
}
