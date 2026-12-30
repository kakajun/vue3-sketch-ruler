export type DynamicKind = 'switch' | 'inverter' | 'flow'
export type ToolId = 'select' | string
export type ElementKind = 'component' | 'text' | 'rect' | 'ellipse' | 'path'

export interface ComponentDef {
  id: string
  label: string
  group: string
  svg: string
  svgOff?: string
  size: number
  dynamic?: DynamicKind
}

export interface ElementMeta {
  id: string
  componentId: string
  label: string
  varName?: string
  x: number
  y: number
  w: number
  h: number
  state?: number
  dynamic?: DynamicKind
  rotation?: number
  kind?: ElementKind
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

export interface TemplateLegendPart {
  kind: 'text' | 'rect'
  label: string
  x: number
  y: number
  w?: number
  h?: number
  text?: string
  fontSize?: number
  color?: string
  bold?: boolean
  fill?: string
  stroke?: string
  strokeWidth?: number
  radius?: number
}

export interface TemplateDeviceSpec {
  componentId: string
  dynamic?: DynamicKind
  label: string
  varName?: string
  cx: number
  cy: number
  size: number
  state?: number
  rotation?: number
}
