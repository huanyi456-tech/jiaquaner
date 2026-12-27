// 支付服务连接层：本地演示模式与真实支付宝账本模式共用同一套页面
const CONFIG_KEY = 'jiaquaner_api_config_v1';
const TOKEN_KEY = 'jiaquaner_api_token_v1';

function readConfig() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
    return {
      base: String(parsed.base || '').replace(/\/+$/, ''),
      inviteCode: String(parsed.inviteCode || '')
    };
  } catch {
    return { base: '', inviteCode: '' };
  }
}

export function getApiConfig() {
  return readConfig();
}

export function isApiConnected() {
  return Boolean(readConfig().base);
}

export function configureApi(base, inviteCode) {
  const clean = String(base || '').trim().replace(/\/+$/, '');
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ base: clean, inviteCode: String(inviteCode || '').trim() }));
  clearSessionToken();
}

export function disconnectApi() {
  localStorage.removeItem(CONFIG_KEY);
  clearSessionToken();
}

function readToken() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TOKEN_KEY) || '{}');
    return parsed.base && parsed.token ? parsed : null;
  } catch {
    return null;
  }
}

function saveSessionToken(base, token) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ base, token }));
}

export function clearSessionToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function hasSessionToken() {
  const session = readToken();
  return Boolean(session && session.base === readConfig().base);
}

export async function apiRequest(path, options = {}) {
  const { base } = readConfig();
  if (!base) throw new Error('尚未连接支付服务');
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.auth !== false) {
    const session = readToken();
    if (session && session.base === base) headers.Authorization = `Bearer ${session.token}`;
  }
  let response;
  try {
    response = await fetch(`${base}/api${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });
  } catch {
    throw new Error('无法连接支付服务，请检查服务地址和网络');
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    if (response.status === 401) clearSessionToken();
    const error = new Error(data?.error?.message || `支付服务返回 ${response.status}`);
    error.status = response.status;
    error.code = data?.error?.code || '';
    throw error;
  }
  return data;
}

export async function ensureSession(state) {
  const { base, inviteCode } = readConfig();
  if (!base) throw new Error('尚未连接支付服务');
  if (hasSessionToken()) return;
  const family = state.families.find(item => item.id === state.currentFamilyId) || state.families[0];
  const member = state.members.find(item => item.id === state.currentMemberId) || {};
  const code = inviteCode || family?.inviteCode || '';
  if (!code) throw new Error('缺少家庭邀请码，无法建立支付会话');
  const data = await apiRequest('/session', {
    method: 'POST',
    auth: false,
    body: { inviteCode: code, memberId: member.id, memberName: member.name }
  });
  saveSessionToken(base, data.token);
}

export async function testConnection(base) {
  const clean = String(base || '').trim().replace(/\/+$/, '');
  if (!clean) throw new Error('请先填写服务地址');
  let response;
  try {
    response = await fetch(`${clean}/api/health`, { cache: 'no-store' });
  } catch {
    throw new Error('无法访问该地址，请确认服务已启动且允许跨域');
  }
  if (!response.ok) throw new Error(`服务返回 ${response.status}`);
  return response.json();
}
