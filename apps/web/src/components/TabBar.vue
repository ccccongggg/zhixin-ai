<script setup lang="ts">
import { useRoute } from 'vue-router';

interface TabItem {
  name: string;
  label: string;
  to: string;
  icon: string[];
}

/** PRD：底部固定「关系 — 首页 — 我的」，首页居中且默认进入（D 版：白色浮条 + 淡蓝选中胶囊） */
const tabs: TabItem[] = [
  {
    name: 'relations',
    label: '关系',
    to: '/relations',
    icon: [
      'M8.6 11.2a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6Z',
      'M16.6 20.2a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2Z',
      'm11 9.6 3.2 3',
    ],
  },
  {
    name: 'home',
    label: '首页',
    to: '/',
    icon: ['M4 10.4 12 4l8 6.4V20a1 1 0 0 1-1 1h-4.1v-6.1H9.1V21H5a1 1 0 0 1-1-1Z'],
  },
  {
    name: 'me',
    label: '我的',
    to: '/me',
    icon: ['M12 11.4a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4Z', 'M4.8 20a7.2 7.2 0 0 1 14.4 0'],
  },
];

const route = useRoute();

/** 子页面（人物档案、事项详情等）仍高亮所属 tab */
const PARENT_TAB: Record<string, string> = {
  person: 'relations',
  item: 'home',
  'item-edit': 'home',
  search: 'home',
  backlog: 'home',
  reminders: 'me',
  review: 'me',
  materials: 'me',
  imports: 'me',
  display: 'me',
  privacy: 'me',
  profile: 'me',
  style: 'me',
};

function activeName(): string {
  const name = String(route.name ?? '');
  return PARENT_TAB[name] ?? name;
}
</script>

<template>
  <nav class="tabbar">
    <router-link
      v-for="tab in tabs"
      :key="tab.name"
      :to="tab.to"
      class="tab"
      :class="{ active: activeName() === tab.name }"
    >
      <span class="tab-icon">
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            v-for="(d, index) in tab.icon"
            :key="index"
            :d="d"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </span>
      <span class="tab-label">{{ tab.label }}</span>
    </router-link>
  </nav>
</template>

<style scoped>
.tabbar {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: calc(8px + env(safe-area-inset-bottom, 0px));
  height: 58px;
  padding: 0 6px;
  display: flex;
  align-items: center;
  justify-content: space-around;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(18px);
  border-radius: 22px;
  box-shadow: 0 1px 2px rgba(20, 20, 22, 0.05), 0 14px 30px -20px rgba(20, 20, 22, 0.35);
  z-index: 11;
}

.tab {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  color: var(--muted-2);
  font-size: 10px;
  border-radius: 18px;
  transition: color 0.18s ease;
}

.tab-icon {
  display: grid;
  place-items: center;
  width: 54px;
  height: 28px;
  border-radius: 999px;
  transition: background 0.18s ease, color 0.18s ease;
}

.tab.active {
  color: var(--accent-ink);
  font-weight: 600;
}

.tab.active .tab-icon {
  background: var(--accent-soft);
}

.tab-label {
  line-height: 1;
  letter-spacing: 0.02em;
}
</style>
