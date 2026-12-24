import type { GuideLine, JSONSchema, PluginToolDefinition, SketchRulerPlugin } from '../types'
import { defineTool } from './ai-tools'

const NO_ARGS: JSONSchema = { type: 'object', properties: {}, additionalProperties: false }

function numberArg(args: Record<string, unknown>, key: string): number {
  return args[key] as number
}

function optionalNumber(args: Record<string, unknown>, key: string): number | undefined {
  return typeof args[key] === 'number' ? args[key] : undefined
}

function getStateTool(): PluginToolDefinition {
  return defineTool({
    name: 'get_state',
    description: 'Get the current ruler viewport state (scale, offset) and all guide lines.',
    parameters: NO_ARGS,
    readOnly: true,
    examples: [{ description: 'Inspect the current ruler state', arguments: {} }],
    handler: (_args, ctx) => ctx.api.getState()
  })
}

function zoomByTool(): PluginToolDefinition {
  return defineTool({
    name: 'zoom_by',
    description: 'Zoom the ruler by a relative scale delta around an optional screen-space origin.',
    parameters: {
      type: 'object',
      properties: {
        dScale: { type: 'number', description: 'Relative zoom delta, e.g. 0.25 or -0.25.' },
        originX: { type: 'number', description: 'Screen-space origin x. Defaults to 0.' },
        originY: { type: 'number', description: 'Screen-space origin y. Defaults to 0.' }
      },
      required: ['dScale'],
      additionalProperties: false
    },
    examples: [{ description: 'Zoom in one step', arguments: { dScale: 0.25 } }],
    handler: (args, ctx) => {
      ctx.api.zoomBy(
        numberArg(args, 'dScale'),
        optionalNumber(args, 'originX') ?? 0,
        optionalNumber(args, 'originY') ?? 0
      )
      return ctx.api.getState()
    }
  })
}

function zoomToTool(): PluginToolDefinition {
  return defineTool({
    name: 'zoom_to',
    description: 'Zoom the ruler to an absolute scale around an optional screen-space origin.',
    parameters: {
      type: 'object',
      properties: {
        scale: { type: 'number', minimum: 0.01, description: 'Target absolute scale.' },
        originX: { type: 'number', description: 'Screen-space origin x. Defaults to 0.' },
        originY: { type: 'number', description: 'Screen-space origin y. Defaults to 0.' }
      },
      required: ['scale'],
      additionalProperties: false
    },
    examples: [{ description: 'Set zoom to 150%', arguments: { scale: 1.5 } }],
    handler: (args, ctx) => {
      ctx.api.zoomTo(
        numberArg(args, 'scale'),
        optionalNumber(args, 'originX') ?? 0,
        optionalNumber(args, 'originY') ?? 0
      )
      return ctx.api.getState()
    }
  })
}

function panByTool(): PluginToolDefinition {
  return defineTool({
    name: 'pan_by',
    description: 'Pan the ruler viewport by a pixel delta.',
    parameters: {
      type: 'object',
      properties: {
        dx: { type: 'number', description: 'Horizontal pixel delta.' },
        dy: { type: 'number', description: 'Vertical pixel delta.' }
      },
      required: ['dx', 'dy'],
      additionalProperties: false
    },
    examples: [{ description: 'Pan right by 100px', arguments: { dx: 100, dy: 0 } }],
    handler: (args, ctx) => {
      ctx.api.panBy(numberArg(args, 'dx'), numberArg(args, 'dy'))
      return ctx.api.getState()
    }
  })
}

function setTransformTool(): PluginToolDefinition {
  return defineTool({
    name: 'set_transform',
    description: 'Directly set the ruler transform (scale, offset x, offset y).',
    parameters: {
      type: 'object',
      properties: {
        scale: { type: 'number', minimum: 0.01, description: 'Absolute scale.' },
        x: { type: 'number', description: 'Offset x in pixels.' },
        y: { type: 'number', description: 'Offset y in pixels.' }
      },
      additionalProperties: false
    },
    examples: [{ description: 'Reset to identity transform', arguments: { scale: 1, x: 0, y: 0 } }],
    handler: (args, ctx) => {
      const patch: { scale?: number; x?: number; y?: number } = {}
      const scale = optionalNumber(args, 'scale')
      const x = optionalNumber(args, 'x')
      const y = optionalNumber(args, 'y')
      if (scale !== undefined) patch.scale = scale
      if (x !== undefined) patch.x = x
      if (y !== undefined) patch.y = y
      ctx.api.setTransform(patch)
      return ctx.api.getState()
    }
  })
}

function addGuideLineTool(): PluginToolDefinition {
  return defineTool({
    name: 'add_guide_line',
    description: 'Add a horizontal (h) or vertical (v) guide line at a ruler position.',
    parameters: {
      type: 'object',
      properties: {
        orientation: { type: 'string', enum: ['h', 'v'], description: 'h = horizontal, v = vertical.' },
        position: { type: 'number', description: 'Guide line position in canvas coordinates.' },
        visible: { type: 'boolean', description: 'Whether the line is visible. Defaults to true.' },
        locked: { type: 'boolean', description: 'Whether the line is locked. Defaults to false.' }
      },
      required: ['orientation', 'position'],
      additionalProperties: false
    },
    examples: [
      { description: 'Add a horizontal guide at y=200', arguments: { orientation: 'h', position: 200 } }
    ],
    handler: (args, ctx) => {
      if (!ctx.api.addLine) {
        throw new Error('PluginApi.addLine is not available in this host')
      }
      const line: Omit<GuideLine, 'id'> = {
        orientation: args.orientation as 'h' | 'v',
        position: numberArg(args, 'position'),
        visible: args.visible === undefined ? true : Boolean(args.visible),
        locked: args.locked === undefined ? false : Boolean(args.locked)
      }
      return ctx.api.addLine(line) ?? ctx.api.getState().lines
    }
  })
}

function updateGuideLineTool(): PluginToolDefinition {
  return defineTool({
    name: 'update_guide_line',
    description: 'Move an existing guide line to a new position by its id.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', minLength: 1, description: 'Guide line id.' },
        position: { type: 'number', description: 'New position in canvas coordinates.' }
      },
      required: ['id', 'position'],
      additionalProperties: false
    },
    examples: [{ description: 'Move a line', arguments: { id: 'line-1', position: 320 } }],
    handler: (args, ctx) => {
      if (!ctx.api.updateLine) {
        throw new Error('PluginApi.updateLine is not available in this host')
      }
      return ctx.api.updateLine(args.id as string, numberArg(args, 'position')) ?? ctx.api.getState().lines
    }
  })
}

function removeGuideLineTool(): PluginToolDefinition {
  return defineTool({
    name: 'remove_guide_line',
    description: 'Remove a guide line by its id.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', minLength: 1, description: 'Guide line id.' }
      },
      required: ['id'],
      additionalProperties: false
    },
    examples: [{ description: 'Remove a line', arguments: { id: 'line-1' } }],
    handler: (args, ctx) => {
      if (!ctx.api.removeLine) {
        throw new Error('PluginApi.removeLine is not available in this host')
      }
      return ctx.api.removeLine(args.id as string) ?? ctx.api.getState().lines
    }
  })
}

export const CORE_TOOLS_PLUGIN_NAME = 'ruler'

/**
 * 内置核心工具插件：把 PluginApi 的视口控制与参考线操作包装成 AI 可调用工具。
 * 用法：`plugins: [createCoreToolsPlugin(), ...myPlugins]`
 */
export function createCoreToolsPlugin(): SketchRulerPlugin {
  return {
    name: CORE_TOOLS_PLUGIN_NAME,
    version: '1.0.0',
    priority: -100,
    description:
      'Built-in ruler control tools: inspect/zoom/pan the viewport and manage guide lines.',
    ai: {
      whenToUse:
        'Use when the user asks to inspect, zoom, pan or transform the ruler canvas, or to add/move/remove guide lines.',
      instructions:
        'Call tools by qualified names such as ruler.get_state or ruler.zoom_to. Prefer get_state before mutating.',
      tags: ['builtin', 'ruler', 'viewport', 'guide-lines']
    },
    tools: [
      getStateTool(),
      zoomByTool(),
      zoomToTool(),
      panByTool(),
      setTransformTool(),
      addGuideLineTool(),
      updateGuideLineTool(),
      removeGuideLineTool()
    ]
  }
}
