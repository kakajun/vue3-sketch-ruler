import { describe, it, expect, vi, afterEach } from 'vitest'
import { KeyboardAdapter } from '../../src/input/keyboard-adapter'

describe('KeyboardAdapter combo 归一化', () => {
  let adapter: KeyboardAdapter | null = null

  afterEach(() => {
    adapter?.unbind()
    adapter = null
  })

  function dispatchKey(init: KeyboardEventInit): string {
    const onShortcut = vi.fn()
    adapter = new KeyboardAdapter({ onShortcut })
    adapter.bind()
    document.dispatchEvent(new KeyboardEvent('keydown', init))
    expect(onShortcut).toHaveBeenCalledTimes(1)
    return onShortcut.mock.calls[0][0] as string
  }

  it('Ctrl+= 归一化为 ctrl+equal', () => {
    expect(dispatchKey({ key: '=', ctrlKey: true })).toBe('ctrl+equal')
  })

  it('Ctrl+Shift+= 归一化为 ctrl+plus（忽略 shift 修饰）', () => {
    // shift 只改变 e.key 字符，若把 shift 拼进 combo 会得到 ctrl+shift+plus 而匹配不到 ctrl+plus
    expect(dispatchKey({ key: '+', ctrlKey: true, shiftKey: true })).toBe('ctrl+plus')
  })

  it('Ctrl+Shift+- 归一化为 ctrl+minus', () => {
    expect(dispatchKey({ key: '_', ctrlKey: true, shiftKey: true })).toBe('ctrl+minus')
  })

  it('Ctrl+- 归一化为 ctrl+minus', () => {
    expect(dispatchKey({ key: '-', ctrlKey: true })).toBe('ctrl+minus')
  })

  it('空格归一化为 space', () => {
    expect(dispatchKey({ key: ' ' })).toBe('space')
  })

  it('输入框内不触发快捷键', () => {
    const onShortcut = vi.fn()
    adapter = new KeyboardAdapter({ onShortcut })
    adapter.bind()

    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '=', ctrlKey: true }))
    expect(onShortcut).not.toHaveBeenCalled()

    input.remove()
  })
})
