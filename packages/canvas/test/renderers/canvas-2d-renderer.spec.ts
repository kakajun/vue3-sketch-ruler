import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { Canvas2DRenderer } from '../../src/renderers/canvas-2d-renderer'
import { LabelCache } from '../../src/renderers/label-cache'
import type { RulerRenderPayload } from '../../src/renderers/types'
import type { ScaleMark, RulerPalette } from '@sketch-ruler/core'

interface MockCtx {
  font: string
  fillStyle: string
  strokeStyle: string
  lineWidth: number
  textBaseline: string
  setTransform: ReturnType<typeof vi.fn>
  scale: ReturnType<typeof vi.fn>
  clearRect: ReturnType<typeof vi.fn>
  fillRect: ReturnType<typeof vi.fn>
  beginPath: ReturnType<typeof vi.fn>
  moveTo: ReturnType<typeof vi.fn>
  lineTo: ReturnType<typeof vi.fn>
  stroke: ReturnType<typeof vi.fn>
  closePath: ReturnType<typeof vi.fn>
  drawImage: ReturnType<typeof vi.fn>
  fillText: ReturnType<typeof vi.fn>
  save: ReturnType<typeof vi.fn>
  restore: ReturnType<typeof vi.fn>
  measureText: ReturnType<typeof vi.fn>
}

function createMockCtx(): MockCtx {
  return {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    textBaseline: 'alphabetic',
    setTransform: vi.fn(),
    scale: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    closePath: vi.fn(),
    drawImage: vi.fn(),
    fillText: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    measureText: vi.fn(() => ({
      width: 20,
      actualBoundingBoxAscent: 9,
      actualBoundingBoxDescent: 3
    }))
  }
}

const palette: RulerPalette = {
  bgColor: '#f6f7f9',
  tickColor: '#BABBBC',
  labelColor: '#7D8694',
  guideLineColor: '#51d6a9',
  guideLineLockedColor: '#d4d7dc',
  hoverBg: 'transparent',
  hoverColor: '#000',
  borderColor: '#eeeeef',
  shadowColor: '#e9f7fe'
}

const marks: ScaleMark[] = [
  { position: 0, length: 10, isMajor: true, label: '0', value: 0 },
  { position: 50, length: 10, isMajor: true, label: '50', value: 50 },
  { position: 100, length: 10, isMajor: true, label: '100', value: 100 }
]

function createPayload(overrides: Partial<RulerRenderPayload> = {}): RulerRenderPayload {
  return {
    type: 'ruler',
    marks,
    vertical: false,
    thick: 16,
    width: 400,
    height: 16,
    ratio: 1,
    palette,
    showShadowText: false,
    ...overrides
  }
}

describe('Canvas2DRenderer 标签渲染', () => {
  let contexts: MockCtx[]
  let createElementSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    contexts = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      const ctx = createMockCtx()
      contexts.push(ctx)
      return ctx as unknown as CanvasRenderingContext2D
    })
    createElementSpy = vi.spyOn(document, 'createElement')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('标签走 LabelCache 位图贴图，不再调用 fillText', () => {
    const renderer = new Canvas2DRenderer()
    const mainCtx = createMockCtx()

    renderer.render(mainCtx as unknown as CanvasRenderingContext2D, [createPayload()], {
      x: 0,
      y: 0,
      width: 400,
      height: 16
    })

    // 无阴影文字时，标签全部走 drawImage
    expect(mainCtx.fillText).not.toHaveBeenCalled()
    // 1 次离屏缓存 + 3 个标签 = 4 次 drawImage
    expect(mainCtx.drawImage).toHaveBeenCalledTimes(4)
  })

  it('重复渲染命中标签缓存，不新建标签 canvas', () => {
    const renderer = new Canvas2DRenderer()
    const mainCtx = createMockCtx()
    const payload = createPayload()

    const countCanvas = (): number =>
      createElementSpy.mock.calls.filter((call) => call[0] === 'canvas').length

    renderer.render(mainCtx as unknown as CanvasRenderingContext2D, [payload], {
      x: 0,
      y: 0,
      width: 400,
      height: 16
    })
    const afterFirst = countCanvas()

    renderer.render(mainCtx as unknown as CanvasRenderingContext2D, [payload], {
      x: 0,
      y: 0,
      width: 400,
      height: 16
    })

    // 离屏缓存与标签缓存都命中，第二次不应新建任何 canvas
    expect(countCanvas()).toBe(afterFirst)
  })

  it('ratio 变化时标签缓存失效并重建（避免 HiDPI 下贴图发虚）', () => {
    const renderer = new Canvas2DRenderer()
    const mainCtx = createMockCtx()

    const countCanvas = (): number =>
      createElementSpy.mock.calls.filter((call) => call[0] === 'canvas').length

    renderer.render(mainCtx as unknown as CanvasRenderingContext2D, [createPayload({ ratio: 1 })], {
      x: 0,
      y: 0,
      width: 400,
      height: 16
    })
    const afterFirst = countCanvas()

    renderer.render(mainCtx as unknown as CanvasRenderingContext2D, [createPayload({ ratio: 2 })], {
      x: 0,
      y: 0,
      width: 400,
      height: 16
    })

    // 3 个标签按新 ratio 重建；离屏缓存复用同一 canvas，仅重设物理尺寸
    expect(countCanvas()).toBe(afterFirst + 3)

    // 离屏 canvas 物理尺寸已按新 ratio 重建（400 x 16 → 800 x 32）
    const offscreenCanvas = mainCtx.drawImage.mock.calls[0][0] as HTMLCanvasElement
    expect(offscreenCanvas.width).toBe(800)
    expect(offscreenCanvas.height).toBe(32)
  })

  it('离屏缓存按逻辑尺寸绘制，dpr > 1 时刻度不被放大', () => {
    const renderer = new Canvas2DRenderer()
    const mainCtx = createMockCtx()

    renderer.render(
      mainCtx as unknown as CanvasRenderingContext2D,
      [createPayload({ ratio: 2 })],
      { x: 0, y: 0, width: 400, height: 16 }
    )

    const firstDraw = mainCtx.drawImage.mock.calls[0]
    expect(firstDraw[1]).toBe(0)
    expect(firstDraw[2]).toBe(0)
    // 目标宽高必须是逻辑尺寸（400 x 16），而非离屏 canvas 的物理尺寸（800 x 32）
    expect(firstDraw[3]).toBe(400)
    expect(firstDraw[4]).toBe(16)
  })

  it('标签基线对齐到 (4, 9)，并按物理像素网格取整', () => {
    const renderer = new Canvas2DRenderer()
    const mainCtx = createMockCtx()

    renderer.render(mainCtx as unknown as CanvasRenderingContext2D, [createPayload()], {
      x: 0,
      y: 0,
      width: 400,
      height: 16
    })

    // 第二个 drawImage 是第一个标签（跳过离屏缓存那次）
    const labelDraw = mainCtx.drawImage.mock.calls[1]
    // 缓存内基线位于 (1, 1 + ascent)，ascent = ceil(9) = 9 → dy = 8 - 9 = -1
    expect(labelDraw[1]).toBe(3)
    expect(labelDraw[2]).toBe(-1)
    // 目标尺寸 = 物理尺寸 / ratio = (20 + 2) x (12 + 2)
    expect(labelDraw[3]).toBe(22)
    expect(labelDraw[4]).toBe(14)
  })

  it('垂直标尺的变换一次合成 scale + translate + rotate(-90°)', () => {
    const renderer = new Canvas2DRenderer()
    const mainCtx = createMockCtx()

    renderer.render(
      mainCtx as unknown as CanvasRenderingContext2D,
      [createPayload({ vertical: true, width: 16, height: 400 })],
      { x: 0, y: 0, width: 16, height: 400 }
    )

    const transforms = mainCtx.setTransform.mock.calls
    // 首个标签：value = 0 → tx = width * 0.4 = 6.4, ty = position - 3 = -3
    const labelTransform = transforms.find(
      (call) => call[0] === 0 && call[1] === -1 && call[2] === 1 && call[3] === 0
    )
    expect(labelTransform).toBeDefined()
    expect(labelTransform?.[4]).toBeCloseTo(6.4)
    expect(labelTransform?.[5]).toBeCloseTo(-3)
  })

  it('阴影先于刻度绘制，阴影区域内的主刻度保持可见', () => {
    const renderer = new Canvas2DRenderer()
    const mainCtx = createMockCtx()

    renderer.render(
      mainCtx as unknown as CanvasRenderingContext2D,
      [createPayload({ shadowStart: 20, shadowLength: 30 })],
      { x: 0, y: 0, width: 400, height: 16 }
    )

    // 阴影填充（横向：x=20, y=0）
    const shadowCall = mainCtx.fillRect.mock.calls.find(
      (call) => call[0] === 20 && call[1] === 0 && call[2] === 30 && call[3] === 16
    )
    expect(shadowCall).toBeDefined()
    // 离屏刻度（首次 drawImage）必须在阴影之后绘制，否则会被阴影盖住
    const offscreenDraw = mainCtx.drawImage.mock.calls[0]
    expect(offscreenDraw).toBeDefined()
    const shadowIndex = mainCtx.fillRect.mock.invocationCallOrder[
      mainCtx.fillRect.mock.calls.indexOf(shadowCall!)
    ]
    const offscreenIndex = mainCtx.drawImage.mock.invocationCallOrder[0]
    expect(shadowIndex).toBeLessThan(offscreenIndex)
  })

  it('destroy 后清空离屏与标签缓存', () => {
    const renderer = new Canvas2DRenderer()
    const mainCtx = createMockCtx()
    const payload = createPayload()

    renderer.render(mainCtx as unknown as CanvasRenderingContext2D, [payload], {
      x: 0,
      y: 0,
      width: 400,
      height: 16
    })
    renderer.destroy()

    const countCanvas = (): number =>
      createElementSpy.mock.calls.filter((call) => call[0] === 'canvas').length
    const before = countCanvas()

    renderer.render(mainCtx as unknown as CanvasRenderingContext2D, [payload], {
      x: 0,
      y: 0,
      width: 400,
      height: 16
    })

    expect(countCanvas()).toBeGreaterThan(before)
  })
})

describe('LabelCache', () => {
  let contexts: MockCtx[]

  beforeEach(() => {
    contexts = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      const ctx = createMockCtx()
      contexts.push(ctx)
      return ctx as unknown as CanvasRenderingContext2D
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('同 key 复用同一 canvas，ratio 变化时重建', () => {
    const cache = new LabelCache()
    const ctx = createMockCtx() as unknown as CanvasRenderingContext2D

    const a = cache.get(ctx, { text: '100', font: '12px sans-serif', color: '#000', ratio: 1 })
    const b = cache.get(ctx, { text: '100', font: '12px sans-serif', color: '#000', ratio: 1 })
    expect(b.canvas).toBe(a.canvas)

    const c = cache.get(ctx, { text: '100', font: '12px sans-serif', color: '#000', ratio: 2 })
    expect(c.canvas).not.toBe(a.canvas)
    expect(c.canvas.width).toBe(a.canvas.width * 2)
  })

  it('不污染调用方 ctx 的 font 状态', () => {
    const cache = new LabelCache()
    const ctx = createMockCtx() as unknown as CanvasRenderingContext2D

    cache.get(ctx, { text: '100', font: '12px sans-serif', color: '#000' })

    // 测量使用内部独立上下文，调用方 ctx.font 不应被改写
    expect(ctx.font).toBe('')
  })

  it('超过 maxSize 时淘汰最久未使用的条目', () => {
    const cache = new LabelCache(2)
    const ctx = createMockCtx() as unknown as CanvasRenderingContext2D

    cache.get(ctx, { text: '1', font: '12px sans-serif', color: '#000' })
    cache.get(ctx, { text: '2', font: '12px sans-serif', color: '#000' })
    cache.get(ctx, { text: '3', font: '12px sans-serif', color: '#000' })

    expect(cache.size()).toBe(2)
  })
})
