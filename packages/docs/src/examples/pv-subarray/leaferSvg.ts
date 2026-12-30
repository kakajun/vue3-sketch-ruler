import { Ellipse, Group, Line, Path, Rect, Text, type IUI } from 'leafer-ui'
import { COLOR, STATE_COLORS } from './constants'
import type { ComponentDef } from './types'

// ---------- SVG 符号 -> Leafer 图元 ----------

interface SvgPaint {
  fill: string
  stroke: string
  strokeWidth: number
  strokeCap: 'butt' | 'round' | 'square'
  strokeJoin: 'miter' | 'round' | 'bevel'
}

const DEFAULT_PAINT: SvgPaint = {
  fill: 'none',
  stroke: 'none',
  strokeWidth: 1,
  strokeCap: 'butt',
  strokeJoin: 'miter'
}

const readNum = (el: Element, name: string, fallback = 0): number => {
  const value = el.getAttribute(name)
  if (value === null) return fallback
  const num = Number.parseFloat(value)
  return Number.isFinite(num) ? num : fallback
}

const readPaint = (el: Element, inherited: SvgPaint): SvgPaint => ({
  fill: el.getAttribute('fill') ?? inherited.fill,
  stroke: el.getAttribute('stroke') ?? inherited.stroke,
  strokeWidth: readNum(el, 'stroke-width', inherited.strokeWidth),
  strokeCap: (el.getAttribute('stroke-linecap') ?? inherited.strokeCap) as SvgPaint['strokeCap'],
  strokeJoin: (el.getAttribute('stroke-linejoin') ?? inherited.strokeJoin) as SvgPaint['strokeJoin']
})

const buildSvgPrimitives = (el: Element, inherited: SvgPaint, color?: string): IUI[] => {
  const tag = el.tagName.toLowerCase()
  if (tag === 'svg' || tag === 'g') {
    const paint = readPaint(el, inherited)
    return Array.from(el.children).flatMap((child) => buildSvgPrimitives(child, paint, color))
  }
  if (tag === 'defs' || tag === 'title') return []
  const paint = readPaint(el, inherited)
  const tint = (value: string): string | undefined => {
    if (!value || value === 'none') return undefined
    return color ?? value
  }
  const stroke = tint(paint.stroke)
  const fill = tint(paint.fill)
  switch (tag) {
    case 'path': {
      const d = el.getAttribute('d')
      if (!d) return []
      return [
        new Path({
          path: d,
          fill,
          stroke,
          strokeWidth: stroke ? paint.strokeWidth : 0,
          strokeCap: paint.strokeCap,
          strokeJoin: paint.strokeJoin
        })
      ]
    }
    case 'rect': {
      const rx = readNum(el, 'rx')
      return [
        new Rect({
          x: readNum(el, 'x'),
          y: readNum(el, 'y'),
          width: readNum(el, 'width'),
          height: readNum(el, 'height'),
          cornerRadius: rx,
          fill,
          stroke,
          strokeWidth: stroke ? paint.strokeWidth : 0
        })
      ]
    }
    case 'circle': {
      const cx = readNum(el, 'cx')
      const cy = readNum(el, 'cy')
      const r = readNum(el, 'r')
      return [
        new Ellipse({
          x: cx - r,
          y: cy - r,
          width: r * 2,
          height: r * 2,
          fill,
          stroke,
          strokeWidth: stroke ? paint.strokeWidth : 0
        })
      ]
    }
    case 'line': {
      return [
        new Line({
          points: [readNum(el, 'x1'), readNum(el, 'y1'), readNum(el, 'x2'), readNum(el, 'y2')],
          stroke: stroke ?? '#d8dee9',
          strokeWidth: paint.strokeWidth,
          strokeCap: paint.strokeCap
        })
      ]
    }
    case 'text': {
      const x = readNum(el, 'x')
      const y = readNum(el, 'y')
      const fontSize = readNum(el, 'font-size', 9)
      const anchor = el.getAttribute('text-anchor') ?? 'start'
      const isMiddle = anchor === 'middle'
      const rawFill = el.getAttribute('fill')
      const textFill = color ?? (rawFill && rawFill !== 'none' ? rawFill : '#d8dee9')
      return [
        new Text({
          x: isMiddle ? x - 20 : x,
          y: y - fontSize * 0.82,
          width: isMiddle ? 40 : undefined,
          text: el.textContent ?? '',
          fontSize,
          fontFamily: 'sans-serif',
          textAlign: isMiddle ? 'center' : 'left',
          fill: textFill
        })
      ]
    }
    default:
      return []
  }
}

export const buildSvgNode = (svg: string, width: number, height = width, color?: string): Group => {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  const group = new Group({
    scaleX: width / 40,
    scaleY: height / 40,
    hittable: false
  })
  group.add(buildSvgPrimitives(doc.documentElement, { ...DEFAULT_PAINT, strokeWidth: 1.7 }, color))
  return group
}

export const resolveComponentGraphic = (
  comp: ComponentDef,
  state?: number
): { svg: string; color?: string } => {
  const value = state ?? 0
  switch (comp.dynamic) {
    case 'switch':
      return {
        svg: value >= 0.5 ? comp.svg : (comp.svgOff ?? comp.svg),
        color: value >= 0.5 ? COLOR.red : COLOR.green
      }
    case 'inverter':
      return {
        svg: comp.svg,
        color: STATE_COLORS[Math.min(Math.max(value, 0), 2)]
      }
    case 'flow':
      return {
        svg: comp.svg,
        color: value >= 0.5 ? COLOR.red : COLOR.green
      }
    default:
      return { svg: comp.svg }
  }
}
