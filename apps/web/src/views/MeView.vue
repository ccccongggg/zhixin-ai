<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import type { Account, BillingSummary, Material, Memory, Order } from '@zhixin/shared';
import { ApiError, api } from '../api/client';
import { formatPrice } from '../utils/format';
import { useAgentStore } from '../stores/agent';

const agent = useAgentStore();

const account = ref<Account | null>(null);
const billing = ref<BillingSummary | null>(null);
const materials = ref<Material[]>([]);
const pendingMemories = ref<(Memory & { personName: string })[]>([]);
const loading = ref(true);
const feedback = ref('');

const order = ref<Order | null>(null);
const creating = ref(false);
const paying = ref(false);
const refundOrder = ref<Order | null>(null);
const refundReason = ref('');
const submittingRefund = ref(false);

const remindStation = ref(true);
const dailyAdvice = ref(true);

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
    const [accountData, billingData, materialList, pending] = await Promise.all([
      api.account(),
      api.billingSummary(),
      api.materials(),
      api.pendingMemories(),
    ]);
    account.value = accountData;
    billing.value = billingData;
    materials.value = materialList;
    pendingMemories.value = pending;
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

function toggleRemind(): void {
  remindStation.value = !remindStation.value;
  flash(remindStation.value ? '站内提醒已开启' : '站内提醒已关闭（首版仅站内）');
}

function toggleAdvice(): void {
  dailyAdvice.value = !dailyAdvice.value;
  flash(dailyAdvice.value ? '每天最多 3 条关怀建议' : '已关闭主动建议');
}

function statusLabel(status: Order['status']): string {
  if (status === 'PAID') return '已支付';
  if (status === 'WAITING') return '待支付';
  if (status === 'CLOSED') return '已关闭';
  if (status === 'UNKNOWN') return '结果未知';
  return '已创建';
}
</script>

<template>
  <div class="page">
    <header class="head">
      <p class="eyebrow">我的</p>
      <h1 class="title">账户与服务</h1>
    </header>

    <div class="page-scroll">
      <section v-if="account" class="account card">
        <span class="avatar">{{ account.initial }}</span>
        <div class="account-main">
          <p class="nickname">{{ account.nickname }}</p>
          <p class="account-meta">{{ account.membership }} · 单用户，个人/工作分开</p>
        </div>
      </section>

      <section v-if="account" class="stats">
        <div class="stat"><span class="stat-value">{{ account.stats.people }}</span><span class="stat-label">人物</span></div>
        <div class="stat"><span class="stat-value">{{ account.stats.memories }}</span><span class="stat-label">记忆</span></div>
        <div class="stat"><span class="stat-value">{{ account.stats.materials }}</span><span class="stat-label">素材</span></div>
        <div class="stat"><span class="stat-value">{{ account.stats.pendingReview }}</span><span class="stat-label">待审核</span></div>
      </section>

      <!-- 高级服务 -->
      <section class="block">
        <div class="section-head">
          <h2>高级服务</h2>
          <span class="pill">{{ billing?.activeSource === 'paid' ? '高级包生效中' : '试用中' }}</span>
        </div>

        <div v-if="loading" class="skeleton">正在读取权益…</div>
        <div v-else-if="billing" class="service card">
          <div class="service-head">
            <div>
              <p class="service-name">{{ billing.product.name }}</p>
              <p class="service-desc">
                {{ formatPrice(billing.product.priceCents) }} 元 / {{ billing.product.durationDays }} 天 /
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

          <p v-if="paidActive" class="service-note">
            有效包内不展示重复购买，避免叠加。用完或到期后可再买。
          </p>
          <button v-else class="btn btn-primary service-btn" :disabled="creating" @click="buy">
            {{ creating ? '正在创建订单…' : `开通 ${formatPrice(billing.product.priceCents)} 元体验包` }}
          </button>

          <p class="service-fine">
            一次主动付款，无自动续费；失败与澄清不扣次；已有资料不会因到期被删除。
          </p>
        </div>
      </section>

      <!-- 订单 -->
      <section class="block">
        <div class="section-head">
          <h2>我的订单</h2>
          <span class="muted">{{ billing?.orders.length ?? 0 }} 笔</span>
        </div>

        <div v-if="billing && billing.orders.length" class="orders">
          <div v-for="entry in billing.orders" :key="entry.id" class="order-row card">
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

      <!-- 记忆审核 -->
      <section class="block">
        <div class="section-head">
          <h2>记忆审核</h2>
          <span class="muted">{{ pendingMemories.length }} 条待确认</span>
        </div>
        <div v-if="pendingMemories.length" class="review card">
          <div v-for="memory in pendingMemories" :key="memory.id" class="review-row">
            <span class="review-person">{{ memory.personName }}</span>
            <span class="review-text">{{ memory.content }}</span>
          </div>
          <p class="review-note">待确认的记录不参与后续建议，也不触发提醒。</p>
        </div>
        <p v-else class="empty-text">没有待确认的记忆，省心。</p>
      </section>

      <!-- 素材库 -->
      <section class="block">
        <div class="section-head">
          <h2>素材库</h2>
          <span class="muted">{{ materials.length }} 件</span>
        </div>
        <div class="materials">
          <span v-for="material in materials.slice(0, 4)" :key="material.id" class="material">
            {{ material.title }}
          </span>
        </div>
      </section>

      <!-- 提醒与展示 -->
      <section class="block">
        <h2 class="block-title">提醒与展示</h2>
        <div class="rows card">
          <button class="row" @click="toggleRemind">
            <span>站内提醒</span>
            <span class="toggle" :class="{ on: remindStation }"><i /></span>
          </button>
          <button class="row" @click="toggleAdvice">
            <span>每天最多 3 条关怀建议</span>
            <span class="toggle" :class="{ on: dailyAdvice }"><i /></span>
          </button>
          <button class="row" @click="agent.openSheet()">
            <span>与智能体说一句</span>
            <span class="row-value">打开 →</span>
          </button>
        </div>
        <p class="row-hint">首版仅站内提醒，不承诺应用关闭后的外部触达。</p>
      </section>

      <!-- 其他 -->
      <section class="block">
        <div class="rows card">
          <button class="row" @click="flash('支付到期不会删除资料；导出与删除在 PRD 后续分期')">
            <span>数据与隐私</span>
            <span class="row-value">说明 →</span>
          </button>
          <button class="row" @click="flash('问题反馈入口：比赛演示期可直接在群里 @ 我')">
            <span>帮助与反馈</span>
            <span class="row-value">联系 →</span>
          </button>
        </div>
        <p class="version">v0.2.0 · PRD V1.2 功能冻结版</p>
      </section>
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
              <button class="btn btn-ghost" @click="closeOrder">完成</button>
            </template>
            <template v-else>
              <button class="btn btn-primary" :disabled="paying" @click="mockPayNow">模拟支付成功</button>
              <button class="btn btn-ghost" :disabled="paying" @click="pollOrder(order.outTradeNo)">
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
            <button class="btn btn-primary" :disabled="submittingRefund" @click="submitRefund">
              {{ submittingRefund ? '提交中…' : '提交售后申请' }}
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.head {
  padding: 2px 2px 14px;
}

.account {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 15px;
}

.avatar {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-family: var(--font-serif);
  font-size: 19px;
  flex: none;
}

.nickname {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.account-meta {
  margin: 4px 0 0;
  font-size: 11px;
  color: var(--muted);
}

.stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 7px;
  margin-top: 10px;
}

.stat {
  padding: 11px 6px;
  border-radius: 12px;
  background: var(--surface-2);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.stat-value {
  font-family: var(--font-serif);
  font-size: 17px;
}

.stat-label {
  font-size: 10px;
  color: var(--muted);
}

.block {
  margin-top: 22px;
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 0 2px 9px;
}

.section-head h2,
.block-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 14.5px;
  font-weight: 600;
}

.block-title {
  padding: 0 2px 9px;
}

.muted {
  font-size: 10.5px;
  color: var(--muted);
}

.skeleton {
  padding: 22px;
  text-align: center;
  font-size: 11.5px;
  color: var(--muted);
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-lg);
}

.service {
  padding: 15px;
}

.service-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.service-name {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.service-desc {
  margin: 4px 0 0;
  font-size: 10.5px;
  color: var(--muted);
}

.service-price {
  font-family: var(--font-serif);
  font-size: 21px;
  color: var(--accent-ink);
}

.quota-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--line);
}

.quota {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.quota-num {
  font-family: var(--font-serif);
  font-size: 30px;
  line-height: 1;
  color: var(--accent-ink);
}

.quota-label {
  font-size: 10px;
  color: var(--muted);
}

.quota-side {
  text-align: right;
}

.quota-expire {
  margin: 0;
  font-size: 10.5px;
  color: var(--ink-2);
}

.quota-trial {
  margin: 3px 0 0;
  font-size: 10px;
  color: var(--muted);
}

.service-note {
  margin: 12px 0 0;
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--c-hobby-soft);
  color: #476a5c;
  font-size: 10.5px;
  line-height: 1.6;
}

.service-btn {
  width: 100%;
  margin-top: 12px;
}

.service-fine {
  margin: 10px 0 0;
  font-size: 9.5px;
  line-height: 1.6;
  color: #ad9f91;
}

.orders {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.order-row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 10px;
  padding: 12px 14px;
  position: relative;
}

.order-name {
  margin: 0;
  font-size: 12.5px;
}

.order-meta {
  margin: 4px 0 0;
  font-size: 9.5px;
  color: var(--muted);
}

.order-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.order-amount {
  font-family: var(--font-serif);
  font-size: 15px;
}

.order-status {
  font-size: 9.5px;
  color: #a8783f;
}

.order-status.paid {
  color: #476a5c;
}

.order-refund {
  grid-column: 1 / -1;
  justify-self: start;
  font-size: 10px;
  color: var(--muted);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.empty-text {
  margin: 2px;
  font-size: 11px;
  line-height: 1.7;
  color: var(--muted);
}

.review {
  padding: 12px 14px;
}

.review-row {
  display: flex;
  gap: 8px;
  padding: 6px 0;
  font-size: 11.5px;
  border-bottom: 1px solid var(--line);
}

.review-person {
  flex: none;
  color: var(--accent-ink);
}

.review-text {
  color: var(--ink-2);
  line-height: 1.5;
}

.review-note {
  margin: 9px 0 0;
  font-size: 9.5px;
  color: var(--muted);
}

.materials {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.material {
  padding: 6px 10px;
  border-radius: 9px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 11px;
  color: var(--ink-2);
}

.rows {
  padding: 2px 14px;
}

.row {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 12px 0;
  font-size: 12.5px;
  color: var(--ink-2);
  border-bottom: 1px solid var(--line);
  text-align: left;
}

.row:last-child {
  border-bottom: none;
}

.row-value {
  font-size: 10.5px;
  color: var(--muted);
}

.toggle {
  width: 34px;
  height: 20px;
  border-radius: 999px;
  background: var(--line-strong);
  position: relative;
  transition: background 0.16s ease;
  flex: none;
}

.toggle i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fffdf8;
  transition: transform 0.16s ease;
}

.toggle.on {
  background: var(--accent);
}

.toggle.on i {
  transform: translateX(14px);
}

.row-hint {
  margin: 8px 2px 0;
  font-size: 9.5px;
  color: #ad9f91;
}

.version {
  margin: 16px 0 0;
  text-align: center;
  font-size: 9.5px;
  color: #b3a79a;
}

.toast {
  position: absolute;
  left: 50%;
  bottom: calc(var(--tab-h) + 16px);
  transform: translateX(-50%);
  padding: 8px 14px;
  border-radius: 999px;
  background: rgba(35, 32, 28, 0.9);
  color: #fdf8f2;
  font-size: 11.5px;
  max-width: 86%;
  text-align: center;
  z-index: 30;
}

.mask {
  position: absolute;
  inset: 0;
  background: rgba(35, 30, 26, 0.34);
  display: flex;
  align-items: flex-end;
  z-index: 22;
}

.sheet {
  width: 100%;
  background: var(--bg);
  border-radius: 24px 24px 0 0;
  padding: 18px 18px calc(18px + env(safe-area-inset-bottom, 0px));
}

.sheet-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.sheet-head h3 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 18px;
}

.sheet-close {
  font-size: 22px;
  color: var(--muted);
  line-height: 1;
}

.sheet-rows {
  margin-top: 14px;
  border-top: 1px solid var(--line);
}

.sheet-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  font-size: 11.5px;
  color: var(--ink-2);
  border-bottom: 1px solid var(--line);
}

.sheet-row span:first-child {
  color: var(--muted);
}

.sheet-row strong {
  font-family: var(--font-serif);
  font-size: 16px;
  color: var(--accent-ink);
}

.sheet-row code {
  font-size: 10px;
  color: var(--ink-2);
}

.ok {
  color: #476a5c;
}

.wait {
  color: #a8783f;
}

.sheet-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 14px;
}

.sheet-tip {
  margin: 10px 0 0;
  text-align: center;
  font-size: 9.5px;
  color: #ad9f91;
}

.refund-note {
  margin: 12px 0 10px;
  font-size: 11px;
  line-height: 1.7;
  color: var(--muted);
}

.sheet textarea {
  width: 100%;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  padding: 10px;
  font-size: 12px;
  line-height: 1.6;
  resize: none;
  outline: none;
}
</style>
