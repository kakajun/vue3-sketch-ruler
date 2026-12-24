// 从 @sketch-ruler/core 重新导出（保持向后兼容）
export {
  PluginManager,
  CORE_TOOLS_PLUGIN_NAME,
  createCoreToolsPlugin,
  defineTool,
  normalizeToolSchema,
  validateToolArguments
} from '@sketch-ruler/core'
export type {
  SketchRulerPlugin,
  RulerRenderer,
  BeforeZoomContext,
  AfterZoomContext,
  BeforePanContext,
  AfterPanContext,
  OnSnapContext,
  OnLineContext,
  OnLineMoveContext,
  TickInfo,
  LabelInfo,
  RenderConfig,
  Point,
  SnapTarget,
  PluginApi,
  PluginContext,
  PluginStateSnapshot,
  JSONSchemaType,
  JSONSchema,
  PluginToolExample,
  PluginToolContext,
  PluginToolDefinition,
  PluginAIMetadata,
  AIToolDescriptor,
  PluginManifest,
  PluginToolErrorCode,
  PluginToolValidationIssue,
  PluginToolError,
  PluginToolResult,
  PluginAIContext
} from '@sketch-ruler/core'

import type { SketchRulerPlugin } from '@sketch-ruler/core'

/**
 * 辅助函数：创建带类型推断的插件
 * @example
 * const myPlugin = definePlugin((options: { color: string }) => ({
 *   name: 'my-plugin',
 *   priority: 10,
 *   description: 'Highlights guides with the configured color',
 *   ai: { whenToUse: 'When the user wants colored guide lines' },
 *   tools: [
 *     defineTool<{ position: number }>({
 *       name: 'add_highlight',
 *       description: 'Add a highlighted guide line',
 *       parameters: { type: 'object', properties: { position: { type: 'number' } }, required: ['position'] },
 *       handler: (args) => ({ position: args.position })
 *     })
 *   ],
 *   beforeZoom(ctx) {}
 * }))
 */
export function definePlugin<TOptions = void>(
  factory: (options: TOptions) => SketchRulerPlugin
): (options: TOptions) => SketchRulerPlugin {
  return (options: TOptions) => factory(options)
}
