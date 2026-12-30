import { COLOR, TEMPLATE_W } from './constants'
import type { DynamicKind } from './types'

// ---------- 模板：光伏子阵（照图集 GF1 / GF3 / PDX1 三方案） ----------
// 全部拆成独立元件（基础线、矩形、文本、电气元件），不再使用静态底图。

const PATH_PAD = 6

export interface TemplatePart {
  kind: 'component' | 'text' | 'rect' | 'path'
  componentId: string
  label: string
  x: number
  y: number
  w: number
  h: number
  varName?: string
  dynamic?: DynamicKind
  state?: number
  rotation?: number
  text?: string
  fontSize?: number
  color?: string
  bold?: boolean
  align?: 'left' | 'center' | 'right'
  fill?: string
  stroke?: string
  strokeWidth?: number
  radius?: number
  points?: number[]
  closed?: boolean
}

export const buildPvTemplate = (): TemplatePart[] => {
  const parts: TemplatePart[] = []

  const addPath = (
    points: number[],
    color: string = COLOR.ink,
    width = 1.2,
    fill?: string,
    closed = false,
    label = '线条'
  ): void => {
    const xs: number[] = []
    const ys: number[] = []
    for (let i = 0; i < points.length; i += 2) {
      xs.push(points[i])
      ys.push(points[i + 1])
    }
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const x = Math.round(minX - PATH_PAD)
    const y = Math.round(minY - PATH_PAD)
    const w = Math.max(1, Math.round(maxX - minX + PATH_PAD * 2))
    const h = Math.max(1, Math.round(maxY - minY + PATH_PAD * 2))
    const localPoints = points.map(
      (value, i) => Math.round((i % 2 === 0 ? value - x : value - y) * 10) / 10
    )
    if (closed) localPoints.push(localPoints[0], localPoints[1])
    parts.push({
      kind: 'path',
      componentId: 'path',
      label,
      x,
      y,
      w,
      h,
      points: localPoints,
      closed,
      stroke: color,
      strokeWidth: width,
      fill: closed ? fill : undefined
    })
  }

  const addLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string = COLOR.ink,
    width = 1.3
  ): void => {
    addPath([x1, y1, x2, y2], color, width, undefined, false, '连线')
  }

  const addRect = (
    x: number,
    y: number,
    width: number,
    height: number,
    fill: string | undefined,
    stroke?: string,
    sw = 1.1,
    rx = 0,
    label = '图形'
  ): void => {
    parts.push({
      kind: 'rect',
      componentId: 'rect',
      label,
      x,
      y,
      w: width,
      h: height,
      fill,
      stroke,
      strokeWidth: stroke ? sw : 0,
      radius: rx
    })
  }

  const addText = (
    x: number,
    y: number,
    text: string,
    size = 12,
    color: string = COLOR.ink,
    anchor: 'start' | 'middle' = 'start',
    bold = false
  ): void => {
    const isMiddle = anchor === 'middle'
    parts.push({
      kind: 'text',
      componentId: 'text',
      label: text.length > 14 ? `${text.slice(0, 14)}…` : text,
      x,
      y: y - size * 0.82,
      w: 0,
      h: 0,
      text,
      fontSize: size,
      color,
      bold,
      align: isMiddle ? 'center' : 'left'
    })
  }

  const addPoly = (
    points: number[],
    color: string = COLOR.ink,
    width = 1.2,
    fill?: string
  ): void => {
    addPath(points, color, width, fill, false, '折线')
  }

  const addArrow = (
    x: number,
    y: number,
    dir: 'down' | 'right' = 'down',
    size = 4.5,
    color: string = COLOR.ink
  ): void => {
    if (dir === 'down') {
      addPoly([x - size * 0.55, y - size, x, y, x + size * 0.55, y - size], color, 1.1)
    } else {
      addPoly([x - size, y - size * 0.55, x, y, x - size, y + size * 0.55], color, 1.1)
    }
  }

  const addBusbar = (
    x1: number,
    x2: number,
    y: number,
    label: string,
    color: string,
    sw: number
  ): void => {
    addLine(x1, y, x2, y, color, sw)
    if (label) addText((x1 + x2) / 2, y - 9, label, 11, color, 'middle', true)
  }

  const addDevice = (
    componentId: string,
    label: string,
    cx: number,
    cy: number,
    size: number,
    extra?: {
      varName?: string
      dynamic?: DynamicKind
      state?: number
      rotation?: number
    }
  ): void => {
    parts.push({
      kind: 'component',
      componentId,
      label,
      x: Math.round(cx - size / 2),
      y: Math.round(cy - size / 2),
      w: size,
      h: size,
      varName: extra?.varName,
      dynamic: extra?.dynamic,
      state: extra?.state,
      rotation: extra?.rotation
    })
  }

  // 标题
  addText(24, 40, '模板 · 光伏子阵接入系统图', 24, COLOR.ink, 'start', true)
  addLine(24, 52, TEMPLATE_W - 24, 52, COLOR.dim, 0.8)
  addText(
    24,
    74,
    '点位命名 PV_* ｜ 照图集川2024G169-TY：GF1 汇流箱+DC/DC、GF3 一体机、PDX1 直流配电箱 ｜ 点击动态设备切 0/1',
    12,
    COLOR.dim
  )

  const schemes: [number, string][] = [
    [24, '方案 GF1 · 汇流箱 + DC/DC'],
    [492, '方案 GF3 · 一体式接入机'],
    [960, '方案 PDX1 · 直流配电箱']
  ]
  schemes.forEach(([x0, name]) => {
    addRect(x0, 92, 456, 800, COLOR.schemeBg, COLOR.border, 1, 4, '方案背景')
    addText(x0 + 228, 116, name, 14, COLOR.cyan, 'middle', true)
    addLine(x0 + 24, 126, x0 + 432, 126, COLOR.border, 0.8)
  })

  // ---------- 方案 GF1：汇流箱 + DC/DC（光伏组串×3 → HLX → QD → 分两路） ----------
  let cx = 252
  for (const dx of [-52, 0, 52]) {
    addDevice('pv-panel', '光伏板', cx + dx, 160, 36)
    addLine(cx + dx, 168, cx + dx, 196, COLOR.cyan, 1.1)
  }
  addLine(cx - 52, 196, cx + 52, 196, COLOR.cyan, 1.2)
  addLine(cx, 196, cx, 204, COLOR.cyan, 1.2)
  addDevice('combiner-box', '汇流箱', cx, 229, 60, { rotation: 90 })
  addText(cx + 30, 233, 'HLX 汇流箱', 9, COLOR.dim)
  addLine(cx, 254, cx, 263, COLOR.ink, 1.3)
  addDevice('breaker', '断路器 PV_QF_GF1_01', cx, 276, 34, {
    varName: 'PV_QF_GF1_01',
    dynamic: 'switch',
    state: 1
  })
  addText(cx + 22, 280, 'QD 直流开关', 9, COLOR.dim)
  // QD 下方分支：左路 SPD 防雷并联 → 接地；右路 HSE → PVD → FL → QD → HSE → 直流母线
  addLine(cx, 291, cx, 307, COLOR.ink, 1.3)
  addLine(168, 300, cx, 300, COLOR.ink, 1.3)
  addLine(168, 300, 168, 307, COLOR.ink, 1.3)
  addDevice('spd', '浪涌保护器', 168, 322, 38, { rotation: 90 })
  addText(186, 326, 'SPD 防雷', 9, COLOR.dim)
  addLine(168, 339, 168, 364, COLOR.ink, 1.3)
  addDevice('earth', '接地', 168, 374, 34)
  addText(186, 378, '接地', 9, COLOR.dim)
  addDevice('hoe-sensor', '霍尔传感器', cx, 322, 38, { rotation: 90 })
  addText(cx + 22, 326, 'HSE 电流检测', 9, COLOR.dim)
  addLine(cx, 339, cx, 350, COLOR.ink, 1.3)
  addDevice('pvc-dcdc', 'DC/DC 光伏变换器', cx, 376, 58, { rotation: 90 })
  addText(cx + 30, 380, 'PVD DC/DC', 9, COLOR.dim)
  addLine(cx, 402, cx, 412, COLOR.ink, 1.3)
  addDevice('fuse', '熔断器', cx, 427, 34)
  addText(cx + 20, 431, 'FL 直流熔断器', 9, COLOR.dim)
  addLine(cx, 442, cx, 453, COLOR.ink, 1.3)
  addDevice('breaker', '断路器 PV_QF_GF1_02', cx, 468, 34, {
    varName: 'PV_QF_GF1_02',
    dynamic: 'switch',
    state: 1
  })
  addText(cx + 20, 472, 'QD 输出开关', 9, COLOR.dim)
  addLine(cx, 483, cx, 493, COLOR.ink, 1.3)
  addDevice('hoe-sensor', '霍尔传感器', cx, 510, 38, { rotation: 90 })
  addText(cx + 22, 514, 'HSE 监测', 9, COLOR.dim)
  addLine(cx, 527, cx, 560, COLOR.ink, 1.3)
  addBusbar(60, 444, 560, '直流母线 DC750V', COLOR.busG, 4)
  addDevice('power-arrow', '潮流方向 PV_FLOW_GF1', cx, 592, 40, {
    varName: 'PV_FLOW_GF1',
    dynamic: 'flow',
    state: 1
  })
  addText(cx, 628, '汇流→DC/DC→直流母线', 11, COLOR.dim, 'middle')

  // ---------- 方案 GF3：一体式接入机 ----------
  cx = 720
  addDevice('pv-panel', '光伏板', cx, 160, 40)
  addLine(cx, 168, cx, 200, COLOR.cyan, 1.2)
  addDevice('combiner-box', '汇流箱', cx, 211, 60, { rotation: 90 })
  addLine(cx, 222, cx, 240, COLOR.ink, 1.3)
  addDevice('breaker', '断路器 PV_QF_GF3_01', cx, 256, 34, {
    varName: 'PV_QF_GF3_01',
    dynamic: 'switch',
    state: 1
  })
  addLine(cx, 273, cx, 293, COLOR.ink, 1.3)
  addDevice('pv-integrated-inverter', '一体式光伏接入机', cx, 306, 60, { rotation: 90 })
  addText(cx + 30, 310, '一体式接入机', 9, COLOR.dim)
  addLine(cx, 320, cx, 360, COLOR.ink, 1.3)
  addDevice('inverter-string', '逆变器 PV_INV_GF3', cx, 372, 60, {
    varName: 'PV_INV_GF3',
    dynamic: 'inverter',
    state: 0,
    rotation: 90
  })
  addText(cx + 30, 376, '逆变器', 9, COLOR.dim)
  addLine(cx, 384, cx, 413, COLOR.ink, 1.3)
  addDevice('hoe-sensor', '霍尔传感器', cx, 420, 38, { rotation: 90 })
  addLine(cx, 427, cx, 472, COLOR.ink, 1.3)
  addBusbar(528, 912, 472, '直流母线 DC750V', COLOR.busG, 4)
  addDevice('power-arrow', '潮流方向 PV_FLOW_GF3', cx, 504, 40, {
    varName: 'PV_FLOW_GF3',
    dynamic: 'flow',
    state: 1
  })
  addText(cx, 538, '一体机直连（无汇流箱支路）', 11, COLOR.dim, 'middle')

  // ---------- 方案 PDX1：直流配电箱 ----------
  cx = 1188
  addText(cx, 148, '直流进线', 11, COLOR.dim, 'middle')
  addArrow(cx, 160, 'down', 5)
  addLine(cx, 160, cx, 168, COLOR.ink, 1.3)
  addDevice('breaker', '断路器 PV_QF_PDX_01', cx, 184, 34, {
    varName: 'PV_QF_PDX_01',
    dynamic: 'switch',
    state: 1
  })
  addText(cx + 18, 190, 'FL', 9, COLOR.dim)
  addLine(cx, 200, cx, 215, COLOR.ink, 1.3)
  addDevice('hoe-sensor', '霍尔传感器', cx, 222, 38, { rotation: 90 })
  addLine(cx, 229, cx, 246, COLOR.ink, 1.3)
  addDevice('bpc-dcdc', 'DC/DC 变换器', cx, 256, 58, { rotation: 90 })
  addText(cx + 28, 260, 'DC/DC', 9, COLOR.dim)
  addLine(cx, 267, cx, 322, COLOR.ink, 1.3)
  addBusbar(1000, 1376, 322, '直流分路母线', COLOR.busB, 3.5)
  for (let i = 0; i < 4; i++) {
    const bx = 1010 + i * 118
    addLine(bx, 322, bx, 346, COLOR.ink, 1.1)
    addDevice('breaker', `断路器 PV_QF_PDX_F${i + 1}`, bx, 360, 30, {
      varName: `PV_QF_PDX_F${i + 1}`,
      dynamic: 'switch',
      state: 1
    })
    addDevice('spd', '浪涌保护器', bx - 15, 378, 34)
    addLine(bx, 375, bx, 392, COLOR.ink, 1.1)
    addDevice('hoe-sensor', '霍尔传感器', bx, 398, 34, { rotation: 90 })
    addLine(bx, 405, bx, 417, COLOR.ink, 1.1)
    addDevice('dc-load', `直流负载${i + 1}`, bx, 424, 38, { rotation: 90 })
    addText(bx, 450, `负载${i + 1}`, 9, COLOR.dim, 'middle')
  }
  addText(cx, 490, '区域直流配电箱', 11, COLOR.cyan, 'middle', true)
  addText(cx, 516, 'QD→FL→HOE→BPC→分路', 10, COLOR.dim, 'middle')

  // ---------- 图例 ----------
  const legendRows: [string, string][] = [
    [COLOR.red, '1 = 运行 / 合闸 / 连通'],
    [COLOR.green, '0 = 停机 / 分闸 / 断开'],
    [COLOR.amber, '2 = 故障 / 告警']
  ]
  const legendY = 760
  for (const x of [60, 528, 996]) {
    addRect(x, legendY, 210, 74, COLOR.legendBg, '#2B333B', 1, 4, '图例背景')
    addText(x + 10, legendY + 18, '图例 / 点位约定', 11, COLOR.ink, 'start', true)
    legendRows.forEach(([color, label], i) => {
      addRect(x + 12, legendY + 28 + i * 15, 9, 9, color, undefined, 1.1, 1, '图例色块')
      addText(x + 27, legendY + 36 + i * 15, label, 10, COLOR.dim)
    })
  }

  return parts
}
