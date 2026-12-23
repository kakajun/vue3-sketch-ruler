import type { Rect } from '@sketch-ruler/core'
import { inferScaleOffset, type Renderer, type RulerRenderPayload } from './types'
import type { RulerPalette } from '@sketch-ruler/core'
import { OffscreenRulerCache } from './offscreen-ruler-cache'
import { LabelCache } from './label-cache'

/** 默认阴影颜色 */
const DEFAULT_SHADOW_COLOR = '#e9f7fe'

/** 阴影文字字体（每帧最多 2 次 fillText，文本随缩放变化，不适合走缓存） */
const SHADOW_TEXT_FONT = 'bold 12px sans-serif'

/** 刻度标签字体栈 */
const LABEL_FONT_FAMILY =
  '-apple-system, "Helvetica Neue", ".SFNSDisplay-Regular", "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "WenQuanYi Micro Hei", sans-serif'

export class Canvas2DRenderer implements Renderer {
  private offscreenCache = new OffscreenRulerCache()
  private labelCache = new LabelCache()

  render(ctx: CanvasRenderingContext2D, items: RulerRenderPayload[], _viewportRect: Rect): void {
    for (const item of items) {
      this.renderRuler(ctx, item)
    }
  }

  private applyBaseTransform(ctx: CanvasRenderingContext2D, ratio: number): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.scale(ratio, ratio)
  }

  private renderRuler(ctx: CanvasRenderingContext2D, payload: RulerRenderPayload): void {
    const {
      marks,
      vertical,
      thick,
      width,
      height,
      ratio,
      palette,
      shadowStart,
      shadowLength,
      showShadowText
    } = payload

    this.applyBaseTransform(ctx, ratio)
    ctx.clearRect(0, 0, width, height)

    // 1. 背景（必须先于阴影与刻度绘制）
    ctx.fillStyle = palette.bgColor
    ctx.fillRect(0, 0, width, height)

    // 2. 阴影区域（动态，不缓存；必须在刻度线之前绘制，否则会盖住阴影内的刻度）
    const shadowTextPositions: number[] = []
    let shadowTextPos: { start: number; end: number } | null = null
    if (shadowLength && marks.length > 0) {
      const shadowX = shadowStart ?? 0
      // 从 marks 推断 scale 和 offset：position = value * scale + offset
      const { scale, offset } = inferScaleOffset(marks)

      const screenStart = shadowX * scale + offset
      const screenLength = shadowLength * scale

      if (screenLength > 0) {
        ctx.fillStyle = palette.shadowColor ?? DEFAULT_SHADOW_COLOR
        if (vertical) {
          ctx.fillRect(0, screenStart, width, screenLength)
        } else {
          ctx.fillRect(screenStart, 0, screenLength, height)
        }

        if (showShadowText) {
          const screenEnd = (shadowX + shadowLength) * scale + offset
          shadowTextPos = { start: screenStart, end: screenEnd }
          shadowTextPositions.push(screenStart, screenEnd)
        }
      }
    }

    // 3. 离屏缓存绘制静态刻度线（置于阴影之上，保证阴影区域内的主刻度仍可见）
    this.offscreenCache.drawStatic(ctx, marks, payload)

    // 4. 阴影文字
    if (shadowTextPos && shadowLength) {
      const shadowX = shadowStart ?? 0
      this.renderShadowText(ctx, shadowX, shadowTextPos.start, thick, vertical, palette, false)
      this.renderShadowText(
        ctx,
        shadowX + shadowLength,
        shadowTextPos.end,
        thick,
        vertical,
        palette,
        true
      )
    }

    // 5. 标签：走 LabelCache 位图贴图，避免每帧 fillText / measureText
    const labelFont = `${Math.max(11, Math.floor(thick * 0.5) + 2)}px ${LABEL_FONT_FAMILY}`
    for (const mark of marks) {
      if (!mark.isMajor || !mark.label) continue

      // 靠近阴影文字时跳过，避免重叠
      const isNearShadow = shadowTextPositions.some(
        (pos) => Math.abs(mark.position - pos) < thick * 1.5
      )
      if (isNearShadow) continue

      const entry = this.labelCache.get(ctx, {
        text: mark.label,
        font: labelFont,
        color: palette.labelColor,
        ratio
      })
      if (entry.width === 0 || entry.height === 0) continue

      // 目标逻辑宽高取 canvas 物理尺寸 / ratio，保证 1:1 物理像素贴图（无重采样）
      const dw = entry.canvas.width / ratio
      const dh = entry.canvas.height / ratio

      if (vertical) {
        let tx: number
        let ty: number
        if (mark.value === 0) {
          tx = width * 0.4
          ty = mark.position - 3
        } else if (mark.value === payload.canvasSize) {
          tx = width * 0.2
          ty = mark.position + 32
        } else {
          tx = width * 0.15
          ty = mark.position + 14
        }
        // 一次合成 scale(ratio) + translate(tx, ty) + rotate(-90°)
        ctx.setTransform(0, -ratio, ratio, 0, tx * ratio, ty * ratio)
      } else {
        let tx: number
        let ty: number
        if (mark.value === 0) {
          tx = mark.position - 15
          ty = height * 0.13
        } else if (mark.value === payload.canvasSize) {
          tx = mark.position + 5
          ty = height * 0.3
        } else {
          tx = mark.position - 12
          ty = height * 0.18
        }
        // 一次合成 scale(ratio) + translate(tx, ty)
        ctx.setTransform(ratio, 0, 0, ratio, tx * ratio, ty * ratio)
      }

      // 缓存内基线位于 (1, 1 + ascent)，对齐到原 fillText(label, 4, 9) 的基线；
      // 目标位置对齐到物理像素网格，避免非整数 dpr（1.25 / 1.5）下插值发虚
      const dx = Math.round(3 * ratio) / ratio
      const dy = Math.round((8 - entry.ascent) * ratio) / ratio
      ctx.drawImage(entry.canvas, dx, dy, dw, dh)
    }

    // 恢复基础变换，供后续 item 复用
    this.applyBaseTransform(ctx, ratio)
  }

  private renderShadowText(
    ctx: CanvasRenderingContext2D,
    value: number,
    screenPos: number,
    thick: number,
    vertical: boolean,
    palette: RulerRenderPayload['palette'],
    isEnd: boolean
  ): void {
    ctx.save()
    ctx.fillStyle = palette.labelColor
    ctx.font = SHADOW_TEXT_FONT
    if (vertical) {
      ctx.translate(thick * 0.6, screenPos + (isEnd ? -8 : 8))
      ctx.rotate(-Math.PI / 2)
    } else {
      ctx.translate(screenPos + (isEnd ? -8 : 8), thick * 0.6)
    }
    ctx.fillText(Math.round(value).toString(), 0, 0)
    ctx.restore()
  }

  destroy(): void {
    this.offscreenCache.clear()
    this.labelCache.clear()
  }
}
