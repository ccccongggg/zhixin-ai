<script setup lang="ts">
import { ref } from 'vue';
import SubPage from '../components/SubPage.vue';

const notice = ref('');

function say(message: string): void {
  notice.value = message;
  window.setTimeout(() => {
    if (notice.value === message) notice.value = '';
  }, 3200);
}
</script>

<template>
  <SubPage title="数据与隐私" lead="你的记录属于你：可以带走，也可以按范围删掉。">
    <section class="block">
      <h2 class="section-title">数据范围</h2>
      <div class="list-card">
        <button class="row-item" @click="say('个人与工作空间分开记录，切换范围不会互相污染')">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <circle cx="12" cy="8.6" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="M5.6 19.4a6.8 6.8 0 0 1 12.8 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </span>
          <span class="row-body">
            <span class="row-title">个人与工作空间</span>
            <span class="row-sub">管理可见范围与使用场景</span>
          </span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <button class="row-item" @click="say('当前仅使用站内数据，未接入第三方授权')">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M12 4.2 19 7v5.2c0 4-3 6.6-7 7.8-4-1.2-7-3.8-7-7.8V7Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
              <path d="m9.2 12 2 2 3.6-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="row-body">
            <span class="row-title">授权记录</span>
            <span class="row-sub">查看已授予的访问权限</span>
          </span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
    </section>

    <section class="block">
      <h2 class="section-title">数据管理</h2>
      <div class="list-card">
        <button class="row-item" @click="say('导出包含人物、记忆与事项清单（演示版暂为本地占位）')">
          <span class="row-icon">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M4 7h16v12H4z" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path d="M4 7l3-3h10l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="row-body">
            <span class="row-title">导出数据</span>
            <span class="row-sub">人物、记忆及关系列表</span>
          </span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <button class="row-item danger" @click="say('删除需要二次确认，比赛演示版先不开放')">
          <span class="row-icon danger">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M7 7l10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            </svg>
          </span>
          <span class="row-body">
            <span class="row-title">删除数据</span>
            <span class="row-sub">按范围查看并确认删除</span>
          </span>
          <svg class="chev" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
    </section>

    <p class="note">到期不会删除资料；不做团队共享与多席位；不做对外触达承诺。</p>

    <transition name="fade">
      <div v-if="notice" class="notice">{{ notice }}</div>
    </transition>
  </SubPage>
</template>

<style scoped>
.block {
  margin-bottom: 22px;
}

.danger .row-title {
  color: var(--danger);
}

.row-icon.danger {
  background: #fdeceb;
  color: var(--danger);
}

.chev {
  color: #c6c6cc;
  flex: none;
}

.note {
  margin: 4px 2px 0;
  font-size: 11px;
  line-height: 1.7;
  color: var(--muted-2);
}

.notice {
  position: absolute;
  left: 50%;
  bottom: calc(var(--tab-h) + 30px);
  transform: translateX(-50%);
  max-width: 86%;
  padding: 10px 16px;
  border-radius: 16px;
  background: var(--btn);
  color: #fff;
  font-size: 11.5px;
  line-height: 1.5;
  text-align: center;
  z-index: 30;
}
</style>
