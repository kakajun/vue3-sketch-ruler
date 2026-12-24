import { Group, Line, Rect, Text, type IUI } from 'leafer-ui'
import { COLOR, TEMPLATE_W } from './constants'
import type { TemplateDeviceSpec, TemplateLegendPart } from './types'

// ---------- 模板：光伏子阵（照图集 GF1 / GF3 / PDX1 三方案） ----------

export const buildPvTemplate = (): { backdrop: Group; devices: TemplateDeviceSpec[] } => {
  const group = new Group({ hittable: false })
  const devices: TemplateDeviceSpec[] = []

  const add = (node: IUI): void => {
    group.add(node)
  }

  const addLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string = COLOR.ink,
    width = 1.3
  ): void => {
    add(
      new Line({
        points: [x1, y1, x2, y2],
        stroke: color,
        strokeWidth: width,
        strokeCap: 'round'
      })
    )
  }

  const addRect = (
    x: number,
    y: number,
    width: number,
    height: number,
    fill: string | undefined,
    stroke?: string,
    sw = 1.1,
    rx = 0
  ): void => {
    add(
      new Rect({
        x,
        y,
        width,
        height,
        fill,
        stroke,
        strokeWidth: stroke ? sw : 0,
        cornerRadius: rx
      })
    )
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
    add(
      new Text({
        x: isMiddle ? x - 200 : x,
        y: y - size * 0.82,
        width: isMiddle ? 400 : undefined,
        text,
        fontSize: size,
        fontFamily: 'Microsoft YaHei, SimHei, sans-serif',
        fontWeight: bold ? 700 : 400,
        textAlign: isMiddle ? 'center' : 'left',
        fill: color
      })
    )
  }

  const addPoly = (
    points: number[],
    color: string = COLOR.ink,
    width = 1.2,
    fill?: string
  ): void => {
    add(
      new Line({
        points,
        fill,
        stroke: color,
        strokeWidth: width,
        strokeJoin: 'round',
        strokeCap: 'round'
      })
    )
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
      dynamic?: TemplateDeviceSpec['dynamic']
      state?: number
      rotation?: number
    }
  ): void => {
    devices.push({ componentId, label, cx, cy, size, ...extra })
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
    addRect(x0, 92, 456, 800, COLOR.schemeBg, COLOR.border, 1, 4)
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

  return { backdrop: group, devices }
}

// ---------- 图例：拆成可独立编辑/移动的矩形与文本元件 ----------

export const buildPvLegendParts = (): TemplateLegendPart[] => {
  const parts: TemplateLegendPart[] = []
  const rows: [string, string][] = [
    [COLOR.red, '1 = 运行 / 合闸 / 连通'],
    [COLOR.green, '0 = 停机 / 分闸 / 断开'],
    [COLOR.amber, '2 = 故障 / 告警']
  ]
  const y = 760
  for (const x of [60, 528, 996]) {
    parts.push({
      kind: 'rect',
      label: '图例背景',
      x,
      y,
      w: 210,
      h: 74,
      fill: COLOR.legendBg,
      stroke: '#2B333B',
      strokeWidth: 1,
      radius: 4
    })
    parts.push({
      kind: 'text',
      label: '图例标题',
      x: x + 10,
      y: y + 9,
      text: '图例 / 点位约定',
      fontSize: 11,
      color: COLOR.ink,
      bold: true
    })
    rows.forEach(([color, label], i) => {
      parts.push({
        kind: 'rect',
        label: '图例色块',
        x: x + 12,
        y: y + 28 + i * 15,
        w: 9,
        h: 9,
        fill: color,
        radius: 1
      })
      parts.push({
        kind: 'text',
        label: '图例文本',
        x: x + 27,
        y: y + 28 + i * 15,
        text: label,
        fontSize: 10,
        color: COLOR.dim
      })
    })
  }
  return parts
}
