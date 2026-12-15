import { createRouter, createWebHistory } from 'vue-router';

/** PRD：三主导航为「关系 — 首页 — 我的」，首页居中且默认进入 */
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('../views/HomeView.vue') },
    { path: '/relations', name: 'relations', component: () => import('../views/RelationsView.vue') },
    { path: '/me', name: 'me', component: () => import('../views/MeView.vue') },
    { path: '/person/:id', name: 'person', component: () => import('../views/PersonView.vue') },

    /* D 版事项链路：详情 → 编辑；搜索与待安排 */
    { path: '/item/:id', name: 'item', component: () => import('../views/ItemDetailView.vue') },
    { path: '/item/:id/edit', name: 'item-edit', component: () => import('../views/ItemEditView.vue') },
    { path: '/search', name: 'search', component: () => import('../views/SearchView.vue') },
    { path: '/backlog', name: 'backlog', component: () => import('../views/BacklogView.vue') },

    /* 我的子页（M02–M07） */
    { path: '/reminders', name: 'reminders', component: () => import('../views/RemindersView.vue') },
    { path: '/me/display', name: 'display', component: () => import('../views/DisplayView.vue') },
    { path: '/me/review', name: 'review', component: () => import('../views/ReviewView.vue') },
    { path: '/me/materials', name: 'materials', component: () => import('../views/MaterialsView.vue') },
    { path: '/me/imports', name: 'imports', component: () => import('../views/ImportsView.vue') },
    { path: '/me/privacy', name: 'privacy', component: () => import('../views/PrivacyView.vue') },
    { path: '/me/profile', name: 'profile', component: () => import('../views/ProfileView.vue') },
    { path: '/me/style', name: 'style', component: () => import('../views/StyleView.vue') },

    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});
