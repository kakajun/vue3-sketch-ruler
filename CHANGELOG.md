# 变更记录

> 本项目变更历史，项目说明见 [README.md](./README.md)。

## v3.3.0（代码精简与内部去重）

> 本版本以清理死代码、合并重复实现为主，无新增功能；行为保持不变，测试覆盖全部通过。

**第一批：删除未被引用的死代码**

- 删除旧版 DOM 标尺实现 `CanvasRuler.vue`、`RulerLine.vue`（已被 `RulerWrapperV3.vue` 的 Canvas 渲染取代，全仓无引用）。
- 删除未被导出的 `useSketchRuler.ts` 及其专属测试；清理 `composables/index.ts` 中的相关导出。
- 清理 `RulerContextKey` 之外无内部消费的重复实现（`useSketchRuler` 中的样式/缩放逻辑与 `SketchRuler.vue` 完全重复）。

**第二批：内部去重**

- **core**
  - `SnapEngine`：候选目标收集改为表驱动；等距目标查找改用 `Set`；`SnapTarget` 类型统一到 `types/index.ts`。
  - `TransformEngine`：新增 `settle()` 统一同步提交；合并 `ease-out` / `exponential` 分支；`damped` 三轴积分改为循环；修正死导入与 `zoomTo` 重复 clamp。
  - `PluginManager`：8 个钩子分发收敛为 `dispatch()` / `dispatchCancelable()`；移除 `safeCall` 未使用的参数。
  - `RulerState`：`moveLine` 复用 `updateLine`；`CanvasManager`：`notify()` 复用 `getState()`、新增 `updateCanvas()` 合并替换逻辑、`switchCanvas()` 避免二次查找；`coordinate.ts` 合并 `getZoomOrigin` 重复分支；`scale/index.ts` 抽出 `inView()`。
- **canvas**
  - `InputManager`：移除 `execute` 间接层；合并 `Ctrl+ +/-` 分支；`Ctrl+1` 复用 core 的 `fitRect`；删除只写不读的 `dragStart`；`handleWheel` 直接使用已归一化增量，新增 `getZoomDeltaFromNormalized`，消除重复的 `normalizeWheel`。
  - `MouseAdapter` 回调改为箭头函数；`KeyboardAdapter` 键名映射改为 `KEY_ALIASES` 表。
  - 渲染器抽出 `inferScaleOffset()`（`Canvas2DRenderer` 与 `OffscreenRulerCache` 共用）与 `applyBaseTransform()`；删除恒真分支与只写不读的缓存上下文字段。
- **selecto**
  - 抽取 `diffSelection()` / `commitSelection()` 合并 4 处选中结算，抽取 `applyToggle()` 合并 2 处点击 toggle；overlay 样式改用 `Object.assign`；距离计算改用 `Math.hypot`。
- **sketch-ruler**
  - 吸附实现统一复用 `@sketch-ruler/core` 的 `SnapEngine`，`useSnapDetection` 保留为兼容别名。
  - `SketchRuler.vue`：`zoomIn` / `zoomOut` / `zoomToPreset` 合并为 `applyZoom`；两处 `RulerWrapperV3` 共享 `rulerBaseProps`；`useRulerScale` 删除死的滞后 watch。
  - `RulerWrapperV3.vue`：抽出 `toScreenPos` / `isOutOfCanvas` / `isOverRuler` / `snapToTick` / `axisStyle` / `startDocDrag` 等 helper；清理重复监听代码与冗余状态判断。
  - `Minimap.vue`：复用 `contentOffset`、合并重复分支、移除无效 `deep` watch 与只写不读的变量。

**第三批：导出与细节清理**

- 清理死配置字段：移除 `SnapConfig.enabled`、`guideLineWidth` / `labelEnabled` / `labelPosition`、`TickConfig.showLabel`、`RulerWrapperV3.renderLinesInCanvas`；README 同步删除失效字段说明。
- 重复类型与导出别名清理：`Point` / `Rect` / `SnapTarget` 分别收敛到单一来源；移除 `CoordinatePoint`、`RenderItem` 导出别名；`ruler-context.ts` 删除对 core 类型的二次转发，`canvas` 的 `Rect` 直接从 `@sketch-ruler/core` 导出。
- 别名与死 ref 清理：`SketchRuler.vue` 移除 `ownScale` / `rectWidth` / `rectHeight` 别名，合并重复 import，抽出 `syncCanvasTransform()`；`RulerWrapperV3.vue` 移除多余的 `isCreatingLine` 判断；`SketchRuler.vue` 的 `setZoomMode` 去掉重复逻辑。
- 文档同步：更新 `packages/sketch-ruler/AGENTS.md`（移除已删除组件/composable 与过期默认值、修正构建命令与测试覆盖）；README 的变更记录拆分为本文件。
- 兼容性说明：上述清理仅影响未被内部使用的类型字段/别名，未改变运行时行为；公开 API 的 `RulerContextKey` provide 链路、`update:lockLine` 事件声明、`LabelCache.get` 形参均保持不变。

---

## v3.2.0（渲染性能与交互正确性）

> 以下均为内部实现优化与缺陷修复，无破坏性 API 变更。

**第一批：渲染性能与生命周期**

- **刻度标签改用位图缓存**：`LabelCache` 真正接入渲染循环，标签由每帧 `fillText` 改为 `drawImage` 贴图；缓存键纳入 `devicePixelRatio`，改用独立测量上下文，避免 HiDPI 下发虚、避免污染主画布状态。
- **rAF 渲染合批**：标尺重绘改为 dirty 标记 + `requestAnimationFrame`，一帧最多重绘一次；移除 `deep` watch，补齐 `thick` / `canvasSize` 的精确监听；画布尺寸未变时不再重设后备存储。
- **离屏刻度缓存修正**：指纹纳入 `ratio`；按逻辑尺寸绘制离屏图层，修正 dpr > 1 时刻度被放大 `ratio` 倍的问题。
- **双向绑定丢值修复**：`v-model:scale` / `update:offset` 由「每帧布尔锁」改为「与上次 emit 值比较」，不再丢失一帧内的最后一次变化；DOM transform 每次变化都会同步。
- **滚轮兜底**：参考线与标尺区域的 wheel 事件冒泡到根组件后转发给 `InputManager`，避免 `Ctrl + 滚轮` 误触发浏览器缩放整个页面；画布内部事件去重，避免重复缩放。
- **生命周期清理**：引擎销毁后不再调度 rAF；`useCanvasTransform` 在作用域销毁时解绑订阅并销毁引擎；渲染器、拖拽监听与定时器在组件卸载时统一清理。

**第二批：交互正确性与动画质量**

- **失焦状态复位**：窗口失焦或页面隐藏时清空空格平移、框选修饰键与拖拽状态，避免光标常驻 `grab`、`Shift` 多选永久生效或选择框残留。
- **参考线身份稳定**：外部同步参考线改为按位置匹配而非索引复用，删除中间参考线后剩余线的 id 与锁定状态不再串位。
- **快捷键归一化**：`Ctrl+Shift+=` / `Ctrl+Shift+-` 现可正确触发放大/缩小；滚轮增量经 `normalizeWheel` 归一化，抹平 Chrome、Firefox 行模式与页模式的量纲差异。
- **平移无竞态**：拖拽起点同步更新，位移累积到 rAF 内一次应用，异步 `beforePan` 不再并发重入或乱序；鼠标抬起时补齐剩余位移。
- **框选一致性**：toggle 多选在拖拽过程中与结束时的选中结果一致；点击选择取 `elementFromPoint` 命中的最上层元素，该 API 不可用时退回几何命中。
- **动画引擎**：`ease-out` 改为按时间驱动，动画时长不再随帧率浮动、空闲后首帧不会跳变；`damped` 限制单帧步长并改为子步积分；撞到缩放上下限时清零速度，并新增 600 帧强制收敛兜底。
- **多画布**：删除最后一个画布后 `activeId` 正确清空，新增画布自动激活。
- **参考线交互**：缩放后的临时禁用时长由 1000ms 缩短为 150ms，不再出现「缩放后 1 秒无法拖参考线」。

两批改动共新增 29 条测试，覆盖标签缓存命中与 dpr 失效、离屏绘制尺寸、基线对齐、失焦复位、快捷键组合、平移累积、框选 toggle 语义、参考线身份、动画收敛兜底等此前未覆盖的路径。

## 更早版本

- **v3.x** 内置 TransformEngine 替代外部 panzoom，新增 Minimap、插件系统、多画布管理器、吸附引擎、动画系统
- **v2.4.x** 多实例支持
- **v2.3.x** 引用简化版 simple-panzoom，提升性能，更新全部依赖
