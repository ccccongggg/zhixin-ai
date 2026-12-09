<script setup lang="ts">
withDefaults(defineProps<{ rows?: number; variant?: 'list' | 'form' }>(), {
  rows: 3,
  variant: 'list',
});
</script>

<template>
  <div class="sk" :class="`sk-${variant}`" aria-busy="true" aria-live="polite">
    <div v-for="row in rows" :key="row" class="sk-row">
      <span v-if="variant === 'list'" class="sk-avatar" />
      <span class="sk-body">
        <span class="sk-line w-70" />
        <span class="sk-line w-45" />
      </span>
    </div>
  </div>
</template>

<style scoped>
.sk {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 6px 0;
}

.sk-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border-radius: 18px;
  background: var(--surface);
  box-shadow: var(--shadow-1);
}

.sk-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  flex: none;
}

.sk-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sk-line,
.sk-avatar {
  background: linear-gradient(90deg, var(--surface-3) 25%, var(--surface-2) 37%, var(--surface-3) 63%);
  background-size: 400% 100%;
  animation: sk-shimmer 1.4s ease-in-out infinite;
  border-radius: 6px;
}

.sk-line {
  height: 10px;
}

.w-70 {
  width: 70%;
}

.w-45 {
  width: 45%;
}

.sk-form .sk-row {
  padding: 12px 14px;
  border-radius: 14px;
  box-shadow: none;
  background: var(--surface);
}

@keyframes sk-shimmer {
  0% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0 50%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sk-line,
  .sk-avatar {
    animation: none;
  }
}
</style>
