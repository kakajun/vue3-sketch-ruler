import { describe, it, expect, vi, beforeEach } from 'vitest'
import { PluginManager } from '../src/plugins/plugin-manager'
import { CORE_TOOLS_PLUGIN_NAME, createCoreToolsPlugin } from '../src/plugins/core-tools'
import { defineTool, validateToolArguments } from '../src/plugins/ai-tools'
import type { GuideLine, PluginApi, SketchRulerPlugin } from '../src/types'

function createMockApi() {
  const state = {
    scale: 1,
    offset: { x: 0, y: 0 },
    lines: [] as GuideLine[]
  }
  const api: PluginApi = {
    getState: vi.fn(() => state),
    zoomBy: vi.fn(),
    zoomTo: vi.fn(),
    panBy: vi.fn(),
    setTransform: vi.fn(),
    addLine: vi.fn((line: Omit<GuideLine, 'id'>) => {
      const created: GuideLine = { ...line, id: 'line-1' }
      state.lines.push(created)
      return created
    }),
    updateLine: vi.fn((id: string, position: number) => {
      const line = state.lines.find((item) => item.id === id)
      if (line) line.position = position
      return line
    }),
    removeLine: vi.fn((id: string) => {
      const index = state.lines.findIndex((item) => item.id === id)
      if (index === -1) return undefined
      return state.lines.splice(index, 1)[0]
    })
  }
  return { api, state }
}

describe('PluginManager AI+ capabilities', () => {
  let manager: PluginManager
  let mock: ReturnType<typeof createMockApi>

  beforeEach(() => {
    manager = new PluginManager()
    mock = createMockApi()
    manager.setApi(mock.api)
  })

  it('should describe plugin manifests and AI tools', () => {
    const plugin: SketchRulerPlugin = {
      name: 'ai-plugin',
      version: '1.2.3',
      priority: 7,
      description: 'Helper plugin for AI',
      ai: { whenToUse: 'When testing AI tools', tags: ['test'] },
      afterZoom: vi.fn(),
      tools: [
        {
          name: 'echo',
          description: 'Echo text back',
          parameters: {
            type: 'object',
            properties: { text: { type: 'string' } },
            required: ['text']
          },
          readOnly: true,
          handler: (args) => args.text
        },
        {
          name: 'noop',
          description: 'Do nothing',
          handler: () => undefined
        }
      ]
    }
    manager.register(plugin)

    const manifests = manager.getPluginManifests()
    expect(manifests).toHaveLength(1)
    expect(manifests[0]).toMatchObject({
      name: 'ai-plugin',
      version: '1.2.3',
      priority: 7,
      description: 'Helper plugin for AI',
      ai: { whenToUse: 'When testing AI tools', tags: ['test'] },
      hooks: ['afterZoom'],
      tools: ['ai-plugin.echo', 'ai-plugin.noop']
    })

    const tools = manager.getAITools()
    expect(tools).toEqual([
      {
        name: 'ai-plugin.echo',
        plugin: 'ai-plugin',
        pluginVersion: '1.2.3',
        tool: 'echo',
        description: 'Echo text back',
        parameters: {
          type: 'object',
          properties: { text: { type: 'string' } },
          required: ['text']
        },
        readOnly: true
      },
      {
        name: 'ai-plugin.noop',
        plugin: 'ai-plugin',
        pluginVersion: '1.2.3',
        tool: 'noop',
        description: 'Do nothing',
        parameters: { type: 'object', properties: {} },
        readOnly: false
      }
    ])
  })

  it('should renderer name in manifest', () => {
    const renderer = { renderTicks: vi.fn(), renderLabels: vi.fn() }
    const plugin: SketchRulerPlugin = {
      name: 'renderer-plugin',
      registerRenderer: () => ({ name: 'custom', renderer })
    }
    manager.register(plugin)
    expect(manager.getPluginManifests()[0].renderer).toBe('custom')
  })

  it('should invoke tools by qualified or unique unqualified name', async () => {
    const handler = vi.fn((args: Record<string, unknown>, ctx) => ({
      text: args.text,
      plugin: ctx.plugin.name,
      version: ctx.plugin.version,
      tool: ctx.tool,
      hasApi: Boolean(ctx.api.getState)
    }))
    const plugin: SketchRulerPlugin = {
      name: 'echo-plugin',
      version: '0.1.0',
      tools: [
        defineTool<{ text: string }>({
          name: 'echo',
          description: 'Echo text',
          parameters: {
            type: 'object',
            properties: { text: { type: 'string' } },
            required: ['text']
          },
          handler
        })
      ]
    }
    manager.register(plugin)

    expect(manager.hasTool('echo-plugin.echo')).toBe(true)
    expect(manager.hasTool('echo')).toBe(true)
    expect(manager.hasTool('missing')).toBe(false)

    const qualified = await manager.invokeTool('echo-plugin.echo', { text: 'hi' })
    expect(qualified).toEqual({
      ok: true,
      tool: 'echo-plugin.echo',
      plugin: 'echo-plugin',
      data: { text: 'hi', plugin: 'echo-plugin', version: '0.1.0', tool: 'echo', hasApi: true }
    })

    const unqualified = await manager.invokeTool('echo', { text: 'hello' })
    expect(unqualified.ok).toBe(true)
    expect(handler).toHaveBeenCalledTimes(2)
  })

  it('should report TOOL_NOT_FOUND and AMBIGUOUS_TOOL', async () => {
    const alpha: SketchRulerPlugin = {
      name: 'alpha',
      tools: [{ name: 'noop', description: 'Alpha noop', handler: () => 'alpha' }]
    }
    const beta: SketchRulerPlugin = {
      name: 'beta',
      tools: [{ name: 'noop', description: 'Beta noop', handler: () => 'beta' }]
    }
    manager.register(alpha)
    manager.register(beta)

    const missing = await manager.invokeTool('nope')
    expect(missing).toMatchObject({
      ok: false,
      tool: 'nope',
      error: { code: 'TOOL_NOT_FOUND' }
    })

    const ambiguous = await manager.invokeTool('noop')
    expect(ambiguous).toMatchObject({
      ok: false,
      tool: 'noop',
      error: { code: 'AMBIGUOUS_TOOL' }
    })

    const qualified = await manager.invokeTool('beta.noop')
    expect(qualified).toMatchObject({ ok: true, tool: 'beta.noop', plugin: 'beta', data: 'beta' })
  })

  it('should validate arguments and return validation issues', async () => {
    const handler = vi.fn(() => 'ok')
    const plugin: SketchRulerPlugin = {
      name: 'validator',
      tools: [
        {
          name: 'draw',
          description: 'Draw a shape',
          parameters: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['rect', 'circle'] },
              count: { type: 'integer', minimum: 1 },
              tags: { type: 'array', items: { type: 'string' } }
            },
            required: ['kind'],
            additionalProperties: false
          },
          handler
        }
      ]
    }
    manager.register(plugin)

    const missing = await manager.invokeTool('validator.draw', {})
    expect(missing).toMatchObject({
      ok: false,
      error: {
        code: 'INVALID_ARGUMENTS',
        issues: [{ path: '$.kind', message: 'is required' }]
      }
    })

    const wrong = await manager.invokeTool('validator.draw', {
      kind: 'rect',
      count: 0,
      tags: ['a', 1],
      extra: true
    })
    expect(wrong).toMatchObject({ ok: false, error: { code: 'INVALID_ARGUMENTS' } })
    if (!wrong.ok) {
      const paths = wrong.error.issues?.map((issue) => issue.path)
      expect(paths).toEqual(
        expect.arrayContaining(['$.count', '$.tags[1]', '$.extra'])
      )
    }

    const enumIssue = await manager.invokeTool('validator.draw', { kind: 'triangle' })
    expect(enumIssue).toMatchObject({ ok: false, error: { code: 'INVALID_ARGUMENTS' } })

    const nonObject = await manager.invokeTool(
      'validator.draw',
      null as unknown as Record<string, unknown>
    )
    expect(nonObject).toMatchObject({
      ok: false,
      error: { code: 'INVALID_ARGUMENTS', message: 'Tool arguments must be a plain object.' }
    })

    expect(handler).not.toHaveBeenCalled()

    const ok = await manager.invokeTool('validator.draw', { kind: 'rect', count: 2, tags: ['a'] })
    expect(ok).toMatchObject({ ok: true, tool: 'validator.draw', data: 'ok' })
    expect(handler).toHaveBeenCalledOnce()
  })

  it('should validate schemas directly with validateToolArguments', () => {
    expect(validateToolArguments(undefined, { any: true })).toEqual([])
    const issues = validateToolArguments(
      {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 2, maxLength: 4 },
          level: { type: 'number', minimum: 0, maximum: 10 }
        },
        required: ['name']
      },
      { name: 'a', level: 11 }
    )
    expect(issues.map((issue) => issue.path)).toEqual(['$.name', '$.level'])
  })

  it('should isolate handler errors and support async handlers', async () => {
    const plugin: SketchRulerPlugin = {
      name: 'async-plugin',
      tools: [
        {
          name: 'boom',
          description: 'Always throws',
          handler: () => {
            throw new Error('boom!')
          }
        },
        {
          name: 'later',
          description: 'Async result',
          handler: async (args) => ({ echoed: args.value })
        }
      ]
    }
    manager.register(plugin)

    const failed = await manager.invokeTool('async-plugin.boom', {})
    expect(failed).toEqual({
      ok: false,
      tool: 'async-plugin.boom',
      plugin: 'async-plugin',
      error: { code: 'HANDLER_ERROR', message: 'boom!' }
    })

    const asyncResult = await manager.invokeTool('async-plugin.later', { value: 42 })
    expect(asyncResult).toEqual({
      ok: true,
      tool: 'async-plugin.later',
      plugin: 'async-plugin',
      data: { echoed: 42 }
    })
  })

  it('should return API_NOT_READY when api is not set', async () => {
    const local = new PluginManager()
    local.register({
      name: 'p',
      tools: [{ name: 'noop', description: 'Noop', handler: () => 'ok' }]
    })
    const result = await local.invokeTool('p.noop', {})
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'API_NOT_READY' }
    })
    expect(local.getAIContext().state).toBeNull()
  })

  it('should build AI context with state, manifests and tools', () => {
    manager.register({
      name: 'ctx-plugin',
      description: 'Context plugin',
      tools: [{ name: 'ping', description: 'Ping', readOnly: true, handler: () => 'pong' }]
    })
    const context = manager.getAIContext()
    expect(context.state).toBe(mock.state)
    expect(context.plugins).toHaveLength(1)
    expect(context.tools.map((tool) => tool.name)).toEqual(['ctx-plugin.ping'])
  })

  it('should remove tools when plugin unregisters or manager clears', async () => {
    const unregister = manager.register({
      name: 'temp',
      tools: [{ name: 'ping', description: 'Ping', handler: () => 'pong' }]
    })
    expect(manager.getAITools()).toHaveLength(1)
    unregister()
    expect(manager.getAITools()).toEqual([])
    expect(manager.hasTool('temp.ping')).toBe(false)
    const result = await manager.invokeTool('temp.ping', {})
    expect(result).toMatchObject({ ok: false, error: { code: 'TOOL_NOT_FOUND' } })
  })

  describe('built-in core tools plugin', () => {
    beforeEach(() => {
      manager.register(createCoreToolsPlugin())
    })

    it('should expose built-in ruler tools', () => {
      const names = manager.getAITools().map((tool) => tool.name)
      expect(names).toEqual([
        'ruler.get_state',
        'ruler.zoom_by',
        'ruler.zoom_to',
        'ruler.pan_by',
        'ruler.set_transform',
        'ruler.add_guide_line',
        'ruler.update_guide_line',
        'ruler.remove_guide_line'
      ])
      expect(CORE_TOOLS_PLUGIN_NAME).toBe('ruler')
      const manifest = manager.getPluginManifests()[0]
      expect(manifest.ai?.tags).toContain('builtin')
    })

    it('should invoke viewport tools', async () => {
      const state = await manager.invokeTool('ruler.get_state', {})
      expect(state).toEqual({
        ok: true,
        tool: 'ruler.get_state',
        plugin: 'ruler',
        data: mock.state
      })

      await manager.invokeTool('ruler.zoom_by', { dScale: 0.5, originX: 10, originY: 20 })
      expect(mock.api.zoomBy).toHaveBeenCalledWith(0.5, 10, 20)

      await manager.invokeTool('ruler.zoom_to', { scale: 2 })
      expect(mock.api.zoomTo).toHaveBeenCalledWith(2, 0, 0)

      await manager.invokeTool('ruler.pan_by', { dx: 15, dy: -5 })
      expect(mock.api.panBy).toHaveBeenCalledWith(15, -5)

      await manager.invokeTool('ruler.set_transform', { scale: 1.5, x: 100 })
      expect(mock.api.setTransform).toHaveBeenCalledWith({ scale: 1.5, x: 100 })
    })

    it('should invoke guide line tools', async () => {
      const added = await manager.invokeTool('ruler.add_guide_line', {
        orientation: 'h',
        position: 120
      })
      expect(added).toMatchObject({
        ok: true,
        data: { id: 'line-1', orientation: 'h', position: 120, visible: true, locked: false }
      })

      const moved = await manager.invokeTool('ruler.update_guide_line', {
        id: 'line-1',
        position: 240
      })
      expect(moved).toMatchObject({ ok: true, data: { id: 'line-1', position: 240 } })

      const removed = await manager.invokeTool('ruler.remove_guide_line', { id: 'line-1' })
      expect(removed).toMatchObject({ ok: true, data: { id: 'line-1' } })
      expect(mock.state.lines).toHaveLength(0)
    })

    it('should return INVALID_ARGUMENTS for bad core tool args', async () => {
      const result = await manager.invokeTool('ruler.zoom_by', { dScale: 'big' })
      expect(result).toMatchObject({
        ok: false,
        error: { code: 'INVALID_ARGUMENTS' }
      })

      const badOrientation = await manager.invokeTool('ruler.add_guide_line', {
        orientation: 'diagonal',
        position: 10
      })
      expect(badOrientation).toMatchObject({
        ok: false,
        error: { code: 'INVALID_ARGUMENTS' }
      })
    })
  })
})
