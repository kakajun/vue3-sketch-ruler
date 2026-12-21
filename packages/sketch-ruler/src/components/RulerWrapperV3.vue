<template>
  <div :class="containerClass">
    <canvas ref="canvasRef" class="ruler" :style="rulerStyle" @mousedown.stop="handlePointerDown" />
    <!-- 拖拽创建参考线预览 -->
    <div
      v-if="isCreatingLine"
      class="preview-line"
      :style="previewStyle"
    >
      <span class="preview-label">{{ Math.round(previewWorldPos) }}</span>
    </div>
    <div v-show="showReferLine && !renderLinesInCanvas" class="lines">
      <div
        v-for="line in lines"
        :key="line.id"
        class="line"
        :class="{ active: activeLineId === line.id }"
        :style="lineStyle(line)"
        @mouseenter.stop="handleLineEnter(line)"
        @mouseleave.stop="handleLineLeave"
        @mousedown.stop="handleLineMouseDown(line, $event)"
      >
        <span v-if="!line.locked" class="line-label">
          {{ lineLabelText(line) }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted, toRef } from 'vue'
import type { CSSProperties } from 'vue'
import type { RulerPalette } from '../state/ruler-context'
import type { GuideLine } from '../state/ruler-context'
import { useRulerScale } from '../composables/useRulerScale'
import { Canvas2DRenderer } from '@sketch-ruler/canvas'
import { getTickConfig } from '@sketch-ruler/core'

interface Props {
  vertical: boolean
  width: number
  height: number
  thick: number
  scale: number
  offset: { x: number; y: number }
  lines: GuideLine[]
  palette: RulerPalette
  showReferLine: boolean
  /** 参考线是否由外部 Canvas 统一绘制（M2 性能优化） */
  renderLinesInCanvas?: boolean
  /** 阴影起始位置（世界坐标） */
  shadowStart?: number
  /** 阴影长度（世界坐标） */
  shadowLength?: number
  /** 画布尺寸（世界坐标），用于过滤超出范围的标注 */
  canvasSize?: number
  /** 是否显示次刻度线，默认 false */
  showMinorTicks?: boolean
  /** 画布宽度（世界坐标），用于参考线越界检测 */
  canvasWidth?: number
  /** 画布高度（世界坐标），用于参考线越界检测 */
  canvasHeight?: number
  /** 参考线拖出画布时显示的删除提示文案 */
  deleteLabel?: string
  /** 是否全局锁定参考线 */
  lockLine?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  renderLinesInCanvas: false,
  canvasWidth: 1000,
  canvasHeight: 1000,
  deleteLabel: '放开删除',
  lockLine: false
})
const emit = defineEmits(['addLine', 'updateLine', 'deleteLine'])

const canvasRef = ref<HTMLCanvasElement | null>(null)
const ratio = ref(typeof window !== 'undefined' ? window.devicePixelRatio : 1)

const containerClass = computed(() => (props.vertical ? 'v-container' : 'h-container'))

const rulerStyle = computed(() => ({
  width: props.width + 'px',
  height: props.height + 'px',
  cursor: props.lockLine ? 'default' : props.vertical ? 'ew-resize' : 'ns-resize',
  [props.vertical ? 'borderRight' : 'borderBottom']: `1px solid ${props.palette.borderColor}`
}))

// === 已存在参考线交互 ===
const activeLineId = ref<string | null>(null)
const draggingLinePos = ref<number | null>(null)

// 当前方向主轴的世界坐标 → 标尺容器屏幕坐标
const toScreenPos = (worldPos: number): number =>
  worldPos * props.scale + (props.vertical ? props.offset.x : props.offset.y)
const isOutOfCanvas = (pos: number): boolean =>
  pos < 0 || pos > (props.vertical ? props.canvasWidth : props.canvasHeight)
const isOverRuler = (screenPos: number): boolean => screenPos <= props.thick
// 吸附到最近主刻度（基于当前缩放级别的刻度间隔，不依赖可见刻度数组）
const snapToTick = (pos: number): number => {
  const snapThreshold = 10 / props.scale
  const interval = getTickConfig(props.scale).interval
  const gridPos = Math.round(pos / interval) * interval
  return Math.abs(pos - gridPos) < snapThreshold ? gridPos : pos
}
// 参考线/预览线的方向无关样式
const axisStyle = (pos: number, crossSize: string, extra: CSSProperties = {}): CSSProperties => {
  const border = `1px ${props.palette.guideLineStyle ?? 'dashed'} ${props.palette.guideLineColor}`
  return props.vertical
    ? { left: `${pos}px`, top: 0, height: crossSize, width: '1px', borderLeft: border, ...extra }
    : { top: `${pos}px`, left: 0, width: crossSize, height: '1px', borderBottom: border, ...extra }
}
// 拖拽期间挂在 document 上的监听统一由 AbortController 管理，组件卸载时可一次性清理
let dragAbort: AbortController | null = null
function beginDrag(): AbortSignal {
  dragAbort?.abort()
  dragAbort = new AbortController()
  return dragAbort.signal
}
function endDrag(): void {
  dragAbort?.abort()
  dragAbort = null
}
function startDocDrag(onMove: (e: MouseEvent) => void, onUp: () => void): void {
  const signal = beginDrag()
  document.addEventListener('mousemove', onMove, { signal })
  document.addEventListener('mouseup', onUp, { signal })
}

// 缩放期间临时禁用参考线交互，防止滚轮事件被参考线拦截导致页面缩放
const isInScale = ref(false)
let scaleTimer: ReturnType<typeof setTimeout> | null = null
const deactivateAfterDelay = (): void => {
  if (scaleTimer) clearTimeout(scaleTimer)
  // wheel 已由根元素兜底转发，线条不再拦截滚轮；这里只需覆盖连续滚轮的帧间隔，
  // 原 1000ms 会导致缩放后 1 秒内无法拖拽参考线
  scaleTimer = setTimeout(() => {
    isInScale.value = false
    scaleTimer = null
  }, 150)
}

watch(
  () => props.scale,
  () => {
    isInScale.value = true
    deactivateAfterDelay()
  }
)

function handleLineEnter(line: GuideLine): void {
  if (line.locked || props.lockLine) return
  activeLineId.value = line.id
}

function handleLineLeave(): void {
  activeLineId.value = null
}

function lineLabelText(line: GuideLine): string {
  if (activeLineId.value === line.id && draggingLinePos.value !== null) {
    const pos = draggingLinePos.value
    if (isOutOfCanvas(pos) || isOverRuler(toScreenPos(pos))) {
      return props.deleteLabel
    }
  }
  return String(Math.round(line.position))
}

function handleLineMouseDown(line: GuideLine, e: MouseEvent): void {
  if (line.locked || props.lockLine) return
  e.preventDefault()
  activeLineId.value = line.id
  draggingLinePos.value = line.position
  const rect = canvasRef.value?.getBoundingClientRect()
  if (!rect) return

  const startMouse = props.vertical ? e.clientX - rect.left : e.clientY - rect.top
  const startPos = line.position
  let shouldDelete = false

  const onMove = (moveEvent: MouseEvent) => {
    const currentMouse = props.vertical
      ? moveEvent.clientX - rect.left
      : moveEvent.clientY - rect.top
    const newPos = snapToTick(startPos + (currentMouse - startMouse) / props.scale)

    // 越界/拖回标尺区域时，等鼠标放开时再删除；位置始终更新，让线可以跟随鼠标移出画布
    shouldDelete = isOutOfCanvas(newPos) || isOverRuler(toScreenPos(newPos))
    draggingLinePos.value = newPos

    emit('updateLine', line.id, Math.round(newPos))
  }

  const onUp = () => {
    if (shouldDelete) {
      emit('deleteLine', line.id)
    }
    endDrag()
    activeLineId.value = null
    draggingLinePos.value = null
  }

  startDocDrag(onMove, onUp)
}

// === M3 W12: 拖拽创建参考线 + 吸附预览 ===
const isCreatingLine = ref(false)
const previewScreenPos = ref(0)
const previewWorldPos = ref(0)

const previewStyle = computed(() => axisStyle(previewScreenPos.value, '100%'))

function handlePointerDown(e: MouseEvent): void {
  if (props.lockLine) return
  // 仅在标尺区域（非刻度标签区域）触发
  isCreatingLine.value = true
  updatePreview(e)

  const onMove = (moveEvent: MouseEvent) => {
    updatePreview(moveEvent)
  }

  const onUp = () => {
    endDrag()

    if (isCreatingLine.value) {
      // 如果拖拽距离很小（< 3px），视为点击直接创建；否则按最终位置创建
      const worldPos = previewWorldPos.value
      if (!isOutOfCanvas(worldPos) && !isOverRuler(previewScreenPos.value)) {
        emit('addLine', {
          orientation: props.vertical ? 'v' : 'h',
          position: Math.round(worldPos),
          visible: true,
          locked: false
        })
      }
    }

    isCreatingLine.value = false
  }

  startDocDrag(onMove, onUp)
}

function updatePreview(e: MouseEvent): void {
  const rect = canvasRef.value?.getBoundingClientRect()
  if (!rect) return

  const screenPos = props.vertical ? e.clientX - rect.left : e.clientY - rect.top

  // 参考线创建需要另一方向的 offset（水平标尺创建水平线需 Y 偏移，垂直标尺创建垂直线需 X 偏移）
  const canvasOffset = props.vertical ? props.offset.x : props.offset.y
  const worldPos = snapToTick((screenPos - canvasOffset) / props.scale)

  // 转回标尺容器坐标系，让预览线跟随鼠标/吸附位置
  previewScreenPos.value = worldPos * props.scale + canvasOffset
  previewWorldPos.value = worldPos
}

const lineStyle = (line: GuideLine): CSSProperties => {
  const locked = line.locked || props.lockLine
  const cursor = locked ? 'default' : props.vertical ? 'ew-resize' : 'ns-resize'
  const pointerEvents: 'auto' | 'none' = locked || isInScale.value ? 'none' : 'auto'
  return axisStyle(toScreenPos(line.position), props.vertical ? '100vh' : '100vw', {
    cursor,
    pointerEvents
  })
}

// === 接入 useRulerScale + Canvas2DRenderer ===
const viewportSize = computed(() => ({
  width: props.width,
  height: props.height
}))

const canvasSizeRef = computed(() => props.canvasSize ?? Infinity)
const showMinorTicksRef = computed(() => props.showMinorTicks ?? false)

const { ticks } = useRulerScale({
  thick: props.thick,
  viewportSize,
  scale: toRef(props, 'scale'),
  offset: toRef(props, 'offset'),
  vertical: props.vertical,
  canvasSize: canvasSizeRef,
  showMinorTicks: showMinorTicksRef
})

const renderer = new Canvas2DRenderer()

function drawRuler(): void {
  const canvas = canvasRef.value
  if (!canvas) return

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = ratio.value
  // 尺寸未变时不重设 canvas.width/height，避免重分配后备存储并清空画布
  const targetWidth = Math.round(props.width * dpr)
  const targetHeight = Math.round(props.height * dpr)
  if (canvas.width !== targetWidth) canvas.width = targetWidth
  if (canvas.height !== targetHeight) canvas.height = targetHeight

  renderer.render(
    ctx,
    [
      {
        type: 'ruler',
        marks: ticks.value,
        vertical: props.vertical,
        thick: props.thick,
        width: props.width,
        height: props.height,
        ratio: dpr,
        palette: props.palette,
        shadowStart: props.shadowStart,
        shadowLength: props.shadowLength,
        showShadowText: true,
        canvasSize: props.canvasSize
      }
    ],
    {
      x: 0,
      y: 0,
      width: props.width,
      height: props.height
    }
  )
}

// === 渲染调度：dirty 标记 + rAF 合批，一帧内最多重绘一次 ===
let drawRafId: number | null = null
let isDirty = false

function scheduleDraw(): void {
  isDirty = true
  if (drawRafId !== null) return
  drawRafId = requestAnimationFrame(() => {
    drawRafId = null
    if (!isDirty) return
    isDirty = false
    drawRuler()
  })
}

onMounted(() => {
  drawRuler()
})

onUnmounted(() => {
  if (drawRafId !== null) {
    cancelAnimationFrame(drawRafId)
    drawRafId = null
  }
  if (scaleTimer) {
    clearTimeout(scaleTimer)
    scaleTimer = null
  }
  endDrag()
  renderer.destroy()
})

// 精确监听具体数值，避免 deep 遍历 marks / palette
watch(
  () => [
    props.scale,
    props.offset.x,
    props.offset.y,
    props.width,
    props.height,
    props.thick,
    props.palette,
    props.shadowStart,
    props.shadowLength,
    props.canvasSize,
    props.showMinorTicks
  ],
  () => {
    scheduleDraw()
  }
)

// handleDragStart 已替换为 handlePointerDown + 吸附预览
</script>

<style lang="scss" scoped>
.h-container,
.v-container {
  position: absolute;
}

.h-container {
  top: 0;
}

.v-container {
  left: 0;
}

.lines {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
}

.line {
  position: absolute;
  pointer-events: auto;
}

.h-container .line {
  &::before,
  &::after {
    content: '';
    position: absolute;
    left: 0;
    width: 100%;
    height: 4px;
  }
  &::before {
    top: -4px;
  }
  &::after {
    bottom: -4px;
  }
}

.v-container .line {
  &::before,
  &::after {
    content: '';
    position: absolute;
    top: 0;
    height: 100%;
    width: 4px;
  }
  &::before {
    left: -4px;
  }
  &::after {
    right: -4px;
  }
}

.preview-line {
  position: absolute;
  pointer-events: none;
  z-index: 5;
}

.line-label,
.preview-label {
  position: absolute;
  color: v-bind('palette.hoverColor');
  font-size: 12px;
  white-space: nowrap;
  pointer-events: none;
  transform: scale(0.83);
}

.h-container .line-label,
.h-container .preview-label {
  top: 14px;
  left: 24px;
}

.v-container .line-label,
.v-container .preview-label {
  top: 24px;
  left: 10px;
}
</style>
