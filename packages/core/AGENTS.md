# @sketch-ruler/core 项目指南

> 本文件面向 AI Coding Agent，用于快速理解 `@sketch-ruler/core` 的结构、API 与开发约定。
>
> 本包仅发布构建产物与文档，源码未随包提供；需要查看源码请前往 https://github.com/kakajun/vue3-sketch-ruler

---

## 包概述

`@sketch-ruler/core` 是 **框架无关** 的核心层，零外部依赖。负责：

- 坐标变换引擎（TransformEngine）
- 矩阵运算与坐标转换
- 刻度计算与配置
- 参考线状态管理（LineManager）
- 多画布管理器（CanvasManager）
- 插件系统（PluginManager）
- 吸附引擎（SnapEngine）
- Minimap 引擎（MinimapEngine）

---

## 构建与测试

```bash
# 安装依赖（在根目录执行）
pnpm i

# 构建本包
cd packages/core && pnpm build

# 运行测试
cd packages/core && pnpm test

# 测试监听模式
cd packages/core && pnpm test:watch
```

---

## 编码约定

- **语言**：TypeScript 5.9+，strict 模式
- **模块**：ESM（`"type": "module"`）
- **DOM 依赖**：核心引擎层 **禁止**直接操作 DOM；DOM 相关逻辑由 `@sketch-ruler/canvas` 处理
- **命名**：
  - 类名：PascalCase（`TransformEngine`、`CanvasManager`）
  - 类型/接口：PascalCase，以 `Type` 或 `Options` 结尾（`TransformState`、`TransformEngineOptions`）
  - 纯工具函数：camelCase（`importLines`、`exportLines`）

---

## 关键 API 速查

### TransformEngine

```ts
const engine = new TransformEngine(
  { x: 0, y: 0, scale: 1 },
  { minZoom: 0.1, maxZoom: 10, enableAnimation: true, animationMode: 'ease-out' }
)
engine.onUpdate((state) => { ... })   // 订阅状态
engine.zoomBy(dScale, originX, originY) // 相对缩放
engine.zoomTo(scale, originX, originY)  // 绝对缩放
engine.panBy(dx, dy)                    // 相对平移
engine.setTransform({ scale, x, y })    // 直接设置
engine.destroy()
```

### CanvasManager

```ts
const manager = new CanvasManager([...])
manager.onUpdate((state) => { ... })
manager.addCanvas(config)
manager.switchCanvas(id)
manager.removeCanvas(id)
manager.updateCanvasState(id, { scale, offsetX, offsetY })
manager.updateCanvasLines(id, importLines({ h, v }))
```

### LineManager

```ts
const lm = new LineManager()
lm.addLine({ type: 'h', position: 100 })
lm.updateLine(id, { position: 150 })
lm.removeLine(id)
lm.toggleLock(id)
lm.getLines() // GuideLine[]
```

### SnapEngine

```ts
const snap = new SnapEngine({ threshold: 5, scale: 1 })
snap.addTarget({ type: 'tick', position: 100, priority: 1 })
const result = snap.snap(102, 'h') // SnapResult | null
```

### MinimapEngine

```ts
const mini = new MinimapEngine({ contentWidth, contentHeight, viewportWidth, viewportHeight })
mini.onUpdate((state) => { ... })
mini.setViewport(x, y, width, height)
mini.dragStart(x, y)
mini.dragMove(dx, dy)
mini.dragEnd()
mini.destroy()
```

### 刻度计算

```ts
import { computeScaleMarks, getTickConfig, TICK_CONFIGS, applyHysteresis } from '@sketch-ruler/core'
const marks = computeScaleMarks({ scale, offset, viewportSize, thick, config, showMinorTicks })
```

### 参考线格式转换

- `importLines({ h, v })` — `{h, v}` → `GuideLine[]`
- `exportLines(guideLines)` — `GuideLine[]` → `{h, v}`

### 矩阵与坐标

- `fromTransform(scale, x, y)` → `Matrix6`
- `toWorldPoint(matrix, screenX, screenY)` — 屏幕 → 世界
- `toScreenPoint(matrix, worldX, worldY)` — 世界 → 屏幕
- `batchToWorld(matrix, points)` / `batchToScreen(matrix, points)` — 批量转换
- `fitRect(content, viewport, padding?)` — 内容矩形适配视口
- `getZoomOrigin(mode, viewportSize, contentSize, mouseX, mouseY)` — 获取缩放原点

---

## 子路径导出

| 路径                         | 用途                                    |
| ---------------------------- | --------------------------------------- |
| `@sketch-ruler/core`         | 完整导出                                |
| `@sketch-ruler/core/engine`  | 仅引擎层（TransformEngine、矩阵、坐标） |
| `@sketch-ruler/core/state`   | 仅状态管理（RulerState、LineManager）   |
| `@sketch-ruler/core/plugins` | 仅插件系统（PluginManager）             |
| `@sketch-ruler/core/scale`   | 仅刻度计算（computeScaleMarks）         |

---

## 测试覆盖

- `test/engine/matrix.spec.ts` — 矩阵创建、乘法、求逆、分解
- `test/engine/coordinate.spec.ts` — 坐标转换、批量转换、fitRect
- `test/engine/transform-engine.spec.ts` — 缩放/平移动画、边界约束
- `test/canvas-manager.spec.ts` — 多画布增删改查、状态同步
- `test/line-manager.spec.ts` — 参考线 CRUD、锁定、导入导出
- `test/plugin-manager.spec.ts` — 插件注册、生命周期钩子、优先级
- `test/plugin-ai.spec.ts` — AI 工具发现/调用、参数校验、错误隔离、内置 `ruler.*` 工具
- `test/ruler-state.spec.ts` — produceState 不可变更新

---

## 注意事项

- `TransformEngine` 的所有坐标计算基于 **左上角原点** (`0, 0`)，外部 CSS 需要配合 `transform-origin: 0 0`
- `CanvasManager` 的 `lines` 字段存储的是内部 `GuideLine[]` 格式，与 SketchRuler 组件的 `{h, v}` 格式需通过 `importLines` / `exportLines` 转换
