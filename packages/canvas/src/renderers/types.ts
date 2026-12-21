import type { ScaleMark, RulerPalette, Rect } from '@sketch-ruler/core'

export type { Rect } from '@sketch-ruler/core'

/** 标尺渲染载荷 */
export interface RulerRenderPayload {
  type: 'ruler'
  marks: ScaleMark[]
  vertical: boolean
  thick: number
  width: number
  height: number
  ratio: number
  palette: RulerPalette
  /** 阴影起始位置（世界坐标） */
  shadowStart?: number
  /** 阴影长度（世界坐标） */
  shadowLength?: number
  /** 是否显示阴影文字 */
  showShadowText?: boolean
  /** 画布尺寸（用于阴影文字和边界标注过滤） */
  canvasSize?: number
}

export type RenderItem = RulerRenderPayload

/**
 * 从刻度标记反推 scale / offset（position = value * scale + offset）
 */
export function inferScaleOffset(marks: ScaleMark[]): { scale: number; offset: number } {
  const first = marks[0]
  if (!first) return { scale: 1, offset: 0 }
  const second = marks.find((m) => m.value !== first.value)
  if (!second) return { scale: 1, offset: first.position - first.value }
  const scale = (second.position - first.position) / (second.value - first.value)
  return { scale, offset: first.position - first.value * scale }
}

/** 渲染器抽象接口 */
export interface Renderer {
  render(ctx: CanvasRenderingContext2D, items: RenderItem[], viewportRect: Rect): void
  destroy(): void
}
