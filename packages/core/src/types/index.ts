/**
 * 框架无关的公共类型定义
 */

// 基础几何
export interface Point {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

// 缩放原点模式
export type ZoomMode = 'pointer' | 'viewport-center' | 'content-center'

// 参考线
export interface GuideLine {
  id: string
  orientation: 'h' | 'v'
  position: number
  visible?: boolean
  locked?: boolean
}

// 标尺配色与样式
export interface RulerPalette {
  bgColor: string
  tickColor: string
  labelColor: string
  guideLineColor: string
  guideLineLockedColor: string
  /** 参考线样式（CSS border-style，如 dashed / solid / dotted），默认 dashed */
  guideLineStyle?: string
  hoverBg: string
  hoverColor: string
  borderColor: string
  shadowColor: string
}

// 吸附配置
export interface SnapConfig {
  threshold?: number
  strength?: number
}

// 吸附目标
export interface SnapTarget {
  type: 'tick' | 'guide-line' | 'custom' | 'grid' | 'equidistant'
  position: number
  priority: number
}

// 刻度配置
export interface TickConfig {
  interval: number
  subdivisions: number
  formatLabel?: (value: number) => string
}

// 刻度标记
export interface ScaleMark {
  position: number
  length: number
  isMajor: boolean
  label?: string
  value: number
}

// 刻度信息
export interface TickInfo {
  position: number
  isMajor: boolean
  value: number
}

// 标签信息
export interface LabelInfo {
  text: string
  x: number
  y: number
  align: 'left' | 'center' | 'right'
}

// 渲染配置
export interface RenderConfig {
  scale: number
  offset: number
  thick: number
  width: number
  height: number
  palette: Record<string, string>
}

// 标尺渲染器
export interface RulerRenderer {
  renderTicks(ctx: CanvasRenderingContext2D, ticks: TickInfo[], config: RenderConfig): void
  renderLabels(ctx: CanvasRenderingContext2D, labels: LabelInfo[], config: RenderConfig): void
}

// 插件生命周期上下文
export interface BeforeZoomContext {
  from: number
  to: number
  center: Point
  cancel: () => void
}

export interface AfterZoomContext {
  from: number
  to: number
  center: Point
}

export interface BeforePanContext {
  offset: Point
  delta: Point
  cancel: () => void
}

export interface AfterPanContext {
  offset: Point
  delta: Point
}

export interface OnSnapContext {
  line: GuideLine
  targets: SnapTarget[]
  applied: SnapTarget | null
}

export interface OnLineContext {
  line: GuideLine
}

export interface OnLineMoveContext extends OnLineContext {
  from: number
  to: number
}

// 插件状态快照
export interface PluginStateSnapshot {
  scale: number
  offset: Point
  lines: GuideLine[]
}

// 插件 API
export interface PluginApi {
  getState: () => PluginStateSnapshot
  zoomBy: (dScale: number, originX: number, originY: number) => void
  zoomTo: (targetScale: number, originX: number, originY: number) => void
  panBy: (dx: number, dy: number) => void
  setTransform: (t: { scale?: number; x?: number; y?: number }) => void
  /** 可选：新增参考线（由宿主组件提供） */
  addLine?: (line: Omit<GuideLine, 'id'>) => GuideLine | void
  /** 可选：移动参考线到新位置（由宿主组件提供） */
  updateLine?: (id: string, position: number) => GuideLine | void
  /** 可选：删除参考线（由宿主组件提供） */
  removeLine?: (id: string) => GuideLine | void
}

// === AI+ 插件能力 ===

export type JSONSchemaType =
  | 'object'
  | 'array'
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'null'

/** 工具参数的 JSON Schema 子集（零依赖，可直接映射到 function calling / MCP inputSchema） */
export interface JSONSchema {
  type?: JSONSchemaType | JSONSchemaType[]
  title?: string
  description?: string
  properties?: Record<string, JSONSchema>
  required?: string[]
  items?: JSONSchema
  enum?: unknown[]
  default?: unknown
  minimum?: number
  maximum?: number
  minLength?: number
  maxLength?: number
  additionalProperties?: boolean | JSONSchema
}

export interface PluginToolExample {
  description?: string
  arguments: Record<string, unknown>
}

export interface PluginToolContext {
  api: PluginApi
  plugin: { name: string; version?: string }
  tool: string
}

/** 插件向 AI 暴露的单个可调用工具 */
export interface PluginToolDefinition {
  /** 工具名（在插件内唯一，对外限定名为 `${plugin.name}.${name}`） */
  name: string
  /** 给 AI 的工具说明：做什么、何时调用、返回什么 */
  description: string
  /** 参数 JSON Schema，缺省视为无参数 */
  parameters?: JSONSchema
  /** 是否为只读工具（只读工具不会修改画布状态） */
  readOnly?: boolean
  /** 调用示例，帮助 AI 构造参数 */
  examples?: PluginToolExample[]
  handler: (args: Record<string, unknown>, ctx: PluginToolContext) => unknown | Promise<unknown>
}

/** 插件的 AI 元信息 */
export interface PluginAIMetadata {
  /** 何时使用该插件（场景描述） */
  whenToUse?: string
  /** 额外使用说明或约束 */
  instructions?: string
  tags?: string[]
}

/** 提供给 AI 的工具描述（已带插件命名空间） */
export interface AIToolDescriptor {
  /** 限定名：`${plugin}.${tool}` */
  name: string
  plugin: string
  pluginVersion?: string
  tool: string
  description: string
  parameters: JSONSchema
  readOnly: boolean
  examples?: PluginToolExample[]
}

/** 插件清单（AI 发现插件能力用） */
export interface PluginManifest {
  name: string
  version?: string
  priority?: number
  description?: string
  ai?: PluginAIMetadata
  hooks: string[]
  renderer?: string
  tools: string[]
}

export type PluginToolErrorCode =
  | 'TOOL_NOT_FOUND'
  | 'AMBIGUOUS_TOOL'
  | 'INVALID_ARGUMENTS'
  | 'API_NOT_READY'
  | 'HANDLER_ERROR'

export interface PluginToolValidationIssue {
  path: string
  message: string
}

export interface PluginToolError {
  code: PluginToolErrorCode
  message: string
  issues?: PluginToolValidationIssue[]
}

export type PluginToolResult<T = unknown> =
  | { ok: true; tool: string; plugin: string; data: T }
  | { ok: false; tool: string; plugin?: string; error: PluginToolError }

/** 交给 AI 的完整插件上下文快照 */
export interface PluginAIContext {
  plugins: PluginManifest[]
  tools: AIToolDescriptor[]
  state: PluginStateSnapshot | null
}

// 插件上下文
export interface PluginContext<T extends object = object> {
  api: PluginApi
}

// 插件定义
export interface SketchRulerPlugin {
  name: string
  version?: string
  priority?: number
  /** 插件能力描述（供 AI 与其他插件发现） */
  description?: string
  /** AI 使用场景元信息 */
  ai?: PluginAIMetadata
  /** AI 可调用的工具列表 */
  tools?: PluginToolDefinition[]
  beforeZoom?: (ctx: BeforeZoomContext & PluginContext) => void | Promise<void>
  afterZoom?: (ctx: AfterZoomContext & PluginContext) => void
  beforePan?: (ctx: BeforePanContext & PluginContext) => void | Promise<void>
  afterPan?: (ctx: AfterPanContext & PluginContext) => void
  onSnap?: (ctx: OnSnapContext & PluginContext) => void
  onLineCreate?: (ctx: OnLineContext & PluginContext) => void
  onLineDelete?: (ctx: OnLineContext & PluginContext) => void
  onLineMove?: (ctx: OnLineMoveContext & PluginContext) => void
  registerRenderer?: () => { name: string; renderer: RulerRenderer }
}
