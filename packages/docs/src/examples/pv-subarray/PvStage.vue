<template>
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
          <div ref="leaferContainerRef" data-type="page" class="leafer-page" :style="canvasStyle" />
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
            <button type="button" class="wide" @mousedown.prevent @click.stop="tools.reset">
              还原
            </button>
          </div>
        </template>
      </SketchRuler>

      <div v-if="!elements.length" class="empty-tip">
        <div class="empty-title">画布为空</div>
        <div class="empty-sub">在左侧选择电气元件点击画布添加，或点击「重置模板」</div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { SketchRuler } from 'vue3-sketch-ruler'
import type { PaletteType } from 'vue3-sketch-ruler'
import 'vue3-sketch-ruler/lib/style.css'
import { useAppStore } from '@/store/app'
import { Box, Ellipse, Group, Leafer, Rect, type IPointerEvent, type IUI } from 'leafer-ui'
import { CANVAS_H, CANVAS_W, TEMPLATE_X, TEMPLATE_Y } from './constants'
import { COMPONENT_MAP } from './components'
import { buildSvgNode, resolveComponentGraphic } from './leaferSvg'
import { buildPvTemplate } from './template'
import type { ElementMeta, ToolId } from './types'

interface DragState {
  meta: ElementMeta
  node: Box
  offsetX: number
  offsetY: number
  startX: number
  startY: number
  moved: boolean
}

interface RotateState {
  meta: ElementMeta
  node: Box
  cx: number
  cy: number
  startAngle: number
  startRotation: number
}

const OVERLAY_MARGIN = 4
const HANDLE_RADIUS = 6
const HANDLE_DISTANCE = 22

const props = defineProps<{ tool: ToolId }>()

const emit = defineEmits<{
  (e: 'update:tool', tool: ToolId): void
  (e: 'elements-change', elements: ElementMeta[]): void
  (e: 'selected-change', id: string | null): void
}>()

const activeTool = computed<ToolId>({
  get: () => props.tool,
  set: (tool) => emit('update:tool', tool)
})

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

const referLines = { h: [], v: [] }
const canvasShadow = { x: 0, y: 0, width: 300, height: 300 }

const rulerRef = ref<InstanceType<typeof SketchRuler> | null>(null)
const rulerAreaRef = ref<HTMLElement | null>(null)
const leaferContainerRef = ref<HTMLElement | null>(null)

const viewport = reactive({ width: 960, height: 640 })
const scale = ref(1)
const elements = ref<ElementMeta[]>([])
const selectedId = ref<string | null>(null)

const canvasStyle = computed(() => ({
  width: `${CANVAS_W}px`,
  height: `${CANVAS_H}px`
}))

let leafer: Leafer | null = null
let backdropLayer: Group | null = null
let elementLayer: Group | null = null
let overlay: Rect | null = null
let overlayHandle: Ellipse | null = null
let dragging: DragState | null = null
let rotating: RotateState | null = null
let resizeObserver: ResizeObserver | null = null
let seq = 0
const nodeMap = new Map<string, Box>()

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max)

const normalizeAngle = (value: number): number => {
  const angle = Math.round(value) % 360
  return angle < 0 ? angle + 360 : angle
}

const getRotateHandlePosition = (el: ElementMeta): { x: number; y: number } => {
  const rad = ((el.rotation ?? 0) * Math.PI) / 180
  const cx = el.x + el.w / 2
  const cy = el.y + el.h / 2
  const distance = el.h / 2 + HANDLE_DISTANCE
  return {
    x: cx + Math.sin(rad) * distance,
    y: cy - Math.cos(rad) * distance
  }
}

const emitElements = (): void => {
  emit('elements-change', elements.value)
}

const setSelectedId = (id: string | null): void => {
  selectedId.value = id
  emit('selected-change', id)
}

// ---------- 画布节点与交互 ----------

const appendElementGraphic = (box: Box, meta: ElementMeta): void => {
  const comp = COMPONENT_MAP.get(meta.componentId)
  if (!comp) return
  const { svg, color } = resolveComponentGraphic(comp, meta.state)
  box.add(buildSvgNode(svg, meta.w, color))
}

const buildElementNode = (meta: ElementMeta): Box => {
  const box = new Box({
    x: meta.x,
    y: meta.y,
    width: meta.w,
    height: meta.h,
    rotation: meta.rotation ?? 0,
    origin: 'center',
    hitFill: 'all',
    data: { elId: meta.id }
  })
  appendElementGraphic(box, meta)
  return box
}

const refreshOverlay = (): void => {
  if (!leafer) return
  const el = elements.value.find((item) => item.id === selectedId.value)
  if (!el) {
    if (overlay) overlay.visible = false
    if (overlayHandle) overlayHandle.visible = false
    return
  }
  if (!overlay) {
    overlay = new Rect({
      fill: 'transparent',
      stroke: '#4dabf7',
      strokeWidth: 1.5,
      dashPattern: [6, 4],
      origin: 'center',
      hittable: false
    })
  }
  if (!overlayHandle) {
    overlayHandle = new Ellipse({
      fill: '#4dabf7',
      stroke: '#ffffff',
      strokeWidth: 1.5,
      data: { rotateHandle: true }
    })
  }
  const s = scale.value || 1
  overlay.set({
    x: el.x - OVERLAY_MARGIN,
    y: el.y - OVERLAY_MARGIN,
    width: el.w + OVERLAY_MARGIN * 2,
    height: el.h + OVERLAY_MARGIN * 2,
    rotation: el.rotation ?? 0,
    origin: 'center',
    strokeWidth: 1.5 / s,
    dashPattern: [6 / s, 4 / s],
    visible: true
  })
  if (overlay.parent) leafer.remove(overlay)
  leafer.add(overlay)
  const hp = getRotateHandlePosition(el)
  overlayHandle.set({
    x: hp.x - HANDLE_RADIUS,
    y: hp.y - HANDLE_RADIUS,
    width: HANDLE_RADIUS * 2,
    height: HANDLE_RADIUS * 2,
    strokeWidth: 1.5 / s,
    visible: true
  })
  if (overlayHandle.parent) leafer.remove(overlayHandle)
  leafer.add(overlayHandle)
}

const syncOverlay = (el: ElementMeta): void => {
  if (overlay) {
    overlay.set({
      x: el.x - OVERLAY_MARGIN,
      y: el.y - OVERLAY_MARGIN,
      width: el.w + OVERLAY_MARGIN * 2,
      height: el.h + OVERLAY_MARGIN * 2,
      rotation: el.rotation ?? 0,
      origin: 'center'
    })
  }
  if (overlayHandle) {
    const hp = getRotateHandlePosition(el)
    overlayHandle.set({
      x: hp.x - HANDLE_RADIUS,
      y: hp.y - HANDLE_RADIUS,
      width: HANDLE_RADIUS * 2,
      height: HANDLE_RADIUS * 2
    })
  }
}

const setElementRotation = (meta: ElementMeta, rotation: number): void => {
  const next = normalizeAngle(rotation)
  meta.rotation = next
  const node = nodeMap.get(meta.id)
  if (node) node.rotation = next
  if (meta.id === selectedId.value) syncOverlay(meta)
}

const rotateSelected = (delta: number): void => {
  const el = elements.value.find((item) => item.id === selectedId.value)
  if (!el) return
  setElementRotation(el, (el.rotation ?? 0) + delta)
  emitElements()
}

const addElement = (meta: ElementMeta, select = false): void => {
  if (!elementLayer) return
  const node = buildElementNode(meta)
  nodeMap.set(meta.id, node)
  elementLayer.add(node)
  elements.value.push(meta)
  emitElements()
  if (select) {
    setSelectedId(meta.id)
    refreshOverlay()
  }
}

const addComponentAt = (componentId: string, centerX: number, centerY: number): void => {
  const comp = COMPONENT_MAP.get(componentId)
  if (!comp) return
  const size = comp.size
  const x = clamp(Math.round(centerX - size / 2), 0, CANVAS_W - size)
  const y = clamp(Math.round(centerY - size / 2), 0, CANVAS_H - size)
  addElement(
    {
      id: `el-${++seq}`,
      componentId,
      label: comp.label,
      x,
      y,
      w: size,
      h: size,
      state: comp.dynamic ? 1 : undefined,
      dynamic: comp.dynamic
    },
    true
  )
}

const toggleState = (meta: ElementMeta): void => {
  if (!meta.dynamic) return
  if (meta.dynamic === 'inverter') {
    meta.state = ((meta.state ?? 0) + 1) % 3
  } else {
    meta.state = (meta.state ?? 0) >= 0.5 ? 0 : 1
  }
  const node = nodeMap.get(meta.id)
  if (node) {
    node.removeAll(true)
    appendElementGraphic(node, meta)
  }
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

const isRotateHandle = (target: unknown): boolean => {
  let current = target as (IUI & { parent?: IUI | null }) | null | undefined
  while (current && current !== leafer) {
    if (current.data?.rotateHandle) return true
    current = current.parent as (IUI & { parent?: IUI | null }) | null | undefined
  }
  return false
}

const handleLeaferPointerDown = (e: IPointerEvent): void => {
  if (e.spaceKey) return
  const px = e.x
  const py = e.y

  if (activeTool.value !== 'select') {
    addComponentAt(activeTool.value, px, py)
    return
  }

  if (isRotateHandle(e.target)) {
    const el = elements.value.find((item) => item.id === selectedId.value)
    const node = el ? nodeMap.get(el.id) : null
    if (!el || !node) return
    dragging = null
    rotating = {
      meta: el,
      node,
      cx: el.x + el.w / 2,
      cy: el.y + el.h / 2,
      startAngle: Math.atan2(py - (el.y + el.h / 2), px - (el.x + el.w / 2)),
      startRotation: el.rotation ?? 0
    }
    return
  }

  const meta = findElementMeta(e.target)
  if (!meta) {
    setSelectedId(null)
    refreshOverlay()
    return
  }

  setSelectedId(meta.id)
  refreshOverlay()
  const node = nodeMap.get(meta.id)
  if (node) {
    dragging = {
      meta,
      node,
      offsetX: px - meta.x,
      offsetY: py - meta.y,
      startX: px,
      startY: py,
      moved: false
    }
  }
}

const handleLeaferPointerMove = (e: IPointerEvent): void => {
  if (rotating) {
    const { meta, cx, cy, startAngle, startRotation } = rotating
    let delta = Math.atan2(e.y - cy, e.x - cx) - startAngle
    while (delta > Math.PI) delta -= Math.PI * 2
    while (delta < -Math.PI) delta += Math.PI * 2
    let next = startRotation + (delta * 180) / Math.PI
    if (e.shiftKey) next = Math.round(next / 15) * 15
    setElementRotation(meta, next)
    return
  }
  if (!dragging) return
  const px = e.x
  const py = e.y
  if (!dragging.moved) {
    if (Math.hypot(px - dragging.startX, py - dragging.startY) < 4) return
    dragging.moved = true
  }
  const { meta, node, offsetX, offsetY } = dragging
  meta.x = clamp(Math.round(px - offsetX), 0, CANVAS_W - meta.w)
  meta.y = clamp(Math.round(py - offsetY), 0, CANVAS_H - meta.h)
  node.x = meta.x
  node.y = meta.y
  syncOverlay(meta)
}

const handleLeaferPointerUp = (): void => {
  if (rotating) {
    rotating = null
    emitElements()
    return
  }
  if (!dragging) return
  const current = dragging
  dragging = null
  if (!current.moved) {
    if (current.meta.dynamic) toggleState(current.meta)
  } else {
    emitElements()
  }
}

const removeSelected = (): void => {
  const id = selectedId.value
  if (!id) return
  const node = nodeMap.get(id)
  if (node && elementLayer) elementLayer.remove(node, true)
  nodeMap.delete(id)
  elements.value = elements.value.filter((el) => el.id !== id)
  emitElements()
  setSelectedId(null)
  refreshOverlay()
}

const clearCanvas = (): void => {
  if (elementLayer) elementLayer.removeAll(true)
  if (backdropLayer) backdropLayer.removeAll(true)
  nodeMap.clear()
  elements.value = []
  emitElements()
  setSelectedId(null)
  dragging = null
  refreshOverlay()
}

const loadTemplate = (): void => {
  if (!leafer || !backdropLayer || !elementLayer) return
  clearCanvas()
  const { backdrop, devices } = buildPvTemplate()
  backdropLayer.add(backdrop)
  devices.forEach((device) => {
    const centerX = device.cx + TEMPLATE_X
    const centerY = device.cy + TEMPLATE_Y
    addElement({
      id: `tpl-${device.varName ?? `c${++seq}`}`,
      componentId: device.componentId,
      label: device.label,
      varName: device.varName,
      x: Math.round(centerX - device.size / 2),
      y: Math.round(centerY - device.size / 2),
      w: device.size,
      h: device.size,
      state: device.state,
      dynamic: device.dynamic,
      rotation: device.rotation
    })
  })
  setSelectedId(null)
  refreshOverlay()
}

const handleKeyDown = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') {
    activeTool.value = 'select'
    setSelectedId(null)
    refreshOverlay()
    return
  }
  const target = e.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  ) {
    return
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId.value) {
    e.preventDefault()
    removeSelected()
    return
  }
  if (!selectedId.value) return
  if (e.key === 'r' || e.key === 'R') {
    e.preventDefault()
    rotateSelected(e.shiftKey ? -90 : 90)
  } else if (e.key === '[' || e.key === ']') {
    e.preventDefault()
    rotateSelected(e.key === '[' ? -15 : 15)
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
  backdropLayer = new Group({ x: TEMPLATE_X, y: TEMPLATE_Y, hittable: false })
  elementLayer = new Group()
  leafer.add([backdropLayer, elementLayer])
  leafer.on('pointer.down', handleLeaferPointerDown)
  leafer.on('pointer.move', handleLeaferPointerMove)
  leafer.on('pointer.up', handleLeaferPointerUp)
}

watch(
  () => props.tool,
  (tool) => {
    if (tool === 'select') return
    setSelectedId(null)
    refreshOverlay()
  }
)

watch(scale, (s) => {
  if (!overlay || !overlay.visible) return
  const k = s || 1
  overlay.set({ strokeWidth: 1.5 / k, dashPattern: [6 / k, 4 / k] })
  overlayHandle?.set({ strokeWidth: 1.5 / k })
})

onMounted(() => {
  updateViewport()
  if (typeof ResizeObserver !== 'undefined' && rulerAreaRef.value) {
    resizeObserver = new ResizeObserver(() => updateViewport())
    resizeObserver.observe(rulerAreaRef.value)
  }
  initLeafer()
  loadTemplate()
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
  backdropLayer = null
  elementLayer = null
  overlay = null
  overlayHandle = null
  dragging = null
  rotating = null
  nodeMap.clear()
})

defineExpose({ rotateSelected, removeSelected, clearCanvas, loadTemplate })
</script>

<style lang="scss" scoped>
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
