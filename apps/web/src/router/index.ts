import { createRouter, createWebHistory } from 'vue-router';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'chat',
      component: () => import('../views/ChatView.vue'),
      meta: { tab: 'chat' },
    },
    {
      path: '/mood',
      name: 'mood',
      component: () => import('../views/MoodView.vue'),
      meta: { tab: 'mood' },
    },
    {
      path: '/me',
      name: 'me',
      component: () => import('../views/MeView.vue'),
      meta: { tab: 'me' },
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});
