import { NAVIGATION, ROUTE_TITLES, uid } from './data.js';
import { getState, getScopedState, commit, resetState, importState, isMemoryOnly, downloadFile } from './store.js';
import { esc, icon, avatar, currentMember, currentFamily } from './ui.js';
import * as home from './views/home.js';
import * as family from './views/family.js';
import * as albums from './views/albums.js';
import * as tasks from './views/tasks.js';
import * as activities from './views/activities.js';
import * as memorial from './views/memorial.js';
import * as supplies from './views/supplies.js';
import * as funding from './views/funding.js';
import * as aid from './views/aid.js';
import * as wishes from './views/wishes.js';
import * as rewards from './views/rewards.js';
import * as messages from './views/messages.js';
import * as toolbox from './views/toolbox.js';
import * as profile from './views/profile.js';
import * as admin from './views/admin.js';

const views = { home, family, albums, tasks, activities, wishes, rewards, messages, toolbox, profile, admin, memorial, supplies, funding, aid };
const main = document.querySelector('#app-main');
const modalRoot = document.querySelector('#modal-root');
const lightboxRoot = document.querySelector('#lightbox-root');
const searchInput = document.querySelector('#global-search');
const searchResults = document.querySelector('#search-results');
let confirmCallback = null;
let currentRoute = 'home';
let storageWarningShown = false;

function viewState() {
  return currentRoute === 'admin' ? getState() : getScopedState();
}

function routeFromHash() {
  const route = location.hash.replace(/^#\/?/, '').split('/')[0] || 'home';
  return views[route] ? route : 'home';
}

function applySettings() {
  const settings = getState().settings;
  document.documentElement.dataset.mode = settings.mode || 'standard';
  const baseScale = settings.mode === 'elder' ? 1.16 : 1;
  document.documentElement.style.setProperty('--font-scale', baseScale * (settings.fontScale || 1));
  const labels = { standard: '标准模式', elder: '长辈模式', child: '儿童模式' };
  const modeEntry = document.querySelector('#mode-entry');
  modeEntry.innerHTML = `${icon(settings.mode === 'elder' ? 'eye' : settings.mode === 'child' ? 'sparkles' : 'user')}<span>${labels[settings.mode] || labels.standard}</span>${icon('chevron-right')}`;
}

function renderChrome() {
  const state = getScopedState();
  const family = currentFamily(state);
  const member = currentMember(state);
  const unread = state.notifications.filter(item => !item.read).length;
  const pendingActivity = state.activities.filter(item => item.status === 'pending_review').length;
  const pendingRequisition = state.requisitions.filter(item => item.status === 'pending').length;
  const navCount = id => id === 'messages' ? unread : id === 'activities' ? pendingActivity : id === 'supplies' ? pendingRequisition : 0;
  const groups = [...new Set(NAVIGATION.map(item => item.group))];
  document.querySelector('#side-nav').innerHTML = groups.map(group => `<div class="nav-group"><span class="nav-group-label">${esc(group)}</span>${NAVIGATION.filter(item => item.group === group).map(item => `<a href="#${item.id}" class="nav-item ${currentRoute === item.id ? 'active' : ''}" data-nav="${item.id}">${icon(item.icon)}<span>${esc(item.label)}</span>${navCount(item.id) ? `<b class="nav-count">${navCount(item.id)}</b>` : ''}</a>`).join('')}</div>`).join('');
  const mobileIds = ['home', 'family', 'activities', 'albums', 'profile'];
  document.querySelector('#mobile-bottom-nav').innerHTML = mobileIds.map(id => {
    const item = NAVIGATION.find(nav => nav.id === id);
    return `<a href="#${id}" class="mobile-nav-item ${currentRoute === id ? 'active' : ''}">${icon(item.icon)}<span>${esc(item.short || item.label)}</span></a>`;
  }).join('');
  document.querySelector('#sidebar-family').innerHTML = `<span class="family-emblem">${esc(family.name.slice(0, 1))}</span><span><strong>${esc(family.name)}</strong><small>${family.memberIds?.length ?? state.members.length} 位家人</small></span>${icon('chevron-down')}`;
  document.querySelector('#breadcrumb').innerHTML = `<span>${esc(family.name)}</span>${icon('chevron-right')}<strong>${esc(ROUTE_TITLES[currentRoute])}</strong>`;
  document.querySelector('#top-profile').innerHTML = `${avatar(member, 'sm')}<span>${esc(member.name)}</span>${icon('chevron-down')}`;
  const dot = document.querySelector('#top-unread');
  dot.hidden = !unread;
  dot.textContent = unread > 99 ? '99+' : unread;
  applySettings();
}

function renderApp(options = {}) {
  const scroll = window.scrollY;
  currentRoute = routeFromHash();
  const state = viewState();
  try {
    main.innerHTML = views[currentRoute].render(state);
  } catch (error) {
    console.error(error);
    main.innerHTML = `<section class="error-state card"><h1>页面暂时无法显示</h1><p>${esc(error.message)}</p><button class="button button-primary" data-route="home">返回家庭首页</button></section>`;
  }
  document.title = `${ROUTE_TITLES[currentRoute]}｜家圈儿`;
  renderChrome();
  views[currentRoute].onMount?.(context);
  if (options.preserveScroll) window.scrollTo(0, scroll);
  else window.scrollTo(0, 0);
  if (isMemoryOnly() && !storageWarningShown) {
    storageWarningShown = true;
    toast('浏览器存储空间不足，本次修改可能仅在当前页面有效，请及时导出备份。', 'warning');
  }
}

function navigate(route) {
  closeModal();
  closeLightbox();
  searchResults.hidden = true;
  document.querySelector('#global-search-wrap').classList.remove('mobile-open');
  if (location.hash === `#${route}`) renderApp();
  else location.hash = route;
}

function openModal(title, body, wide = false) {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="close-modal"><section class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title" data-modal-panel><header class="modal-header"><div><span class="eyebrow">家圈儿</span><h2 id="modal-title">${esc(title)}</h2></div><button type="button" class="icon-button" data-action="close-modal" aria-label="关闭">${icon('x')}</button></header><div class="modal-body">${body}</div></section></div>`;
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => modalRoot.querySelector('input:not([type="hidden"]), textarea, select, button')?.focus());
}

function closeModal() {
  modalRoot.innerHTML = '';
  document.body.classList.remove('modal-open');
  confirmCallback = null;
}

function confirmAction(title, text, onConfirm) {
  confirmCallback = onConfirm;
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="close-modal"><section class="modal modal-confirm" role="alertdialog" aria-modal="true" data-modal-panel><div class="confirm-icon">${icon('shield')}</div><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="modal-actions"><button class="button button-secondary" data-action="close-modal">取消</button><button class="button button-danger" data-action="confirm-modal">确认</button></div></section></div>`;
  document.body.classList.add('modal-open');
}

function toast(message, type = 'success') {
  const item = document.createElement('div');
  item.className = `toast toast-${type}`;
  item.innerHTML = `${icon(type === 'error' ? 'flag' : type === 'warning' ? 'bell' : 'check')}<span>${esc(message)}</span>`;
  document.querySelector('#toast-root').appendChild(item);
  requestAnimationFrame(() => item.classList.add('show'));
  setTimeout(() => {
    item.classList.remove('show');
    setTimeout(() => item.remove(), 250);
  }, 3200);
}

function lightbox(src, type = 'image') {
  lightboxRoot.innerHTML = `<div class="lightbox" data-action="close-lightbox"><button class="icon-button lightbox-close" data-action="close-lightbox" aria-label="关闭预览">${icon('x')}</button><div class="lightbox-content" data-lightbox-content>${type === 'video' ? `<video src="${esc(src)}" controls autoplay playsinline></video>` : type === 'audio' ? `<audio src="${esc(src)}" controls autoplay></audio>` : `<img src="${esc(src)}" alt="家庭照片预览">`}</div></div>`;
  document.body.classList.add('modal-open');
}

function closeLightbox() {
  lightboxRoot.innerHTML = '';
  if (!modalRoot.innerHTML) document.body.classList.remove('modal-open');
}

function confetti() {
  const root = document.querySelector('#confetti-root');
  const colors = ['#E8684A', '#F5C842', '#5B8C5A', '#7BA3C7', '#E7A2A9'];
  for (let index = 0; index < 50; index++) {
    const piece = document.createElement('i');
    piece.className = 'confetti-piece';
    piece.style.cssText = `--x:${Math.random() * 100}vw;--delay:${Math.random() * .5}s;--drift:${(Math.random() - .5) * 240}px;--color:${colors[index % colors.length]};--rotate:${Math.random() * 360}deg`;
    root.appendChild(piece);
    setTimeout(() => piece.remove(), 3600);
  }
}

function openFamilySwitcher() {
  const state = getState();
  openModal('切换家庭', `<p class="muted">你可以同时加入多个家庭，数据在本地演示中按当前家庭展示。</p><div class="family-choice-list">${state.families.map(item => `<button class="family-choice ${item.id === state.currentFamilyId ? 'selected' : ''}" data-action="set-family" data-id="${item.id}"><span class="family-emblem">${esc(item.name.slice(0, 1))}</span><span><strong>${esc(item.name)}</strong><small>${esc(item.slogan)}</small></span>${item.id === state.currentFamilyId ? icon('check') : icon('chevron-right')}</button>`).join('')}</div><div class="modal-actions"><button class="button button-secondary" data-route="profile">管理家庭</button></div>`);
}

function openMoreMenu() {
  openModal('全部功能', `<div class="more-menu-grid">${NAVIGATION.map(item => `<button data-route="${item.id}">${icon(item.icon)}<span>${esc(item.label)}</span>${icon('chevron-right')}</button>`).join('')}</div>`, true);
}

function globalSearch(query) {
  const term = query.trim().toLowerCase();
  if (!term) {
    searchResults.hidden = true;
    return;
  }
  const state = viewState();
  const results = [];
  const add = (collection, type, route, title, text) => {
    collection.forEach(item => {
      const heading = title(item) || '';
      const content = text(item) || '';
      if (`${heading} ${content}`.toLowerCase().includes(term)) results.push({ id: item.id, type, route, title: heading, text: content });
    });
  };
  add(state.members, '家人', 'family', item => item.name, item => `${item.relation} ${item.bio || ''} ${item.birthplace || ''}`);
  add(state.posts.filter(post => {
    const role = state.members.find(member => member.id === state.currentMemberId)?.role;
    const reviewVisible = post.status !== 'pending_review' || post.authorId === state.currentMemberId || ['creator', 'admin'].includes(role);
    const audienceVisible = post.visibility === 'family' || post.authorId === state.currentMemberId || (post.visibility === 'specific' && post.recipientIds?.includes(state.currentMemberId));
    return post.status !== 'removed' && reviewVisible && audienceVisible;
  }), '动态', 'home', item => item.topic || '家庭动态', item => item.content);
  add(state.tasks, '任务', 'tasks', item => item.title, item => item.description);
  add(state.activities, '活动', 'activities', item => item.title, item => `${item.location} ${item.description}`);
  add(state.wishes, '心愿', 'wishes', item => item.title, item => item.description);
  add(state.memorials, '祭奠', 'memorial', item => item.name, item => `${item.relation} ${item.hometown || ''} ${item.epitaph || ''}`);
  add(state.funds, '众筹', 'funding', item => item.title, item => `${item.purpose} ${item.description}`);
  add(state.aidCases, '帮扶', 'aid', item => item.name, item => `${item.region} ${item.need}`);
  add(state.photos.filter(photo => {
    const album = state.albums.find(item => item.id === photo.albumId);
    return (photo.visibility !== 'private' || photo.ownerId === state.currentMemberId) && (album?.visibility !== 'private' || album.ownerId === state.currentMemberId);
  }), '照片', 'albums', item => item.scene || '家庭照片', item => item.location || '');
  const resultIcons = { family: 'users', home: 'message', albums: 'image', activities: 'calendar', wishes: 'heart', tasks: 'check-square', memorial: 'flower', supplies: 'box', funding: 'coins', aid: 'hand-heart', messages: 'bell', toolbox: 'grid', profile: 'user' };
  searchResults.innerHTML = results.length ? `<div class="search-result-heading">找到 ${results.length} 条相关内容</div>${results.slice(0, 12).map(item => `<button class="search-result" data-action="search-go" data-route="${item.route}" data-id="${item.id}"><span class="search-result-icon">${icon(resultIcons[item.route] || 'search')}</span><span><strong>${esc(item.title)}</strong><small>${esc(item.text).slice(0, 70)}</small></span><em>${esc(item.type)}</em></button>`).join('')}` : `<div class="search-empty">${icon('search')}<p>没有找到“${esc(query)}”</p><small>试试家人姓名、任务标题或活动地点</small></div>`;
  searchResults.hidden = false;
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`无法读取文件 ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function compressImage(file) {
  const source = await readAsDataURL(file);
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => {
      const max = 1600;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', .82));
    };
    image.onerror = () => resolve(source);
    image.src = source;
  });
}

function videoDuration(file) {
  return new Promise(resolve => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.preload = 'metadata';
    video.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(video.duration); };
    video.onerror = () => { URL.revokeObjectURL(url); resolve(Infinity); };
    video.src = url;
  });
}

async function readFiles(input) {
  const files = [...(input.files || [])];
  const output = [];
  for (const file of files) {
    if (file.size > 12 * 1024 * 1024) {
      toast(`${file.name} 超过 12MB，本地版暂不能保存`, 'warning');
      continue;
    }
    if (file.type.startsWith('video/')) {
      const duration = await videoDuration(file);
      if (!Number.isFinite(duration) || duration > 60) {
        toast(`${file.name} 无法读取或超过60秒，未添加`, 'warning');
        continue;
      }
    }
    const url = file.type.startsWith('image/') ? await compressImage(file) : await readAsDataURL(file);
    output.push({ name: file.name, type: file.type, url });
  }
  return output;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制到剪贴板');
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
    toast('已复制到剪贴板');
  }
}

const context = {
  get state() { return viewState(); },
  commit,
  refresh: () => renderApp({ preserveScroll: true }),
  modal: openModal,
  closeModal,
  toast,
  confirm: confirmAction,
  lightbox,
  confetti,
  navigate,
  download: downloadFile,
  readFiles,
  uid,
  copy: copyText,
  resetData() { resetState(); applySettings(); renderApp(); },
  importData(data) { importState(data); applySettings(); renderApp(); }
};

async function handleAction(event) {
  const routeButton = event.target.closest('[data-route]');
  const actionElement = event.target.closest('[data-action]');
  if (routeButton && actionElement?.classList.contains('modal-backdrop')) {
    event.preventDefault();
    navigate(routeButton.dataset.route);
    return;
  }
  if (actionElement?.dataset.action === 'close-modal' && event.target.closest('[data-modal-panel]') && !event.target.closest('button[data-action="close-modal"]')) return;
  if (actionElement?.dataset.action === 'close-lightbox' && event.target.closest('[data-lightbox-content]') && !event.target.closest('button')) return;
  const action = actionElement?.dataset.action;
  if (action === 'close-modal') { routeButton ? navigate(routeButton.dataset.route) : closeModal(); return; }
  if (action === 'close-lightbox') { closeLightbox(); return; }
  if (action === 'preview-media') { lightbox(actionElement.dataset.src, actionElement.dataset.type); return; }
  if (action === 'open-more') { openMoreMenu(); return; }
  if (action === 'switch-family') { openFamilySwitcher(); return; }
  if (action === 'set-family') {
    const familyId = actionElement.dataset.id;
    const familyName = getState().families.find(item => item.id === familyId)?.name || '';
    commit(state => {
      state.currentFamilyId = familyId;
      const target = state.families.find(item => item.id === familyId);
      target.memberIds ||= [];
      if (!target.memberIds.includes(state.currentMemberId)) target.memberIds.push(state.currentMemberId);
    }, '切换家庭', familyName);
    closeModal();
    renderApp();
    toast('已切换家庭');
    return;
  }
  if (action === 'focus-search') {
    document.querySelector('#global-search-wrap').classList.toggle('mobile-open');
    searchInput.focus();
    return;
  }
  if (action === 'cycle-mode') {
    const modes = ['standard', 'elder', 'child'];
    commit(state => { state.settings.mode = modes[(modes.indexOf(state.settings.mode) + 1) % modes.length]; }, '切换使用模式');
    applySettings();
    renderApp({ preserveScroll: true });
    toast('显示模式已切换');
    return;
  }
  if (action === 'confirm-modal') {
    const callback = confirmCallback;
    closeModal();
    if (callback) await callback();
    return;
  }
  if (!actionElement) {
    if (routeButton) {
      event.preventDefault();
      navigate(routeButton.dataset.route);
    }
    return;
  }
  const handler = views[currentRoute].handleAction;
  const handled = handler ? await handler(action, actionElement, context) : false;
  if (!handled && routeButton) {
    event.preventDefault();
    navigate(routeButton.dataset.route);
  }
}

async function handleSubmit(event) {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const handler = views[currentRoute].handleSubmit;
  if (handler) await handler(form, context);
}

async function handleChange(event) {
  const element = event.target.closest('[data-change]');
  if (!element) return;
  const handler = views[currentRoute].handleChange;
  if (handler) await handler(element, context);
}

function reportError(error) {
  console.error(error);
  toast(error?.message ? `操作未完成：${error.message}` : '操作未完成，请稍后重试', 'error');
}

export function initApp() {
  if (!location.hash) history.replaceState(null, '', '#home');
  currentRoute = routeFromHash();
  renderApp();
  window.addEventListener('hashchange', () => {
    closeModal();
    closeLightbox();
    renderApp();
  });
  document.addEventListener('click', event => handleAction(event).catch(reportError));
  document.addEventListener('submit', event => handleSubmit(event).catch(reportError));
  document.addEventListener('change', event => handleChange(event).catch(reportError));
  searchInput.addEventListener('input', event => globalSearch(event.target.value));
  searchInput.addEventListener('focus', () => { if (searchInput.value) globalSearch(searchInput.value); });
  document.addEventListener('click', event => {
    if (!event.target.closest('#global-search-wrap')) searchResults.hidden = true;
  });
  document.querySelector('#global-file-input')?.addEventListener('change', async event => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      importState(parsed);
      applySettings();
      renderApp();
      toast('家庭数据已导入');
    } catch (error) {
      toast(`导入失败：${error.message}`, 'error');
    }
    input.value = '';
  });
  window.addEventListener('offline', () => toast('当前已离线，仍可查看和编辑已缓存的本地数据', 'warning'));
  window.addEventListener('online', () => toast('网络已恢复；本地数据未自动上传云端'));
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      document.querySelector('#global-search-wrap').classList.add('mobile-open');
      searchInput.focus();
    }
    if (event.key === 'Escape') {
      closeModal();
      closeLightbox();
      searchResults.hidden = true;
      document.querySelector('#global-search-wrap').classList.remove('mobile-open');
      searchInput.blur();
    }
  });
}
