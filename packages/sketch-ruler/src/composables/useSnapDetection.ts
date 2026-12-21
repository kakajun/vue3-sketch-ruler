/**
 * useSnapDetection - 参考线吸附检测组合式函数（兼容入口）
 * 实现已统一到 useRulerSnap（底层复用 @sketch-ruler/core 的 SnapEngine）
 */

import { useRulerSnap, type SnapOptions } from './useRulerSnap'

export type { SnapTarget, SnapResult, SnapOptions } from './useRulerSnap'

export const useSnapDetection = useRulerSnap
