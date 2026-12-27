import { esc, icon, avatar, memberById, currentMember, formatDate, relativeTime, statusBadge, emptyState, pageHeading, notify } from '../ui.js';
import { apiRequest, ensureSession, isApiConnected, getApiConfig, testConnection, clearSessionToken } from '../api.js';
import { openConnectModal } from './funding.js';

const CATEGORIES = ['因病', '因学', '因灾', '孤寡', '残疾', '其他'];
const RECORD_TYPES = [
  { id: '资金', icon: 'coins' },
  { id: '物资', icon: 'box' },
  { id: '走访', icon: 'users' },
  { id: '助学', icon: 'award' },
  { id: '就业', icon: 'hand-heart' }
];
const STATUS_META = {
  pending: { label: '待帮扶', tone: 'yellow' },
  helping: { label: '帮扶中', tone: 'green' },
  relieved: { label: '已脱困', tone: 'blue' }
};
let filter = 'all';
let remote = { status: 'idle', cases: [], error: '', mode: '' };
let loading = false;
let lastBase = '';

function apiMode() {
  return isApiConnected();
}

function money(value) {
  return `¥${Number(value || 0).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}

function recordsOf(state, caseId) {
  return state.aidRecords.filter(item => item.caseId === caseId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function investedOf(state, caseId) {
  return recordsOf(state, caseId).reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

function caseCard(state, aidCase) {
  const meta = STATUS_META[aidCase.status] || STATUS_META.pending;
  const records = recordsOf(state, aidCase.id);
  const invested = investedOf(state, aidCase.id);
  const percent = Math.min(100, Math.round(invested / Math.max(1, aidCase.targetAmount) * 100));
  return `<article class="aid-card card">
    <div class="cluster space-between"><span class="badge badge-orange">${esc(aidCase.category)}</span>${statusBadge(meta.label, meta.tone)}</div>
    <h3>${esc(aidCase.name)}</h3>
    <p class="aid-region">${icon('map-pin')} ${esc(aidCase.region)} · ${aidCase.householdSize} 人</p>
    <p class="aid-need">${esc(aidCase.need)}</p>
    <div class="aid-progress"><div class="cluster space-between"><span>已投入 ${money(invested)}</span><span>目标 ${money(aidCase.targetAmount)}</span></div><div class="progress"><span style="width:${percent}%"></span></div></div>
    <div class="aid-foot"><span class="subtle">${records.length} 次帮扶${records[0] ? ` · 最近 ${relativeTime(records[0].createdAt)}` : ''}</span><span class="cluster"><button class="button button-secondary button-small" data-action="aid-detail" data-id="${aidCase.id}">详情</button>${aidCase.status !== 'relieved' ? `<button class="button button-primary button-small" data-action="aid-record" data-id="${aidCase.id}">记录帮扶</button>` : ''}</span></div>
  </article>`;
}

function remoteCaseCard(aidCase) {
  const meta = STATUS_META[aidCase.status] || STATUS_META.pending;
  const records = aidCase.records || [];
  const invested = Number(aidCase.investedAmount || 0);
  const target = Number(aidCase.targetAmount || 0);
  const percent = target > 0 ? Math.min(100, Math.round(invested / target * 100)) : 0;
  return `<article class="aid-card card">
    <div class="cluster space-between"><span class="badge badge-orange">${esc(aidCase.category)}</span>${statusBadge(meta.label, meta.tone)}</div>
    <h3>${esc(aidCase.name)}</h3>
    <p class="aid-region">${icon('map-pin')} ${esc(aidCase.region)}${aidCase.contact ? ` · ${esc(aidCase.contact)}` : ''}</p>
    <p class="aid-need">${esc(aidCase.need)}</p>
    <div class="aid-progress"><div class="cluster space-between"><span>已投入 ${money(invested)}</span><span>目标 ${money(target)}</span></div><div class="progress"><span style="width:${percent}%"></span></div></div>
    <div class="aid-foot"><span class="subtle">${records.length} 次帮扶${records[0] ? ` · 最近 ${relativeTime(records[0].createdAt)}` : ''}</span><span class="cluster"><button class="button button-secondary button-small" data-action="aid-detail" data-id="${aidCase.id}">详情</button>${aidCase.status !== 'relieved' ? `<button class="button button-primary button-small" data-action="aid-record" data-id="${aidCase.id}">记录帮扶</button>` : ''}</span></div>
  </article>`;
}

function localDetail(state, aidCase, ctx) {
  const meta = STATUS_META[aidCase.status] || STATUS_META.pending;
  const records = recordsOf(state, aidCase.id);
  const invested = investedOf(state, aidCase.id);
  const me = currentMember(state);
  const canManage = aidCase.createdBy === me.id || ['creator', 'admin'].includes(me.role);
  return `<div class="cluster space-between"><span class="badge badge-orange">${esc(aidCase.category)}</span>${statusBadge(meta.label, meta.tone)}</div><h3 style="font-family:'Noto Serif SC',serif;font-size:1.12rem;margin:10px 0 4px">${esc(aidCase.name)}</h3><p class="subtle">${icon('map-pin')} ${esc(aidCase.region)} · 家庭 ${aidCase.householdSize} 人${aidCase.contact ? ` · 对接人 ${esc(aidCase.contact)}` : ''}</p>
    <div class="aid-detail-numbers"><div><span>累计投入</span><strong>${money(invested)}</strong></div><div><span>目标</span><strong>${money(aidCase.targetAmount)}</strong></div><div><span>帮扶次数</span><strong>${records.length}</strong></div><div><span>登记时间</span><strong>${formatDate(aidCase.createdAt)}</strong></div></div>
    <div class="section-title"><div><h3>实际困难</h3></div></div><p style="font-size:.82rem">${esc(aidCase.need)}</p>
    <div class="section-title"><div><h3>家庭情况</h3></div></div><p class="aid-story">${esc(aidCase.story || '还没有补充更多情况。')}</p>
    <div class="section-title"><div><h3>帮扶记录</h3><p>${records.length} 次</p></div></div>
    <div class="aid-timeline">${records.length ? records.map(item => `<div class="aid-record">${avatar(memberById(state, item.memberId), 'xs')}<div><strong>${esc(memberById(state, item.memberId).name)} · ${esc(item.type)}${Number(item.amount) ? ` ${money(item.amount)}` : ''}</strong><p>${esc(item.content)}</p><time>${formatDate(item.createdAt, true)}</time></div></div>`).join('') : '<p class="subtle">还没有帮扶记录，记下第一次吧。</p>'}</div>
    <div class="modal-actions"><button class="button button-ghost" data-action="close-modal">关闭</button>${aidCase.status === 'pending' ? `<button class="button button-secondary" data-action="aid-start" data-id="${aidCase.id}">标记帮扶中</button>` : ''}${aidCase.status === 'helping' && canManage ? `<button class="button button-secondary" data-action="aid-relieve" data-id="${aidCase.id}">标记已脱困</button>` : ''}${aidCase.status !== 'relieved' ? `<button class="button button-primary" data-action="aid-record" data-id="${aidCase.id}">${icon('plus')} 记录一次帮扶</button>` : ''}</div>`;
}

function remoteDetail(aidCase) {
  const meta = STATUS_META[aidCase.status] || STATUS_META.pending;
  const records = aidCase.records || [];
  const invested = Number(aidCase.investedAmount || 0);
  const target = Number(aidCase.targetAmount || 0);
  return `<div class="cluster space-between"><span class="badge badge-orange">${esc(aidCase.category)}</span><span class="cluster">${statusBadge(meta.label, meta.tone)}${statusBadge('服务端账本', 'green')}</span></div><h3 style="font-family:'Noto Serif SC',serif;font-size:1.12rem;margin:10px 0 4px">${esc(aidCase.name)}</h3><p class="subtle">${icon('map-pin')} ${esc(aidCase.region)}${aidCase.contact ? ` · 对接人 ${esc(aidCase.contact)}` : ''}</p>
    <div class="aid-detail-numbers"><div><span>累计投入</span><strong>${money(invested)}</strong></div><div><span>目标</span><strong>${money(target)}</strong></div><div><span>帮扶次数</span><strong>${records.length}</strong></div><div><span>登记时间</span><strong>${formatDate(aidCase.createdAt)}</strong></div></div>
    <div class="section-title"><div><h3>实际困难</h3></div></div><p style="font-size:.82rem">${esc(aidCase.need)}</p>
    <div class="section-title"><div><h3>家庭情况</h3></div></div><p class="aid-story">${esc(aidCase.story || '还没有补充更多情况。')}</p>
    <div class="section-title"><div><h3>帮扶记录</h3><p>${records.length} 次 · 资金支出已入账</p></div></div>
    <div class="aid-timeline">${records.length ? records.map(item => `<div class="aid-record"><div><strong>${esc(item.memberName || '家人')} · ${esc(item.type)}${Number(item.amount) ? ` ${money(item.amount)}` : ''}</strong><p>${esc(item.content)}</p><time>${formatDate(item.createdAt, true)}</time></div></div>`).join('') : '<p class="subtle">还没有帮扶记录，记下第一次吧。</p>'}</div>
    <div class="modal-actions"><button class="button button-ghost" data-action="close-modal">关闭</button>${aidCase.status === 'pending' ? `<button class="button button-secondary" data-action="aid-start" data-id="${aidCase.id}">标记帮扶中</button>` : ''}${aidCase.status === 'helping' ? `<button class="button button-secondary" data-action="aid-relieve" data-id="${aidCase.id}">标记已脱困</button>` : ''}${aidCase.status !== 'relieved' ? `<button class="button button-primary" data-action="aid-record" data-id="${aidCase.id}">${icon('plus')} 记录一次帮扶</button>` : ''}</div>`;
}

function statsGrid(totalCases, helping, total, relieved) {
  return `<div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('hand-heart')}</span><strong>${totalCases}</strong><span>帮扶对象</span><small>家族共同关注的家庭</small></div><div class="stat-card card green"><span class="stat-icon">${icon('users')}</span><strong>${helping}</strong><span>帮扶中</span><small>正在持续跟进</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('coins')}</span><strong>${money(total)}</strong><span>累计投入</span><small>资金与物资折算合计</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('check')}</span><strong>${relieved}</strong><span>已脱困</span><small>完成阶段帮扶</small></div></div>`;
}

function filterTabs() {
  return `<div class="filter-tabs">${[['all', '全部'], ['pending', '待帮扶'], ['helping', '帮扶中'], ['relieved', '已脱困']].map(([id, label]) => `<button class="${filter === id ? 'active' : ''}" data-action="aid-filter" data-filter="${id}">${label}</button>`).join('')}</div>`;
}

function remotePage() {
  const config = getApiConfig();
  const cases = remote.cases.filter(item => filter === 'all' || item.status === filter).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const helping = remote.cases.filter(item => item.status === 'helping');
  const relieved = remote.cases.filter(item => item.status === 'relieved');
  const total = remote.cases.reduce((sum, item) => sum + Number(item.investedAmount || 0), 0);
  const loadingCard = `<div class="card" style="padding:22px;text-align:center"><p class="subtle">正在读取服务端帮扶台账…</p></div>`;
  const errorCard = `<div class="card" style="padding:22px"><h3 style="font-size:.95rem">帮扶台账未连接成功</h3><p class="subtle" style="margin:6px 0 12px">${esc(remote.error || '未知错误')}</p><div class="cluster"><button class="button button-primary button-small" data-action="aid-retry">重试</button><button class="button button-secondary button-small" data-action="aid-connect">修改服务配置</button></div></div>`;
  const list = remote.status === 'ready'
    ? (cases.length ? `<div class="aid-grid">${cases.map(item => remoteCaseCard(item)).join('')}</div>` : emptyState('还没有帮扶记录', '登记一个需要帮助的家庭，和家人一起商量怎么帮。', '<button class="button button-primary" data-action="aid-new">登记帮扶对象</button>'))
    : remote.status === 'error' ? errorCard : loadingCard;
  return `<section class="aid-page">${pageHeading('FAMILY AID · LEDGER', '能帮一把，就帮一把', '帮扶台账保存在你部署的服务端：资金支出自动记入复式账本，物资与走访同样留痕。', `<button class="button button-ghost" data-action="aid-connect">${icon('settings')} 服务设置</button><button class="button button-primary" data-action="aid-new">${icon('plus')} 登记帮扶对象</button>`)}
    <div class="notice-banner">${icon('shield')}<span>服务地址：${esc(config.base)} · ${remote.mode === 'alipay' ? '支付宝支付已配置' : '支付宝支付未配置（帮扶台账不受影响）'} · 资金记录会写入服务端账本。</span></div>
    ${statsGrid(remote.cases.length, helping.length, total, relieved.length)}
    ${filterTabs()}
    ${list}
  </section>`;
}

function localPage(state) {
  const cases = state.aidCases.filter(item => filter === 'all' || item.status === filter).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const helping = state.aidCases.filter(item => item.status === 'helping');
  const relieved = state.aidCases.filter(item => item.status === 'relieved');
  const total = state.aidCases.reduce((sum, item) => sum + investedOf(state, item.id), 0);
  return `<section class="aid-page">${pageHeading('FAMILY AID', '能帮一把，就帮一把', '把愿意帮的人和事登记成台账：谁需要帮、帮了什么、花了多少。当前为本地演示账目。', `<button class="button button-secondary" data-action="aid-connect">${icon('settings')} 连接支付服务</button><button class="button button-primary" data-action="aid-new">${icon('plus')} 登记帮扶对象</button>`)}
    ${statsGrid(state.aidCases.length, helping.length, total, relieved.length)}
    ${filterTabs()}
    ${cases.length ? `<div class="aid-grid">${cases.map(item => caseCard(state, item)).join('')}</div>` : emptyState('还没有帮扶记录', '登记一个需要帮助的家庭或孩子，和家人一起商量怎么帮。', '<button class="button button-primary" data-action="aid-new">登记帮扶对象</button>')}
    <div class="notice-banner warning" style="margin-top:18px">${icon('shield')}<span>本地演示模式：帮扶对象与账目均为示例数据，保存在当前浏览器。连接支付服务后，资金支出会作为真实分录写入服务端复式账本。</span></div>
  </section>`;
}

export function render(state) {
  return apiMode() ? remotePage(state) : localPage(state);
}

export function onMount(ctx) {
  const config = getApiConfig();
  if (config.base !== lastBase) {
    lastBase = config.base;
    remote = { status: 'idle', cases: [], error: '', mode: '' };
  }
  if (!apiMode()) return;
  if (remote.status === 'idle') loadRemote(ctx);
}

async function loadRemote(ctx) {
  if (loading || !apiMode()) return;
  loading = true;
  remote.status = 'loading';
  ctx.refresh();
  try {
    const health = await testConnection(getApiConfig().base);
    await ensureSession(ctx.state);
    let data;
    try {
      data = await apiRequest('/aid/cases');
    } catch (error) {
      if (error.status === 401) {
        clearSessionToken();
        await ensureSession(ctx.state);
        data = await apiRequest('/aid/cases');
      } else {
        throw error;
      }
    }
    remote.status = 'ready';
    remote.mode = health.mode || '';
    remote.cases = data.cases || [];
  } catch (error) {
    remote.status = 'error';
    remote.error = error.message || '加载失败';
  } finally {
    loading = false;
    ctx.refresh();
  }
}

function recordForm(aidCase) {
  return `<form data-form="aid-record"><input type="hidden" name="caseId" value="${aidCase.id}"><div class="form-grid"><div class="form-field"><label>帮扶方式</label><select name="type">${RECORD_TYPES.map(type => `<option>${type.id}</option>`).join('')}</select></div><div class="form-field"><label>金额（元，物资可填折算值）</label><input type="number" name="amount" min="0" step="0.01" value="0"></div><div class="form-field full"><label>做了什么 <span class="required">*</span></label><textarea name="content" required maxlength="200" placeholder="如：送去一个月米面和常用药，已收到回执。"></textarea></div></div><p class="form-help" style="margin-top:12px">选择“资金”且金额大于 0 时，会自动写入服务端账本（借：帮扶支出 / 贷：银行存款）。请确保线下转账已完成并有回执。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存记录</button></div></form>`;
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  if (action === 'aid-filter') { filter = el.dataset.filter; ctx.refresh(); return true; }
  if (action === 'aid-connect') { openConnectModal(ctx); return true; }
  if (action === 'aid-retry') { remote.status = 'idle'; ctx.refresh(); return true; }
  if (apiMode()) return handleRemoteAction(action, el, ctx);
  const aidCase = state.aidCases.find(item => item.id === el.dataset.id);
  if (action === 'aid-new') {
    ctx.modal('登记帮扶对象', `<form data-form="create-aid-case"><div class="form-grid"><div class="form-field"><label>家庭 / 个人名称 <span class="required">*</span></label><input name="name" required maxlength="20" placeholder="如：周小满一家"></div><div class="form-field"><label>所在地区 <span class="required">*</span></label><input name="region" required maxlength="30" placeholder="如：浙江丽水 · 松阳县"></div><div class="form-field"><label>困难类型</label><select name="category">${CATEGORIES.map(category => `<option>${category}</option>`).join('')}</select></div><div class="form-field"><label>家庭人口</label><input type="number" name="householdSize" min="1" max="20" value="1"></div><div class="form-field"><label>帮扶目标（元）</label><input type="number" name="targetAmount" min="0" step="100" value="5000"></div><div class="form-field"><label>对接人 / 核实渠道</label><input name="contact" maxlength="30" placeholder="如：村委 · 周书记"></div><div class="form-field full"><label>实际困难 <span class="required">*</span></label><textarea name="need" required maxlength="200" placeholder="如：父亲长期治疗，两个孩子在上学。"></textarea></div><div class="form-field full"><label>家庭情况</label><textarea name="story" maxlength="400" placeholder="补充了解到的情况，方便家人判断怎么帮。"></textarea></div></div><p class="form-help" style="margin-top:12px">请先核实情况再登记，避免转述未经确认的信息。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存帮扶档案</button></div></form>`, true);
    return true;
  }
  if (!aidCase) return false;
  if (action === 'aid-detail') { ctx.modal(aidCase.name, localDetail(state, aidCase, ctx), true); return true; }
  if (action === 'aid-record') { ctx.modal(`记录帮扶 · ${aidCase.name}`, recordForm(aidCase)); return true; }
  if (action === 'aid-start') {
    ctx.commit(draft => { const target = draft.aidCases.find(item => item.id === aidCase.id); target.status = 'helping'; }, '开始帮扶', aidCase.name);
    ctx.closeModal(); ctx.refresh(); ctx.toast('已标记为帮扶中'); return true;
  }
  if (action === 'aid-relieve') {
    const me = currentMember(state);
    if (aidCase.createdBy !== me.id && !['creator', 'admin'].includes(me.role)) { ctx.toast('只有登记人、创建者或管理员可以标记已脱困', 'warning'); return true; }
    ctx.confirm('标记为已脱困？', '说明这个家庭已经完成阶段帮扶，后续仍可继续记录。', () => {
      ctx.commit(draft => { const target = draft.aidCases.find(item => item.id === aidCase.id); target.status = 'relieved'; target.relievedAt = new Date().toISOString(); }, '标记帮扶已脱困', aidCase.name);
      ctx.closeModal(); ctx.refresh(); ctx.toast('已标记为已脱困');
    });
    return true;
  }
  return false;
}

async function patchStatus(caseId, status, ctx, message) {
  try {
    await apiRequest(`/aid/cases/${caseId}`, { method: 'PATCH', body: { status } });
    remote.status = 'idle';
    ctx.closeModal(); ctx.refresh(); ctx.toast(message);
  } catch (error) {
    ctx.toast(error.message || '操作失败', 'error');
  }
}

function handleRemoteAction(action, el, ctx) {
  const aidCase = remote.cases.find(item => item.id === el.dataset.id);
  if (action === 'aid-new') {
    ctx.modal('登记帮扶对象', `<form data-form="create-aid-case"><div class="form-grid"><div class="form-field"><label>家庭 / 个人名称 <span class="required">*</span></label><input name="name" required maxlength="20" placeholder="如：周小满一家"></div><div class="form-field"><label>所在地区 <span class="required">*</span></label><input name="region" required maxlength="30" placeholder="如：浙江丽水 · 松阳县"></div><div class="form-field"><label>困难类型</label><select name="category">${CATEGORIES.map(category => `<option>${category}</option>`).join('')}</select></div><div class="form-field"><label>家庭人口</label><input type="number" name="householdSize" min="1" max="20" value="1"></div><div class="form-field"><label>帮扶目标（元）</label><input type="number" name="targetAmount" min="0" step="100" value="5000"></div><div class="form-field"><label>对接人 / 核实渠道</label><input name="contact" maxlength="30" placeholder="如：村委 · 周书记"></div><div class="form-field full"><label>实际困难 <span class="required">*</span></label><textarea name="need" required maxlength="200" placeholder="如：父亲长期治疗，两个孩子在上学。"></textarea></div><div class="form-field full"><label>家庭情况</label><textarea name="story" maxlength="400" placeholder="补充了解到的情况，方便家人判断怎么帮。"></textarea></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存帮扶档案</button></div></form>`, true);
    return true;
  }
  if (!aidCase) return false;
  if (action === 'aid-detail') { ctx.modal(aidCase.name, remoteDetail(aidCase), true); return true; }
  if (action === 'aid-record') { ctx.modal(`记录帮扶 · ${aidCase.name}`, recordForm(aidCase)); return true; }
  if (action === 'aid-start') { patchStatus(aidCase.id, 'helping', ctx, '已标记为帮扶中'); return true; }
  if (action === 'aid-relieve') {
    if (!['creator', 'admin'].includes(currentMember(ctx.state).role)) { ctx.toast('只有创建者或管理员可以标记已脱困', 'warning'); return true; }
    ctx.confirm('标记为已脱困？', '服务端台账会记录该状态，后续仍可继续记录帮扶。', () => patchStatus(aidCase.id, 'relieved', ctx, '已标记为已脱困'));
    return true;
  }
  return false;
}

export async function handleSubmit(form, ctx) {
  const data = new FormData(form);
  const name = form.dataset.form;
  if (apiMode()) {
    if (name === 'create-aid-case') {
      const payload = {
        name: String(data.get('name') || '').trim(),
        region: String(data.get('region') || '').trim(),
        category: String(data.get('category') || '其他'),
        householdSize: Number(data.get('householdSize')) || 1,
        targetAmount: Number(data.get('targetAmount')) || 0,
        contact: String(data.get('contact') || '').trim(),
        need: String(data.get('need') || '').trim(),
        story: String(data.get('story') || '').trim()
      };
      if (!payload.name || !payload.region || !payload.need) return true;
      try {
        await apiRequest('/aid/cases', { method: 'POST', body: payload });
        remote.status = 'idle';
        ctx.closeModal(); ctx.refresh(); ctx.toast('帮扶档案已写入服务端');
      } catch (error) { ctx.toast(error.message || '保存失败', 'error'); }
      return true;
    }
    if (name === 'aid-record') {
      const caseId = String(data.get('caseId'));
      const content = String(data.get('content') || '').trim();
      if (!caseId || !content) return true;
      try {
        await apiRequest(`/aid/cases/${caseId}/records`, { method: 'POST', body: { type: String(data.get('type') || '资金'), amount: Number(data.get('amount')) || 0, content } });
        remote.status = 'idle';
        ctx.closeModal(); ctx.refresh(); ctx.toast('帮扶记录已保存，资金支出已入账');
      } catch (error) { ctx.toast(error.message || '保存失败', 'error'); }
      return true;
    }
    return false;
  }
  if (name === 'create-aid-case') {
    const nameValue = String(data.get('name') || '').trim();
    const region = String(data.get('region') || '').trim();
    const need = String(data.get('need') || '').trim();
    if (!nameValue || !region || !need) return true;
    const id = ctx.uid('aid');
    ctx.commit(state => {
      state.aidCases.unshift({ id, name: nameValue, region, category: String(data.get('category') || '其他'), householdSize: Math.max(1, Number(data.get('householdSize')) || 1), need, story: String(data.get('story') || '').trim(), targetAmount: Math.max(0, Number(data.get('targetAmount')) || 0), contact: String(data.get('contact') || '').trim(), status: 'pending', createdBy: state.currentMemberId, createdAt: new Date().toISOString() });
      notify(state, '帮扶', '新的帮扶对象已登记', `${currentMember(state).name} 登记了「${nameValue}」，一起看看能怎么帮。`, 'aid', id);
    }, '登记帮扶对象', nameValue);
    ctx.closeModal(); ctx.refresh(); ctx.toast('帮扶档案已登记'); return true;
  }
  if (name === 'aid-record') {
    const caseId = String(data.get('caseId'));
    const content = String(data.get('content') || '').trim();
    if (!content) return true;
    const aidCase = ctx.state.aidCases.find(item => item.id === caseId);
    const amount = Math.max(0, Number(data.get('amount')) || 0);
    const type = String(data.get('type') || '资金');
    ctx.commit(state => {
      state.aidRecords.unshift({ id: ctx.uid('aidrecord'), caseId, memberId: state.currentMemberId, type, amount, content, createdAt: new Date().toISOString() });
      const target = state.aidCases.find(item => item.id === caseId);
      if (target && target.status === 'pending') target.status = 'helping';
      notify(state, '帮扶', '新增一条帮扶记录', `${currentMember(state).name} 为「${aidCase?.name || '帮扶对象'}」记录了${type}帮扶。`, 'aid', caseId);
    }, '记录帮扶', `${aidCase?.name || caseId} · ${type}`);
    ctx.closeModal(); ctx.refresh(); ctx.toast('帮扶记录已保存'); return true;
  }
  return false;
}
