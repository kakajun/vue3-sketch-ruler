/**
 * TransformEngine - 内置变换引擎
 * 维护 2D 仿射变换矩阵，通过 requestAnimationFrame 驱动动画循环
 * 零 DOM 依赖，所有 DOM 操作由外部回调处理
 */

import { createMatrix, fromTransform, multiply, invert, type Matrix6 } from './matrix'
import { toWorldPoint, toScreenPoint } from './coordinate'

export interface TransformState {
  x: number
  y: number
  scale: number
}

export type AnimationMode = 'direct' | 'ease-out' | 'damped' | 'exponential'

export interface TransformEngineOptions {
  minZoom?: number
  maxZoom?: number
  enableAnimation?: boolean
  animationDuration?: number
  animationMode?: AnimationMode
  /** 阻尼系数（damped 模式），默认 0.8 */
  dampingRatio?: number
  /** 自然频率 rad/s（damped 模式），默认 20 */
  naturalFrequency?: number
  /** 时间常数 ms（exponential 模式），默认 80 */
  timeConstant?: number
}

export type TransformUpdateCallback = (state: TransformState) => void

/** 单帧最大积分步长（ms）：掉帧或标签页切回时防止发散 / 瞬间跳变 */
const MAX_FRAME_DELTA = 32
/** damped 模式子步长上限（秒）：semi-implicit Euler 在 ω₀·dt 过大时不稳定 */
const MAX_SUBSTEP = 1 / 120
/** 单段动画最大帧数：兜底强制收敛，防止极端参数下 rAF 永不停止 */
const MAX_ANIM_FRAMES = 600

export class TransformEngine {
  private matrix: Matrix6
  private targetState: TransformState
  private currentState: TransformState
  private minZoom: number
  private maxZoom: number
  private enableAnimation: boolean
  private animationDuration: number
  private animationMode: AnimationMode
  private dampingRatio: number
  private naturalFrequency: number
  private timeConstant: number

  private pendingTransform = false
  private rafId: number | null = null
  private callbacks: Set<TransformUpdateCallback> = new Set()
  /** 销毁后禁止再调度动画，避免卸载后 rAF 继续运行 */
  private destroyed = false

  private lastFrameTime = 0
  // damped 模式需要维护速度状态
  private velocity = { x: 0, y: 0, scale: 0 }
  /** 当前动画段已运行的帧数，用于收敛兜底 */
  private animFrameCount = 0

  constructor(
    initial: TransformState = { x: 0, y: 0, scale: 1 },
    options: TransformEngineOptions = {}
  ) {
    this.minZoom = options.minZoom ?? 0.1
    this.maxZoom = options.maxZoom ?? 10
    this.enableAnimation = options.enableAnimation ?? false
    this.animationDuration = options.animationDuration ?? 200
    this.animationMode = options.animationMode ?? 'ease-out'
    this.dampingRatio = options.dampingRatio ?? 0.8
    this.naturalFrequency = options.naturalFrequency ?? 20
    this.timeConstant = options.timeConstant ?? 80

    const clampedScale = this.clampScale(initial.scale)
    this.currentState = { ...initial, scale: clampedScale }
    this.targetState = { ...this.currentState }
    this.matrix = fromTransform(clampedScale, initial.x, initial.y)
  }

  /** 注册更新回调 */
  onUpdate(callback: TransformUpdateCallback): () => void {
    if (this.destroyed) return () => {}
    this.callbacks.add(callback)
    // 立即通知当前状态
    callback({ ...this.currentState })
    return () => {
      this.callbacks.delete(callback)
    }
  }

  /** 原子性设置变换状态 */
  setTransform(t: Partial<TransformState>): void {
    if (this.destroyed) return
    if (t.scale !== undefined) {
      this.targetState.scale = this.clampScale(t.scale)
    }
    if (t.x !== undefined) {
      this.targetState.x = t.x
    }
    if (t.y !== undefined) {
      this.targetState.y = t.y
    }

    if (!this.enableAnimation) {
      this.currentState = { ...this.targetState }
      this.updateMatrix()
      this.notify()
    } else {
      this.scheduleUpdate()
    }
  }

  /** 相对平移 */
  panBy(dx: number, dy: number): void {
    if (this.destroyed) return
    this.targetState.x += dx
    this.targetState.y += dy

    if (!this.enableAnimation) {
      this.currentState = { ...this.targetState }
      this.updateMatrix()
      this.notify()
    } else {
      this.scheduleUpdate()
    }
  }

  /**
   * 以指定原点为中心缩放
   * @param dScale 缩放增量（相对当前 scale）
   * @param originX 缩放原点屏幕坐标 X
   * @param originY 缩放原点屏幕坐标 Y
   */
  zoomBy(dScale: number, originX: number, originY: number): void {
    if (this.destroyed) return
    const oldScale = this.targetState.scale
    const newScale = this.clampScale(oldScale + dScale)
    const scaleRatio = newScale / oldScale

    if (Math.abs(scaleRatio - 1) < 1e-6) {
      return
    }

    // 以原点为中心的缩放公式：
    // newX = originX - (originX - oldX) * scaleRatio
    // newY = originY - (originY - oldY) * scaleRatio
    this.targetState.x = originX - (originX - this.targetState.x) * scaleRatio
    this.targetState.y = originY - (originY - this.targetState.y) * scaleRatio
    this.targetState.scale = newScale

    if (!this.enableAnimation) {
      this.currentState = { ...this.targetState }
      this.updateMatrix()
      this.notify()
    } else {
      this.scheduleUpdate()
    }
  }

  /** 缩放至目标比例 */
  zoomTo(scale: number, originX: number, originY: number): void {
    const dScale = this.clampScale(scale) - this.targetState.scale
    this.zoomBy(dScale, originX, originY)
  }

  /** 屏幕坐标 → 世界坐标 */
  toWorldPoint(screenX: number, screenY: number): { x: number; y: number } {
    return toWorldPoint(this.matrix, screenX, screenY)
  }

  /** 世界坐标 → 屏幕坐标 */
  toScreenPoint(worldX: number, worldY: number): { x: number; y: number } {
    return toScreenPoint(this.matrix, worldX, worldY)
  }

  /** 获取当前状态 */
  getState(): TransformState {
    return { ...this.currentState }
  }

  /** 获取当前变换矩阵 */
  getMatrix(): Matrix6 {
    return new Float64Array(this.matrix)
  }

  /** 设置动画模式 */
  setAnimationMode(mode: AnimationMode): void {
    this.animationMode = mode
    this.lastFrameTime = 0
    this.velocity = { x: 0, y: 0, scale: 0 }
  }

  /** 销毁引擎，清理资源 */
  destroy(): void {
    this.destroyed = true
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.pendingTransform = false
    this.callbacks.clear()
  }

  private clampScale(scale: number): number {
    return Math.max(this.minZoom, Math.min(this.maxZoom, scale))
  }

  private updateMatrix(): void {
    this.matrix = fromTransform(this.currentState.scale, this.currentState.x, this.currentState.y)
  }

  private scheduleUpdate(): void {
    if (this.destroyed) return
    this.pendingTransform = true
    if (this.rafId === null) {
      this.rafId = requestAnimationFrame((time) => this.onFrame(time))
    }
  }

  private onFrame(time: number): void {
    this.rafId = null

    if (!this.pendingTransform) {
      return
    }
    this.pendingTransform = false

    if (!this.enableAnimation) {
      this.currentState = { ...this.targetState }
      this.updateMatrix()
      this.notify()
      return
    }

    const deltaTime = this.lastFrameTime === 0 ? 16 : time - this.lastFrameTime
    this.lastFrameTime = time
    // dt 钳制：掉帧或标签页切回时 deltaTime 可能非常大，直接积分会发散或瞬间跳到目标
    const dt = Math.min(deltaTime, MAX_FRAME_DELTA) / 1000 // 秒

    switch (this.animationMode) {
      case 'direct': {
        this.currentState = { ...this.targetState }
        break
      }
      case 'ease-out': {
        // 按时间而非帧数消耗剩余距离：k = 1 - e^(-Δt/τ)，τ = duration/3
        // 保证动画总时长 ≈ animationDuration 且不随帧率浮动；空闲后首帧 dt 兜底 16ms，不会跳变
        const tau = this.animationDuration / 3 / 1000
        const k = 1 - Math.exp(-dt / tau)
        this.currentState.x = this.lerp(this.currentState.x, this.targetState.x, k)
        this.currentState.y = this.lerp(this.currentState.y, this.targetState.y, k)
        this.currentState.scale = this.lerp(this.currentState.scale, this.targetState.scale, k)
        break
      }
      case 'exponential': {
        // s_new = s_old + (s_target - s_old) * (1 - e^(-Δt/τ))
        const tau = this.timeConstant / 1000
        const k = 1 - Math.exp(-dt / tau)
        this.currentState.x = this.lerp(this.currentState.x, this.targetState.x, k)
        this.currentState.y = this.lerp(this.currentState.y, this.targetState.y, k)
        this.currentState.scale = this.lerp(this.currentState.scale, this.targetState.scale, k)
        break
      }
      case 'damped': {
        // 二阶系统：s̈ + 2ζω₀ṡ + ω₀²s = ω₀²s_target
        // 离散化（ semi-implicit Euler ）
        const zeta = this.dampingRatio
        const omega = this.naturalFrequency
        const omega2 = omega * omega
        // 按 <= 1/120s 子步积分：omega * dt 超过稳定域会发散
        const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP))
        const h = dt / steps

        for (let i = 0; i < steps; i++) {
          // x 轴
          const ax =
            omega2 * (this.targetState.x - this.currentState.x) -
            2 * zeta * omega * this.velocity.x
          this.velocity.x += ax * h
          this.currentState.x += this.velocity.x * h

          // y 轴
          const ay =
            omega2 * (this.targetState.y - this.currentState.y) -
            2 * zeta * omega * this.velocity.y
          this.velocity.y += ay * h
          this.currentState.y += this.velocity.y * h

          // scale
          const as =
            omega2 * (this.targetState.scale - this.currentState.scale) -
            2 * zeta * omega * this.velocity.scale
          this.velocity.scale += as * h
          this.currentState.scale += this.velocity.scale * h
        }
        break
      }
    }

    const clampedScale = this.clampScale(this.currentState.scale)
    if (clampedScale !== this.currentState.scale) {
      this.currentState.scale = clampedScale
      // 撞到缩放上下限时清零速度，否则残余速度会持续反向拉扯、迟迟不收敛
      this.velocity.scale = 0
    }

    // 如果还有明显差异，继续下一帧
    const eps = this.animationMode === 'damped' ? 1e-2 : 1e-4
    const needsMore =
      Math.abs(this.currentState.x - this.targetState.x) > eps ||
      Math.abs(this.currentState.y - this.targetState.y) > eps ||
      Math.abs(this.currentState.scale - this.targetState.scale) > eps ||
      (this.animationMode === 'damped' &&
        (Math.abs(this.velocity.x) > eps ||
          Math.abs(this.velocity.y) > eps ||
          Math.abs(this.velocity.scale) > eps))

    this.updateMatrix()
    this.notify()

    this.animFrameCount++
    // 兜底：超过最大帧数强制收敛，防止极端参数下 rAF 永不停止
    const forceFinish = this.animFrameCount > MAX_ANIM_FRAMES

    if (needsMore && !forceFinish) {
      this.scheduleUpdate()
    } else {
      this.currentState = { ...this.targetState }
      this.velocity = { x: 0, y: 0, scale: 0 }
      this.lastFrameTime = 0
      this.animFrameCount = 0
    }
  }

  private lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t
  }

  private notify(): void {
    const state = { ...this.currentState }
    this.callbacks.forEach((cb) => cb(state))
  }
}
