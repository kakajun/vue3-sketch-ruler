import type { ComponentDef } from './types'

// 以下 SVG 符号取自 HF-ZUTAI/server/_widgets/Electrical 与 PV-光伏，每个元件一个独立文件
import selectToolSvg from './svgs/select-tool.svg?raw'
import arresterSvg from './svgs/arrester.svg?raw'
import batteryPackSvg from './svgs/battery-pack.svg?raw'
import boxTransformerSvg from './svgs/box-transformer.svg?raw'
import bpcDcdcSvg from './svgs/bpc-dcdc.svg?raw'
import breakerSvg from './svgs/breaker.svg?raw'
import breakerOffSvg from './svgs/breaker-off.svg?raw'
import busbarSvg from './svgs/busbar.svg?raw'
import circleSvg from './svgs/circle.svg?raw'
import combinerBoxSvg from './svgs/combiner-box.svg?raw'
import ctSvg from './svgs/ct.svg?raw'
import dcBusSvg from './svgs/dc-bus.svg?raw'
import dcLoadSvg from './svgs/dc-load.svg?raw'
import dcMeterSvg from './svgs/dc-meter.svg?raw'
import disconnectorSvg from './svgs/disconnector.svg?raw'
import disconnectorOffSvg from './svgs/disconnector-off.svg?raw'
import earthSvg from './svgs/earth.svg?raw'
import earthSwitchSvg from './svgs/earth-switch.svg?raw'
import earthSwitchOffSvg from './svgs/earth-switch-off.svg?raw'
import ellipseSvg from './svgs/ellipse.svg?raw'
import flShuntSvg from './svgs/fl-shunt.svg?raw'
import freehandSvg from './svgs/freehand.svg?raw'
import fuseSvg from './svgs/fuse.svg?raw'
import grid10kvSvg from './svgs/grid-10kv.svg?raw'
import gridTieCabinetSvg from './svgs/grid-tie-cabinet.svg?raw'
import hoeSensorSvg from './svgs/hoe-sensor.svg?raw'
import inverterStringSvg from './svgs/inverter-string.svg?raw'
import lineSvg from './svgs/line.svg?raw'
import loadSwitchSvg from './svgs/load-switch.svg?raw'
import panelCabinetSvg from './svgs/panel-cabinet.svg?raw'
import polygonSvg from './svgs/polygon.svg?raw'
import powerArrowSvg from './svgs/power-arrow.svg?raw'
import ptSvg from './svgs/pt.svg?raw'
import pvArraySvg from './svgs/pv-array.svg?raw'
import pvIntegratedInverterSvg from './svgs/pv-integrated-inverter.svg?raw'
import pvModuleSvg from './svgs/pv-module.svg?raw'
import pvOcpSvg from './svgs/pv-ocp.svg?raw'
import pvPanelSvg from './svgs/pv-panel.svg?raw'
import pvStringSvg from './svgs/pv-string.svg?raw'
import pvcDcdcSvg from './svgs/pvc-dcdc.svg?raw'
import qdBreakerSvg from './svgs/qd-breaker.svg?raw'
import rectSvg from './svgs/rect.svg?raw'
import spdSvg from './svgs/spd.svg?raw'
import textSvg from './svgs/text.svg?raw'
import transformerSvg from './svgs/transformer.svg?raw'
import transformer3wSvg from './svgs/transformer-3w.svg?raw'

export const SELECT_TOOL_ICON = selectToolSvg

export const GENERAL_TOOLS: ComponentDef[] = [
  {
    id: 'select',
    label: '选择',
    group: '常规',
    svg: selectToolSvg,
    size: 0
  },
  {
    id: 'freehand',
    label: '自由绘制',
    group: '常规',
    svg: freehandSvg,
    size: 0
  },
  {
    id: 'line',
    label: '直线',
    group: '常规',
    svg: lineSvg,
    size: 0
  },
  {
    id: 'rect',
    label: '矩形',
    group: '常规',
    svg: rectSvg,
    size: 0
  },
  {
    id: 'circle',
    label: '圆形',
    group: '常规',
    svg: circleSvg,
    size: 0
  },
  {
    id: 'ellipse',
    label: '椭圆',
    group: '常规',
    svg: ellipseSvg,
    size: 0
  },
  {
    id: 'polygon',
    label: '多边形',
    group: '常规',
    svg: polygonSvg,
    size: 0
  },
  {
    id: 'text',
    label: '文本',
    group: '常规',
    svg: textSvg,
    size: 120
  }
]

export const COMPONENTS: ComponentDef[] = [
  // ---------- 开关保护 ----------
  {
    id: 'breaker',
    label: '断路器',
    group: '开关保护',
    svg: breakerSvg,
    svgOff: breakerOffSvg,
    size: 48,
    dynamic: 'switch'
  },
  {
    id: 'disconnector',
    label: '隔离开关',
    group: '开关保护',
    svg: disconnectorSvg,
    svgOff: disconnectorOffSvg,
    size: 48,
    dynamic: 'switch'
  },
  {
    id: 'earth-switch',
    label: '接地开关',
    group: '开关保护',
    svg: earthSwitchSvg,
    svgOff: earthSwitchOffSvg,
    size: 48,
    dynamic: 'switch'
  },
  {
    id: 'load-switch',
    label: '负荷开关',
    group: '开关保护',
    svg: loadSwitchSvg,
    size: 48
  },
  {
    id: 'fuse',
    label: '熔断器',
    group: '开关保护',
    svg: fuseSvg,
    size: 48
  },
  {
    id: 'arrester',
    label: '避雷器',
    group: '开关保护',
    svg: arresterSvg,
    size: 48
  },
  {
    id: 'spd',
    label: '浪涌保护器',
    group: '开关保护',
    svg: spdSvg,
    size: 56
  },
  {
    id: 'qd-breaker',
    label: '直流断路器',
    group: '开关保护',
    svg: qdBreakerSvg,
    size: 56
  },
  {
    id: 'pv-ocp',
    label: '过电流保护器',
    group: '开关保护',
    svg: pvOcpSvg,
    size: 56
  },

  // ---------- 变换逆变 ----------
  {
    id: 'transformer',
    label: '变压器',
    group: '变换逆变',
    svg: transformerSvg,
    size: 52
  },
  {
    id: 'transformer-3w',
    label: '三绕组变压器',
    group: '变换逆变',
    svg: transformer3wSvg,
    size: 52
  },
  {
    id: 'box-transformer',
    label: '箱式变压器',
    group: '变换逆变',
    svg: boxTransformerSvg,
    size: 56
  },
  {
    id: 'pvc-dcdc',
    label: 'DC/DC 光伏变换器',
    group: '变换逆变',
    svg: pvcDcdcSvg,
    size: 56
  },
  {
    id: 'bpc-dcdc',
    label: 'DC/DC 变换器',
    group: '变换逆变',
    svg: bpcDcdcSvg,
    size: 56
  },
  {
    id: 'inverter-string',
    label: '组串式逆变器',
    group: '变换逆变',
    svg: inverterStringSvg,
    size: 60,
    dynamic: 'inverter'
  },
  {
    id: 'pv-integrated-inverter',
    label: '一体式光伏接入机',
    group: '变换逆变',
    svg: pvIntegratedInverterSvg,
    size: 60
  },

  // ---------- 计量传感 ----------
  {
    id: 'ct',
    label: '电流互感器',
    group: '计量传感',
    svg: ctSvg,
    size: 48
  },
  {
    id: 'pt',
    label: '电压互感器',
    group: '计量传感',
    svg: ptSvg,
    size: 48
  },
  {
    id: 'hoe-sensor',
    label: '霍尔传感器',
    group: '计量传感',
    svg: hoeSensorSvg,
    size: 56
  },
  {
    id: 'fl-shunt',
    label: '分流器',
    group: '计量传感',
    svg: flShuntSvg,
    size: 56
  },
  {
    id: 'dc-meter',
    label: '直流智能电表',
    group: '计量传感',
    svg: dcMeterSvg,
    size: 56
  },

  // ---------- 光伏汇流 ----------
  {
    id: 'pv-panel',
    label: '光伏板',
    group: '光伏汇流',
    // 照 gen_templates.py pv_panel()：倾斜板 + 网格（青色描边 / 深色填充）
    svg: pvPanelSvg,
    size: 48
  },
  {
    id: 'pv-module',
    label: '光伏组件',
    group: '光伏汇流',
    svg: pvModuleSvg,
    size: 56
  },
  {
    id: 'pv-string',
    label: '光伏组串',
    group: '光伏汇流',
    svg: pvStringSvg,
    size: 56
  },
  {
    id: 'pv-array',
    label: '光伏子方阵',
    group: '光伏汇流',
    svg: pvArraySvg,
    size: 56
  },
  {
    id: 'combiner-box',
    label: '汇流箱',
    group: '光伏汇流',
    svg: combinerBoxSvg,
    size: 56
  },
  {
    id: 'dc-bus',
    label: '直流母线',
    group: '光伏汇流',
    svg: dcBusSvg,
    size: 56
  },
  {
    id: 'battery-pack',
    label: '储能电池组',
    group: '光伏汇流',
    svg: batteryPackSvg,
    size: 56
  },

  // ---------- 配电负载 ----------
  {
    id: 'busbar',
    label: '母线',
    group: '配电负载',
    svg: busbarSvg,
    size: 56
  },
  {
    id: 'panel-cabinet',
    label: '配电屏柜',
    group: '配电负载',
    svg: panelCabinetSvg,
    size: 52
  },
  {
    id: 'grid-tie-cabinet',
    label: '并网柜',
    group: '配电负载',
    svg: gridTieCabinetSvg,
    size: 52
  },
  {
    id: 'grid-10kv',
    label: '10kV 电网',
    group: '配电负载',
    svg: grid10kvSvg,
    size: 56
  },
  {
    id: 'dc-load',
    label: '直流负载',
    group: '配电负载',
    svg: dcLoadSvg,
    size: 56
  },
  {
    id: 'power-arrow',
    label: '潮流方向',
    group: '配电负载',
    svg: powerArrowSvg,
    size: 44,
    dynamic: 'flow'
  },
  {
    id: 'earth',
    label: '接地',
    group: '配电负载',
    svg: earthSvg,
    size: 48
  }
]

export const GROUP_ORDER = ['开关保护', '变换逆变', '计量传感', '光伏汇流', '配电负载']
export const COMPONENT_MAP = new Map(COMPONENTS.map((comp) => [comp.id, comp]))
export const TOOL_MAP = new Map([...GENERAL_TOOLS, ...COMPONENTS].map((tool) => [tool.id, tool]))
export const paletteGroups = [
  { title: '常规', items: GENERAL_TOOLS },
  ...GROUP_ORDER.map((title) => ({
    title,
    items: COMPONENTS.filter((comp) => comp.group === title)
  }))
]
