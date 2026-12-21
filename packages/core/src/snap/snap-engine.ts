import type { GuideLine, SnapTarget } from '../types'

export interface SnapResult {
  position: number
  target: SnapTarget
  original: number
}

export interface SnapRule {
  id: string
  priority: number
  getTargets: (context: SnapContext) => SnapTarget[]
}

export interface SnapContext {
  direction: 'h' | 'v'
  position: number
  scale: number
  lines: GuideLine[]
  viewportSize: { width: number; height: number }
}

export interface SnapEngineOptions {
  threshold: number
  scale: number
  tickTargets?: number[]
  guideLineTargets?: number[]
  customTargets?: number[]
  strength?: number
  gridSize?: number
  enableEquidistant?: boolean
  customRules?: SnapRule[]
  lines?: GuideLine[]
  viewportSize?: { width: number; height: number }
}

export class SnapEngine {
  constructor(private options: SnapEngineOptions) {}

  snap(position: number, direction: 'h' | 'v'): SnapResult | null {
    const s = this.options.scale
    if (s <= 0) return null

    const candidates = this.collectCandidates(position, direction)
    if (candidates.length === 0) return null

    const screenPos = position * s
    const pixelThreshold = this.options.threshold

    let bestTarget: SnapTarget | null = null
    let bestDistance = Infinity

    for (const target of candidates) {
      const targetScreenPos = target.position * s
      const distance = Math.abs(screenPos - targetScreenPos)
      if (distance <= pixelThreshold && distance < bestDistance) {
        bestDistance = distance
        bestTarget = target
      }
    }

    if (!bestTarget) return null

    const str = this.options.strength ?? 0.5
    const snappedPosition = position * (1 - str) + bestTarget.position * str

    return {
      position: snappedPosition,
      target: bestTarget,
      original: position
    }
  }

  private collectCandidates(position: number, direction: 'h' | 'v'): SnapTarget[] {
    const { tickTargets, guideLineTargets, customTargets, gridSize, enableEquidistant, lines } =
      this.options
    const candidates: SnapTarget[] = []

    const fixedSources: Array<[number[] | undefined, SnapTarget['type'], number]> = [
      [tickTargets, 'tick', 1],
      [guideLineTargets, 'guide-line', 2],
      [customTargets, 'custom', 3]
    ]
    for (const [positions, type, priority] of fixedSources) {
      for (const pos of positions ?? []) {
        candidates.push({ type, position: pos, priority })
      }
    }

    if (gridSize && gridSize > 0) {
      const gridPos = Math.round(position / gridSize) * gridSize
      candidates.push({ type: 'grid', position: gridPos, priority: 4 })
    }

    if (enableEquidistant && lines) {
      const dirLines = lines
        .filter((l) => l.orientation === direction && l.visible !== false)
        .map((l) => l.position)
        .sort((a, b) => a - b)

      for (const pos of computeEquidistantTargets(dirLines)) {
        candidates.push({ type: 'equidistant', position: pos, priority: 5 })
      }
    }

    if (this.options.customRules && lines && this.options.viewportSize) {
      const context: SnapContext = {
        direction,
        position,
        scale: this.options.scale,
        lines,
        viewportSize: this.options.viewportSize
      }
      for (const rule of this.options.customRules) {
        for (const t of rule.getTargets(context)) {
          candidates.push({ ...t, priority: rule.priority })
        }
      }
    }

    return candidates
  }
}

export function computeEquidistantTargets(positions: number[]): number[] {
  if (positions.length < 2) return []
  const targets: number[] = []
  const positionSet = new Set(positions)

  for (let i = 1; i < positions.length; i++) {
    const gap = positions[i] - positions[i - 1]
    const forward = positions[i] + gap
    if (!positionSet.has(forward)) {
      targets.push(forward)
    }
    const backward = positions[i - 1] - gap
    if (!positionSet.has(backward)) {
      targets.push(backward)
    }
  }

  return targets
}
