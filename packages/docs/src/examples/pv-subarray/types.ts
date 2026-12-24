export type DynamicKind = 'switch' | 'inverter' | 'flow'
export type ToolId = 'select' | string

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
