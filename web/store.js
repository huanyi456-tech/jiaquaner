import { STORAGE_KEY, createSeed, uid } from './data.js';

const FAMILY_COLLECTIONS = ['posts', 'tasks', 'activities', 'wishes', 'habits', 'rewards', 'redemptions', 'albums', 'photos', 'notifications', 'chatMessages', 'healthRecords', 'skills', 'events', 'memorials', 'tributes', 'inventory', 'requisitions', 'funds', 'donations', 'aidCases', 'aidRecords'];

function normalizeState(state) {
  FAMILY_COLLECTIONS.forEach(key => {
    if (!Array.isArray(state[key])) state[key] = [];
    state[key].forEach(item => { if (!item.familyId) item.familyId = 'f1'; });
  });
  // 兼容旧版本：家庭活动改为家族活动后，旧的“待跨家庭确认”状态迁移为待审批
  state.activities.forEach(item => {
    if (item.status === 'pending_approval') item.status = 'pending_review';
    if (!item.approverId) item.approverId = '';
    if (!item.rejectReason) item.rejectReason = '';
  });
  return state;
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.version === 1) return mergeDefaults(parsed);
    }
  } catch (error) {
    console.warn('无法读取本地数据，将使用临时数据。', error);
  }
  return createSeed();
}

// 旧版本保存在浏览器里的数据缺少新增业务集合时，用内置示例补齐，避免页面空白
function mergeDefaults(saved) {
  const seed = createSeed();
  Object.keys(seed).forEach(key => {
    if (Array.isArray(seed[key]) && !Array.isArray(saved[key])) saved[key] = seed[key];
  });
  return saved;
}

let state = normalizeState(loadState());
let memoryOnly = false;

export function getState() {
  return state;
}

export function getScopedState() {
  const family = state.families.find(item => item.id === state.currentFamilyId);
  if (!family) return state;
  const scoped = { ...state, members: state.members.filter(member => family.memberIds?.includes(member.id)) };
  FAMILY_COLLECTIONS.forEach(key => { scoped[key] = state[key].filter(item => item.familyId === family.id); });
  scoped.pointAccounts = state.pointAccounts.filter(account => scoped.members.some(member => member.id === account.memberId));
  scoped.pointLogs = state.pointLogs.filter(log => scoped.members.some(member => member.id === log.memberId));
  return scoped;
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    memoryOnly = false;
    return true;
  } catch (error) {
    memoryOnly = true;
    console.warn('数据暂时只能保存在当前页面。', error);
    return false;
  }
}

export function commit(mutator, action = '更新数据', detail = '') {
  const result = mutator(state);
  FAMILY_COLLECTIONS.forEach(key => {
    state[key].forEach(item => { if (!item.familyId) item.familyId = state.currentFamilyId; });
  });
  const actor = state.members.find(member => member.id === state.currentMemberId)?.name || '系统';
  state.auditLogs.unshift({ id: uid('log'), actor, action, detail, createdAt: new Date().toISOString() });
  state.auditLogs = state.auditLogs.slice(0, 100);
  saveState();
  return result;
}

export function resetState() {
  state = normalizeState(createSeed());
  saveState();
  return state;
}

export function importState(nextState) {
  if (!nextState || nextState.version !== 1 || !Array.isArray(nextState.members) || !nextState.members.every(member => member && typeof member.id === 'string' && typeof member.name === 'string')) {
    throw new Error('文件不是有效的家圈儿数据备份');
  }
  const defaults = createSeed();
  const imported = {
    ...defaults,
    ...nextState,
    settings: { ...defaults.settings, ...(nextState.settings || {}) },
    analytics: { ...defaults.analytics, ...(nextState.analytics || {}) }
  };
  Object.keys(defaults).forEach(key => {
    if (Array.isArray(defaults[key]) && !Array.isArray(imported[key])) imported[key] = defaults[key];
  });
  state = normalizeState(imported);
  saveState();
  return state;
}

export function isMemoryOnly() {
  return memoryOnly;
}

export function downloadFile(filename, content, type = 'application/json;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export { uid };
