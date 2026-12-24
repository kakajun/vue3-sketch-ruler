import { mount } from '@vue/test-utils'
import SketchRuler from '../src/components/SketchRuler.vue'
import { createCoreToolsPlugin, defineTool } from '../src/plugins'

describe('SketchRuler AI plugin bridge', () => {
  test('exposes plugin tools and invokes them through component ref', async () => {
    const plugins = [
      createCoreToolsPlugin(),
      {
        name: 'custom',
        description: 'Custom tool plugin',
        tools: [
          defineTool<{ text: string }>({
            name: 'echo',
            description: 'Echo text with current scale',
            parameters: {
              type: 'object',
              properties: { text: { type: 'string' } },
              required: ['text']
            },
            handler: (args, ctx) => ({
              text: args.text,
              scale: ctx.api.getState().scale
            })
          })
        ]
      }
    ]

    const wrapper = mount(SketchRuler as any, {
      props: {
        width: 800,
        height: 600,
        canvasWidth: 600,
        canvasHeight: 400,
        selfHandle: true,
        autoCenter: false,
        plugins
      },
      attachTo: document.body
    })
    await Promise.resolve()

    const vm = wrapper.vm as any
    const toolNames = vm.getAITools().map((tool: { name: string }) => tool.name)
    expect(toolNames).toContain('ruler.get_state')
    expect(toolNames).toContain('custom.echo')

    const added = await vm.invokeTool('ruler.add_guide_line', {
      orientation: 'v',
      position: 150
    })
    expect(added.ok).toBe(true)
    expect(added.data).toMatchObject({ orientation: 'v', position: 150 })
    expect(vm.guideLines).toHaveLength(1)

    const moved = await vm.invokeTool('ruler.update_guide_line', {
      id: added.data.id,
      position: 250
    })
    expect(moved).toMatchObject({ ok: true, data: { id: added.data.id, position: 250 } })

    const state = await vm.invokeTool('ruler.get_state', {})
    expect(state.ok).toBe(true)
    expect(state.data.lines).toHaveLength(1)
    expect(state.data.lines[0].position).toBe(250)

    const echoed = await vm.invokeTool('custom.echo', { text: 'hi' })
    expect(echoed).toMatchObject({ ok: true, data: { text: 'hi' } })

    const context = vm.getAIContext()
    expect(context.tools.length).toBeGreaterThanOrEqual(9)
    expect(context.state.lines).toHaveLength(1)

    const manifests = vm.getPluginManifests()
    expect(manifests.map((manifest: { name: string }) => manifest.name)).toEqual([
      'custom',
      'ruler'
    ])

    const removed = await vm.invokeTool('ruler.remove_guide_line', { id: added.data.id })
    expect(removed.ok).toBe(true)
    expect(vm.guideLines).toHaveLength(0)

    wrapper.unmount()
  })
})
