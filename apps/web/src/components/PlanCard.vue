<script setup lang="ts">
import type { Plan } from '@zhixin/shared';
import { formatPrice, periodLabel } from '../utils/format';

defineProps<{
  plan: Plan;
  busy?: boolean;
}>();

defineEmits<{
  select: [plan: Plan];
}>();
</script>

<template>
  <article class="plan card" :class="{ featured: plan.recommended }">
    <header class="plan-head">
      <div>
        <p class="plan-name">{{ plan.name }}</p>
        <p class="plan-tagline">{{ plan.tagline }}</p>
      </div>
      <span v-if="plan.recommended" class="badge">推荐</span>
    </header>

    <p class="price">
      <span class="currency">¥</span>{{ formatPrice(plan.priceCents) }}
      <span class="period">{{ periodLabel(plan.period) }}</span>
      <span v-if="plan.originalPriceCents" class="original">¥{{ formatPrice(plan.originalPriceCents) }}</span>
    </p>

    <ul class="highlights">
      <li v-for="item in plan.highlights" :key="item">{{ item }}</li>
    </ul>

    <button class="btn btn-primary plan-btn" :disabled="busy" @click="$emit('select', plan)">
      {{ busy ? '正在下单…' : '开通' }}
    </button>
  </article>
</template>

<style scoped>
.plan {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.plan.featured {
  border-color: #e6c4aa;
  background: linear-gradient(165deg, #fffdfa 0%, #fdf4ea 100%);
}

.plan-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

.plan-name {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.plan-tagline {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}

.badge {
  flex: none;
  align-self: flex-start;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 10px;
  letter-spacing: 0.08em;
  background: var(--accent);
  color: #fff8f2;
}

.price {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 28px;
  line-height: 1;
  color: var(--accent-ink);
  display: flex;
  align-items: baseline;
  gap: 2px;
}

.currency {
  font-size: 15px;
  margin-right: 1px;
}

.period {
  font-family: var(--font-sans);
  font-size: 12px;
  color: var(--muted);
  margin-left: 2px;
}

.original {
  font-family: var(--font-sans);
  font-size: 12px;
  color: #b6a99c;
  text-decoration: line-through;
  margin-left: 8px;
}

.highlights {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.highlights li {
  position: relative;
  padding-left: 14px;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--ink-2);
}

.highlights li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #d9c3ae;
}

.plan-btn {
  margin-top: 4px;
  height: 40px;
  width: 100%;
}
</style>
