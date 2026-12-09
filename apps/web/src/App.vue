<script setup lang="ts">
import TabBar from './components/TabBar.vue';
</script>

<template>
  <div class="stage">
    <div class="phone">
      <main class="screen">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
      <TabBar />
    </div>
  </div>
</template>
