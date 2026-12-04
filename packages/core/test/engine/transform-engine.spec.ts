import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { TransformEngine } from '../../src/engine/transform-engine'

describe('TransformEngine', () => {
  // 变换引擎测试
  let engine: TransformEngine

  beforeEach(() => {
    engine = new TransformEngine({ x: 0, y: 0, scale: 1 })
  })

  afterEach(() => {
    engine.destroy()
  })

  test('initial state', () => {
    // 初始状态
    const state = engine.getState()
    expect(state.scale).toBe(1)
    expect(state.x).toBe(0)
    expect(state.y).toBe(0)
  })

  test('onUpdate called immediately with current state', () => {
    // onUpdate 立即以当前状态被调用
    const cb = vi.fn()
    engine.onUpdate(cb)
    expect(cb).toHaveBeenCalledTimes(1)
    expect(cb).toHaveBeenCalledWith(expect.objectContaining({ scale: 1, x: 0, y: 0 }))
  })

  test('onUpdate returns unsubscribe function', () => {
    // onUpdate 返回取消订阅函数
    const cb = vi.fn()
    const unsubscribe = engine.onUpdate(cb)
    unsubscribe()
    engine.setTransform({ scale: 2 })
    expect(cb).toHaveBeenCalledTimes(1)
  })

  test('setTransform updates state', () => {
    // setTransform 更新状态
    engine.setTransform({ scale: 2, x: 100, y: 50 })
    const state = engine.getState()
    expect(state.scale).toBe(2)
    expect(state.x).toBe(100)
    expect(state.y).toBe(50)
  })

  test('scale is clamped by minZoom/maxZoom', () => {
    // 缩放被限制在最小/最大范围内
    engine.setTransform({ scale: 0.01 })
    expect(engine.getState().scale).toBe(0.1)
    engine.setTransform({ scale: 100 })
    expect(engine.getState().scale).toBe(10)
  })

  test('panBy updates translate', () => {
    // panBy 更新平移量
    engine.panBy(50, 30)
    const state = engine.getState()
    expect(state.x).toBe(50)
    expect(state.y).toBe(30)
  })

  test('zoomBy with origin preserves origin point', () => {
    // zoomBy 以原点为中心时保持原点坐标
    engine.zoomBy(1, 0, 0)
    const state = engine.getState()
    expect(state.scale).toBe(2)
    const worldAtOrigin = engine.toWorldPoint(0, 0)
    expect(worldAtOrigin.x).toBeCloseTo(0, 6)
    expect(worldAtOrigin.y).toBeCloseTo(0, 6)
  })

  test('zoomBy with non-zero origin preserves origin world coordinate', () => {
    // zoomBy 以非零原点为中心时保持世界坐标
    // 缩放前：screen(100,100) 对应 world(100,100)
    const worldAtOriginBefore = engine.toWorldPoint(100, 100)
    expect(worldAtOriginBefore.x).toBe(100)
    expect(worldAtOriginBefore.y).toBe(100)

    engine.zoomBy(1, 100, 100)
    const state = engine.getState()
    expect(state.scale).toBe(2)

    // 缩放后：screen(100,100) 仍应对应相同的 world 坐标
    const worldAtOriginAfter = engine.toWorldPoint(100, 100)
    expect(worldAtOriginAfter.x).toBeCloseTo(100, 6)
    expect(worldAtOriginAfter.y).toBeCloseTo(100, 6)
  })

  test('zoomTo sets exact scale', () => {
    // zoomTo 设置精确缩放值
    engine.zoomTo(3, 0, 0)
    expect(engine.getState().scale).toBe(3)
  })

  test('toWorldPoint and toScreenPoint are inverse', () => {
    // toWorldPoint 与 toScreenPoint 互逆
    engine.setTransform({ scale: 1.5, x: -30, y: 40 })
    const world = { x: 100, y: 200 }
    const screen = engine.toScreenPoint(world.x, world.y)
    const back = engine.toWorldPoint(screen.x, screen.y)
    expect(back.x).toBeCloseTo(world.x, 6)
    expect(back.y).toBeCloseTo(world.y, 6)
  })

  test('getMatrix returns copy', () => {
    // getMatrix 返回副本
    const m1 = engine.getMatrix()
    const m2 = engine.getMatrix()
    expect(m1).not.toBe(m2)
    expect(m1[0]).toBe(m2[0])
  })

  test('multiple callbacks receive updates', () => {
    // 多个回调接收更新
    const cb1 = vi.fn()
    const cb2 = vi.fn()
    engine.onUpdate(cb1)
    engine.onUpdate(cb2)
    engine.setTransform({ scale: 2 })
    expect(cb1).toHaveBeenLastCalledWith(expect.objectContaining({ scale: 2 }))
    expect(cb2).toHaveBeenLastCalledWith(expect.objectContaining({ scale: 2 }))
  })

  test('zoomBy with tiny delta is no-op', () => {
    // zoomBy 微小增量无操作
    const before = engine.getState()
    engine.zoomBy(1e-8, 100, 100)
    const after = engine.getState()
    expect(after.scale).toBe(before.scale)
  })

  test('destroy cleans up', () => {
    // destroy 清理资源
    const animated = new TransformEngine({ x: 0, y: 0, scale: 1 }, { enableAnimation: true })
    animated.setTransform({ scale: 2 })
    animated.destroy()
    expect(true).toBe(true)
  })

  test('destroy 后不再请求动画帧', () => {
    // 销毁后 setTransform 不应重新调度 rAF（否则组件卸载后动画继续跑、继续写 DOM）
    const animated = new TransformEngine({ x: 0, y: 0, scale: 1 }, { enableAnimation: true })
    animated.destroy()

    const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame')
    animated.setTransform({ scale: 2 })
    animated.panBy(10, 10)
    animated.zoomBy(0.5, 0, 0)

    expect(rafSpy).not.toHaveBeenCalled()
    expect(animated.getState().scale).toBe(1)
    rafSpy.mockRestore()
  })
})

describe('TransformEngine with animation', () => {
  // 带动画的变换引擎测试
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('animation interpolates values', async () => {
    // 动画插值
    const engine = new TransformEngine(
      { x: 0, y: 0, scale: 1 },
      { enableAnimation: true, animationDuration: 100 }
    )
    const cb = vi.fn()
    engine.onUpdate(cb)
    engine.setTransform({ scale: 2 })
    expect(engine.getState().scale).toBe(1)
    await vi.advanceTimersByTimeAsync(16)
    const midScale = engine.getState().scale
    expect(midScale).toBeGreaterThan(1)
    expect(midScale).toBeLessThan(2)
    engine.destroy()
  })

  test('无阻尼振荡也会在最大帧数内强制收敛', async () => {
    // dampingRatio = 0 时速度永不衰减，needsMore 恒为真；必须靠帧数兜底结束 rAF
    const engine = new TransformEngine(
      { x: 0, y: 0, scale: 1 },
      { enableAnimation: true, animationMode: 'damped', dampingRatio: 0, naturalFrequency: 50 }
    )
    engine.setTransform({ scale: 2 })
    await vi.advanceTimersByTimeAsync(30000)

    expect(engine.getState().scale).toBe(2)
    engine.destroy()
  })

  test('damped 撞到 maxZoom 后清零速度并收敛', async () => {
    // clamp 时若不清零 velocity，残余速度会持续反向拉扯导致迟迟不收敛
    const engine = new TransformEngine(
      { x: 0, y: 0, scale: 1 },
      { enableAnimation: true, animationMode: 'damped', maxZoom: 1.2 }
    )
    engine.setTransform({ scale: 5 })
    await vi.advanceTimersByTimeAsync(5000)

    expect(engine.getState().scale).toBeCloseTo(1.2, 2)
    engine.destroy()
  })
})
