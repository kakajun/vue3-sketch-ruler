export const TEMPLATE_W = 1440
export const TEMPLATE_H = 940
const TEMPLATE_MARGIN = 24
export const CANVAS_W = TEMPLATE_W + TEMPLATE_MARGIN * 2
export const CANVAS_H = TEMPLATE_H + TEMPLATE_MARGIN * 2
export const TEMPLATE_X = TEMPLATE_MARGIN
export const TEMPLATE_Y = TEMPLATE_MARGIN

export const COLOR = {
  ink: '#E8E8E8',
  dim: '#9EAAB4',
  cyan: '#4DD0E1',
  amber: '#FFC107',
  red: '#FF3B30',
  green: '#00E676',
  busG: '#00C853',
  busB: '#29B6F6',
  border: '#232C34',
  schemeBg: '#0A0E12',
  legendBg: '#0E1216'
} as const

export const STATE_COLORS = [COLOR.green, COLOR.red, COLOR.amber] as const
export const INVERTER_STATE_TEXT = ['停机', '运行', '故障'] as const
