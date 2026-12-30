<template>
  <div class="leafer-demo" :class="store.isLight ? 'theme-light' : 'theme-dark'">
    <PvPalette
      :active-tool="activeTool"
      :elements="elements"
      :selected-element="selectedElement"
      @select-tool="handleSelectTool"
      @remove-selected="stageRef?.removeSelected()"
      @rotate-selected="stageRef?.rotateSelected($event)"
      @update-text="stageRef?.updateSelectedText($event)"
      @change-font-size="stageRef?.changeSelectedFontSize($event)"
      @import-elements="stageRef?.loadElements($event)"
      @export-png="stageRef?.exportPng()"
      @load-template="stageRef?.loadTemplate()"
      @clear-canvas="stageRef?.clearCanvas()"
    />
    <PvStage
      ref="stageRef"
      v-model:tool="activeTool"
      @elements-change="handleElementsChange"
      @selected-change="handleSelectedChange"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAppStore } from '@/store/app'
import PvPalette from './PvPalette.vue'
import PvStage from './PvStage.vue'
import type { ElementMeta, ToolId } from './types'

const store = useAppStore()

const stageRef = ref<InstanceType<typeof PvStage> | null>(null)
const activeTool = ref<ToolId>('select')
const elements = ref<ElementMeta[]>([])
const selectedId = ref<string | null>(null)

const selectedElement = computed(
  () => elements.value.find((el) => el.id === selectedId.value) ?? null
)

const handleSelectTool = (tool: ToolId): void => {
  activeTool.value = tool
}

const handleElementsChange = (list: ElementMeta[]): void => {
  elements.value = list
}

const handleSelectedChange = (id: string | null): void => {
  selectedId.value = id
}
</script>

<style lang="scss" scoped>
.leafer-demo {
  --demo-bg: #14161b;
  --demo-panel-bg: #1a1d24;
  --demo-panel-border: #2a2f3a;
  --demo-divider: #252a34;
  --demo-text: #c9d1dd;
  --demo-text-strong: #e6ebf2;
  --demo-text-muted: #7c8798;
  --demo-text-dim: #8b95a5;
  --demo-accent: #8ecaff;
  --demo-accent-bg: rgba(77, 171, 247, 0.15);
  --demo-accent-border: #4dabf7;
  --demo-item-bg: #20242e;
  --demo-item-hover: #262b37;
  --demo-item-text: #9aa5b5;
  --demo-item-hover-text: #dbe4f0;
  --demo-item-active-bg: rgba(77, 171, 247, 0.14);
  --demo-btn-bg: #232833;
  --demo-btn-border: #333b49;
  --demo-btn-hover: #2b3240;
  --demo-btn-hover-border: #445064;
  --demo-toolbar-bg: rgba(24, 27, 33, 0.92);
  --demo-toolbar-border: #2f3643;
  --demo-toolbar-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
  --demo-scrollbar: #2f3643;
  --demo-empty-title: #6b7686;
  --demo-empty-sub: #4f5968;

  display: flex;
  width: 100%;
  height: 100%;
  overflow: hidden;
  color: var(--demo-text);
  background: var(--demo-bg);
  font-size: 13px;
  transition:
    color 0.2s,
    background-color 0.2s;

  &.theme-light {
    --demo-bg: #f5f6f8;
    --demo-panel-bg: #ffffff;
    --demo-panel-border: #e4e7ed;
    --demo-divider: #e9edf3;
    --demo-text: #34495e;
    --demo-text-strong: #1f2937;
    --demo-text-muted: #7b8794;
    --demo-text-dim: #6b7280;
    --demo-accent: #2563eb;
    --demo-accent-bg: rgba(37, 99, 235, 0.1);
    --demo-accent-border: #3b82f6;
    --demo-item-bg: #f3f5f8;
    --demo-item-hover: #eaeef4;
    --demo-item-text: #5b6675;
    --demo-item-hover-text: #1f2937;
    --demo-item-active-bg: rgba(59, 130, 246, 0.12);
    --demo-btn-bg: #f3f5f8;
    --demo-btn-border: #d7dde6;
    --demo-btn-hover: #eaeef4;
    --demo-btn-hover-border: #b8c4d4;
    --demo-toolbar-bg: rgba(255, 255, 255, 0.92);
    --demo-toolbar-border: #dfe4ec;
    --demo-toolbar-shadow: 0 4px 14px rgba(15, 23, 42, 0.12);
    --demo-scrollbar: #cbd5e1;
    --demo-empty-title: #94a3b8;
    --demo-empty-sub: #a8b3c2;
  }
}
</style>
