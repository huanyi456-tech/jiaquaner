import { esc, icon, avatar, memberById, currentMember, formatDate, relativeTime, statusBadge, emptyState, pageHeading, notify, csvEscape } from '../ui.js';
import { apiRequest, ensureSession, isApiConnected, getApiConfig, configureApi, disconnectApi, testConnection, clearSessionToken } from '../api.js';

const PURPOSES = ['祖屋修缮', '教育助学', '长辈健康', '急难救助', '家族活动'];
const STATUS_META = {
  raising: { label: '众筹中', tone: 'green' },
  success: { label: '已达成', tone: 'blue' },
  closed: { label: '已结束', tone: 'neutral' }
};
let filter = 'all';
// 真实支付模式下，页面数据完全来自服务端账本；未连接时保持本地演示
let remote = { status: 'idle', funds: [], error: '', mode: '', notice: '' };
let loading = false;
let lastBase = '';

function apiMode() {
  return isApiConnected();
}

function money(value) {
  const number = Number(value || 0);
  return `¥${number.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}

function fundRaised(state, fundId) {
  return state.donations.filter(item => item.fundId === fundId).reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

function fundDonors(state, fundId) {
  return new Set(state.donations.filter(item => item.fundId === fundId).map(item => item.memberId)).size;
}

function daysLeft(deadline) {
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000);
}

function deadlineText(fund) {
  if (fund.status === 'closed') return '已结束';
  const days = daysLeft(fund.deadline);
  if (days < 0) return '已到截止日期';
  if (days === 0) return '今天截止';
  return `${days} 天后截止`;
}

function canManageFund(state, fund) {
  const me = currentMember(state);
  return fund.creatorId === me.id || ['creator', 'admin'].includes(me.role);
}

/* ---------------- 本地演示模式 ---------------- */

function fundCard(state, fund) {
  const meta = STATUS_META[fund.status] || STATUS_META.raising;
  const raised = fundRaised(state, fund.id);
  const percent = Math.min(100, Math.round(raised / Math.max(1, fund.targetAmount) * 100));
  const donors = fundDonors(state, fund.id);
  return `<article class="fund-card card">
    <div class="fund-cover"><span class="fund-purpose">${esc(fund.purpose)}</span>${statusBadge(meta.label, meta.tone)}<strong>${percent}%</strong>${icon('coins')}</div>
    <div class="fund-body"><h3>${esc(fund.title)}</h3><p>${esc(fund.description)}</p>
      <div class="fund-amount"><strong>${money(raised)}</strong><span>/ ${money(fund.targetAmount)}</span></div>
      <div class="progress"><span style="width:${percent}%"></span></div>
      <div class="fund-meta"><span>${icon('users')} ${donors} 人支持</span><span>${icon('clock')} ${deadlineText(fund)}</span></div>
      <div class="fund-actions"><button class="button button-secondary button-small" data-action="fund-detail" data-id="${fund.id}">查看账目</button>${fund.status === 'raising' ? `<button class="button button-primary button-small" data-action="fund-support" data-id="${fund.id}">${icon('hand-heart')} 支持一下</button>` : ''}</div>
    </div>
  </article>`;
}

function localDetail(state, fund, ctx) {
  const raised = fundRaised(state, fund.id);
  const percent = Math.min(100, Math.round(raised / Math.max(1, fund.targetAmount) * 100));
  const donations = state.donations.filter(item => item.fundId === fund.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const meta = STATUS_META[fund.status] || STATUS_META.raising;
  const canManage = canManageFund(state, fund);
  return `<div class="cluster space-between"><span class="eyebrow">${esc(fund.purpose)}</span>${statusBadge(meta.label, meta.tone)}</div><h3 style="font-family:'Noto Serif SC',serif;font-size:1.15rem;margin:10px 0 6px">${esc(fund.title)}</h3><p style="font-size:.82rem">${esc(fund.description)}</p>
    <div class="fund-detail-numbers"><div><span>已筹得</span><strong>${money(raised)}</strong></div><div><span>目标金额</span><strong>${money(fund.targetAmount)}</strong></div><div><span>完成度</span><strong>${percent}%</strong></div><div><span>截止时间</span><strong>${formatDate(fund.deadline)}</strong></div></div>
    <div class="progress" style="height:9px"><span style="width:${percent}%"></span></div>
    <div class="section-title"><div><h3>账目明细</h3><p>${donations.length} 笔支持 · ${fundDonors(state, fund.id)} 位家人</p></div><button class="button button-ghost button-small" data-action="fund-export" data-id="${fund.id}">${icon('download')} 导出账目</button></div>
    <div class="donor-list">${donations.length ? donations.map(item => { const member = memberById(state, item.memberId); return `<div class="donor-row">${avatar(member, 'xs')}<div><strong>${item.anonymous ? '匿名家人' : esc(member.name)}${item.anonymous ? '' : ` <span class="subtle">${esc(member.relation)}</span>`}</strong>${item.message ? `<p>${esc(item.message)}</p>` : ''}<time>${relativeTime(item.createdAt)}</time></div><em>+${money(item.amount)}</em></div>`; }).join('') : '<p class="subtle">还没有人支持，成为第一个吧。</p>'}</div>
    <div class="modal-actions"><button class="button button-ghost" data-action="close-modal">关闭</button>${canManage && fund.status === 'raising' ? `<button class="button button-secondary" data-action="fund-close" data-id="${fund.id}">结束众筹</button>` : ''}${fund.status === 'raising' ? `<button class="button button-primary" data-action="fund-support" data-id="${fund.id}">${icon('hand-heart')} 我要支持</button>` : ''}</div>`;
}

/* ---------------- 真实支付模式 ---------------- */

function remoteFundCard(fund) {
  const meta = STATUS_META[fund.status] || STATUS_META.raising;
  const raised = Number(fund.raisedAmount || 0);
  const target = Number(fund.targetAmount || 0);
  const percent = Math.min(100, Math.round(raised / Math.max(1, target) * 100));
  return `<article class="fund-card card">
    <div class="fund-cover"><span class="fund-purpose">${esc(fund.purpose)}</span>${statusBadge(meta.label, meta.tone)}<strong>${percent}%</strong>${icon('coins')}</div>
    <div class="fund-body"><h3>${esc(fund.title)}</h3><p>${esc(fund.description)}</p>
      <div class="fund-amount"><strong>${money(raised)}</strong><span>/ ${money(target)}</span></div>
      <div class="progress"><span style="width:${percent}%"></span></div>
      <div class="fund-meta"><span>${icon('users')} ${Number(fund.donorCount || 0)} 人支持</span><span>${icon('clock')} ${deadlineText(fund)}</span></div>
      <div class="table-actions" style="margin-top:6px"><span class="badge badge-green">支付宝真实收款</span><span class="subtle">服务端账本</span></div>
      <div class="fund-actions"><button class="button button-secondary button-small" data-action="fund-detail" data-id="${fund.id}">查看账目</button>${fund.status === 'raising' ? `<button class="button button-primary button-small" data-action="fund-support" data-id="${fund.id}">${icon('hand-heart')} 支持一下</button>` : ''}</div>
    </div>
  </article>`;
}

function remoteDetail(fund, state) {
  const raised = Number(fund.raisedAmount || 0);
  const target = Number(fund.targetAmount || 0);
  const percent = Math.min(100, Math.round(raised / Math.max(1, target) * 100));
  const donations = fund.donations || [];
  const meta = STATUS_META[fund.status] || STATUS_META.raising;
  const isAdmin = ['creator', 'admin'].includes(currentMember(state).role);
  return `<div class="cluster space-between"><span class="eyebrow">${esc(fund.purpose)}</span><span class="cluster">${statusBadge(meta.label, meta.tone)}${statusBadge('真实账目', 'green')}</span></div><h3 style="font-family:'Noto Serif SC',serif;font-size:1.15rem;margin:10px 0 6px">${esc(fund.title)}</h3><p style="font-size:.82rem">${esc(fund.description)}</p>
    <div class="fund-detail-numbers"><div><span>已筹得</span><strong>${money(raised)}</strong></div><div><span>目标金额</span><strong>${money(target)}</strong></div><div><span>完成度</span><strong>${percent}%</strong></div><div><span>截止时间</span><strong>${formatDate(fund.deadline)}</strong></div></div>
    <div class="progress" style="height:9px"><span style="width:${percent}%"></span></div>
    <div class="section-title"><div><h3>支付账目</h3><p>${donations.length} 笔已支付 · ${Number(fund.donorCount || 0)} 位家人</p></div><button class="button button-ghost button-small" data-action="fund-export" data-id="${fund.id}">${icon('download')} 导出账目</button></div>
    <div class="donor-list">${donations.length ? donations.map(item => `<div class="donor-row"><div><strong>${esc(item.anonymous ? '匿名家人' : item.memberName || '家人')}</strong>${item.message ? `<p>${esc(item.message)}</p>` : ''}<time>${formatDate(item.createdAt, true)}</time></div><em>+${money(item.amount)}</em>${isAdmin ? `<button class="button button-ghost button-small text-danger" data-action="fund-refund" data-id="${fund.id}" data-order="${esc(item.id)}">退款</button>` : ''}</div>`).join('') : '<p class="subtle">还没有已支付的记录。</p>'}</div>
    <div class="modal-actions"><button class="button button-ghost" data-action="close-modal">关闭</button>${fund.status === 'raising' ? `<button class="button button-primary" data-action="fund-support" data-id="${fund.id}">${icon('hand-heart')} 我要支持</button>` : ''}</div>`;
}

function remotePage(state) {
  const config = getApiConfig();
  const funds = remote.funds.filter(fund => filter === 'all' || fund.status === filter).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const raising = remote.funds.filter(fund => fund.status === 'raising');
  const total = remote.funds.reduce((sum, fund) => sum + Number(fund.raisedAmount || 0), 0);
  const donationCount = remote.funds.reduce((sum, fund) => sum + (fund.donations?.length || 0), 0);
  const succeeded = remote.funds.filter(fund => fund.status === 'success').length;
  const me = currentMember(state);
  const canLedger = ['creator', 'admin'].includes(me.role);
  const loadingCard = `<div class="card" style="padding:22px;text-align:center"><p class="subtle">正在连接支付服务并读取账本…</p></div>`;
  const errorCard = `<div class="card" style="padding:22px"><h3 style="font-size:.95rem">支付服务未连接成功</h3><p class="subtle" style="margin:6px 0 12px">${esc(remote.error || '未知错误')}</p><div class="cluster"><button class="button button-primary button-small" data-action="fund-retry">重试</button><button class="button button-secondary button-small" data-action="fund-connect">修改服务配置</button></div></div>`;
  const list = remote.status === 'ready'
    ? (funds.length ? `<div class="fund-grid">${funds.map(fund => remoteFundCard(fund)).join('')}</div>` : emptyState('还没有众筹项目', '把一件需要大家一起出力的事写成项目，账目公开。', '<button class="button button-primary" data-action="fund-new">发起家族众筹</button>'))
    : remote.status === 'error' ? errorCard : loadingCard;
  return `<section class="funding-page">${pageHeading('FAMILY FUNDING · ALIPAY', '一家人一起，把难事办成', '已连接支付宝真实收款：订单、支付回调与复式账本都保存在你部署的服务端数据库。', `<button class="button button-ghost" data-action="fund-connect">${icon('settings')} 服务设置</button>${canLedger ? `<button class="button button-secondary" data-action="fund-ledger">${icon('bar-chart')} 查看账本</button>` : ''}<button class="button button-primary" data-action="fund-new">${icon('plus')} 发起众筹</button>`)}
    ${remote.notice ? `<div class="notice-banner">${icon('check')}<span>${esc(remote.notice)}</span></div>` : ''}
    <div class="notice-banner">${icon('shield')}<span>支付服务：${esc(config.base)} · 支付渠道：${remote.mode === 'alipay' ? '支付宝（已配置）' : remote.mode === 'disabled' ? '未配置，暂不能收款' : '检测中'} · 所有金额以服务端账本为准。</span></div>
    <div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('coins')}</span><strong>${raising.length}</strong><span>进行中项目</span><small>${remote.funds.length} 个项目总计</small></div><div class="stat-card card green"><span class="stat-icon">${icon('hand-heart')}</span><strong>${money(total)}</strong><span>累计到账</span><small>仅统计已支付订单</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('users')}</span><strong>${donationCount}</strong><span>已支付笔数</span><small>来自真实支付回调</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('award')}</span><strong>${succeeded}</strong><span>已达成项目</span><small>目标金额已完成</small></div></div>
    <div class="filter-tabs">${[['all', '全部'], ['raising', '众筹中'], ['success', '已达成'], ['closed', '已结束']].map(([id, label]) => `<button class="${filter === id ? 'active' : ''}" data-action="fund-filter" data-filter="${id}">${label}</button>`).join('')}</div>
    ${list}
  </section>`;
}

function localPage(state) {
  const funds = state.funds.filter(fund => filter === 'all' || fund.status === filter).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const raising = state.funds.filter(fund => fund.status === 'raising');
  const total = state.funds.reduce((sum, fund) => sum + fundRaised(state, fund.id), 0);
  const donationCount = state.donations.length;
  const succeeded = state.funds.filter(fund => fund.status === 'success' || fundRaised(state, fund.id) >= fund.targetAmount).length;
  return `<section class="funding-page">${pageHeading('FAMILY FUNDING', '一家人一起，把难事办成', '祖屋修缮、孩子上学、长辈体检：发起家族众筹，公开每一笔支持与用途。当前为本地演示账目。', `<button class="button button-secondary" data-action="fund-connect">${icon('settings')} 连接支付服务</button><button class="button button-primary" data-action="fund-new">${icon('plus')} 发起家族众筹</button>`)}
    <div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('coins')}</span><strong>${raising.length}</strong><span>进行中项目</span><small>${state.funds.length} 个项目总计</small></div><div class="stat-card card green"><span class="stat-icon">${icon('hand-heart')}</span><strong>${money(total)}</strong><span>累计筹得</span><small>本地演示账目</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('users')}</span><strong>${donationCount}</strong><span>支持人次</span><small>家人之间互相托底</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('award')}</span><strong>${succeeded}</strong><span>已达成项目</span><small>目标金额已完成</small></div></div>
    <div class="filter-tabs">${[['all', '全部'], ['raising', '众筹中'], ['success', '已达成'], ['closed', '已结束']].map(([id, label]) => `<button class="${filter === id ? 'active' : ''}" data-action="fund-filter" data-filter="${id}">${label}</button>`).join('')}</div>
    ${funds.length ? `<div class="fund-grid">${funds.map(fund => fundCard(state, fund)).join('')}</div>` : emptyState('还没有众筹项目', '把一件需要大家一起出力的事写成项目，账目公开，家人自愿支持。', '<button class="button button-primary" data-action="fund-new">发起家族众筹</button>')}
    <div class="notice-banner warning" style="margin-top:18px">${icon('shield')}<span>本地演示模式：当前未连接支付服务，不产生真实资金流。点击右上角“连接支付服务”，填入你部署的服务地址后即可使用支付宝真实收款与复式账本。</span></div>
  </section>`;
}

export function render(state) {
  return apiMode() ? remotePage(state) : localPage(state);
}

export function onMount(ctx) {
  const config = getApiConfig();
  if (config.base !== lastBase) {
    lastBase = config.base;
    remote = { status: 'idle', funds: [], error: '', mode: '', notice: remote.notice };
  }
  if (!apiMode()) return;
  const paid = new URLSearchParams(location.search).get('paid');
  if (paid && !remote.notice) remote.notice = `已从支付宝返回（订单 ${paid}）。支付结果以异步回调为准，若刚支付请稍等几秒后重试。`;
  if (remote.status === 'idle') loadRemote(ctx);
}

async function loadRemote(ctx) {
  if (loading || !apiMode()) return;
  loading = true;
  remote.status = 'loading';
  remote.error = '';
  ctx.refresh();
  try {
    const health = await testConnection(getApiConfig().base);
    await ensureSession(ctx.state);
    let data;
    try {
      data = await apiRequest('/funds');
    } catch (error) {
      if (error.status === 401) {
        clearSessionToken();
        await ensureSession(ctx.state);
        data = await apiRequest('/funds');
      } else {
        throw error;
      }
    }
    remote.status = 'ready';
    remote.mode = health.mode || '';
    remote.funds = data.funds || [];
  } catch (error) {
    remote.status = 'error';
    remote.error = error.message || '加载失败';
  } finally {
    loading = false;
    ctx.refresh();
  }
}

export function openConnectModal(ctx) {
  const config = getApiConfig();
  const family = ctx.state.families.find(item => item.id === ctx.state.currentFamilyId) || ctx.state.families[0];
  ctx.modal('连接支付服务', `<form data-form="connect-api"><div class="form-field"><label>服务地址 <span class="required">*</span></label><input name="base" required value="${esc(config.base)}" placeholder="如：https://pay.example.com"></div><div class="form-field" style="margin-top:12px"><label>家庭邀请码 <span class="required">*</span></label><input name="inviteCode" required maxlength="20" value="${esc(config.inviteCode || family?.inviteCode || '')}" placeholder="与服务端 seed 的家庭邀请码一致"></div><p class="form-help" style="margin-top:12px">连接后，众筹收款、支付回调与账本记录都由你部署的 Node 服务保存。服务需已在环境变量中配置支付宝应用参数。</p><div class="modal-actions">${config.base ? '<button type="button" class="button button-ghost text-danger" data-action="fund-disconnect">断开连接</button>' : ''}<button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">测试并连接</button></div></form>`);
}

function supportForm(fund) {
  return `<form data-form="support-fund"><input type="hidden" name="fundId" value="${fund.id}"><div class="form-field"><label>支持金额（元） <span class="required">*</span></label><input type="number" name="amount" min="0.01" step="0.01" value="100" required></div><div class="form-field" style="margin-top:12px"><label>想说的话</label><input name="message" maxlength="60" placeholder="可选，例如：帮爷爷把老屋修好"></div><label class="checkbox-line" style="margin-top:14px"><input type="checkbox" name="anonymous" value="1"> 匿名支持</label><p class="form-help" style="margin-top:12px">点击确认后会跳转到支付宝收银台完成真实支付，支付结果由服务端异步回调入账。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">前往支付宝支付</button></div></form>`;
}

async function openLedgerModal(ctx) {
  ctx.modal('支付账本', '<p class="subtle">正在读取服务端账本…</p>', true);
  try {
    const [summary, entries] = await Promise.all([apiRequest('/ledger/summary'), apiRequest('/ledger/entries?limit=50')]);
    const accounts = summary.accounts || [];
    const rows = (entries.entries || []).map(entry => `<div class="ledger-entry"><div class="cluster space-between"><strong>#${entry.entryNo} ${esc(entry.memo)}</strong><time>${formatDate(entry.entryDate)}</time></div><div class="ledger-lines">${(entry.lines || []).map(line => `<span>${esc(line.accountCode)} ${esc(line.accountName || '')} · 借 ${money((line.debit || 0) / 100)} / 贷 ${money((line.credit || 0) / 100)}</span>`).join('')}</div></div>`).join('');
    ctx.modal('支付账本', `<div class="table-wrap"><table class="data-table"><thead><tr><th>科目</th><th>名称</th><th>借方</th><th>贷方</th><th>余额</th></tr></thead><tbody>${accounts.map(account => `<tr><td>${esc(account.code)}</td><td>${esc(account.name)}</td><td>${money((account.debit || 0) / 100)}</td><td>${money((account.credit || 0) / 100)}</td><td>${money((account.balance || 0) / 100)}</td></tr>`).join('')}</tbody></table></div><div class="section-title"><div><h3>最近分录</h3><p>${summary.entryCount || 0} 笔</p></div></div><div class="ledger-list">${rows || '<p class="subtle">还没有分录。</p>'}</div><div class="modal-actions"><button class="button button-secondary" data-action="close-modal">关闭</button></div>`, true);
  } catch (error) {
    ctx.modal('支付账本', `<div class="notice-banner warning">${icon('shield')}<span>${esc(error.message || '账本读取失败')}</span></div><div class="modal-actions"><button class="button button-secondary" data-action="close-modal">关闭</button></div>`, true);
  }
}

function remoteCsv(fund) {
  const header = ['支持人', '金额', '留言', '时间', '状态'];
  const rows = (fund.donations || []).map(item => [item.anonymous ? '匿名家人' : item.memberName || '家人', item.amount, item.message || '', formatDate(item.createdAt, true), item.status || 'paid']);
  return [`项目,${csvEscape(fund.title)}`, `用途,${csvEscape(fund.purpose)}`, `目标,${fund.targetAmount}`, `已到账,${fund.raisedAmount}`, '', header.map(csvEscape).join(','), ...rows.map(row => row.map(csvEscape).join(','))].join('\n');
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  if (action === 'fund-filter') { filter = el.dataset.filter; ctx.refresh(); return true; }
  if (action === 'fund-connect') { openConnectModal(ctx); return true; }
  if (action === 'fund-retry') { remote.status = 'idle'; ctx.refresh(); return true; }
  if (action === 'fund-disconnect') {
    disconnectApi();
    remote = { status: 'idle', funds: [], error: '', mode: '', notice: '' };
    ctx.closeModal(); ctx.refresh(); ctx.toast('已断开支付服务，回到本地演示模式'); return true;
  }
  if (apiMode()) return handleRemoteAction(action, el, ctx);
  const fund = state.funds.find(item => item.id === el.dataset.id);
  if (action === 'fund-new') {
    ctx.modal('发起家族众筹', `<form data-form="create-fund"><div class="form-field"><label>项目名称 <span class="required">*</span></label><input name="title" required maxlength="30" placeholder="如：修缮绍兴祖屋"></div><div class="form-grid" style="margin-top:14px"><div class="form-field"><label>用途分类</label><select name="purpose">${PURPOSES.map(purpose => `<option>${purpose}</option>`).join('')}</select></div><div class="form-field"><label>目标金额（元） <span class="required">*</span></label><input type="number" name="targetAmount" min="100" step="100" value="5000" required></div><div class="form-field"><label>截止日期 <span class="required">*</span></label><input type="date" name="deadline" required value="${new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)}"></div><div class="form-field"><label>发起人</label><input value="${esc(currentMember(state).name)}" disabled></div><div class="form-field full"><label>项目说明</label><textarea name="description" maxlength="300" placeholder="钱用在哪里，怎么花，谁来监督？写清楚更容易被家人支持。"></textarea></div></div><p class="form-help" style="margin-top:12px">本地演示不会真实收款，支持记录只作家族内部账目演示。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">发布众筹项目</button></div></form>`, true);
    return true;
  }
  if (!fund) return false;
  if (action === 'fund-detail') { ctx.modal(fund.title, localDetail(state, fund, ctx), true); return true; }
  if (action === 'fund-support') {
    if (fund.status !== 'raising') { ctx.toast('这个项目已经结束或达成，暂不接受新的支持', 'warning'); return true; }
    ctx.modal(`支持 · ${fund.title}`, `<form data-form="support-fund"><input type="hidden" name="fundId" value="${fund.id}"><div class="form-field"><label>支持金额（元） <span class="required">*</span></label><input type="number" name="amount" min="1" step="1" value="100" required></div><div class="form-field" style="margin-top:12px"><label>想说的话</label><input name="message" maxlength="60" placeholder="可选"></div><label class="checkbox-line" style="margin-top:14px"><input type="checkbox" name="anonymous" value="1"> 匿名支持（账目显示“匿名家人”）</label><p class="form-help" style="margin-top:12px">本地演示不接入真实支付，点击确认只记录一笔账目。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">确认支持</button></div></form>`);
    return true;
  }
  if (action === 'fund-close') {
    if (!canManageFund(state, fund)) { ctx.toast('只有发起人、创建者或管理员可以结束众筹', 'warning'); return true; }
    ctx.confirm('结束这个众筹项目？', '结束后不再接受新的支持，已记录的账目会保留。', () => {
      ctx.commit(draft => { const target = draft.funds.find(item => item.id === fund.id); target.status = 'closed'; target.closedAt = new Date().toISOString(); }, '结束家族众筹', fund.title);
      ctx.closeModal(); ctx.refresh(); ctx.toast('众筹项目已结束');
    });
    return true;
  }
  if (action === 'fund-export') {
    const donations = state.donations.filter(item => item.fundId === fund.id);
    const header = ['支持人', '金额', '留言', '时间'];
    const rows = donations.map(item => [item.anonymous ? '匿名家人' : memberById(state, item.memberId).name, item.amount, item.message || '', formatDate(item.createdAt, true)]);
    const content = [`项目,${csvEscape(fund.title)}`, `用途,${csvEscape(fund.purpose)}`, `目标,${fund.targetAmount}`, `已筹,${fundRaised(state, fund.id)}`, '', header.map(csvEscape).join(','), ...rows.map(row => row.map(csvEscape).join(','))].join('\n');
    ctx.download(`${fund.title}-账目.csv`, `\ufeff${content}`, 'text/csv;charset=utf-8');
    ctx.toast('账目已导出'); return true;
  }
  return false;
}

function handleRemoteAction(action, el, ctx) {
  // 账本入口不绑定具体项目，必须在查找 fund 之前处理
  if (action === 'fund-ledger') { openLedgerModal(ctx); return true; }
  const fund = remote.funds.find(item => item.id === el.dataset.id);
  if (action === 'fund-new') {
    ctx.modal('发起家族众筹', `<form data-form="create-fund"><div class="form-field"><label>项目名称 <span class="required">*</span></label><input name="title" required maxlength="30" placeholder="如：修缮绍兴祖屋"></div><div class="form-grid" style="margin-top:14px"><div class="form-field"><label>用途分类</label><select name="purpose">${PURPOSES.map(purpose => `<option>${purpose}</option>`).join('')}</select></div><div class="form-field"><label>目标金额（元） <span class="required">*</span></label><input type="number" name="targetAmount" min="1" step="1" value="5000" required></div><div class="form-field"><label>截止日期 <span class="required">*</span></label><input type="date" name="deadline" required value="${new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)}"></div><div class="form-field"><label>发起人</label><input value="${esc(currentMember(ctx.state).name)}" disabled></div><div class="form-field full"><label>项目说明</label><textarea name="description" maxlength="300" placeholder="钱用在哪里，怎么花，谁来监督？"></textarea></div></div><p class="form-help" style="margin-top:12px">项目会写入服务端数据库，收款走支付宝，账目自动记入复式账本。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">发布众筹项目</button></div></form>`, true);
    return true;
  }
  if (!fund) return false;
  if (action === 'fund-detail') { ctx.modal(fund.title, remoteDetail(fund, ctx.state), true); return true; }
  if (action === 'fund-support') {
    if (fund.status !== 'raising') { ctx.toast('这个项目已经结束，暂不接受新的支持', 'warning'); return true; }
    if (remote.mode === 'disabled') { ctx.toast('服务端尚未配置支付宝参数，暂时无法收款', 'warning'); return true; }
    ctx.modal(`支持 · ${fund.title}`, supportForm(fund), true);
    return true;
  }
  if (action === 'fund-close') {
    if (!['creator', 'admin'].includes(currentMember(ctx.state).role)) { ctx.toast('只有创建者或管理员可以结束众筹', 'warning'); return true; }
    ctx.confirm('结束这个众筹项目？', '结束后不再接受新的支持，服务端账目会保留。', async () => {
      try {
        await apiRequest(`/funds/${fund.id}/close`, { method: 'POST' });
        remote.status = 'idle';
        ctx.closeModal(); ctx.refresh(); ctx.toast('众筹项目已结束');
      } catch (error) { ctx.toast(error.message || '操作失败', 'error'); }
    });
    return true;
  }
  if (action === 'fund-export') {
    ctx.download(`${fund.title}-账目.csv`, `\ufeff${remoteCsv(fund)}`, 'text/csv;charset=utf-8');
    ctx.toast('服务端账目已导出'); return true;
  }
  if (action === 'fund-refund') {
    if (!['creator', 'admin'].includes(currentMember(ctx.state).role)) { ctx.toast('只有创建者或管理员可以退款', 'warning'); return true; }
    ctx.modal('退款 · 支付宝原路退回', `<form data-form="refund-order"><input type="hidden" name="fundId" value="${fund.id}"><input type="hidden" name="orderId" value="${esc(el.dataset.order)}"><div class="form-field"><label>退款原因 <span class="required">*</span></label><textarea name="reason" required maxlength="120" placeholder="如：重复支付，原路退回"></textarea></div><p class="form-help" style="margin-top:12px">退款会调用支付宝退款接口，成功后该订单作废，并在服务端账本生成红冲分录。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-danger" type="submit">确认退款</button></div></form>`);
    return true;
  }
  return false;
}

export async function handleSubmit(form, ctx) {
  const data = new FormData(form);
  const name = form.dataset.form;
  if (name === 'connect-api') {
    const base = String(data.get('base') || '').trim();
    const inviteCode = String(data.get('inviteCode') || '').trim();
    if (!base || !inviteCode) return true;
    try {
      const health = await testConnection(base);
      configureApi(base, inviteCode);
      remote = { status: 'idle', funds: [], error: '', mode: health.mode || '', notice: '' };
      lastBase = base;
      ctx.closeModal(); ctx.refresh();
      ctx.toast(health.mode === 'alipay' ? '已连接支付服务，可收取真实款项' : '已连接服务，但支付宝参数未配置，暂不能收款', health.mode === 'alipay' ? 'success' : 'warning');
    } catch (error) {
      ctx.toast(error.message || '连接失败', 'error');
    }
    return true;
  }
  if (apiMode()) {
    if (name === 'create-fund') {
      const title = String(data.get('title') || '').trim();
      const targetAmount = Number(data.get('targetAmount')) || 0;
      const deadline = String(data.get('deadline') || '');
      if (!title || !deadline || targetAmount <= 0) return true;
      try {
        await apiRequest('/funds', { method: 'POST', body: { title, purpose: String(data.get('purpose') || '家族活动'), description: String(data.get('description') || ''), targetAmount, deadline } });
        remote.status = 'idle';
        ctx.closeModal(); ctx.refresh(); ctx.toast('众筹项目已写入服务端');
      } catch (error) { ctx.toast(error.message || '发布失败', 'error'); }
      return true;
    }
    if (name === 'support-fund') {
      const fundId = String(data.get('fundId'));
      const amount = Number(data.get('amount')) || 0;
      const message = String(data.get('message') || '').trim();
      const anonymous = Boolean(data.get('anonymous'));
      if (!fundId || amount <= 0) return true;
      try {
        const order = await apiRequest(`/funds/${fundId}/orders`, { method: 'POST', body: { amount, message, anonymous } });
        ctx.closeModal();
        ctx.toast('正在跳转支付宝收银台…');
        window.location.assign(order.payUrl);
      } catch (error) { ctx.toast(error.message || '下单失败', 'error'); }
      return true;
    }
    if (name === 'refund-order') {
      const fundId = String(data.get('fundId'));
      const orderId = String(data.get('orderId'));
      const reason = String(data.get('reason') || '').trim();
      if (!fundId || !orderId || !reason) return true;
      try {
        await apiRequest(`/funds/${fundId}/orders/${orderId}/refund`, { method: 'POST', body: { reason } });
        remote.status = 'idle';
        ctx.closeModal(); ctx.refresh(); ctx.toast('退款已完成并记入账本');
      } catch (error) { ctx.toast(error.message || '退款失败', 'error'); }
      return true;
    }
    return false;
  }
  if (name === 'create-fund') {
    const title = String(data.get('title') || '').trim();
    const targetAmount = Math.max(100, Number(data.get('targetAmount')) || 0);
    const deadline = String(data.get('deadline') || '');
    if (!title || !deadline) return true;
    const id = ctx.uid('fund');
    ctx.commit(state => {
      state.funds.unshift({ id, title, purpose: String(data.get('purpose') || '家族活动'), description: String(data.get('description') || '').trim() || '发起人还没有填写详细说明。', targetAmount, deadline: new Date(`${deadline}T12:00:00`).toISOString(), creatorId: state.currentMemberId, status: 'raising', createdAt: new Date().toISOString() });
      notify(state, '众筹', '新的家族众筹已发起', `${currentMember(state).name} 发起了「${title}」，目标 ${targetAmount} 元。`, 'funding', id);
    }, '发起家族众筹', title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('众筹项目已发布'); return true;
  }
  if (name === 'support-fund') {
    const fundId = String(data.get('fundId'));
    const amount = Math.max(1, Number(data.get('amount')) || 0);
    const message = String(data.get('message') || '').trim();
    const anonymous = Boolean(data.get('anonymous'));
    const fund = ctx.state.funds.find(item => item.id === fundId);
    if (!fund) return true;
    if (fund.status !== 'raising') { ctx.toast('项目已结束，无法继续支持', 'warning'); return true; }
    const total = fundRaised(ctx.state, fundId) + amount;
    ctx.commit(state => {
      state.donations.unshift({ id: ctx.uid('donation'), fundId, memberId: state.currentMemberId, amount, message, anonymous, createdAt: new Date().toISOString() });
      const target = state.funds.find(item => item.id === fundId);
      if (total >= target.targetAmount) {
        target.status = 'success';
        notify(state, '众筹', '众筹目标已达成', `「${target.title}」已筹得 ${total} 元，达成目标。`, 'funding', target.id);
      }
    }, '支持家族众筹', `${fund.title} · ¥${amount}`);
    ctx.closeModal();
    const updated = ctx.state.funds.find(item => item.id === fundId);
    ctx.modal(updated.title, localDetail(ctx.state, updated, ctx), true);
    ctx.toast('已记录这笔支持，谢谢你');
    return true;
  }
  return false;
}
