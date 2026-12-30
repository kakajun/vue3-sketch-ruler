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
          <div data-type="page" class="leafer-page" :style="canvasStyle">
            <div ref="leaferContainerRef" class="leafer-view" />
            <textarea
              v-if="editingMeta"
              :key="editingId ?? undefined"
              ref="editorRef"
              class="text-editor"
              :style="editorStyle"
              :data-el-id="editingId ?? undefined"
              :value="editingText"
              spellcheck="false"
              wrap="off"
              @input="handleEditorInput"
              @blur="handleEditorBlur"
              @keydown="handleEditorKeydown"
              @pointerdown.stop
              @mousedown.stop
              @dblclick.stop
              @click.stop
            />
          </div>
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
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { SketchRuler } from 'vue3-sketch-ruler'
import type { PaletteType } from 'vue3-sketch-ruler'
import 'vue3-sketch-ruler/lib/style.css'
import { useAppStore } from '@/store/app'
import {
  Box,
  Ellipse,
  Group,
  Leafer,
  Line,
  Rect,
  Text,
  type IPointerEvent,
  type IUI
} from 'leafer-ui'
import { CANVAS_H, CANVAS_W, COLOR, TEMPLATE_X, TEMPLATE_Y } from './constants'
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

type ResizeCorner = 'nw' | 'ne' | 'se' | 'sw'

interface ResizeState {
  meta: ElementMeta
  node: Box
  corner: ResizeCorner
  anchorX: number
  anchorY: number
  startW: number
  startH: number
  startFontSize: number
  startPoints: number[]
  moved: boolean
}

interface DrawState {
  tool: string
  startX: number
  startY: number
  currentX: number
  currentY: number
  points: number[]
}

const OVERLAY_MARGIN = 4
const HANDLE_RADIUS = 6
const HANDLE_SIZE = 10
const HANDLE_DISTANCE = 22
const RESIZE_CORNERS: ResizeCorner[] = ['nw', 'ne', 'se', 'sw']
const MIN_FONT_SIZE = 8
const MAX_FONT_SIZE = 200
const TEXT_FONT_FAMILY = 'Microsoft YaHei, SimHei, sans-serif'
const TEXT_LINE_HEIGHT = 1.4
const TEXT_PAD_X = 8
const TEXT_PAD_Y = 8
const DEFAULT_FONT_SIZE = 14
const SHAPE_STROKE = '#8ecaff'
const SHAPE_FILL = 'rgba(77, 171, 247, 0.14)'
const SHAPE_STROKE_WIDTH = 1.5
const MIN_SHAPE_SIZE = 4
const HIT_PAD = 6
const FREEHAND_MIN_DIST = 2
const DRAW_TOOL_IDS = new Set(['line', 'rect', 'circle', 'ellipse', 'freehand', 'polygon'])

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
const editorRef = ref<HTMLTextAreaElement | null>(null)

const viewport = reactive({ width: 960, height: 640 })
const scale = ref(1)
const elements = ref<ElementMeta[]>([])
const selectedId = ref<string | null>(null)
const editingId = ref<string | null>(null)
const editingText = ref('')
let editingOriginal = ''
let measureCtx: CanvasRenderingContext2D | null = null

const editingMeta = computed(() => elements.value.find((el) => el.id === editingId.value) ?? null)

const canvasStyle = computed(() => ({
  width: `${CANVAS_W}px`,
  height: `${CANVAS_H}px`
}))

const editorStyle = computed(() => {
  const el = editingMeta.value
  if (!el) return {}
  return {
    left: `${el.x}px`,
    top: `${el.y}px`,
    width: `${el.w}px`,
    height: `${el.h}px`,
    fontSize: `${el.fontSize ?? DEFAULT_FONT_SIZE}px`,
    lineHeight: `${TEXT_LINE_HEIGHT}`,
    color: el.color ?? COLOR.ink,
    fontWeight: el.bold ? '700' : '400',
    textAlign: el.align ?? 'left',
    transform: `rotate(${el.rotation ?? 0}deg)`,
    transformOrigin: 'center'
  }
})

let leafer: Leafer | null = null
let elementLayer: Group | null = null
let overlay: Rect | null = null
let overlayHandle: Ellipse | null = null
let resizeHandles: Rect[] = []
let dragging: DragState | null = null
let rotating: RotateState | null = null
let resizing: ResizeState | null = null
let drawState: DrawState | null = null
let drawPreview: IUI | null = null
let polygonPoints: number[] = []
let polygonPreview: Line | null = null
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

const getCornerPoint = (
  el: ElementMeta,
  corner: ResizeCorner,
  margin = 0
): { x: number; y: number } => {
  const rad = ((el.rotation ?? 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const cx = el.x + el.w / 2
  const cy = el.y + el.h / 2
  const lx = (corner.includes('e') ? 1 : -1) * (el.w / 2 + margin)
  const ly = (corner.includes('s') ? 1 : -1) * (el.h / 2 + margin)
  return {
    x: cx + lx * cos - ly * sin,
    y: cy + lx * sin + ly * cos
  }
}

const oppositeCorner = (corner: ResizeCorner): ResizeCorner => {
  if (corner === 'nw') return 'se'
  if (corner === 'ne') return 'sw'
  if (corner === 'se') return 'nw'
  return 'ne'
}

const emitElements = (): void => {
  emit('elements-change', elements.value)
}

const setSelectedId = (id: string | null): void => {
  selectedId.value = id
  emit('selected-change', id)
}

// ---------- 画布节点与交互 ----------

const measureTextSize = (
  text: string,
  fontSize: number,
  bold = false
): { w: number; h: number } => {
  const lines = (text || ' ').split('\n')
  let maxWidth = 0
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')
  if (measureCtx) {
    measureCtx.font = `${bold ? 700 : 400} ${fontSize}px ${TEXT_FONT_FAMILY}`
    for (const line of lines) {
      maxWidth = Math.max(maxWidth, measureCtx.measureText(line || ' ').width)
    }
  } else {
    for (const line of lines) {
      let width = 0
      for (const ch of Array.from(line || ' ')) {
        width += ch.charCodeAt(0) > 255 ? fontSize : fontSize * 0.6
      }
      maxWidth = Math.max(maxWidth, width)
    }
  }
  return {
    w: Math.max(24, Math.ceil(maxWidth) + TEXT_PAD_X),
    h: Math.max(
      fontSize + TEXT_PAD_Y,
      Math.ceil(lines.length * fontSize * TEXT_LINE_HEIGHT) + TEXT_PAD_Y
    )
  }
}

const buildTextGraphic = (meta: ElementMeta): Text =>
  new Text({
    x: 0,
    y: 0,
    width: meta.w,
    height: meta.h,
    text: meta.text ?? '',
    fontSize: meta.fontSize ?? DEFAULT_FONT_SIZE,
    fontFamily: TEXT_FONT_FAMILY,
    fontWeight: meta.bold ? 700 : 400,
    textAlign: meta.align ?? 'left',
    verticalAlign: 'top',
    fill: meta.color ?? COLOR.ink,
    hittable: false
  })

const updateTextElement = (meta: ElementMeta): void => {
  const { w, h } = measureTextSize(meta.text ?? '', meta.fontSize ?? DEFAULT_FONT_SIZE, meta.bold)
  meta.w = w
  meta.h = h
  const node = nodeMap.get(meta.id)
  if (node) {
    node.set({ x: meta.x, y: meta.y, width: w, height: h })
    node.removeAll(true)
    node.add(buildTextGraphic(meta))
  }
  if (meta.id === selectedId.value) syncOverlay(meta)
}

const appendElementGraphic = (box: Box, meta: ElementMeta): void => {
  const comp = COMPONENT_MAP.get(meta.componentId)
  if (!comp) return
  const { svg, color } = resolveComponentGraphic(comp, meta.state)
  box.add(buildSvgNode(svg, meta.w, meta.h, color))
}

const buildEllipseGraphic = (meta: ElementMeta): Ellipse =>
  new Ellipse({
    x: 0,
    y: 0,
    width: meta.w,
    height: meta.h,
    fill: meta.fill,
    stroke: meta.stroke,
    strokeWidth: meta.stroke ? (meta.strokeWidth ?? 1) : 0,
    hittable: false
  })

const buildPathGraphic = (meta: ElementMeta): Line =>
  new Line({
    points: meta.points ?? [],
    stroke: meta.stroke ?? SHAPE_STROKE,
    strokeWidth: meta.strokeWidth ?? SHAPE_STROKE_WIDTH,
    fill: meta.closed ? meta.fill : undefined,
    strokeCap: 'round',
    strokeJoin: 'round',
    hittable: false
  })

const rebuildElementGraphic = (meta: ElementMeta, node: Box): void => {
  if (meta.kind === 'component') {
    node.removeAll(true)
    appendElementGraphic(node, meta)
  } else if (meta.kind === 'ellipse') {
    node.removeAll(true)
    node.add(buildEllipseGraphic(meta))
  } else if (meta.kind === 'path') {
    node.removeAll(true)
    node.add(buildPathGraphic(meta))
  } else if (meta.kind === 'text') {
    node.removeAll(true)
    node.add(buildTextGraphic(meta))
  }
}

const buildElementNode = (meta: ElementMeta): Box => {
  if (meta.kind === 'text') {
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
    box.add(buildTextGraphic(meta))
    return box
  }
  if (meta.kind === 'rect') {
    return new Box({
      x: meta.x,
      y: meta.y,
      width: meta.w,
      height: meta.h,
      rotation: meta.rotation ?? 0,
      origin: 'center',
      fill: meta.fill,
      stroke: meta.stroke,
      strokeWidth: meta.stroke ? (meta.strokeWidth ?? 1) : 0,
      cornerRadius: meta.radius ?? 0,
      hitFill: 'all',
      data: { elId: meta.id }
    })
  }
  if (meta.kind === 'ellipse') {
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
    box.add(buildEllipseGraphic(meta))
    return box
  }
  if (meta.kind === 'path') {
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
    box.add(buildPathGraphic(meta))
    return box
  }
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
    resizeHandles.forEach((handle) => {
      handle.visible = false
    })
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
      cursor: 'grab',
      data: { rotateHandle: true }
    })
  }
  if (!resizeHandles.length) {
    resizeHandles = RESIZE_CORNERS.map(
      (corner) =>
        new Rect({
          fill: '#ffffff',
          stroke: '#4dabf7',
          strokeWidth: 1.5,
          cornerRadius: 2,
          data: { resizeHandle: true, corner }
        })
    )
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
  resizeHandles.forEach((handle, index) => {
    const corner = RESIZE_CORNERS[index]
    const p = getCornerPoint(el, corner, OVERLAY_MARGIN)
    handle.set({
      x: p.x - HANDLE_SIZE / 2,
      y: p.y - HANDLE_SIZE / 2,
      width: HANDLE_SIZE,
      height: HANDLE_SIZE,
      strokeWidth: 1.5 / s,
      cursor: getResizeCursor(corner, el.rotation ?? 0),
      visible: true
    })
    if (handle.parent) leafer?.remove(handle)
    leafer?.add(handle)
  })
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
  resizeHandles.forEach((handle, index) => {
    const corner = RESIZE_CORNERS[index]
    const p = getCornerPoint(el, corner, OVERLAY_MARGIN)
    handle.set({
      x: p.x - HANDLE_SIZE / 2,
      y: p.y - HANDLE_SIZE / 2,
      cursor: getResizeCursor(corner, el.rotation ?? 0)
    })
  })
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
  node.cursor = meta.dynamic ? 'pointer' : 'move'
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
  if (componentId === 'text') {
    addTextAt(centerX, centerY)
    return
  }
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
  activeTool.value = 'select'
}

const addTextAt = (centerX: number, centerY: number): void => {
  if (editingId.value) commitTextEdit()
  const fontSize = DEFAULT_FONT_SIZE
  const text = '文本'
  const { w, h } = measureTextSize(text, fontSize)
  const x = clamp(Math.round(centerX - w / 2), 0, CANVAS_W - w)
  const y = clamp(Math.round(centerY - h / 2), 0, CANVAS_H - h)
  const meta: ElementMeta = {
    id: `el-${++seq}`,
    componentId: 'text',
    kind: 'text',
    label: '文本',
    text,
    fontSize,
    color: COLOR.ink,
    x,
    y,
    w,
    h
  }
  addElement(meta, true)
  startTextEdit(meta)
  activeTool.value = 'select'
}

// ---------- 常规图形绘制 ----------

const removeDrawPreview = (): void => {
  if (drawPreview && leafer) {
    if (drawPreview.parent) leafer.remove(drawPreview)
  }
  drawPreview = null
}

const updateDrawPreview = (): void => {
  if (!leafer || !drawState) return
  const { tool, startX, startY, currentX, currentY, points } = drawState
  if (!drawPreview) {
    if (tool === 'rect') {
      drawPreview = new Rect({
        fill: 'transparent',
        stroke: SHAPE_STROKE,
        strokeWidth: 1.2,
        dashPattern: [4, 3],
        hittable: false
      })
    } else if (tool === 'circle' || tool === 'ellipse') {
      drawPreview = new Ellipse({
        fill: 'transparent',
        stroke: SHAPE_STROKE,
        strokeWidth: 1.2,
        dashPattern: [4, 3],
        hittable: false
      })
    } else {
      drawPreview = new Line({
        stroke: SHAPE_STROKE,
        strokeWidth: SHAPE_STROKE_WIDTH,
        strokeCap: 'round',
        strokeJoin: 'round',
        hittable: false
      })
    }
    leafer.add(drawPreview)
  }
  const x = Math.min(startX, currentX)
  const y = Math.min(startY, currentY)
  const w = Math.abs(currentX - startX)
  const h = Math.abs(currentY - startY)
  if (tool === 'rect') {
    drawPreview.set({ x, y, width: w, height: h })
  } else if (tool === 'circle') {
    const side = Math.min(w, h)
    const cx = currentX >= startX ? startX : startX - side
    const cy = currentY >= startY ? startY : startY - side
    drawPreview.set({ x: cx, y: cy, width: side, height: side })
  } else if (tool === 'ellipse') {
    drawPreview.set({ x, y, width: w, height: h })
  } else if (tool === 'line') {
    drawPreview.set({ points: [startX, startY, currentX, currentY] })
  } else if (tool === 'freehand') {
    drawPreview.set({ points })
  }
}

const createPathElement = (absPoints: number[], closed: boolean, label: string): void => {
  const xs: number[] = []
  const ys: number[] = []
  for (let i = 0; i < absPoints.length; i += 2) {
    xs.push(absPoints[i])
    ys.push(absPoints[i + 1])
  }
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const x = Math.round(minX - HIT_PAD)
  const y = Math.round(minY - HIT_PAD)
  const w = Math.max(1, Math.round(maxX - minX + HIT_PAD * 2))
  const h = Math.max(1, Math.round(maxY - minY + HIT_PAD * 2))
  const localPoints = absPoints.map(
    (value, i) => Math.round((i % 2 === 0 ? value - x : value - y) * 10) / 10
  )
  if (closed) localPoints.push(localPoints[0], localPoints[1])
  addElement(
    {
      id: `el-${++seq}`,
      componentId: 'path',
      kind: 'path',
      label,
      x,
      y,
      w,
      h,
      points: localPoints,
      closed,
      stroke: SHAPE_STROKE,
      strokeWidth: SHAPE_STROKE_WIDTH,
      fill: closed ? SHAPE_FILL : undefined
    },
    true
  )
}

const beginDraw = (tool: string, px: number, py: number): void => {
  if (drawState) finishDraw()
  drawState = {
    tool,
    startX: px,
    startY: py,
    currentX: px,
    currentY: py,
    points: [px, py]
  }
  updateDrawPreview()
}

const finishDraw = (): void => {
  if (!drawState) return
  const { tool, startX, startY, currentX, currentY, points } = drawState
  drawState = null
  removeDrawPreview()
  const dx = currentX - startX
  const dy = currentY - startY
  if (tool === 'freehand') {
    if (points.length < 6) return
    createPathElement(points, false, '自由绘制')
    activeTool.value = 'select'
    return
  }
  if (tool === 'line') {
    if (Math.hypot(dx, dy) < MIN_SHAPE_SIZE) return
    createPathElement([startX, startY, currentX, currentY], false, '直线')
    activeTool.value = 'select'
    return
  }
  if (tool === 'rect') {
    const w = Math.abs(dx)
    const h = Math.abs(dy)
    if (w < MIN_SHAPE_SIZE || h < MIN_SHAPE_SIZE) return
    addElement(
      {
        id: `el-${++seq}`,
        componentId: 'rect',
        kind: 'rect',
        label: '矩形',
        x: Math.round(Math.min(startX, currentX)),
        y: Math.round(Math.min(startY, currentY)),
        w: Math.round(w),
        h: Math.round(h),
        fill: SHAPE_FILL,
        stroke: SHAPE_STROKE,
        strokeWidth: SHAPE_STROKE_WIDTH
      },
      true
    )
    activeTool.value = 'select'
    return
  }
  if (tool === 'circle') {
    const side = Math.min(Math.abs(dx), Math.abs(dy))
    if (side < MIN_SHAPE_SIZE) return
    const x = dx >= 0 ? startX : startX - side
    const y = dy >= 0 ? startY : startY - side
    addElement(
      {
        id: `el-${++seq}`,
        componentId: 'ellipse',
        kind: 'ellipse',
        label: '圆形',
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(side),
        h: Math.round(side),
        fill: SHAPE_FILL,
        stroke: SHAPE_STROKE,
        strokeWidth: SHAPE_STROKE_WIDTH
      },
      true
    )
    activeTool.value = 'select'
    return
  }
  if (tool === 'ellipse') {
    const w = Math.abs(dx)
    const h = Math.abs(dy)
    if (w < MIN_SHAPE_SIZE || h < MIN_SHAPE_SIZE) return
    addElement(
      {
        id: `el-${++seq}`,
        componentId: 'ellipse',
        kind: 'ellipse',
        label: '椭圆',
        x: Math.round(Math.min(startX, currentX)),
        y: Math.round(Math.min(startY, currentY)),
        w: Math.round(w),
        h: Math.round(h),
        fill: SHAPE_FILL,
        stroke: SHAPE_STROKE,
        strokeWidth: SHAPE_STROKE_WIDTH
      },
      true
    )
    activeTool.value = 'select'
  }
}

const removePolygonPreview = (): void => {
  if (polygonPreview && leafer) {
    if (polygonPreview.parent) leafer.remove(polygonPreview)
  }
  polygonPreview = null
}

const updatePolygonPreview = (cursorX?: number, cursorY?: number): void => {
  if (!leafer) return
  if (!polygonPoints.length) {
    removePolygonPreview()
    return
  }
  const pts = [...polygonPoints]
  if (cursorX !== undefined && cursorY !== undefined) pts.push(cursorX, cursorY)
  if (!polygonPreview) {
    polygonPreview = new Line({
      stroke: SHAPE_STROKE,
      strokeWidth: 1.2,
      dashPattern: [4, 3],
      strokeCap: 'round',
      strokeJoin: 'round',
      hittable: false
    })
    leafer.add(polygonPreview)
  }
  polygonPreview.set({ points: pts })
}

const finishPolygon = (): void => {
  const pts = [...polygonPoints]
  polygonPoints = []
  removePolygonPreview()
  if (pts.length < 6) return
  createPathElement(pts, true, '多边形')
  activeTool.value = 'select'
}

const cancelPolygon = (): void => {
  polygonPoints = []
  removePolygonPreview()
}

const handlePolygonPointerDown = (px: number, py: number): void => {
  if (polygonPoints.length >= 6) {
    const fx = polygonPoints[0]
    const fy = polygonPoints[1]
    if (Math.hypot(px - fx, py - fy) <= 10) {
      finishPolygon()
      return
    }
  }
  if (polygonPoints.length >= 2) {
    const lx = polygonPoints[polygonPoints.length - 2]
    const ly = polygonPoints[polygonPoints.length - 1]
    if (Math.hypot(px - lx, py - ly) < 3) return
  }
  polygonPoints.push(px, py)
  updatePolygonPreview(px, py)
}

const cancelDrawing = (): void => {
  drawState = null
  removeDrawPreview()
  cancelPolygon()
}

// ---------- 文本编辑 ----------

const startTextEdit = (meta: ElementMeta): void => {
  if (meta.kind !== 'text') return
  if (editingId.value && editingId.value !== meta.id) commitTextEdit()
  editingOriginal = meta.text ?? ''
  editingId.value = meta.id
  editingText.value = meta.text ?? ''
  const node = nodeMap.get(meta.id)
  if (node) node.visible = false
  nextTick(() => {
    editorRef.value?.focus()
    editorRef.value?.select()
  })
}

const handleEditorInput = (e: Event): void => {
  const meta = editingMeta.value
  if (!meta) return
  const value = (e.target as HTMLTextAreaElement).value
  editingText.value = value
  meta.text = value
  updateTextElement(meta)
}

const cancelTextEdit = (): void => {
  const meta = editingMeta.value
  if (!meta) return
  meta.text = editingOriginal
  updateTextElement(meta)
  const node = nodeMap.get(meta.id)
  if (node) node.visible = true
  editingId.value = null
}

const commitTextEdit = (): void => {
  const meta = editingMeta.value
  if (!meta) return
  const id = meta.id
  const node = nodeMap.get(id)
  if (node) node.visible = true
  editingId.value = null
  const text = editingText.value
  if (!text.trim()) {
    removeElementById(id)
    emitElements()
    return
  }
  meta.text = text
  updateTextElement(meta)
  emitElements()
}

const handleEditorBlur = (e: FocusEvent): void => {
  const id = (e.target as HTMLTextAreaElement).dataset.elId
  if (!id || id !== editingId.value) return
  commitTextEdit()
}

const handleEditorKeydown = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    cancelTextEdit()
    return
  }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    commitTextEdit()
  }
}

const updateSelectedText = (text: string): void => {
  const meta = elements.value.find((el) => el.id === selectedId.value)
  if (!meta || meta.kind !== 'text') return
  meta.text = text
  if (editingId.value === meta.id) editingText.value = text
  updateTextElement(meta)
  emitElements()
}

const changeSelectedFontSize = (delta: number): void => {
  const meta = elements.value.find((el) => el.id === selectedId.value)
  if (!meta || meta.kind !== 'text') return
  const current = meta.fontSize ?? DEFAULT_FONT_SIZE
  const next = clamp(current + delta, 8, 72)
  if (next === current) return
  meta.fontSize = next
  updateTextElement(meta)
  emitElements()
}

// ---------- 导出 PNG ----------

const exportPng = async (): Promise<void> => {
  if (!leafer) return
  if (editingId.value) commitTextEdit()
  cancelDrawing()
  const prevOverlay = overlay?.visible ?? false
  const prevHandle = overlayHandle?.visible ?? false
  const prevResizeHandles = resizeHandles.map((handle) => handle.visible)
  if (overlay) overlay.visible = false
  if (overlayHandle) overlayHandle.visible = false
  resizeHandles.forEach((handle) => {
    handle.visible = false
  })
  leafer.forceRender(undefined, true)
  try {
    const source = (leafer.canvas?.view ??
      leaferContainerRef.value?.querySelector('canvas')) as HTMLCanvasElement | null
    if (!source) throw new Error('未找到画布')
    const out = document.createElement('canvas')
    out.width = source.width
    out.height = source.height
    const ctx = out.getContext('2d')
    if (!ctx) throw new Error('无法创建导出画布')
    const ratio = Math.min(source.width / CANVAS_W, source.height / CANVAS_H) || 1
    ctx.fillStyle = '#101318'
    ctx.fillRect(0, 0, out.width, out.height)
    const step = 20 * ratio
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)'
    for (let y = 0; y < out.height; y += step) {
      for (let x = 0; x < out.width; x += step) {
        ctx.beginPath()
        ctx.arc(x, y, Math.max(1, ratio), 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.drawImage(source, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('生成 PNG 失败')
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'pv-subarray.png'
    link.click()
    URL.revokeObjectURL(url)
  } catch (error) {
    window.alert(`导出 PNG 失败：${error instanceof Error ? error.message : String(error)}`)
  } finally {
    if (overlay) overlay.visible = prevOverlay
    if (overlayHandle) overlayHandle.visible = prevHandle
    resizeHandles.forEach((handle, index) => {
      handle.visible = prevResizeHandles[index] ?? false
    })
    leafer?.forceRender(undefined, true)
  }
}

// ---------- JSON 导入 ----------

const normalizeImportedElement = (raw: unknown, index: number): ElementMeta | null => {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Partial<ElementMeta>
  const kind =
    data.kind === 'text' || data.kind === 'rect' || data.kind === 'ellipse' || data.kind === 'path'
      ? data.kind
      : 'component'
  const x = Number(data.x)
  const y = Number(data.y)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  const id = typeof data.id === 'string' && data.id ? data.id : `import-${index}-${++seq}`
  const fallbackComponentId =
    kind === 'text' ? 'text' : kind === 'ellipse' ? 'ellipse' : kind === 'path' ? 'path' : 'rect'
  const base: ElementMeta = {
    id,
    componentId: typeof data.componentId === 'string' ? data.componentId : fallbackComponentId,
    label: typeof data.label === 'string' ? data.label : '元件',
    x: Math.round(x),
    y: Math.round(y),
    w: Number.isFinite(Number(data.w)) ? Math.max(1, Math.round(Number(data.w))) : 48,
    h: Number.isFinite(Number(data.h)) ? Math.max(1, Math.round(Number(data.h))) : 48,
    varName: typeof data.varName === 'string' ? data.varName : undefined,
    state: typeof data.state === 'number' ? data.state : undefined,
    dynamic:
      data.dynamic === 'switch' || data.dynamic === 'inverter' || data.dynamic === 'flow'
        ? data.dynamic
        : undefined,
    rotation: typeof data.rotation === 'number' ? data.rotation : undefined,
    kind
  }
  if (kind === 'text') {
    const fontSize = Number.isFinite(Number(data.fontSize))
      ? Math.max(8, Math.round(Number(data.fontSize)))
      : DEFAULT_FONT_SIZE
    const text = typeof data.text === 'string' ? data.text : ''
    const { w, h } = measureTextSize(text, fontSize, !!data.bold)
    return {
      ...base,
      componentId: 'text',
      text,
      fontSize,
      color: typeof data.color === 'string' ? data.color : COLOR.ink,
      bold: !!data.bold,
      align: data.align === 'center' || data.align === 'right' ? data.align : 'left',
      w,
      h
    }
  }
  if (kind === 'rect') {
    return {
      ...base,
      componentId: 'rect',
      fill: typeof data.fill === 'string' ? data.fill : undefined,
      stroke: typeof data.stroke === 'string' ? data.stroke : undefined,
      strokeWidth: typeof data.strokeWidth === 'number' ? data.strokeWidth : undefined,
      radius: typeof data.radius === 'number' ? data.radius : undefined
    }
  }
  if (kind === 'ellipse') {
    return {
      ...base,
      componentId: 'ellipse',
      fill: typeof data.fill === 'string' ? data.fill : SHAPE_FILL,
      stroke: typeof data.stroke === 'string' ? data.stroke : SHAPE_STROKE,
      strokeWidth: typeof data.strokeWidth === 'number' ? data.strokeWidth : SHAPE_STROKE_WIDTH
    }
  }
  if (kind === 'path') {
    const points = Array.isArray(data.points)
      ? data.points.filter(
          (value): value is number => typeof value === 'number' && Number.isFinite(value)
        )
      : []
    if (points.length < 4) return null
    return {
      ...base,
      componentId: 'path',
      points,
      closed: !!data.closed,
      fill: typeof data.fill === 'string' ? data.fill : undefined,
      stroke: typeof data.stroke === 'string' ? data.stroke : SHAPE_STROKE,
      strokeWidth: typeof data.strokeWidth === 'number' ? data.strokeWidth : SHAPE_STROKE_WIDTH
    }
  }
  if (!COMPONENT_MAP.has(base.componentId)) return null
  return base
}

const loadElements = (list: ElementMeta[]): void => {
  if (!leafer || !elementLayer) return
  cancelDrawing()
  editingId.value = null
  dragging = null
  rotating = null
  resizing = null
  elementLayer.removeAll(true)
  nodeMap.clear()
  elements.value = []
  setSelectedId(null)
  const normalized = list
    .map((item, index) => normalizeImportedElement(item, index))
    .filter((item): item is ElementMeta => item !== null)
  const seen = new Set<string>()
  normalized.forEach((meta) => {
    const match = /^el-(\d+)$/.exec(meta.id)
    if (match) seq = Math.max(seq, Number(match[1]))
    if (seen.has(meta.id)) meta.id = `${meta.id}-${++seq}`
    seen.add(meta.id)
    addElement(meta)
  })
  setSelectedId(null)
  refreshOverlay()
  emitElements()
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

const getResizeCorner = (target: unknown): ResizeCorner | null => {
  let current = target as (IUI & { parent?: IUI | null }) | null | undefined
  while (current && current !== leafer) {
    if (current.data?.resizeHandle) {
      const corner = current.data?.corner
      if (corner === 'nw' || corner === 'ne' || corner === 'se' || corner === 'sw') {
        return corner
      }
    }
    current = current.parent as (IUI & { parent?: IUI | null }) | null | undefined
  }
  return null
}

type ResizeCursor = 'ew-resize' | 'ns-resize' | 'nwse-resize' | 'nesw-resize'

const getResizeCursor = (corner: ResizeCorner, rotation: number): ResizeCursor => {
  const rad = ((rotation ?? 0) * Math.PI) / 180
  const lx = corner.includes('e') ? 1 : -1
  const ly = corner.includes('s') ? 1 : -1
  const sx = lx * Math.cos(rad) - ly * Math.sin(rad)
  const sy = lx * Math.sin(rad) + ly * Math.cos(rad)
  let angle = (Math.atan2(sy, sx) * 180) / Math.PI
  angle = ((angle % 180) + 180) % 180
  if (angle < 22.5 || angle >= 157.5) return 'ew-resize'
  if (angle < 67.5) return 'nwse-resize'
  if (angle < 112.5) return 'ns-resize'
  return 'nesw-resize'
}

const applyResize = (state: ResizeState, px: number, py: number): void => {
  const { meta, node, corner, anchorX, anchorY, startW, startH, startFontSize, startPoints } = state
  const rad = ((meta.rotation ?? 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const dx = px - anchorX
  const dy = py - anchorY
  const lx = dx * cos + dy * sin
  const ly = -dx * sin + dy * cos
  const dirX = corner.includes('e') ? 1 : -1
  const dirY = corner.includes('s') ? 1 : -1
  let nextW = Math.max(MIN_SHAPE_SIZE, lx * dirX)
  let nextH = Math.max(MIN_SHAPE_SIZE, ly * dirY)

  if (meta.kind === 'text') {
    const ratio = Math.max(nextW / startW, nextH / startH)
    const fontSize = clamp(Math.round(startFontSize * ratio), MIN_FONT_SIZE, MAX_FONT_SIZE)
    meta.fontSize = fontSize
    const measured = measureTextSize(meta.text ?? '', fontSize, meta.bold)
    nextW = measured.w
    nextH = measured.h
  } else if (meta.kind === 'ellipse' && meta.label === '圆形') {
    const side = Math.max(nextW, nextH)
    nextW = side
    nextH = side
  }

  const w = Math.max(MIN_SHAPE_SIZE, Math.round(nextW))
  const h = Math.max(MIN_SHAPE_SIZE, Math.round(nextH))
  const cx = anchorX + cos * dirX * (w / 2) - sin * dirY * (h / 2)
  const cy = anchorY + sin * dirX * (w / 2) + cos * dirY * (h / 2)
  const x = Math.round((cx - w / 2) * 10) / 10
  const y = Math.round((cy - h / 2) * 10) / 10

  if (meta.kind === 'path') {
    const sx = w / startW
    const sy = h / startH
    meta.points = startPoints.map(
      (value, index) => Math.round((index % 2 === 0 ? value * sx : value * sy) * 10) / 10
    )
  }
  meta.x = x
  meta.y = y
  meta.w = w
  meta.h = h
  node.set({ x, y, width: w, height: h })
  rebuildElementGraphic(meta, node)
  if (w !== Math.round(startW) || h !== Math.round(startH)) state.moved = true
  syncOverlay(meta)
}

const handleLeaferPointerDown = (e: IPointerEvent): void => {
  if (e.spaceKey) return
  if (editingId.value) commitTextEdit()
  const px = e.x
  const py = e.y

  if (activeTool.value !== 'select') {
    if (activeTool.value === 'polygon') {
      handlePolygonPointerDown(px, py)
    } else if (DRAW_TOOL_IDS.has(activeTool.value)) {
      beginDraw(activeTool.value, px, py)
    } else {
      addComponentAt(activeTool.value, px, py)
    }
    return
  }

  if (isRotateHandle(e.target)) {
    const el = elements.value.find((item) => item.id === selectedId.value)
    const node = el ? nodeMap.get(el.id) : null
    if (!el || !node) return
    dragging = null
    resizing = null
    overlayHandle?.set({ cursor: 'grabbing' })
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

  const corner = getResizeCorner(e.target)
  if (corner) {
    const el = elements.value.find((item) => item.id === selectedId.value)
    const node = el ? nodeMap.get(el.id) : null
    if (!el || !node) return
    dragging = null
    rotating = null
    const anchor = getCornerPoint(el, oppositeCorner(corner))
    resizing = {
      meta: el,
      node,
      corner,
      anchorX: anchor.x,
      anchorY: anchor.y,
      startW: el.w,
      startH: el.h,
      startFontSize: el.fontSize ?? DEFAULT_FONT_SIZE,
      startPoints: el.points ? [...el.points] : [],
      moved: false
    }
    return
  }

  const meta = findElementMeta(e.target)
  if (!meta) {
    resizing = null
    setSelectedId(null)
    refreshOverlay()
    return
  }

  resizing = null
  setSelectedId(meta.id)
  refreshOverlay()
  const node = nodeMap.get(meta.id)
  if (node) {
    node.set({ cursor: 'grabbing' })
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

const handleLeaferDoubleClick = (e: IPointerEvent): void => {
  if (activeTool.value === 'polygon') {
    finishPolygon()
    return
  }
  if (activeTool.value !== 'select') return
  const meta = findElementMeta(e.target)
  if (!meta || meta.kind !== 'text') return
  setSelectedId(meta.id)
  refreshOverlay()
  startTextEdit(meta)
}

const handleLeaferPointerMove = (e: IPointerEvent): void => {
  if (drawState) {
    drawState.currentX = e.x
    drawState.currentY = e.y
    if (drawState.tool === 'freehand') {
      const pts = drawState.points
      const lastX = pts[pts.length - 2]
      const lastY = pts[pts.length - 1]
      if (Math.hypot(e.x - lastX, e.y - lastY) >= FREEHAND_MIN_DIST) {
        pts.push(e.x, e.y)
      }
    }
    updateDrawPreview()
    return
  }
  if (activeTool.value === 'polygon' && polygonPoints.length) {
    updatePolygonPreview(e.x, e.y)
    return
  }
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
  if (resizing) {
    applyResize(resizing, e.x, e.y)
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
  if (drawState) {
    finishDraw()
    return
  }
  if (rotating) {
    rotating = null
    emitElements()
    overlayHandle?.set({ cursor: 'grab' })
    return
  }
  if (resizing) {
    const current = resizing
    resizing = null
    if (current.moved) emitElements()
    return
  }
  if (!dragging) return
  const current = dragging
  dragging = null
  current.node.set({ cursor: current.meta.dynamic ? 'pointer' : 'move' })
  if (!current.moved) {
    if (current.meta.dynamic) toggleState(current.meta)
  } else {
    emitElements()
  }
}

const removeElementById = (id: string): void => {
  const node = nodeMap.get(id)
  if (node && elementLayer) elementLayer.remove(node, true)
  nodeMap.delete(id)
  elements.value = elements.value.filter((el) => el.id !== id)
  if (selectedId.value === id) setSelectedId(null)
  refreshOverlay()
}

const removeSelected = (): void => {
  const id = selectedId.value
  if (!id) return
  if (editingId.value === id) editingId.value = null
  removeElementById(id)
  emitElements()
}

const clearCanvas = (): void => {
  cancelDrawing()
  if (elementLayer) elementLayer.removeAll(true)
  nodeMap.clear()
  editingId.value = null
  elements.value = []
  emitElements()
  setSelectedId(null)
  dragging = null
  resizing = null
  refreshOverlay()
}

const loadTemplate = (): void => {
  if (!leafer || !elementLayer) return
  clearCanvas()
  buildPvTemplate().forEach((part) => {
    const x = Math.round(part.x + TEMPLATE_X)
    const y = Math.round(part.y + TEMPLATE_Y)
    if (part.kind === 'text') {
      const fontSize = part.fontSize ?? 12
      const { w, h } = measureTextSize(part.text ?? '', fontSize, part.bold)
      addElement({
        id: `tpl-${++seq}`,
        componentId: 'text',
        kind: 'text',
        label: part.label,
        text: part.text,
        fontSize,
        color: part.color,
        bold: part.bold,
        align: part.align,
        x: part.align === 'center' ? Math.round(x - w / 2) : x,
        y,
        w,
        h
      })
    } else if (part.kind === 'rect') {
      addElement({
        id: `tpl-${++seq}`,
        componentId: 'rect',
        kind: 'rect',
        label: part.label,
        fill: part.fill,
        stroke: part.stroke,
        strokeWidth: part.strokeWidth,
        radius: part.radius,
        x,
        y,
        w: part.w,
        h: part.h
      })
    } else if (part.kind === 'path') {
      addElement({
        id: `tpl-${++seq}`,
        componentId: 'path',
        kind: 'path',
        label: part.label,
        points: part.points,
        closed: part.closed,
        stroke: part.stroke,
        strokeWidth: part.strokeWidth,
        fill: part.fill,
        x,
        y,
        w: part.w,
        h: part.h
      })
    } else {
      addElement({
        id: `tpl-${part.varName ?? `c${++seq}`}`,
        componentId: part.componentId,
        label: part.label,
        varName: part.varName,
        x,
        y,
        w: part.w,
        h: part.h,
        state: part.state,
        dynamic: part.dynamic,
        rotation: part.rotation
      })
    }
  })
  setSelectedId(null)
  refreshOverlay()
}

const handleKeyDown = (e: KeyboardEvent): void => {
  const target = e.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  ) {
    return
  }
  if (e.key === 'Enter' && activeTool.value === 'polygon' && polygonPoints.length >= 6) {
    e.preventDefault()
    finishPolygon()
    return
  }
  if (e.key === 'Escape') {
    cancelDrawing()
    activeTool.value = 'select'
    setSelectedId(null)
    refreshOverlay()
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
  elementLayer = new Group()
  leafer.add(elementLayer)
  leafer.on('pointer.down', handleLeaferPointerDown)
  leafer.on('pointer.move', handleLeaferPointerMove)
  leafer.on('pointer.up', handleLeaferPointerUp)
  leafer.on('double_click', handleLeaferDoubleClick)
}

watch(
  () => props.tool,
  (tool) => {
    cancelDrawing()
    resizing = null
    if (tool === 'select') return
    if (editingId.value) commitTextEdit()
    setSelectedId(null)
    refreshOverlay()
  }
)

watch(scale, (s) => {
  if (!overlay || !overlay.visible) return
  const k = s || 1
  overlay.set({ strokeWidth: 1.5 / k, dashPattern: [6 / k, 4 / k] })
  overlayHandle?.set({ strokeWidth: 1.5 / k })
  resizeHandles.forEach((handle) => {
    handle.set({ strokeWidth: 1.5 / k })
  })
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
  cancelDrawing()
  resizeObserver?.disconnect()
  resizeObserver = null
  if (leafer) {
    leafer.destroy(true)
    leafer = null
  }
  elementLayer = null
  overlay = null
  overlayHandle = null
  resizeHandles = []
  dragging = null
  rotating = null
  resizing = null
  editingId.value = null
  nodeMap.clear()
})

defineExpose({
  rotateSelected,
  removeSelected,
  clearCanvas,
  loadTemplate,
  updateSelectedText,
  changeSelectedFontSize,
  loadElements,
  exportPng
})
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

.leafer-view {
  width: 100%;
  height: 100%;
}

.text-editor {
  position: absolute;
  z-index: 30;
  box-sizing: border-box;
  margin: 0;
  padding: 2px 2px;
  border: 1.5px solid #4dabf7;
  border-radius: 3px;
  outline: none;
  resize: none;
  overflow: hidden;
  background: rgba(16, 19, 24, 0.92);
  font-family: 'Microsoft YaHei', 'SimHei', sans-serif;
  caret-color: #4dabf7;
  white-space: pre;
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
