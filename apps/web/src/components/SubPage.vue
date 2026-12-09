<script setup lang="ts">
import { useRouter } from 'vue-router';

defineProps<{ title: string; lead?: string }>();

const router = useRouter();
</script>

<template>
  <div class="page sub-page">
    <header class="appbar">
      <button class="icon-btn" aria-label="返回" @click="router.back()">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M14 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <h1 class="appbar-title">{{ title }}</h1>
      <div class="appbar-right">
        <slot name="action" />
      </div>
    </header>

    <p v-if="lead" class="lead">{{ lead }}</p>

    <div class="page-scroll">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.sub-page {
  padding-bottom: calc(var(--tab-h) + 18px);
}

.appbar-right {
  justify-self: end;
  display: flex;
  align-items: center;
}

.lead {
  margin: 2px 2px 14px;
  font-size: 12.5px;
  color: var(--muted);
  line-height: 1.6;
}
</style>
