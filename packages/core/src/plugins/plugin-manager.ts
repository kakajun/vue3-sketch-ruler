import type {
  SketchRulerPlugin,
  RulerRenderer,
  BeforeZoomContext,
  AfterZoomContext,
  BeforePanContext,
  AfterPanContext,
  OnSnapContext,
  OnLineContext,
  OnLineMoveContext,
  PluginApi
} from '../types'

interface RendererRegistration {
  name: string
  renderer: RulerRenderer
}

type SyncHookName =
  | 'afterZoom'
  | 'afterPan'
  | 'onSnap'
  | 'onLineCreate'
  | 'onLineDelete'
  | 'onLineMove'
type CancelableHookName = 'beforeZoom' | 'beforePan'

/**
 * PluginManager - 插件生命周期管理与钩子分发
 * M4 W18：支持 before/after 类钩子、自定义渲染器注册、优先级、错误隔离
 */
export class PluginManager {
  private plugins: SketchRulerPlugin[] = []
  private renderers = new Map<string, RulerRenderer>()
  private rendererOwners = new WeakMap<SketchRulerPlugin, RendererRegistration>()
  private activeRenderer: string | null = null
  private api: PluginApi | null = null

  setApi(api: PluginApi): void {
    this.api = api
  }

  register(plugin: SketchRulerPlugin): () => void {
    this.plugins.push(plugin)
    this.sortPlugins()

    if (plugin.registerRenderer) {
      const reg = plugin.registerRenderer()
      this.renderers.set(reg.name, reg.renderer)
      this.rendererOwners.set(plugin, reg)
      if (this.activeRenderer === null) {
        this.activeRenderer = reg.name
      }
    }

    // 返回卸载函数
    return () => this.unregister(plugin)
  }

  unregister(plugin: SketchRulerPlugin): void {
    const idx = this.plugins.indexOf(plugin)
    if (idx !== -1) {
      this.plugins.splice(idx, 1)
    }

    const reg = this.rendererOwners.get(plugin)
    if (reg) {
      this.renderers.delete(reg.name)
      this.rendererOwners.delete(plugin)
      if (this.activeRenderer === reg.name) {
        this.activeRenderer = this.renderers.keys().next().value ?? null
      }
    }
  }

  private sortPlugins(): void {
    this.plugins.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
  }

  private getContext<T extends object>(base: T): T & { api: PluginApi } {
    if (!this.api) {
      throw new Error('[PluginManager] api not set. Call setApi() before dispatching hooks.')
    }
    return { ...base, api: this.api }
  }

  private safeCall(fn: () => void): void {
    try {
      fn()
    } catch {
      // 插件钩子异常按设计隔离，不输出到控制台
    }
  }

  private async safeCallAsync(fn: () => void | Promise<void>): Promise<void> {
    try {
      await fn()
    } catch {
      // 插件钩子异常按设计隔离，不输出到控制台
    }
  }

  private dispatch<K extends SyncHookName>(hook: K, ctx: object): void {
    const context = this.getContext(ctx)
    for (const plugin of this.plugins) {
      const fn = plugin[hook] as unknown as ((context: typeof context) => void) | undefined
      if (fn) {
        this.safeCall(() => fn.call(plugin, context))
      }
    }
  }

  private async dispatchCancelable(hook: CancelableHookName, ctx: object): Promise<boolean> {
    let cancelled = false
    const context = this.getContext({
      ...ctx,
      cancel: () => {
        cancelled = true
      }
    })
    for (const plugin of this.plugins) {
      const fn = plugin[hook] as unknown as
        | ((context: typeof context) => void | Promise<void>)
        | undefined
      if (fn) {
        await this.safeCallAsync(() => fn.call(plugin, context))
        if (cancelled) return false
      }
    }
    return true
  }

  beforeZoom(ctx: BeforeZoomContext): Promise<boolean> {
    return this.dispatchCancelable('beforeZoom', ctx)
  }

  afterZoom(ctx: AfterZoomContext): void {
    this.dispatch('afterZoom', ctx)
  }

  beforePan(ctx: BeforePanContext): Promise<boolean> {
    return this.dispatchCancelable('beforePan', ctx)
  }

  afterPan(ctx: AfterPanContext): void {
    this.dispatch('afterPan', ctx)
  }

  onSnap(ctx: OnSnapContext): void {
    this.dispatch('onSnap', ctx)
  }

  onLineCreate(ctx: OnLineContext): void {
    this.dispatch('onLineCreate', ctx)
  }

  onLineDelete(ctx: OnLineContext): void {
    this.dispatch('onLineDelete', ctx)
  }

  onLineMove(ctx: OnLineMoveContext): void {
    this.dispatch('onLineMove', ctx)
  }

  // === 渲染器管理 ===

  setActiveRenderer(name: string): boolean {
    if (this.renderers.has(name)) {
      this.activeRenderer = name
      return true
    }
    return false
  }

  getActiveRenderer(): RulerRenderer | null {
    if (!this.activeRenderer) return null
    return this.renderers.get(this.activeRenderer) ?? null
  }

  getRendererNames(): string[] {
    return Array.from(this.renderers.keys())
  }

  hasRenderer(name: string): boolean {
    return this.renderers.has(name)
  }

  clear(): void {
    this.plugins = []
    this.renderers.clear()
    this.rendererOwners = new WeakMap()
    this.activeRenderer = null
  }
}
