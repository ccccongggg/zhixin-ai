<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import type { HealthPayload, Order, Plan, UserProfile } from '@zhixin/shared';
import PlanCard from '../components/PlanCard.vue';
import { ApiError, api } from '../api/client';
import { formatPrice, shortDate } from '../utils/format';

const plans = ref<Plan[]>([]);
const me = ref<UserProfile | null>(null);
const health = ref<HealthPayload | null>(null);
const loading = ref(true);
const busyPlanId = ref<string | null>(null);
const order = ref<Order | null>(null);
const paying = ref(false);
const feedback = ref('');

let pollTimer: number | undefined;
let feedbackTimer: number | undefined;

const paidPlans = computed(() => plans.value.filter((plan) => plan.priceCents > 0));
const payUrl = computed(() => {
  const params = order.value?.payParams ?? {};
  const url = params.payUrl;
  return typeof url === 'string' ? url : null;
});
const isMockOrder = computed(() => Boolean(order.value?.payParams?.mock));
const currentPlanName = computed(() => {
  const planId = me.value?.membership.planId;
  return plans.value.find((plan) => plan.id === planId)?.name ?? '免费版';
});

onMounted(async () => {
  try {
    const [planList, profile, healthPayload] = await Promise.all([api.plans(), api.me(), api.health()]);
    plans.value = planList;
    me.value = profile;
    health.value = healthPayload;
  } catch {
    flash('数据没加载出来，检查后端是否启动');
  } finally {
    loading.value = false;
  }
});

onUnmounted(stopPolling);

function flash(message: string): void {
  feedback.value = message;
  if (feedbackTimer) window.clearTimeout(feedbackTimer);
  feedbackTimer = window.setTimeout(() => {
    feedback.value = '';
  }, 2600);
}

async function subscribe(plan: Plan): Promise<void> {
  if (busyPlanId.value || paying.value) return;
  busyPlanId.value = plan.id;
  try {
    order.value = await api.createOrder({ planId: plan.id, channel: 'h5' });
  } catch (error) {
    flash(error instanceof ApiError ? error.message : '下单失败，稍后再试');
  } finally {
    busyPlanId.value = null;
  }
}

function openPayUrl(): void {
  if (payUrl.value) window.open(payUrl.value, '_blank', 'noopener');
  if (order.value) void pollOrder(order.value.outTradeNo);
}

async function mockPayNow(): Promise<void> {
  if (!order.value) return;
  try {
    order.value = await api.mockPay(order.value.outTradeNo);
    stopPolling();
    paying.value = false;
    flash('开通成功（演示通道，未产生真实扣款）');
  } catch {
    flash('模拟支付失败');
  }
}

function stopPolling(): void {
  if (pollTimer) {
    window.clearTimeout(pollTimer);
    pollTimer = undefined;
  }
}

async function pollOrder(outTradeNo: string, attempt = 0): Promise<void> {
  paying.value = true;
  try {
    const latest = await api.getOrder(outTradeNo);
    if (latest.status === 'paid') {
      order.value = latest;
      paying.value = false;
      flash('支付成功，权益已开通（演示）');
      return;
    }
    if (attempt >= 20) {
      paying.value = false;
      flash('暂未收到支付结果，可稍后重新查询');
      return;
    }
    pollTimer = window.setTimeout(() => void pollOrder(outTradeNo, attempt + 1), 1500);
  } catch {
    paying.value = false;
    flash('查询订单失败');
  }
}

function closeSheet(): void {
  stopPolling();
  paying.value = false;
  order.value = null;
}
</script>

<template>
  <div class="page">
    <header class="head">
      <p class="eyebrow">我的</p>
      <h1 class="title">把这里当成一个角落</h1>
    </header>

    <div class="page-scroll">
      <section class="profile card">
        <div class="avatar">知</div>
        <div class="profile-main">
          <p class="nickname">{{ me?.nickname ?? '访客' }}</p>
          <p class="membership">
            <span class="pill">{{ currentPlanName }}</span>
            <span class="join">今天开始记录</span>
          </p>
        </div>
      </section>

      <section class="stats">
        <div class="stat">
          <span class="stat-value">{{ me?.stats.chatDays ?? 0 }}</span>
          <span class="stat-label">倾诉天数</span>
        </div>
        <div class="stat">
          <span class="stat-value">{{ me?.stats.messageCount ?? 0 }}</span>
          <span class="stat-label">说过的话</span>
        </div>
        <div class="stat">
          <span class="stat-value">{{ me?.stats.checkinStreak ?? 0 }}</span>
          <span class="stat-label">连续打卡</span>
        </div>
      </section>

      <section class="plans">
        <div class="section-head">
          <h2>会员</h2>
          <span class="channel">
            <i class="dot" :class="{ live: health?.ai === 'live' }" />
            通道 {{ health?.paymentProvider ?? 'mock' }}
          </span>
        </div>

        <p class="notice">当前为骨架阶段的模拟支付通道，不会产生真实扣款；真实渠道由支付会话接入后自动替换。</p>

        <div v-if="loading" class="skeleton">套餐加载中…</div>
        <div v-else class="plan-list">
          <PlanCard
            v-for="plan in paidPlans"
            :key="plan.id"
            :plan="plan"
            :busy="busyPlanId === plan.id"
            @select="subscribe"
          />
        </div>
      </section>

      <section class="about">
        <button class="about-row" @click="flash('「关于知心」等 PRD 定稿后补全')">
          <span>关于知心</span>
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </button>
        <button class="about-row" @click="flash('隐私说明：本地骨架阶段不采集任何个人信息')">
          <span>隐私说明</span>
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </button>
        <p class="version">v0.1.0-scaffold · 骨架版本</p>
      </section>
    </div>

    <transition name="fade">
      <div v-if="feedback" class="toast">{{ feedback }}</div>
    </transition>

    <transition name="sheet">
      <div v-if="order" class="sheet-mask" @click.self="closeSheet">
        <div class="sheet">
          <div class="sheet-head">
            <div>
              <p class="eyebrow">订单确认</p>
              <h3>{{ order.planName }}</h3>
            </div>
            <button class="close" aria-label="关闭" @click="closeSheet">×</button>
          </div>

          <div class="sheet-body">
            <div class="line">
              <span>金额</span>
              <strong>¥{{ formatPrice(order.amountCents) }}</strong>
            </div>
            <div class="line">
              <span>订单号</span>
              <code>{{ order.outTradeNo }}</code>
            </div>
            <div class="line">
              <span>创建时间</span>
              <span>{{ shortDate(order.createdAt) }}</span>
            </div>
            <div class="line">
              <span>状态</span>
              <span class="status" :class="{ paid: order.status === 'paid' }">
                {{ order.status === 'paid' ? '已支付' : '待支付' }}
              </span>
            </div>
          </div>

          <div class="sheet-actions">
            <template v-if="order.status === 'paid'">
              <button class="btn btn-ghost" @click="closeSheet">完成</button>
            </template>
            <template v-else>
              <button v-if="isMockOrder" class="btn btn-primary" :disabled="paying" @click="mockPayNow">
                模拟支付成功
              </button>
              <button v-if="payUrl && !isMockOrder" class="btn btn-primary" @click="openPayUrl">去支付</button>
              <button class="btn btn-ghost" :disabled="paying" @click="pollOrder(order.outTradeNo)">
                {{ paying ? '等待支付结果…' : '我已完成支付' }}
              </button>
            </template>
          </div>
          <p class="sheet-tip">骨架阶段不会产生真实扣款。</p>
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.head {
  padding: 4px 2px 16px;
}

.profile {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
}

.avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--sage-soft);
  color: var(--sage);
  font-family: var(--font-serif);
  font-size: 22px;
  flex: none;
}

.profile-main {
  min-width: 0;
}

.nickname {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.membership {
  margin: 7px 0 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.join {
  font-size: 11px;
  color: var(--muted);
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-top: 12px;
}

.stat {
  padding: 13px 8px;
  border-radius: var(--radius-md);
  background: var(--surface-2);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.stat-value {
  font-family: var(--font-serif);
  font-size: 19px;
  color: var(--ink);
}

.stat-label {
  font-size: 10.5px;
  color: var(--muted);
}

.plans {
  margin-top: 26px;
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 0 2px;
}

.section-head h2 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 16px;
  font-weight: 600;
}

.channel {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  font-size: 10.5px;
  color: var(--muted);
}

.dot.live {
  background: var(--accent);
}

.notice {
  margin: 10px 2px 12px;
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  background: var(--sand-soft);
  color: #8a6a45;
  font-size: 11px;
  line-height: 1.65;
}

.plan-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skeleton {
  padding: 24px;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-lg);
}

.about {
  margin-top: 26px;
  border-top: 1px solid var(--line);
  padding-top: 6px;
}

.about-row {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 13px 2px;
  font-size: 13px;
  color: var(--ink-2);
  border-bottom: 1px solid var(--line);
}

.about-row svg {
  color: #b9ada0;
}

.version {
  margin: 14px 0 0;
  text-align: center;
  font-size: 10.5px;
  color: #b3a79a;
}

.toast {
  position: absolute;
  left: 50%;
  bottom: calc(var(--tab-h) + 16px);
  transform: translateX(-50%);
  padding: 9px 16px;
  border-radius: 999px;
  background: rgba(46, 42, 38, 0.9);
  color: #fdf8f2;
  font-size: 12px;
  max-width: 86%;
  text-align: center;
  z-index: 30;
}

.sheet-mask {
  position: absolute;
  inset: 0;
  background: rgba(46, 38, 32, 0.35);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: flex-end;
  z-index: 20;
}

.sheet {
  width: 100%;
  background: var(--bg);
  border-radius: 24px 24px 0 0;
  padding: 20px 20px calc(20px + env(safe-area-inset-bottom, 0px));
  box-shadow: 0 -18px 40px -20px rgba(46, 38, 32, 0.45);
}

.sheet-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.sheet-head h3 {
  margin: 2px 0 0;
  font-family: var(--font-serif);
  font-size: 19px;
}

.close {
  font-size: 22px;
  line-height: 1;
  color: var(--muted);
  padding: 0 4px;
}

.sheet-body {
  margin: 16px 0 4px;
  border-top: 1px solid var(--line);
}

.line {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  font-size: 12.5px;
  color: var(--muted);
  border-bottom: 1px solid var(--line);
}

.line strong {
  font-family: var(--font-serif);
  font-size: 18px;
  color: var(--accent-ink);
}

.line code {
  font-size: 11px;
  color: var(--ink-2);
  letter-spacing: 0.02em;
}

.status {
  color: #a86a3f;
}

.status.paid {
  color: var(--sage);
}

.sheet-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 16px;
}

.sheet-tip {
  margin: 10px 0 0;
  text-align: center;
  font-size: 10.5px;
  color: #b0a497;
}

.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 0.2s ease;
}

.sheet-enter-active .sheet,
.sheet-leave-active .sheet {
  transition: transform 0.24s cubic-bezier(0.22, 0.61, 0.36, 1);
}

.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}

.sheet-enter-from .sheet,
.sheet-leave-to .sheet {
  transform: translateY(16%);
}
</style>
