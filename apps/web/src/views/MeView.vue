<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { Account, BillingSummary, Material, Memory, Order, PlanItem } from '@zhixin/shared';
import { ApiError, api } from '../api/client';
import { formatPrice } from '../utils/format';

const router = useRouter();

const account = ref<Account | null>(null);
const billing = ref<BillingSummary | null>(null);
const materials = ref<Material[]>([]);
const pendingMemories = ref<(Memory & { personName: string })[]>([]);
const pendingItems = ref<PlanItem[]>([]);
const reminderCount = ref(0);
const loading = ref(true);
const feedback = ref('');

const order = ref<Order | null>(null);
const creating = ref(false);
const paying = ref(false);
const refundOrder = ref<Order | null>(null);
const refundReason = ref('');
const submittingRefund = ref(false);

let pollTimer: number | undefined;
let feedbackTimer: number | undefined;

const paidActive = computed(() => {
  const paid = billing.value?.paid;
  if (!paid || paid.status !== 'ACTIVE') return false;
  const left = paid.total - paid.used - paid.reserved;
  return left > 0 && (!paid.endAt || new Date(paid.endAt).getTime() > Date.now());
});

const paidLeft = computed(() => {
  const paid = billing.value?.paid;
  return paid ? Math.max(0, paid.total - paid.used - paid.reserved) : 0;
});

const trialLeft = computed(() => {
  const trial = billing.value?.trial;
  return trial ? Math.max(0, trial.total - trial.used - trial.reserved) : 0;
});

const expireLabel = computed(() => {
  const end = billing.value?.paid?.endAt;
  if (!end) return '';
  const date = new Date(end);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日到期`;
});

const canBuy = computed(() => !paidActive.value);

function flash(message: string): void {
  feedback.value = message;
  if (feedbackTimer) window.clearTimeout(feedbackTimer);
  feedbackTimer = window.setTimeout(() => {
    feedback.value = '';
  }, 2600);
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [accountData, billingData, materialList, pending, items, remindersData] = await Promise.all([
      api.account(),
      api.billingSummary(),
      api.materials(),
      api.pendingMemories(),
      api.items({ status: 'pending' }),
      api.reminders(),
    ]);
    account.value = accountData;
    billing.value = billingData;
    materials.value = materialList;
    pendingMemories.value = pending;
    pendingItems.value = items;
    reminderCount.value = remindersData.counts.total;
  } catch (caught) {
    flash(caught instanceof Error ? caught.message : '加载失败');
  } finally {
    loading.value = false;
  }
}

onMounted(load);
onUnmounted(stopPolling);

function stopPolling(): void {
  if (pollTimer) {
    window.clearTimeout(pollTimer);
    pollTimer = undefined;
  }
}

async function buy(): Promise<void> {
  if (creating.value || !canBuy.value) return;
  creating.value = true;
  try {
    order.value = await api.createOrder();
  } catch (caught) {
    flash(caught instanceof ApiError ? caught.message : '下单失败');
  } finally {
    creating.value = false;
  }
}

async function mockPayNow(): Promise<void> {
  if (!order.value) return;
  paying.value = true;
  try {
    order.value = await api.mockPay(order.value.outTradeNo);
    await load();
    flash('付款已确认，权益已开通（模拟通道，无真实扣款）');
    stopPolling();
  } catch {
    flash('模拟支付失败');
  } finally {
    paying.value = false;
  }
}

async function pollOrder(outTradeNo: string, attempt = 0): Promise<void> {
  paying.value = true;
  try {
    const latest = await api.getOrder(outTradeNo);
    order.value = latest;
    if (latest.status === 'PAID') {
      paying.value = false;
      await load();
      flash('权益已到账');
      return;
    }
    if (attempt >= 20) {
      paying.value = false;
      flash('暂未收到支付结果，可稍后回来查看');
      return;
    }
    pollTimer = window.setTimeout(() => void pollOrder(outTradeNo, attempt + 1), 1500);
  } catch {
    paying.value = false;
    flash('查询订单失败');
  }
}

function closeOrder(): void {
  stopPolling();
  paying.value = false;
  order.value = null;
}

function openRefund(target: Order): void {
  refundOrder.value = target;
  refundReason.value = '';
}

async function submitRefund(): Promise<void> {
  if (!refundOrder.value || submittingRefund.value) return;
  if (refundReason.value.trim().length < 2) {
    flash('写一句原因吧，人工审核会看');
    return;
  }
  submittingRefund.value = true;
  try {
    await api.requestRefund(refundOrder.value.id, refundReason.value.trim());
    refundOrder.value = null;
    await load();
    flash('售后申请已提交，人工审核中');
  } catch (caught) {
    flash(caught instanceof ApiError ? caught.message : '提交失败');
  } finally {
    submittingRefund.value = false;
  }
}

function statusLabel(status: Order['status']): string {
  if (status === 'PAID') return '已支付';
  if (status === 'WAITING') return '待支付';
  if (status === 'CLOSED') return '已关闭';
  if (status === 'UNKNOWN') return '结果未知';
  return '已创建';
}

function go(path: string): void {
  void router.push(path);
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1 class="big-title">我的</h1>
        <p class="date-line">个人资料与数据管理</p>
      </div>
    </header>

    <div class="page-scroll">
      <button class="profile-card" @click="go('/me/profile')">
        <span class="avatar">{{ account?.initial ?? '晨' }}</span>
        <span class="profile-main">
          <span class="nickname">{{ account?.nickname ?? '阿晨' }}</span>
          <span class="profile-sub">关于我与表达偏好</span>
        </span>
        <svg class="chev" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>

      <div class="stat-row stats">
        <div class="stat">
          <span class="stat-num">{{ account?.stats.people ?? '—' }}</span>
          <span class="stat-label">记录人物</span>
        </div>
        <div class="stat">
          <span class="stat-num">{{ pendingItems.length }}</span>
          <span class="stat-label">本周事项</span>
        </div>
        <div class="stat">
          <span class="stat-num">{{ pendingMemories.length }}</span>
          <span class="stat-label">待确认记忆</span>
        </div>
      </div>

      <div class="list-card menu">
        <button class="row-item" @click="go('/me/materials')">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M4 7h16v12H4z" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="M4 7l3-3h10l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="row-body"><span class="row-title">素材与心愿</span></span>
          <span class="menu-count">{{ materials.length }}</span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <button class="row-item" @click="go('/me/review')">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="m5 12.5 4.2 4.2L19 6.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="row-body"><span class="row-title">记忆审核</span></span>
          <span v-if="pendingMemories.length" class="badge">{{ pendingMemories.length }}</span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <button class="row-item" @click="go('/me/imports')">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="M12 7.6V12l3 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </span>
          <span class="row-body"><span class="row-title">导入记录</span></span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <button class="row-item" @click="go('/reminders')">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M18 8.5a6 6 0 0 0-12 0c0 6-2.4 7-2.4 7h16.8S18 14.5 18 8.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
              <path d="M10 19a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </span>
          <span class="row-body"><span class="row-title">我的提醒</span></span>
          <span v-if="reminderCount" class="badge">{{ reminderCount }}</span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <button class="row-item" @click="go('/me/display')">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M6 16.5V9a6 6 0 0 1 12 0v7.5" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="M4.4 16.5h15.2M10 19.6a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </span>
          <span class="row-body"><span class="row-title">提醒与展示</span></span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <button class="row-item" @click="go('/me/privacy')">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M12 4.2 19 7v5.2c0 4-3 6.6-7 7.8-4-1.2-7-3.8-7-7.8V7Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
              <path d="m9.2 12 2 2 3.6-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="row-body"><span class="row-title">数据与隐私</span></span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>

      <!-- 高级服务 -->
      <section class="block">
        <div class="section-head">
          <h2 class="section-title">高级服务</h2>
          <span class="pill">{{ billing?.activeSource === 'paid' ? '高级包生效中' : '试用中' }}</span>
        </div>

        <div v-if="loading" class="skeleton">正在读取权益…</div>
        <div v-else-if="billing" class="white-card service">
          <div class="service-head">
            <div>
              <p class="service-name">{{ billing.product.name }}</p>
              <p class="service-desc">
                ¥{{ formatPrice(billing.product.priceCents) }} / {{ billing.product.durationDays }} 天 /
                {{ billing.product.quota }} 次 · 不自动续费
              </p>
            </div>
            <span class="service-price">¥{{ formatPrice(billing.product.priceCents) }}</span>
          </div>

          <div class="quota-row">
            <div class="quota">
              <span class="quota-num">{{ paidActive ? paidLeft : trialLeft }}</span>
              <span class="quota-label">{{ paidActive ? '高级包剩余次数' : '试用剩余次数' }}</span>
            </div>
            <div class="quota-side">
              <p v-if="paidActive" class="quota-expire">{{ expireLabel }}</p>
              <p class="quota-trial">试用 {{ trialLeft }} / {{ billing.trial.total }}</p>
            </div>
          </div>

          <p v-if="paidActive" class="service-note">有效包内不展示重复购买，避免叠加。</p>
          <button v-else class="btn btn-black btn-block service-btn" :disabled="creating" @click="buy">
            {{ creating ? '正在创建订单…' : `开通 ${formatPrice(billing.product.priceCents)} 元体验包` }}
          </button>

          <p class="service-fine">一次主动付款，无自动续费；失败与澄清不扣次；已有资料不会因到期被删除。</p>
        </div>
      </section>

      <!-- 订单 -->
      <section class="block">
        <div class="section-head">
          <h2 class="section-title">我的订单</h2>
          <span class="section-count">{{ billing?.orders.length ?? 0 }} 笔</span>
        </div>

        <div v-if="billing && billing.orders.length" class="orders">
          <div v-for="entry in billing.orders" :key="entry.id" class="white-card order-row">
            <div class="order-main">
              <p class="order-name">{{ entry.productName }}</p>
              <p class="order-meta">{{ entry.outTradeNo }} · {{ entry.createdAt.slice(0, 16).replace('T', ' ') }}</p>
            </div>
            <div class="order-side">
              <span class="order-amount">¥{{ formatPrice(entry.amountCents) }}</span>
              <span class="order-status" :class="{ paid: entry.status === 'PAID' }">{{ statusLabel(entry.status) }}</span>
            </div>
            <button
              v-if="entry.status === 'PAID' && entry.entitlementStatus === 'ACTIVE'"
              class="order-refund"
              @click="openRefund(entry)"
            >
              申请售后
            </button>
          </div>
        </div>
        <p v-else class="empty-text">还没有订单。开通后这里能看到支付、权益与售后状态。</p>
      </section>

      <p class="version">v0.3.0 · D 版视觉 · PRD V1.2</p>
    </div>

    <transition name="fade">
      <div v-if="feedback" class="toast">{{ feedback }}</div>
    </transition>

    <!-- 支付弹层 -->
    <transition name="fade">
      <div v-if="order" class="mask" @click.self="closeOrder">
        <div class="sheet">
          <header class="sheet-head">
            <div>
              <p class="eyebrow">订单确认</p>
              <h3>{{ order.productName }}</h3>
            </div>
            <button class="sheet-close" aria-label="关闭" @click="closeOrder">×</button>
          </header>

          <div class="sheet-rows">
            <div class="sheet-row"><span>金额</span><strong>¥{{ formatPrice(order.amountCents) }}</strong></div>
            <div class="sheet-row"><span>订单号</span><code>{{ order.outTradeNo }}</code></div>
            <div class="sheet-row"><span>30 天 / 100 次</span><span>不自动续费</span></div>
            <div class="sheet-row">
              <span>状态</span>
              <span :class="order.status === 'PAID' ? 'ok' : 'wait'">{{ statusLabel(order.status) }}</span>
            </div>
          </div>

          <div class="sheet-actions">
            <template v-if="order.status === 'PAID'">
              <button class="btn btn-light btn-block" @click="closeOrder">完成</button>
            </template>
            <template v-else>
              <button class="btn btn-black" :disabled="paying" @click="mockPayNow">模拟支付成功</button>
              <button class="btn btn-light" :disabled="paying" @click="pollOrder(order.outTradeNo)">
                {{ paying ? '查询中…' : '我已完成支付' }}
              </button>
            </template>
          </div>
          <p class="sheet-tip">骨架阶段为模拟渠道，不产生真实扣款；接入支付宝 Vibe Pay 后替换。</p>
        </div>
      </div>
    </transition>

    <!-- 售后弹层 -->
    <transition name="fade">
      <div v-if="refundOrder" class="mask" @click.self="refundOrder = null">
        <div class="sheet">
          <header class="sheet-head">
            <div>
              <p class="eyebrow">申请售后</p>
              <h3>人工审核 · 整单退款</h3>
            </div>
            <button class="sheet-close" aria-label="关闭" @click="refundOrder = null">×</button>
          </header>
          <p class="refund-note">首版不自动判定，提交后由人工审核；未成功交付、重复付款、系统故障可申请。</p>
          <textarea v-model="refundReason" rows="3" maxlength="200" placeholder="说明一下情况，便于审核" />
          <div class="sheet-actions">
            <button class="btn btn-black btn-block" :disabled="submittingRefund" @click="submitRefund">
              {{ submittingRefund ? '提交中…' : '提交售后申请' }}
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.profile-card {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 16px;
  border-radius: 22px;
  background: var(--accent-soft-2);
  text-align: left;
}

.avatar {
  flex: none;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--c-work);
  color: var(--c-work-ink);
  font-size: 20px;
  font-weight: 600;
}

.profile-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nickname {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.profile-sub {
  font-size: 11.5px;
  color: var(--muted);
}

.profile-card .chev {
  color: #b9b9c2;
  flex: none;
}

.stats {
  margin-top: 10px;
}

.menu {
  margin-top: 12px;
  padding: 0 14px;
}

.menu-count {
  font-size: 11.5px;
  color: var(--muted);
  margin-right: 2px;
}

.badge {
  min-width: 19px;
  height: 19px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-size: 10.5px;
  line-height: 19px;
  text-align: center;
  margin-right: 2px;
}

.block {
  margin-top: 22px;
}

.block .section-head {
  margin-top: 0;
}

.skeleton {
  padding: 22px;
  text-align: center;
  font-size: 11.5px;
  color: var(--muted);
}

.service {
  padding: 16px;
}

.service-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.service-name {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
}

.service-desc {
  margin: 5px 0 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.6;
}

.service-price {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.quota-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}

.quota {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.quota-num {
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.04em;
  line-height: 1;
}

.quota-label {
  font-size: 11px;
  color: var(--muted);
}

.quota-side {
  text-align: right;
}

.quota-expire {
  margin: 0;
  font-size: 11px;
  color: var(--accent-ink);
}

.quota-trial {
  margin: 4px 0 0;
  font-size: 10.5px;
  color: var(--muted);
}

.service-note {
  margin: 12px 0 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.6;
}

.service-btn {
  margin-top: 14px;
}

.service-fine {
  margin: 12px 0 0;
  font-size: 10.5px;
  color: var(--muted-2);
  line-height: 1.7;
}

.orders {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.order-row {
  padding: 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.order-main {
  flex: 1;
  min-width: 0;
}

.order-name {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
}

.order-meta {
  margin: 4px 0 0;
  font-size: 10.5px;
  color: var(--muted);
}

.order-side {
  text-align: right;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.order-amount {
  font-size: 13px;
  font-weight: 600;
}

.order-status {
  font-size: 10.5px;
  color: var(--muted);
}

.order-status.paid {
  color: var(--ok);
}

.order-refund {
  width: 100%;
  text-align: left;
  font-size: 11px;
  color: var(--accent-ink);
  padding-top: 8px;
  border-top: 1px solid var(--line);
}

.empty-text {
  margin: 0;
  padding: 16px;
  font-size: 11.5px;
  color: var(--muted);
  background: var(--surface);
  border-radius: var(--radius-lg);
  line-height: 1.7;
}

.version {
  margin: 24px 0 4px;
  text-align: center;
  font-size: 10.5px;
  color: var(--muted-2);
}

/* 弹层 */
.mask {
  position: absolute;
  inset: 0;
  background: rgba(16, 16, 20, 0.34);
  display: flex;
  align-items: flex-end;
  z-index: 24;
}

.sheet {
  width: 100%;
  background: var(--surface);
  border-radius: 26px 26px 0 0;
  padding: 18px 18px calc(16px + env(safe-area-inset-bottom, 0px));
}

.sheet-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.sheet-head h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.sheet-close {
  font-size: 22px;
  color: var(--muted);
  line-height: 1;
}

.sheet-rows {
  margin-top: 14px;
}

.sheet-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  font-size: 12.5px;
  border-bottom: 1px solid var(--line);
}

.sheet-row span:first-child {
  color: var(--muted);
}

.sheet-row code {
  font-size: 11px;
  color: var(--ink-2);
}

.sheet-actions {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}

.sheet-actions .btn {
  flex: 1;
}

.sheet-tip {
  margin: 10px 0 0;
  font-size: 10.5px;
  color: var(--muted-2);
  text-align: center;
  line-height: 1.6;
}

.refund-note {
  margin: 12px 0;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--muted);
}

.sheet textarea {
  width: 100%;
  background: var(--surface-2);
  border-radius: 14px;
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.6;
}

.ok {
  color: var(--ok);
}

.wait {
  color: var(--accent-ink);
}

.toast {
  position: absolute;
  left: 50%;
  bottom: calc(var(--tab-h) + 28px);
  transform: translateX(-50%);
  padding: 9px 16px;
  border-radius: 999px;
  background: var(--btn);
  color: #fff;
  font-size: 11.5px;
  white-space: nowrap;
  z-index: 30;
}
</style>
