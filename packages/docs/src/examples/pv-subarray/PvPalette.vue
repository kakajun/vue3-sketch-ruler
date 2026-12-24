<template>
  <aside class="palette-panel">
    <div class="panel-header">
      <div class="panel-title">电气元件</div>
      <div class="panel-subtitle">
        取自 HF-ZUTAI 的 Electrical / PV-光伏 符号，选择后点击画布放置
      </div>
    </div>

    <div class="panel-body">
      <button
        type="button"
        class="tool-select"
        :class="{ active: activeTool === 'select' }"
        title="选择模式（Esc）"
        @mousedown.prevent
        @click="emit('select-tool', 'select')"
      >
        <span class="tool-select-icon" v-html="SELECT_TOOL_ICON" />
        <span class="tool-select-text">
          <span class="tool-select-title">选择模式</span>
          <span class="tool-select-desc">点击选中 / 拖拽移动 / 点击动态元件切换状态</span>
        </span>
      </button>

      <section v-for="group in paletteGroups" :key="group.title" class="palette-group">
        <div class="group-title">{{ group.title }}</div>
        <div class="palette-grid">
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            class="palette-item"
            :class="{ active: activeTool === item.id }"
            :title="item.label"
            @mousedown.prevent
            @click="emit('select-tool', item.id)"
          >
            <span class="palette-icon" v-html="item.svg" />
            <span class="palette-label">{{ item.label }}</span>
          </button>
        </div>
      </section>
    </div>

    <div class="panel-footer">
      <div class="footer-head">
        <span class="badge">{{ activeTool === 'select' ? '选择模式' : '添加模式' }}</span>
        <span v-if="selectedElement" class="metric">
          选中：{{ selectedElement.label }} ({{ selectedElement.x }}, {{ selectedElement.y }})
        </span>
        <span v-else class="metric">元件 {{ elements.length }}</span>
      </div>
      <div class="stage-tip">{{ stageTip }}</div>
      <div class="footer-actions">
        <button
          type="button"
          :disabled="!selectedElement"
          @mousedown.prevent
          @click="emit('remove-selected')"
        >
          删除选中
        </button>
        <button type="button" @mousedown.prevent @click="emit('load-template')">重置模板</button>
        <button
          type="button"
          :disabled="!elements.length"
          @mousedown.prevent
          @click="emit('clear-canvas')"
        >
          清空
        </button>
      </div>
      <div class="footer-actions">
        <button type="button" @mousedown.prevent @click="handleExportJson">导出 JSON</button>
        <button type="button" @mousedown.prevent @click="triggerImport">导入 JSON</button>
        <input
          ref="fileInputRef"
          class="file-input"
          type="file"
          accept="application/json,.json"
          @change="handleImportFile"
        />
      </div>
      <div v-if="selectedElement" class="rotate-row">
        <span class="rotate-label">旋转 {{ selectedElement.rotation ?? 0 }}°</span>
        <div class="rotate-actions">
          <button
            type="button"
            title="逆时针旋转 90°（Shift+R）"
            @mousedown.prevent
            @click="emit('rotate-selected', -90)"
          >
            ↺ 90°
          </button>
          <button
            type="button"
            title="顺时针旋转 90°（R）"
            @mousedown.prevent
            @click="emit('rotate-selected', 90)"
          >
            ↻ 90°
          </button>
          <button
            type="button"
            title="重置角度"
            :disabled="!(selectedElement.rotation ?? 0)"
            @mousedown.prevent
            @click="emit('rotate-selected', -(selectedElement.rotation ?? 0))"
          >
            归零
          </button>
        </div>
      </div>
      <div v-if="selectedElement?.kind === 'text'" class="text-edit-row">
        <div class="text-edit-head">
          <span class="text-edit-label">文本内容</span>
          <div class="font-size-actions">
            <button
              type="button"
              title="缩小字号"
              @mousedown.prevent
              @click="emit('change-font-size', -2)"
            >
              A-
            </button>
            <span class="font-size-value">{{ selectedElement.fontSize ?? 14 }}px</span>
            <button
              type="button"
              title="放大字号"
              @mousedown.prevent
              @click="emit('change-font-size', 2)"
            >
              A+
            </button>
          </div>
        </div>
        <textarea
          class="text-edit-input"
          rows="2"
          spellcheck="false"
          :value="selectedElement.text ?? ''"
          @mousedown.stop
          @input="handleTextInput"
        />
      </div>
      <div class="status-line">
        当前工具：{{ activeToolLabel }}
        <template v-if="selectedStateText"> · 状态：{{ selectedStateText }}</template>
      </div>
      <div class="hint">
        双击文本编辑（Esc 取消 / Ctrl+Enter 确认）· 拖圆点旋转（Shift 吸附 15°）· R 旋转 90° · [ ]
        微调 15° · Delete 删除 · Esc 取消选择
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { COMPONENT_MAP, paletteGroups, SELECT_TOOL_ICON } from './components'
import { CANVAS_H, CANVAS_W, INVERTER_STATE_TEXT } from './constants'
import type { ElementMeta, ToolId } from './types'

const props = defineProps<{
  activeTool: ToolId
  elements: ElementMeta[]
  selectedElement: ElementMeta | null
}>()

const emit = defineEmits<{
  (e: 'select-tool', tool: ToolId): void
  (e: 'remove-selected'): void
  (e: 'rotate-selected', delta: number): void
  (e: 'update-text', text: string): void
  (e: 'change-font-size', delta: number): void
  (e: 'import-elements', list: ElementMeta[]): void
  (e: 'load-template'): void
  (e: 'clear-canvas'): void
}>()

const handleTextInput = (e: Event): void => {
  emit('update-text', (e.target as HTMLTextAreaElement).value)
}

const fileInputRef = ref<HTMLInputElement | null>(null)

const handleExportJson = (): void => {
  const payload = {
    version: 1,
    canvas: { width: CANVAS_W, height: CANVAS_H },
    elements: props.elements
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'pv-subarray.json'
  link.click()
  URL.revokeObjectURL(url)
}

const triggerImport = (): void => {
  const input = fileInputRef.value
  if (!input) return
  input.value = ''
  input.click()
}

const handleImportFile = async (e: Event): Promise<void> => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    const parsed = JSON.parse(text) as { elements?: unknown } | unknown[]
    const list = Array.isArray(parsed) ? parsed : parsed?.elements
    if (!Array.isArray(list)) throw new Error('JSON 中缺少 elements 数组')
    emit('import-elements', list as ElementMeta[])
  } catch (error) {
    window.alert(`导入 JSON 失败：${error instanceof Error ? error.message : String(error)}`)
  } finally {
    input.value = ''
  }
}

const activeToolLabel = computed(() => {
  if (props.activeTool === 'select') return '选择'
  return COMPONENT_MAP.get(props.activeTool)?.label ?? props.activeTool
})

const selectedStateText = computed(() => {
  const el = props.selectedElement
  if (!el || !el.dynamic) return ''
  const state = el.state ?? 0
  if (el.dynamic === 'inverter') return INVERTER_STATE_TEXT[state] ?? ''
  return state >= 0.5 ? '运行 / 连通' : '停机 / 断开'
})

const stageTip = computed(() =>
  props.activeTool === 'select'
    ? '点击元件可选中拖拽；双击文本编辑；点击动态元件切换状态；拖拽标尺可创建参考线'
    : `点击画布放置「${activeToolLabel.value}」，可连续添加`
)
</script>

<style lang="scss" scoped>
.palette-panel {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  width: 264px;
  background: var(--demo-panel-bg);
  border-right: 1px solid var(--demo-panel-border);
  overflow: hidden;
  transition:
    background-color 0.2s,
    border-color 0.2s;
}

.panel-header {
  padding: 16px 16px 12px;
  border-bottom: 1px solid var(--demo-divider);

  .panel-title {
    font-size: 15px;
    font-weight: 600;
    color: var(--demo-text-strong);
  }

  .panel-subtitle {
    margin-top: 5px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--demo-text-muted);
  }
}

.panel-body {
  flex: 1;
  min-height: 0;
  padding: 4px 12px 12px;
  overflow-y: auto;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-thumb {
    background: var(--demo-scrollbar);
    border-radius: 3px;
  }
}

.tool-select {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin: 8px 0 4px;
  padding: 8px 10px;
  border: 1px solid var(--demo-btn-border);
  border-radius: 8px;
  background: var(--demo-item-bg);
  color: var(--demo-item-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 0.16s,
    border-color 0.16s,
    color 0.16s;

  &:hover {
    background: var(--demo-item-hover);
    color: var(--demo-item-hover-text);
  }

  &.active {
    border-color: var(--demo-accent-border);
    background: var(--demo-item-active-bg);
    color: var(--demo-accent);
  }
}

.tool-select-icon {
  flex-shrink: 0;
  display: inline-flex;
  width: 18px;
  height: 18px;

  :deep(svg) {
    width: 100%;
    height: 100%;
  }
}

.tool-select-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.tool-select-title {
  font-size: 12px;
  font-weight: 600;
  color: inherit;
}

.tool-select-desc {
  font-size: 11px;
  line-height: 1.3;
  color: var(--demo-text-muted);
}

.palette-group {
  .group-title {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 14px 4px 8px;
    font-size: 12px;
    letter-spacing: 0.04em;
    color: var(--demo-text-muted);

    &::after {
      content: '';
      flex: 1;
      height: 1px;
      background: var(--demo-divider);
    }
  }
}

.palette-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.palette-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 9px 4px 7px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--demo-item-bg);
  color: var(--demo-item-text);
  font: inherit;
  cursor: pointer;
  transition:
    background-color 0.16s,
    border-color 0.16s,
    color 0.16s;

  &:hover {
    background: var(--demo-item-hover);
    color: var(--demo-item-hover-text);
  }

  &.active {
    border-color: var(--demo-accent-border);
    background: var(--demo-item-active-bg);
    color: var(--demo-accent);
  }
}

.palette-icon {
  display: inline-flex;
  width: 26px;
  height: 26px;
  color: currentColor;

  :deep(svg) {
    width: 100%;
    height: 100%;
  }
}

.palette-label {
  font-size: 11px;
  line-height: 1.25;
  text-align: center;
  white-space: normal;
  word-break: break-word;
}

.panel-footer {
  flex-shrink: 0;
  padding: 12px 12px 12px 16px;
  border-top: 1px solid var(--demo-divider);
  background: var(--demo-panel-bg);
  font-size: 12px;
  line-height: 1.6;
  color: var(--demo-text-muted);
  transition: background-color 0.2s;

  .footer-head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .badge {
    flex-shrink: 0;
    padding: 2px 8px;
    border-radius: 4px;
    background: var(--demo-accent-bg);
    color: var(--demo-accent);
    font-size: 12px;
  }

  .metric {
    overflow: hidden;
    color: var(--demo-text-dim);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .stage-tip {
    margin-top: 6px;
    line-height: 1.5;
    color: var(--demo-text-dim);
    overflow-wrap: anywhere;
  }

  .footer-actions {
    margin-top: 10px;
  }

  .rotate-row {
    margin-top: 8px;

    .rotate-label {
      display: block;
      margin-bottom: 5px;
      color: var(--demo-text-dim);
    }
  }

  .footer-actions,
  .rotate-actions {
    display: flex;
    gap: 6px;

    & + .footer-actions {
      margin-top: 6px;
    }

    .file-input {
      display: none;
    }

    button {
      flex: 1;
      padding: 5px 6px;
      border: 1px solid var(--demo-btn-border);
      border-radius: 6px;
      background: var(--demo-btn-bg);
      color: var(--demo-text);
      font: inherit;
      font-size: 12px;
      white-space: nowrap;
      cursor: pointer;
      transition:
        background-color 0.16s,
        border-color 0.16s;

      &:hover:not(:disabled) {
        background: var(--demo-btn-hover);
        border-color: var(--demo-btn-hover-border);
      }

      &:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
    }
  }

  .text-edit-row {
    margin-top: 10px;

    .text-edit-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 5px;
      color: var(--demo-text-dim);
    }

    .font-size-actions {
      display: flex;
      align-items: center;
      gap: 4px;

      button {
        min-width: 26px;
        padding: 2px 5px;
        border: 1px solid var(--demo-btn-border);
        border-radius: 5px;
        background: var(--demo-btn-bg);
        color: var(--demo-text);
        font: inherit;
        font-size: 11px;
        cursor: pointer;
        transition:
          background-color 0.16s,
          border-color 0.16s;

        &:hover {
          background: var(--demo-btn-hover);
          border-color: var(--demo-btn-hover-border);
        }
      }
    }

    .font-size-value {
      min-width: 34px;
      text-align: center;
      font-size: 11px;
      color: var(--demo-text-dim);
    }

    .text-edit-input {
      display: block;
      box-sizing: border-box;
      width: 100%;
      min-height: 54px;
      padding: 6px 8px;
      border: 1px solid var(--demo-btn-border);
      border-radius: 6px;
      outline: none;
      resize: vertical;
      background: var(--demo-item-bg);
      color: var(--demo-text-strong);
      font: inherit;
      font-size: 12px;
      line-height: 1.5;

      &:focus {
        border-color: var(--demo-accent-border);
      }
    }
  }

  .status-line {
    margin-top: 8px;
    color: var(--demo-accent);
  }

  .hint {
    margin-top: 2px;
  }
}
</style>
