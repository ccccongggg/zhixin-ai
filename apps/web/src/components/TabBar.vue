<script setup lang="ts">
import { useRoute } from 'vue-router';

interface TabItem {
  name: string;
  label: string;
  to: string;
  icon: string[];
}

/** PRD：底部固定「关系 — 首页 — 我的」，首页居中且默认进入 */
const tabs: TabItem[] = [
  {
    name: 'relations',
    label: '关系',
    to: '/relations',
    icon: [
      'M8.5 11a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Z',
      'M16.5 20a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Z',
      'm10.8 9.4 3.4 3.2',
    ],
  },
  {
    name: 'home',
    label: '首页',
    to: '/',
    icon: ['M4 10.6 12 4l8 6.6V20a1 1 0 0 1-1 1h-4.2v-6.2H9.2V21H5a1 1 0 0 1-1-1Z'],
  },
  {
    name: 'me',
    label: '我的',
    to: '/me',
    icon: ['M12 11.6a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6Z', 'M4.6 20a7.4 7.4 0 0 1 14.8 0'],
  },
];

const route = useRoute();
</script>

<template>
  <nav class="tabbar">
    <router-link
      v-for="tab in tabs"
      :key="tab.name"
      :to="tab.to"
      class="tab"
      :class="{ active: route.name === tab.name || (tab.name === 'home' && route.name === 'person') }"
    >
      <span class="tab-icon">
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            v-for="(d, index) in tab.icon"
            :key="index"
            :d="d"
            fill="none"
            stroke="currentColor"
            stroke-width="1.55"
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
  left: 0;
  right: 0;
  bottom: 0;
  height: calc(var(--tab-h) + env(safe-area-inset-bottom, 0px));
  padding-bottom: env(safe-area-inset-bottom, 0px);
  display: flex;
  align-items: center;
  justify-content: space-around;
  background: rgba(246, 242, 236, 0.92);
  backdrop-filter: blur(14px);
  border-top: 1px solid var(--line);
  z-index: 10;
}

.tab {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  color: var(--muted);
  font-size: 10px;
  letter-spacing: 0.08em;
  transition: color 0.18s ease;
}

.tab-icon {
  display: grid;
  place-items: center;
  width: 46px;
  height: 27px;
  border-radius: 999px;
  transition: background 0.18s ease, color 0.18s ease;
}

.tab.active {
  color: var(--accent-ink);
}

.tab.active .tab-icon {
  background: var(--accent-soft);
}

.tab-label {
  line-height: 1;
}
</style>
