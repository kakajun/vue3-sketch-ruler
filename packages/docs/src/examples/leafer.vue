<template>
  <div class="leafer-demo" :class="store.isLight ? 'theme-light' : 'theme-dark'">
    <aside class="palette-panel">
      <div class="panel-header">
        <div class="panel-title">元素库</div>
        <div class="panel-subtitle">选择元素后，在右侧画布点击即可添加</div>
      </div>

      <div class="panel-body">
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
              @click="selectTool(item.id)"
            >
              <span class="palette-icon" v-html="item.icon" />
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
          <span v-else class="metric">元素 {{ elements.length }}</span>
        </div>
        <div class="stage-tip">{{ stageTip }}</div>
        <div class="footer-actions">
          <button
            type="button"
            :disabled="!selectedId"
            @mousedown.prevent
            @click="removeSelected"
          >
            删除选中
          </button>
          <button
            type="button"
            :disabled="!elements.length"
            @mousedown.prevent
            @click="clearCanvas"
          >
            清空
          </button>
        </div>
        <div class="status-line">当前工具：{{ activeToolLabel }}</div>
        <div class="hint">Delete 删除选中 · Esc 取消选择</div>
      </div>
    </aside>

    <section class="stage">
      <div
        ref="rulerAreaRef"
        class="ruler-area"
        :class="[
          store.isLight ? 'whitewrapper' : 'blackwrapper',
          { placing: activeTool !== 'select' }
        ]"
      >
        <SketchRuler
          ref="rulerRef"
          v-model:scale="scale"
          :width="viewport.width"
          :height="viewport.height"
          :canvas-width="CANVAS_W"
          :canvas-height="CANVAS_H"
          :thick="20"
          :palette="rulerPalette"
          :lines="referLines"
          :shadow="canvasShadow"
          :padding-ratio="0.1"
          :zoom-step="0.25"
          :min-zoom="0.1"
          :max-zoom="3"
          :enable-animation="true"
          animation-mode="ease-out"
          zoom-mode="pointer"
        >
          <template #default>
            <div
              ref="leaferContainerRef"
              data-type="page"
              class="leafer-page"
              :style="canvasStyle"
            />
          </template>
          <template #toolbar="{ tools, state }">
            <div class="ruler-toolbar">
              <button type="button" title="缩小" @mousedown.prevent @click.stop="tools.zoomOut">
                −
              </button>
              <span class="zoom-label">{{ Math.round(state.scale * 100) }}%</span>
              <button type="button" title="放大" @mousedown.prevent @click.stop="tools.zoomIn">
                +
              </button>
              <button
                type="button"
                class="wide"
                @mousedown.prevent
                @click.stop="tools.reset"
              >
                还原
              </button>
            </div>
          </template>
        </SketchRuler>

        <div v-if="!elements.length" class="empty-tip">
          <div class="empty-title">画布为空</div>
          <div class="empty-sub">在左侧选择元素，然后点击画布任意位置添加</div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { SketchRuler } from 'vue3-sketch-ruler'
import type { PaletteType } from 'vue3-sketch-ruler'
import 'vue3-sketch-ruler/lib/style.css'
import { useAppStore } from '@/store/app'
import {
  Box,
  Ellipse,
  Leafer,
  Line,
  Polygon,
  Rect,
  Star,
  Text,
  type IPointerEvent,
  type IUI
} from 'leafer-ui'

type ElementKind =
  | 'rect'
  | 'roundRect'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'star'
  | 'line'
  | 'arrow'
  | 'text'
  | 'title'
  | 'button'
  | 'input'
  | 'tag'
  | 'card'
  | 'image'

type ToolId = 'select' | ElementKind

interface PaletteItem {
  id: ToolId
  label: string
  icon: string
}

interface ElementMeta {
  id: string
  kind: ElementKind
  label: string
  x: number
  y: number
  w: number
  h: number
}

interface BuiltElement {
  node: IUI
  w: number
  h: number
}

interface DragState {
  meta: ElementMeta
  node: IUI
  offsetX: number
  offsetY: number
}

const CANVAS_W = 1920
const CANVAS_H = 1080

const referLines = { h: [0, 250], v: [0, 500] }
const canvasShadow = { x: 0, y: 0, width: 300, height: 300 }

const icon = (paths: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`

const paletteGroups: { title: string; items: PaletteItem[] }[] = [
  {
    title: '基础图形',
    items: [
      { id: 'select', label: '选择', icon: icon('<path d="M5 3l14 8-6 2-2 6z"/>') },
      { id: 'rect', label: '矩形', icon: icon('<rect x="4" y="6" width="16" height="12" rx="1"/>') },
      {
        id: 'roundRect',
        label: '圆角矩形',
        icon: icon('<rect x="4" y="6" width="16" height="12" rx="4"/>')
      },
      { id: 'circle', label: '圆形', icon: icon('<circle cx="12" cy="12" r="7"/>') },
      {
        id: 'ellipse',
        label: '椭圆',
        icon: icon('<ellipse cx="12" cy="12" rx="8" ry="5.5"/>')
      },
      { id: 'triangle', label: '三角形', icon: icon('<path d="M12 5l7 13H5z"/>') },
      {
        id: 'star',
        label: '五角星',
        icon: icon(
          '<path d="M12 4l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z"/>'
        )
      },
      { id: 'line', label: '直线', icon: icon('<path d="M5 18L19 6"/>') },
      { id: 'arrow', label: '箭头', icon: icon('<path d="M5 18L19 6M12 6h7v7"/>') }
    ]
  },
  {
    title: '文本与控件',
    items: [
      { id: 'text', label: '文本', icon: icon('<path d="M5 6h14M12 6v13M9 19h6"/>') },
      { id: 'title', label: '标题', icon: icon('<path d="M4 6h16M4 12h11M4 18h7"/>') },
      {
        id: 'button',
        label: '按钮',
        icon: icon('<rect x="3" y="7" width="18" height="10" rx="3"/><path d="M8 12h8"/>')
      },
      {
        id: 'input',
        label: '输入框',
        icon: icon('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10v4"/>')
      },
      {
        id: 'tag',
        label: '标签',
        icon: icon('<path d="M4 11V5h6l10 10-6 6z"/><circle cx="8" cy="9" r="1"/>')
      },
      {
        id: 'card',
        label: '卡片',
        icon: icon('<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M7 10h8M7 14h6"/>')
      },
      {
        id: 'image',
        label: '图片',
        icon: icon(
          '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 16l-5-5-4 4-2-2-4 4"/>'
        )
      }
    ]
  }
]

const ELEMENT_LABELS: Record<ElementKind, string> = {
  rect: '矩形',
  roundRect: '圆角矩形',
  circle: '圆形',
  ellipse: '椭圆',
  triangle: '三角形',
  star: '五角星',
  line: '直线',
  arrow: '箭头',
  text: '文本',
  title: '标题',
  button: '按钮',
  input: '输入框',
  tag: '标签',
  card: '卡片',
  image: '图片'
}

interface ElementTheme {
  text: string
  title: string
  placeholder: string
  inputFill: string
  inputStroke: string
  tagFill: string
  tagStroke: string
  tagText: string
  cardFill: string
  cardStroke: string
  cardTitle: string
  cardDesc: string
  imageFill: string
  imageStroke: string
  imageMountain: string
  imageSun: string
  imageText: string
  line: string
  overlay: string
}

const elementTheme: ElementTheme = {
  text: '#e5e7eb',
  title: '#f8fafc',
  placeholder: '#64748b',
  inputFill: '#1e2430',
  inputStroke: '#3b4557',
  tagFill: 'rgba(59, 130, 246, 0.18)',
  tagStroke: '#3b82f6',
  tagText: '#93c5fd',
  cardFill: '#1b2230',
  cardStroke: '#334155',
  cardTitle: '#e5e7eb',
  cardDesc: '#7c8798',
  imageFill: '#161c26',
  imageStroke: '#334155',
  imageMountain: '#334155',
  imageSun: '#fcc419',
  imageText: '#7c8798',
  line: '#94a3b8',
  overlay: '#4dabf7'
}

const store = useAppStore()

const rulerPalette = computed<PaletteType>(() => {
  return !store.isLight
    ? {
        bgColor: 'transparent',
        tickColor: '#BABBBC',
        labelColor: '#DEDEDE',
        guideLineColor: '#51d6a9',
        guideLineLockedColor: '#d4d7dc',
        hoverBg: 'transparent',
        hoverColor: '#fff',
        borderColor: '#B5B5B5',
        shadowColor: '#525252'
      }
    : {
        bgColor: 'transparent',
        hoverColor: '#000',
        guideLineColor: '#51d6a9'
      }
})

const rulerRef = ref<InstanceType<typeof SketchRuler> | null>(null)
const rulerAreaRef = ref<HTMLElement | null>(null)
const leaferContainerRef = ref<HTMLElement | null>(null)

const viewport = reactive({ width: 960, height: 640 })
const scale = ref(1)
const activeTool = ref<ToolId>('select')
const elements = ref<ElementMeta[]>([])
const selectedId = ref<string | null>(null)

const canvasStyle = computed(() => ({
  width: `${CANVAS_W}px`,
  height: `${CANVAS_H}px`
}))

const toolLabelMap = new Map<string, string>()
paletteGroups.forEach((group) => {
  group.items.forEach((item) => toolLabelMap.set(item.id, item.label))
})

const activeToolLabel = computed(() => toolLabelMap.get(activeTool.value) ?? activeTool.value)

const selectedElement = computed(
  () => elements.value.find((el) => el.id === selectedId.value) ?? null
)

const stageTip = computed(() =>
  activeTool.value === 'select'
    ? '点击元素可选中并拖拽，拖拽标尺可创建参考线'
    : `点击画布放置「${activeToolLabel.value}」，可连续添加`
)

let leafer: Leafer | null = null
let overlay: Rect | null = null
let dragging: DragState | null = null
let resizeObserver: ResizeObserver | null = null
let seq = 0
const nodeMap = new Map<string, IUI>()

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max)

const buildElement = (kind: ElementKind, theme: ElementTheme): BuiltElement => {
  switch (kind) {
    case 'rect': {
      const w = 150
      const h = 96
      return {
        w,
        h,
        node: new Rect({
          width: w,
          height: h,
          fill: '#3b82f6',
          stroke: '#60a5fa',
          strokeWidth: 1,
          cornerRadius: 4
        })
      }
    }
    case 'roundRect': {
      const w = 150
      const h = 96
      return {
        w,
        h,
        node: new Rect({
          width: w,
          height: h,
          fill: '#7c3aed',
          stroke: '#a78bfa',
          strokeWidth: 1,
          cornerRadius: 22
        })
      }
    }
    case 'circle': {
      const w = 96
      const h = 96
      return {
        w,
        h,
        node: new Ellipse({
          width: w,
          height: h,
          fill: '#16a34a',
          stroke: '#4ade80',
          strokeWidth: 1
        })
      }
    }
    case 'ellipse': {
      const w = 150
      const h = 96
      return {
        w,
        h,
        node: new Ellipse({
          width: w,
          height: h,
          fill: '#ea580c',
          stroke: '#fb923c',
          strokeWidth: 1
        })
      }
    }
    case 'triangle': {
      const w = 104
      const h = 92
      return {
        w,
        h,
        node: new Polygon({
          width: w,
          height: h,
          sides: 3,
          fill: '#0891b2',
          stroke: '#22d3ee',
          strokeWidth: 1
        })
      }
    }
    case 'star': {
      const w = 100
      const h = 100
      return {
        w,
        h,
        node: new Star({
          width: w,
          height: h,
          corners: 5,
          innerRadius: 0.42,
          fill: '#eab308',
          stroke: '#fde047',
          strokeWidth: 1
        })
      }
    }
    case 'line': {
      const w = 170
      const h = 16
      const node = new Box({ width: w, height: h, hitFill: 'all' })
      node.add(
        new Line({
          x: 8,
          y: 8,
          width: 154,
          stroke: theme.line,
          strokeWidth: 2,
          strokeCap: 'round'
        })
      )
      return { w, h, node }
    }
    case 'arrow': {
      const w = 170
      const h = 24
      const node = new Box({ width: w, height: h, hitFill: 'all' })
      node.add(
        new Line({
          x: 8,
          y: 12,
          width: 138,
          stroke: '#f87171',
          strokeWidth: 2.5,
          strokeCap: 'round'
        })
      )
      node.add(
        new Polygon({
          x: 144,
          y: 5,
          points: [0, 0, 16, 7, 0, 14],
          fill: '#f87171'
        })
      )
      return { w, h, node }
    }
    case 'text': {
      const w = 170
      const h = 28
      return {
        w,
        h,
        node: new Text({
          width: w,
          height: h,
          text: '文本内容',
          fontSize: 18,
          fill: theme.text
        })
      }
    }
    case 'title': {
      const w = 240
      const h = 42
      return {
        w,
        h,
        node: new Text({
          width: w,
          height: h,
          text: '标题文本',
          fontSize: 28,
          fontWeight: 600,
          fill: theme.title
        })
      }
    }
    case 'button': {
      const w = 132
      const h = 42
      const node = new Box({ width: w, height: h, fill: '#3b82f6', cornerRadius: 8 })
      node.add(
        new Text({
          x: 0,
          y: 12,
          width: w,
          text: '按钮',
          fontSize: 14,
          fontWeight: 500,
          fill: '#ffffff',
          textAlign: 'center'
        })
      )
      return { w, h, node }
    }
    case 'input': {
      const w = 210
      const h = 40
      const node = new Box({
        width: w,
        height: h,
        fill: theme.inputFill,
        stroke: theme.inputStroke,
        strokeWidth: 1,
        cornerRadius: 6
      })
      node.add(
        new Text({
          x: 12,
          y: 11,
          width: w - 24,
          text: '请输入内容...',
          fontSize: 13,
          fill: theme.placeholder
        })
      )
      return { w, h, node }
    }
    case 'tag': {
      const w = 76
      const h = 30
      const node = new Box({
        width: w,
        height: h,
        fill: theme.tagFill,
        stroke: theme.tagStroke,
        strokeWidth: 1,
        cornerRadius: 15
      })
      node.add(
        new Text({
          x: 0,
          y: 7,
          width: w,
          text: '标签',
          fontSize: 12,
          fill: theme.tagText,
          textAlign: 'center'
        })
      )
      return { w, h, node }
    }
    case 'card': {
      const w = 230
      const h = 132
      const node = new Box({
        width: w,
        height: h,
        fill: theme.cardFill,
        stroke: theme.cardStroke,
        strokeWidth: 1,
        cornerRadius: 12
      })
      node.add(new Rect({ x: 16, y: 18, width: 56, height: 22, fill: '#3b82f6', cornerRadius: 6 }))
      node.add(
        new Text({
          x: 16,
          y: 54,
          width: w - 32,
          text: '卡片标题',
          fontSize: 16,
          fontWeight: 600,
          fill: theme.cardTitle
        })
      )
      node.add(
        new Text({
          x: 16,
          y: 86,
          width: w - 32,
          text: '这里是一段描述文本',
          fontSize: 12,
          fill: theme.cardDesc
        })
      )
      return { w, h, node }
    }
    case 'image': {
      const w = 170
      const h = 112
      const node = new Box({
        width: w,
        height: h,
        fill: theme.imageFill,
        stroke: theme.imageStroke,
        strokeWidth: 1,
        cornerRadius: 8
      })
      node.add(new Ellipse({ x: 118, y: 18, width: 18, height: 18, fill: theme.imageSun }))
      node.add(
        new Polygon({
          x: 26,
          y: 46,
          width: 120,
          height: 48,
          sides: 3,
          fill: theme.imageMountain
        })
      )
      node.add(
        new Text({
          x: 0,
          y: 78,
          width: w,
          text: '图片占位',
          fontSize: 12,
          fill: theme.imageText,
          textAlign: 'center'
        })
      )
      return { w, h, node }
    }
  }
}

const refreshOverlay = (): void => {
  if (!leafer) return
  const el = selectedElement.value
  if (!el) {
    if (overlay) overlay.visible = false
    return
  }
  if (!overlay) {
    overlay = new Rect({
      fill: 'transparent',
      stroke: elementTheme.overlay,
      strokeWidth: 1.5,
      dashPattern: [6, 4],
      hittable: false
    })
  }
  const s = scale.value || 1
  overlay.set({
    x: el.x - 4,
    y: el.y - 4,
    width: el.w + 8,
    height: el.h + 8,
    stroke: elementTheme.overlay,
    strokeWidth: 1.5 / s,
    dashPattern: [6 / s, 4 / s],
    visible: true
  })
  if (overlay.parent) leafer.remove(overlay)
  leafer.add(overlay)
}

const syncOverlay = (el: ElementMeta): void => {
  if (!overlay) return
  overlay.set({
    x: el.x - 4,
    y: el.y - 4,
    width: el.w + 8,
    height: el.h + 8
  })
}

const addElementAt = (
  kind: ElementKind,
  centerX: number,
  centerY: number,
  select = true
): ElementMeta | null => {
  if (!leafer) return null
  const { node, w, h } = buildElement(kind, elementTheme)
  const id = `el-${++seq}`
  const x = clamp(Math.round(centerX - w / 2), 0, CANVAS_W - w)
  const y = clamp(Math.round(centerY - h / 2), 0, CANVAS_H - h)
  node.data = { elId: id }
  node.x = x
  node.y = y
  leafer.add(node)
  nodeMap.set(id, node)
  elements.value.push({ id, kind, label: ELEMENT_LABELS[kind], x, y, w, h })
  const meta = elements.value[elements.value.length - 1]
  if (select) {
    selectedId.value = id
    refreshOverlay()
  }
  return meta
}

const findElementMeta = (target: unknown): ElementMeta | null => {
  let current = target as (IUI & { parent?: IUI | null }) | null | undefined
  while (current && current !== leafer) {
    const elId = current.data?.elId as string | undefined
    if (elId) {
      return elements.value.find((el) => el.id === elId) ?? null
    }
    current = current.parent as (IUI & { parent?: IUI | null }) | null | undefined
  }
  return null
}

const handleLeaferPointerDown = (e: IPointerEvent): void => {
  if (e.spaceKey) return
  const pointX = e.x
  const pointY = e.y

  if (activeTool.value !== 'select') {
    addElementAt(activeTool.value, pointX, pointY)
    return
  }

  const meta = findElementMeta(e.target)
  if (!meta) {
    selectedId.value = null
    refreshOverlay()
    return
  }

  selectedId.value = meta.id
  refreshOverlay()
  const node = nodeMap.get(meta.id)
  if (node) {
    dragging = {
      meta,
      node,
      offsetX: pointX - meta.x,
      offsetY: pointY - meta.y
    }
  }
}

const handleLeaferPointerMove = (e: IPointerEvent): void => {
  if (!dragging) return
  const { meta, node, offsetX, offsetY } = dragging
  meta.x = clamp(Math.round(e.x - offsetX), 0, CANVAS_W - meta.w)
  meta.y = clamp(Math.round(e.y - offsetY), 0, CANVAS_H - meta.h)
  node.x = meta.x
  node.y = meta.y
  syncOverlay(meta)
}

const handleLeaferPointerUp = (): void => {
  dragging = null
}

const selectTool = (tool: ToolId): void => {
  activeTool.value = tool
  if (tool !== 'select') {
    selectedId.value = null
    refreshOverlay()
  }
}

const removeSelected = (): void => {
  const id = selectedId.value
  if (!id) return
  const node = nodeMap.get(id)
  if (node && leafer) leafer.remove(node)
  nodeMap.delete(id)
  elements.value = elements.value.filter((el) => el.id !== id)
  selectedId.value = null
  refreshOverlay()
}

const clearCanvas = (): void => {
  if (!leafer) return
  nodeMap.forEach((node) => leafer?.remove(node))
  nodeMap.clear()
  elements.value = []
  selectedId.value = null
  refreshOverlay()
}

const handleKeyDown = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') {
    activeTool.value = 'select'
    selectedId.value = null
    refreshOverlay()
    return
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId.value) {
    const target = e.target as HTMLElement | null
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return
    }
    e.preventDefault()
    removeSelected()
  }
}

const updateViewport = (): void => {
  const el = rulerAreaRef.value
  if (!el) return
  const width = Math.max(200, Math.floor(el.clientWidth))
  const height = Math.max(200, Math.floor(el.clientHeight))
  if (width !== viewport.width) viewport.width = width
  if (height !== viewport.height) viewport.height = height
}

const initLeafer = (): void => {
  const container = leaferContainerRef.value
  if (!container) return
  leafer = new Leafer({
    view: container as unknown as Record<string, unknown>,
    width: CANVAS_W,
    height: CANVAS_H
  })
  leafer.on('pointer.down', handleLeaferPointerDown)
  leafer.on('pointer.move', handleLeaferPointerMove)
  leafer.on('pointer.up', handleLeaferPointerUp)
}

const seedElements = (): void => {
  addElementAt('rect', 460, 340, false)
  addElementAt('circle', 740, 340, false)
  addElementAt('arrow', 1280, 330, false)
  addElementAt('button', 1280, 510, false)
  addElementAt('card', 480, 720, false)
  addElementAt('title', 1280, 720, false)
  selectedId.value = null
}

watch(scale, (s) => {
  if (!overlay || !overlay.visible) return
  const k = s || 1
  overlay.set({ strokeWidth: 1.5 / k, dashPattern: [6 / k, 4 / k] })
})

onMounted(() => {
  updateViewport()
  if (typeof ResizeObserver !== 'undefined' && rulerAreaRef.value) {
    resizeObserver = new ResizeObserver(() => updateViewport())
    resizeObserver.observe(rulerAreaRef.value)
  }
  initLeafer()
  seedElements()
  window.addEventListener('keydown', handleKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeyDown)
  resizeObserver?.disconnect()
  resizeObserver = null
  if (leafer) {
    leafer.destroy(true)
    leafer = null
  }
  overlay = null
  dragging = null
  nodeMap.clear()
})
</script>

<style lang="scss" scoped>
.leafer-demo {
  --demo-bg: #14161b;
  --demo-panel-bg: #1a1d24;
  --demo-panel-border: #2a2f3a;
  --demo-divider: #252a34;
  --demo-text: #c9d1dd;
  --demo-text-strong: #e6ebf2;
  --demo-text-muted: #7c8798;
  --demo-text-dim: #8b95a5;
  --demo-accent: #8ecaff;
  --demo-accent-bg: rgba(77, 171, 247, 0.15);
  --demo-accent-border: #4dabf7;
  --demo-item-bg: #20242e;
  --demo-item-hover: #262b37;
  --demo-item-text: #9aa5b5;
  --demo-item-hover-text: #dbe4f0;
  --demo-item-active-bg: rgba(77, 171, 247, 0.14);
  --demo-btn-bg: #232833;
  --demo-btn-border: #333b49;
  --demo-btn-hover: #2b3240;
  --demo-btn-hover-border: #445064;
  --demo-toolbar-bg: rgba(24, 27, 33, 0.92);
  --demo-toolbar-border: #2f3643;
  --demo-toolbar-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
  --demo-scrollbar: #2f3643;
  --demo-empty-title: #6b7686;
  --demo-empty-sub: #4f5968;

  display: flex;
  width: 100%;
  height: 100%;
  overflow: hidden;
  color: var(--demo-text);
  background: var(--demo-bg);
  font-size: 13px;
  transition:
    color 0.2s,
    background-color 0.2s;

  &.theme-light {
    --demo-bg: #f5f6f8;
    --demo-panel-bg: #ffffff;
    --demo-panel-border: #e4e7ed;
    --demo-divider: #e9edf3;
    --demo-text: #34495e;
    --demo-text-strong: #1f2937;
    --demo-text-muted: #7b8794;
    --demo-text-dim: #6b7280;
    --demo-accent: #2563eb;
    --demo-accent-bg: rgba(37, 99, 235, 0.1);
    --demo-accent-border: #3b82f6;
    --demo-item-bg: #f3f5f8;
    --demo-item-hover: #eaeef4;
    --demo-item-text: #5b6675;
    --demo-item-hover-text: #1f2937;
    --demo-item-active-bg: rgba(59, 130, 246, 0.12);
    --demo-btn-bg: #f3f5f8;
    --demo-btn-border: #d7dde6;
    --demo-btn-hover: #eaeef4;
    --demo-btn-hover-border: #b8c4d4;
    --demo-toolbar-bg: rgba(255, 255, 255, 0.92);
    --demo-toolbar-border: #dfe4ec;
    --demo-toolbar-shadow: 0 4px 14px rgba(15, 23, 42, 0.12);
    --demo-scrollbar: #cbd5e1;
    --demo-empty-title: #94a3b8;
    --demo-empty-sub: #a8b3c2;
  }
}

.palette-panel {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  width: 252px;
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
  width: 20px;
  height: 20px;

  :deep(svg) {
    width: 100%;
    height: 100%;
  }
}

.palette-label {
  font-size: 11px;
  line-height: 1.2;
  white-space: nowrap;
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
    display: flex;
    gap: 8px;
    margin-top: 10px;

    button {
      flex: 1;
      padding: 5px 10px;
      border: 1px solid var(--demo-btn-border);
      border-radius: 6px;
      background: var(--demo-btn-bg);
      color: var(--demo-text);
      font: inherit;
      font-size: 12px;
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

  .status-line {
    margin-top: 8px;
    color: var(--demo-accent);
  }

  .hint {
    margin-top: 2px;
  }
}

.stage {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--demo-bg);
  transition: background-color 0.2s;
}

.ruler-area {
  position: relative;
  box-sizing: border-box;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  border: 1px solid #dadadc;

  &.whitewrapper {
    background-color: #fafafc;
    background-image:
      linear-gradient(#fafafc 20px, transparent 0),
      linear-gradient(90deg, transparent 20px, #373739 0);
    background-size:
      21px 21px,
      21px 21px;
  }

  &.blackwrapper {
    background-color: #18181c;
    background-image:
      linear-gradient(#18181c 20px, transparent 0),
      linear-gradient(90deg, transparent 20px, #86909c 0);
    background-size:
      21px 21px,
      21px 21px;
  }

  &.placing {
    :deep(.leafer-page canvas) {
      cursor: crosshair !important;
    }
  }
}

.leafer-page {
  position: relative;
  overflow: hidden;
  background-color: #101318;
  background-image: radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px);
  background-size: 20px 20px;
}

.ruler-toolbar {
  position: absolute;
  right: 16px;
  bottom: 16px;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--demo-toolbar-border);
  border-radius: 8px;
  background: var(--demo-toolbar-bg);
  box-shadow: var(--demo-toolbar-shadow);
  transition:
    background-color 0.2s,
    border-color 0.2s;

  button {
    min-width: 28px;
    height: 26px;
    padding: 0 6px;
    border: none;
    border-radius: 5px;
    background: transparent;
    color: var(--demo-text);
    font: inherit;
    font-size: 14px;
    cursor: pointer;

    &:hover {
      background: var(--demo-btn-hover);
    }

    &.wide {
      padding: 0 10px;
      font-size: 12px;
    }
  }

  .zoom-label {
    min-width: 44px;
    text-align: center;
    font-size: 12px;
    color: var(--demo-text-dim);
  }
}

.empty-tip {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 5;
  transform: translate(-50%, -50%);
  text-align: center;
  pointer-events: none;

  .empty-title {
    font-size: 16px;
    color: var(--demo-empty-title);
  }

  .empty-sub {
    margin-top: 6px;
    font-size: 12px;
    color: var(--demo-empty-sub);
  }
}
</style>
