<script setup lang="ts">
import { useRoute } from 'vue-router';

interface TabItem {
  name: string;
  label: string;
  to: string;
  icon: string[];
}

const tabs: TabItem[] = [
  {
    name: 'chat',
    label: '倾诉',
    to: '/',
    icon: ['M20 4H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3v4l5.2-4H20a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Z'],
  },
  {
    name: 'mood',
    label: '心情',
    to: '/mood',
    icon: ['M12 20.5S4.5 15.8 4.5 10.4A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.5 3.2c0 5.4-7.5 10.1-7.5 10.1Z'],
  },
  {
    name: 'me',
    label: '我的',
    to: '/me',
    icon: ['M12 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z', 'M4.5 20a7.5 7.5 0 0 1 15 0'],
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
      :class="{ active: route.name === tab.name }"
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
  background: rgba(251, 247, 242, 0.9);
  backdrop-filter: blur(14px);
  border-top: 1px solid var(--line);
  z-index: 10;
}

.tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  color: var(--muted);
  font-size: 10px;
  letter-spacing: 0.06em;
  transition: color 0.18s ease;
  height: 100%;
  justify-content: center;
}

.tab-icon {
  display: grid;
  place-items: center;
  width: 46px;
  height: 28px;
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
