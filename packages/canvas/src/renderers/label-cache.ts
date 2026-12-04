/**
 * LabelCache - 刻度标签 LRU 缓存池
 * 将 fillText() 栅格化为离屏 Canvas，后续直接 drawImage() 贴图
 * M2 性能优化核心：单标签绘制从 0.5-2ms 降至 0.01-0.05ms
 */

export interface LabelCacheKey {
  text: string
  font: string
  color: string
  /** 设备像素比：栅格化时按该比例放大，避免 HiDPI 下贴图发虚。默认 1 */
  ratio?: number
}

/** 缓存条目：width / height / ascent 均为逻辑像素，canvas 为物理像素 */
export interface CacheEntry {
  canvas: HTMLCanvasElement
  width: number
  height: number
  /** 文本基线到顶部的距离（逻辑像素），绘制时用于对齐基线 */
  ascent: number
}

export class LabelCache {
  private cache = new Map<string, CacheEntry>()
  private maxSize: number
  /** 独立测量上下文，避免污染调用方 ctx 的 font 状态 */
  private measureCtx: CanvasRenderingContext2D | null = null

  constructor(maxSize = 500) {
    this.maxSize = maxSize
  }

  /**
   * 获取缓存的标签 Canvas；未命中则创建并缓存
   * @param _ctx 兼容旧签名，测量与栅格化均使用内部独立上下文
   */
  get(_ctx: CanvasRenderingContext2D, key: LabelCacheKey): CacheEntry {
    const hash = this.hashKey(key)
    const hit = this.cache.get(hash)
    if (hit) {
      // LRU：删除后重新 set，保持最近使用在末尾
      this.cache.delete(hash)
      this.cache.set(hash, hit)
      return hit
    }

    const entry = this.createEntry(key)
    this.cache.set(hash, entry)
    this.evictIfNeeded()
    return entry
  }

  private getMeasureCtx(): CanvasRenderingContext2D {
    if (!this.measureCtx) {
      const canvas = document.createElement('canvas')
      canvas.width = 1
      canvas.height = 1
      this.measureCtx = canvas.getContext('2d')!
    }
    return this.measureCtx
  }

  /** 预计算文本尺寸并栅格化 */
  private createEntry(key: LabelCacheKey): CacheEntry {
    const { text, font, color } = key
    const ratio = key.ratio && key.ratio > 0 ? key.ratio : 1

    // 必须先设置字体再测量，否则 measureText 会使用默认字体
    const measureCtx = this.getMeasureCtx()
    measureCtx.font = font
    const metrics = measureCtx.measureText(text)
    const ascent = Math.ceil(metrics.actualBoundingBoxAscent)
    const width = Math.ceil(metrics.width)
    const height = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent) || 12

    if (width === 0 || height === 0) {
      return { canvas: document.createElement('canvas'), width: 0, height: 0, ascent: 0 }
    }

    // 逻辑尺寸 (width + 2) x (height + 2)，四周留 1px 抗锯齿边距
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil((width + 2) * ratio)
    canvas.height = Math.ceil((height + 2) * ratio)

    const c = canvas.getContext('2d')!
    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    c.font = font
    c.fillStyle = color
    c.textBaseline = 'alphabetic'
    // 基线位于 (1, 1 + ascent)
    c.fillText(text, 1, 1 + ascent)

    return { canvas, width, height, ascent }
  }

  /** 淘汰最久未使用的条目 */
  private evictIfNeeded(): void {
    if (this.cache.size <= this.maxSize) return
    const firstKey = this.cache.keys().next().value
    if (firstKey !== undefined) {
      this.cache.delete(firstKey)
    }
  }

  private hashKey(key: LabelCacheKey): string {
    return `${key.ratio ?? 1}:${key.text}:${key.font}:${key.color}`
  }

  /** 清空缓存 */
  clear(): void {
    this.cache.clear()
    this.measureCtx = null
  }

  /** 当前缓存数量 */
  size(): number {
    return this.cache.size
  }
}
