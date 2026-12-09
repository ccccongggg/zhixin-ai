import { createRouter, createWebHistory } from 'vue-router';

/** PRD：三主导航为「关系 — 首页 — 我的」，首页居中且默认进入 */
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('../views/HomeView.vue') },
    { path: '/relations', name: 'relations', component: () => import('../views/RelationsView.vue') },
    { path: '/me', name: 'me', component: () => import('../views/MeView.vue') },
    { path: '/person/:id', name: 'person', component: () => import('../views/PersonView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});
