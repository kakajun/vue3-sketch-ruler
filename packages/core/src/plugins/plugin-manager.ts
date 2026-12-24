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
  PluginApi,
  PluginAIContext,
  PluginManifest,
  PluginToolDefinition,
  PluginToolError,
  PluginToolResult,
  AIToolDescriptor
} from '../types'
import { normalizeToolSchema, validateToolArguments } from './ai-tools'

interface RendererRegistration {
  name: string
  renderer: RulerRenderer
}

interface ResolvedTool {
  plugin: SketchRulerPlugin
  tool: PluginToolDefinition
  qualifiedName: string
}

const HOOK_NAMES = [
  'beforeZoom',
  'afterZoom',
  'beforePan',
  'afterPan',
  'onSnap',
  'onLineCreate',
  'onLineDelete',
  'onLineMove'
] as const

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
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
      const fn = plugin[hook] as unknown as ((c: typeof context) => void) | undefined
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
        | ((c: typeof context) => void | Promise<void>)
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

  // === AI+ 能力：插件发现与工具调用 ===

  private toQualifiedName(plugin: SketchRulerPlugin, tool: PluginToolDefinition): string {
    return `${plugin.name}.${tool.name}`
  }

  private findToolCandidates(name: string): ResolvedTool[] {
    const qualified: ResolvedTool[] = []
    const unqualified: ResolvedTool[] = []
    for (const plugin of this.plugins) {
      for (const tool of plugin.tools ?? []) {
        const resolved: ResolvedTool = {
          plugin,
          tool,
          qualifiedName: this.toQualifiedName(plugin, tool)
        }
        if (resolved.qualifiedName === name) qualified.push(resolved)
        if (tool.name === name) unqualified.push(resolved)
      }
    }
    return qualified.length > 0 ? qualified : unqualified
  }

  private resolveTool(
    name: string
  ): { resolved?: ResolvedTool; error?: PluginToolError } {
    const candidates = this.findToolCandidates(name)
    if (candidates.length === 0) {
      return {
        error: { code: 'TOOL_NOT_FOUND', message: `Tool "${name}" is not registered.` }
      }
    }
    if (candidates.length > 1) {
      const names = candidates.map((c) => c.qualifiedName).join(', ')
      return {
        error: {
          code: 'AMBIGUOUS_TOOL',
          message: `Tool "${name}" matches multiple tools (${names}). Use a qualified name like "plugin.tool".`
        }
      }
    }
    return { resolved: candidates[0] }
  }

  /** 返回提供给 AI 的工具描述列表（参数已补全为 JSON Schema） */
  getAITools(): AIToolDescriptor[] {
    const descriptors: AIToolDescriptor[] = []
    for (const plugin of this.plugins) {
      for (const tool of plugin.tools ?? []) {
        descriptors.push({
          name: this.toQualifiedName(plugin, tool),
          plugin: plugin.name,
          ...(plugin.version ? { pluginVersion: plugin.version } : {}),
          tool: tool.name,
          description: tool.description,
          parameters: normalizeToolSchema(tool.parameters),
          readOnly: tool.readOnly ?? false,
          ...(tool.examples ? { examples: tool.examples } : {})
        })
      }
    }
    return descriptors
  }

  /** 返回所有已注册插件的清单信息 */
  getPluginManifests(): PluginManifest[] {
    return this.plugins.map((plugin) => {
      const renderer = this.rendererOwners.get(plugin)?.name
      return {
        name: plugin.name,
        ...(plugin.version ? { version: plugin.version } : {}),
        priority: plugin.priority ?? 0,
        ...(plugin.description ? { description: plugin.description } : {}),
        ...(plugin.ai ? { ai: plugin.ai } : {}),
        hooks: HOOK_NAMES.filter((hook) => typeof plugin[hook] === 'function'),
        ...(renderer ? { renderer } : {}),
        tools: (plugin.tools ?? []).map((tool) => this.toQualifiedName(plugin, tool))
      }
    })
  }

  /** 导出完整 AI 上下文：插件清单 + 工具描述 + 当前状态快照 */
  getAIContext(): PluginAIContext {
    return {
      plugins: this.getPluginManifests(),
      tools: this.getAITools(),
      state: this.api ? this.api.getState() : null
    }
  }

  hasTool(name: string): boolean {
    return this.findToolCandidates(name).length === 1
  }

  /**
   * 调用 AI 工具。支持限定名 `plugin.tool` 或唯一的不限定工具名。
   * 参数校验、异常均以结果对象返回，不向调用方抛错，便于 AI 处理。
   */
  async invokeTool(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<PluginToolResult> {
    if (!isPlainObject(args)) {
      return {
        ok: false,
        tool: name,
        error: { code: 'INVALID_ARGUMENTS', message: 'Tool arguments must be a plain object.' }
      }
    }

    const { resolved, error } = this.resolveTool(name)
    if (!resolved) {
      return { ok: false, tool: name, error: error! }
    }

    const { plugin, tool, qualifiedName } = resolved
    const issueSchema = normalizeToolSchema(tool.parameters)
    const issues = validateToolArguments(issueSchema, args)
    if (issues.length > 0) {
      return {
        ok: false,
        tool: qualifiedName,
        plugin: plugin.name,
        error: {
          code: 'INVALID_ARGUMENTS',
          message: `Invalid arguments for tool "${qualifiedName}".`,
          issues
        }
      }
    }

    if (!this.api) {
      return {
        ok: false,
        tool: qualifiedName,
        plugin: plugin.name,
        error: {
          code: 'API_NOT_READY',
          message: '[PluginManager] api not set. Call setApi() before invoking tools.'
        }
      }
    }

    try {
      const data = await tool.handler(args, {
        api: this.api,
        plugin: { name: plugin.name, version: plugin.version },
        tool: tool.name
      })
      return { ok: true, tool: qualifiedName, plugin: plugin.name, data }
    } catch (err) {
      return {
        ok: false,
        tool: qualifiedName,
        plugin: plugin.name,
        error: {
          code: 'HANDLER_ERROR',
          message: err instanceof Error ? err.message : String(err)
        }
      }
    }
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
