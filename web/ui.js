export function esc(value = '') {
  return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
}

export function icon(name, className = '') {
  return `<svg class="icon ${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

export function relativeTime(value) {
  const time = new Date(value).getTime();
  const diff = Math.max(0, Date.now() - time);
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}天前`;
  const date = new Date(value);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatDate(value, withTime = false) {
  if (!value) return '未设置';
  const date = new Date(value);
  const base = `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  if (!withTime) return base;
  return `${base} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function dateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function memberById(state, id) {
  return state.members.find(member => member.id === id) || { id, name: '未知成员', relation: '', color: '#a69888', role: 'member' };
}

export function currentMember(state) {
  return memberById(state, state.currentMemberId);
}

export function currentFamily(state) {
  return state.families.find(family => family.id === state.currentFamilyId) || state.families[0];
}

export function avatar(member, size = 'md') {
  if (member.avatar) return `<img class="avatar avatar-${size}" src="${esc(member.avatar)}" alt="${esc(member.name)}">`;
  return `<span class="avatar avatar-${size}" style="--avatar:${esc(member.color || '#b6927d')}" aria-label="${esc(member.name)}">${esc(member.name.slice(-1))}</span>`;
}

export function memberOptions(state, selected = '', includeAll = false) {
  return `${includeAll ? '<option value="all">全部成员</option>' : '<option value="">请选择成员</option>'}${state.members.map(member => `<option value="${member.id}" ${selected === member.id ? 'selected' : ''}>${esc(member.name)} · ${esc(member.relation)}</option>`).join('')}`;
}

export function statusBadge(text, tone = 'neutral') {
  return `<span class="badge badge-${tone}">${esc(text)}</span>`;
}

export function emptyState(title, description, action = '') {
  return `<div class="empty-state">${icon('leaf')}<h3>${esc(title)}</h3><p>${esc(description)}</p>${action}</div>`;
}

export function pageHeading(kicker, title, description, actions = '') {
  return `<header class="page-heading"><div><span class="eyebrow">${esc(kicker)}</span><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="page-actions">${actions}</div></header>`;
}

export function mediaGrid(media = []) {
  if (!media.length) return '';
  return `<div class="post-media media-count-${Math.min(media.length, 9)}">${media.map((item, index) => item.type === 'video'
    ? `<button class="media-item" data-action="preview-media" data-src="${esc(item.url)}" data-type="video"><video src="${esc(item.url)}" preload="metadata" muted></video><span class="video-play">${icon('play')}</span></button>`
    : `<button class="media-item" data-action="preview-media" data-src="${esc(item.url)}" data-type="image"><img src="${esc(item.url)}" alt="家庭动态图片 ${index + 1}" loading="lazy"></button>`).join('')}</div>`;
}

export function csvEscape(value) {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

export function calculateAge(birthDate) {
  if (!birthDate) return '';
  const birth = new Date(birthDate);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) age--;
  return age > 0 && age < 150 ? `${age}岁` : '';
}

export function getLevel(points) {
  const level = Math.min(20, Math.max(1, Math.floor(points / 80) + 1));
  const titles = ['家庭新芽', '暖心伙伴', '家庭小助手', '家务小能手', '贴心陪伴者', '家庭小太阳', '成长榜样', '家庭之星', '家庭英雄', '家族传承者'];
  return { level, title: titles[Math.min(titles.length - 1, Math.floor((level - 1) / 2))], current: points % 80, next: 80 };
}

export function getAccount(state, memberId) {
  let account = state.pointAccounts.find(item => item.memberId === memberId);
  if (!account) {
    account = { memberId, balance: 0, level: 1 };
    state.pointAccounts.push(account);
  }
  return account;
}

export function addPoints(state, memberId, amount, type, note) {
  const account = getAccount(state, memberId);
  account.balance = Math.max(0, account.balance + amount);
  account.level = getLevel(account.balance).level;
  state.pointLogs.unshift({ id: `pt_${Date.now()}`, memberId, type, amount, note, createdAt: new Date().toISOString() });
}

export function notify(state, type, title, content, target = '', targetId = '') {
  state.notifications.unshift({ id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, type, title, content, target, targetId, read: false, priority: 'normal', createdAt: new Date().toISOString() });
}
