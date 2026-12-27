import { esc, icon, avatar, memberById, currentMember, relativeTime, statusBadge, emptyState, pageHeading, notify } from '../ui.js';

const STATUS_META = {
  pending: { label: '待审批', tone: 'yellow' },
  approved: { label: '已通过 · 待领取', tone: 'blue' },
  issued: { label: '已发放', tone: 'green' },
  rejected: { label: '已驳回', tone: 'red' }
};
const CATEGORIES = ['粮油', '清洁', '母婴', '日用', '药品', '工具'];
let filter = 'pending';

function canApprove(state) {
  return ['creator', 'admin'].includes(currentMember(state).role);
}

function itemById(state, id) {
  return state.inventory.find(item => item.id === id);
}

function stockBadge(item) {
  if (!item) return statusBadge('物品已移除', 'neutral');
  if (item.stock <= 0) return statusBadge('缺货', 'red');
  if (item.stock <= item.safeStock) return statusBadge('库存告急', 'yellow');
  return statusBadge('库存充足', 'green');
}

function sameMonth(dateText) {
  if (!dateText) return false;
  const date = new Date(dateText);
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

function requestCard(state, request) {
  const item = itemById(state, request.itemId);
  const member = memberById(state, request.memberId);
  const meta = STATUS_META[request.status] || STATUS_META.pending;
  const approver = request.approverId ? memberById(state, request.approverId) : null;
  const actions = [];
  if (request.status === 'pending' && canApprove(state)) {
    actions.push(`<button class="button button-primary button-small" data-action="supply-approve" data-id="${request.id}">${icon('check')} 通过</button>`);
    actions.push(`<button class="button button-secondary button-small" data-action="supply-reject" data-id="${request.id}">驳回</button>`);
  }
  if (request.status === 'approved' && canApprove(state)) {
    actions.push(`<button class="button button-primary button-small" data-action="supply-issue" data-id="${request.id}">${icon('box')} 确认发放</button>`);
  }
  return `<article class="supply-ticket card">
    <div class="supply-person">${avatar(member, 'sm')}<div><strong>${esc(member.name)}</strong><small>${esc(member.relation)} · ${relativeTime(request.createdAt)}</small></div></div>
    <div class="supply-detail"><strong>${esc(item?.name || '物品已移除')} × ${request.quantity} ${esc(item?.unit || '')}</strong><p>${esc(request.reason || '未填写用途')}</p>${request.decisionNote ? `<small>审批意见：${esc(request.decisionNote)}${approver ? ` · ${esc(approver.name)}` : ''}</small>` : ''}</div>
    <div class="supply-side">${statusBadge(meta.label, meta.tone)}${actions.length ? `<div class="cluster">${actions.join('')}</div>` : ''}</div>
  </article>`;
}

function inventoryTable(state) {
  return `<div class="card"><div class="table-wrap"><table class="data-table"><thead><tr><th>物品</th><th>分类</th><th>当前库存</th><th>安全库存</th><th>存放位置</th><th>状态</th><th>操作</th></tr></thead><tbody>${state.inventory.map(item => `<tr><td><strong>${esc(item.name)}</strong><br><span class="subtle">${esc(item.unit)}${item.note ? ` · ${esc(item.note)}` : ''}</span></td><td>${esc(item.category)}</td><td><div class="stock-cell"><strong>${item.stock} / ${item.capacity}</strong><div class="progress" style="width:96px"><span style="width:${Math.min(100, Math.round(item.stock / Math.max(1, item.capacity) * 100))}%"></span></div></div></td><td>${item.safeStock}</td><td>${esc(item.location || '未登记')}</td><td>${stockBadge(item)}</td><td><div class="table-actions"><button class="button button-secondary button-small" data-action="supply-new-request" data-item="${item.id}" ${item.stock <= 0 ? 'disabled' : ''}>申请</button>${canApprove(state) ? `<button class="button button-ghost button-small" data-action="supply-restock" data-id="${item.id}">补货</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div></div>`;
}

export function render(state) {
  const me = currentMember(state);
  const pending = state.requisitions.filter(item => item.status === 'pending');
  const lowStock = state.inventory.filter(item => item.stock <= item.safeStock);
  const issuedThisMonth = state.requisitions.filter(item => item.status === 'issued' && sameMonth(item.decidedAt || item.createdAt));
  const requests = state.requisitions.filter(item => {
    if (filter === 'pending') return item.status === 'pending';
    if (filter === 'mine') return item.memberId === me.id;
    if (filter === 'done') return item.status === 'issued' || item.status === 'rejected';
    return true;
  }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return `<section class="supplies-page">${pageHeading('FAMILY SUPPLIES', '生活物品领用，有据可查', '家族公用物品统一登记库存，家人线上申请，创建者或管理员审批后发放，库存自动扣减。', `${canApprove(state) ? `<button class="button button-secondary" data-action="supply-add-item">${icon('plus')} 新增物品</button>` : ''}<button class="button button-primary" data-action="supply-new-request">${icon('send')} 申请领用</button>`)}
    <div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('box')}</span><strong>${state.inventory.length}</strong><span>物品种类</span><small>统一存放在家族公共库</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('flag')}</span><strong>${lowStock.length}</strong><span>库存告急</span><small>低于安全库存需补货</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('shield')}</span><strong>${pending.length}</strong><span>待审批申请</span><small>仅创建者与管理员可处理</small></div><div class="stat-card card green"><span class="stat-icon">${icon('check')}</span><strong>${issuedThisMonth.length}</strong><span>本月已发放</span><small>按审批记录统计</small></div></div>
    <div class="filter-tabs">${[['pending', '待审批'], ['mine', '我的申请'], ['all', '全部申请'], ['inventory', '物品库'], ['done', '已处理']].map(([id, label]) => `<button class="${filter === id ? 'active' : ''}" data-action="supply-filter" data-filter="${id}">${label}</button>`).join('')}</div>
    ${filter === 'inventory' ? inventoryTable(state) : (requests.length ? `<div class="supply-list">${requests.map(request => requestCard(state, request)).join('')}</div>` : emptyState(filter === 'mine' ? '你还没有领用申请' : filter === 'pending' ? '没有待审批的申请' : '暂无领用记录', filter === 'pending' ? '家人提交的领用申请会出现在这里。' : '需要物品时，从物品库发起一次领用申请。', '<button class="button button-primary" data-action="supply-new-request">申请领用</button>'))}
    <div class="notice-banner warning" style="margin-top:18px">${icon('shield')}<span>本地演示边界：库存与审批记录保存在当前浏览器，不对接真实仓库、物流或财务系统；审批通过时按申请数量扣减库存。</span></div>
  </section>`;
}

function requestForm(state, presetItemId = '') {
  return `<form data-form="request-supply"><div class="form-grid"><div class="form-field full"><label>领用物品 <span class="required">*</span></label><select name="itemId" required>${state.inventory.map(item => `<option value="${item.id}" ${presetItemId === item.id ? 'selected' : ''} ${item.stock <= 0 ? 'disabled' : ''}>${esc(item.name)}（库存 ${item.stock} ${esc(item.unit)}）</option>`).join('')}</select></div><div class="form-field"><label>数量 <span class="required">*</span></label><input type="number" name="quantity" min="1" value="1" required></div><div class="form-field"><label>领用人</label><input value="${esc(currentMember(state).name)}" disabled></div><div class="form-field full"><label>用途说明 <span class="required">*</span></label><textarea name="reason" required maxlength="120" placeholder="如：周末家族聚餐，厨房用米不够。"></textarea></div></div><p class="form-help" style="margin-top:12px">提交后进入待审批，通过后库存自动扣减，领取时由审批人确认发放。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">提交领用申请</button></div></form>`;
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const request = state.requisitions.find(item => item.id === el.dataset.id);
  if (action === 'supply-filter') { filter = el.dataset.filter; ctx.refresh(); return true; }
  if (action === 'supply-new-request') {
    if (!state.inventory.some(item => item.stock > 0)) { ctx.toast('物品库暂时没有可领用的库存', 'warning'); return true; }
    ctx.modal('申请领用生活物品', requestForm(state, el.dataset.item || ''), true);
    return true;
  }
  if (action === 'supply-add-item') {
    if (!canApprove(state)) { ctx.toast('只有创建者或管理员可以新增物品', 'warning'); return true; }
    ctx.modal('新增公用物品', `<form data-form="add-supply-item"><div class="form-grid"><div class="form-field"><label>物品名称 <span class="required">*</span></label><input name="name" required maxlength="20" placeholder="如：东北大米"></div><div class="form-field"><label>分类</label><select name="category">${CATEGORIES.map(category => `<option>${category}</option>`).join('')}</select></div><div class="form-field"><label>计量单位</label><input name="unit" maxlength="12" value="件" placeholder="如：袋（10kg）"></div><div class="form-field"><label>初始库存</label><input type="number" name="stock" min="0" value="0"></div><div class="form-field"><label>库存上限</label><input type="number" name="capacity" min="1" value="10"></div><div class="form-field"><label>安全库存</label><input type="number" name="safeStock" min="0" value="2"></div><div class="form-field full"><label>存放位置</label><input name="location" maxlength="30" placeholder="如：储藏间 · 下层"></div><div class="form-field full"><label>备注</label><input name="note" maxlength="40" placeholder="可选"></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存物品</button></div></form>`, true);
    return true;
  }
  if (action === 'supply-restock') {
    if (!canApprove(state)) { ctx.toast('只有创建者或管理员可以补货', 'warning'); return true; }
    const item = itemById(state, el.dataset.id);
    ctx.modal(`补货 · ${item.name}`, `<form data-form="restock-supply"><input type="hidden" name="id" value="${item.id}"><div class="form-field"><label>补货数量 <span class="required">*</span></label><input type="number" name="quantity" min="1" value="${Math.max(1, item.capacity - item.stock)}" required></div><p class="subtle" style="margin-top:10px">当前库存 ${item.stock} ${esc(item.unit)}，库存上限 ${item.capacity}。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">确认补货</button></div></form>`);
    return true;
  }
  if (!request) return false;
  if (action === 'supply-approve') {
    if (!canApprove(state)) { ctx.toast('只有创建者或管理员可以审批领用申请', 'warning'); return true; }
    const item = itemById(state, request.itemId);
    if (!item) { ctx.toast('物品已移除，无法审批', 'warning'); return true; }
    if (item.stock < request.quantity) { ctx.toast(`库存不足：${item.name} 仅剩 ${item.stock} ${item.unit}`, 'warning'); return true; }
    const applicant = memberById(state, request.memberId);
    ctx.commit(draft => {
      const target = draft.requisitions.find(entry => entry.id === request.id);
      const stockItem = draft.inventory.find(entry => entry.id === request.itemId);
      stockItem.stock = Math.max(0, stockItem.stock - request.quantity);
      target.status = 'approved';
      target.approverId = draft.currentMemberId;
      target.decidedAt = new Date().toISOString();
      target.decisionNote = '审批通过，请到指定位置领取';
      notify(draft, '领用', '领用申请已通过', `${applicant.name} 申请的「${item.name} × ${request.quantity}」已通过审批。`, 'supplies', request.id);
    }, '审批通过领用申请', `${applicant.name} · ${item.name}`);
    ctx.closeModal(); ctx.refresh(); ctx.toast('已通过审批，库存已扣减'); return true;
  }
  if (action === 'supply-reject') {
    if (!canApprove(state)) { ctx.toast('只有创建者或管理员可以审批领用申请', 'warning'); return true; }
    ctx.modal('驳回领用申请', `<form data-form="reject-supply"><input type="hidden" name="id" value="${request.id}"><div class="form-field"><label>驳回原因 <span class="required">*</span></label><textarea name="reason" required maxlength="120" placeholder="如：本周库存不足，已安排补货，请下周再申请。"></textarea></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-danger" type="submit">确认驳回</button></div></form>`);
    return true;
  }
  if (action === 'supply-issue') {
    if (!canApprove(state)) { ctx.toast('只有创建者或管理员可以确认发放', 'warning'); return true; }
    const item = itemById(state, request.itemId);
    ctx.commit(draft => {
      const target = draft.requisitions.find(entry => entry.id === request.id);
      target.status = 'issued';
      target.issuedAt = new Date().toISOString();
      target.decisionNote = `${target.decisionNote || ''} 已发放`.trim();
      notify(draft, '领用', '物品已发放', `${memberById(draft, target.memberId).name} 已领取「${item?.name || '物品'} × ${target.quantity}」。`, 'supplies', target.id);
    }, '确认发放物品', request.id);
    ctx.refresh(); ctx.toast('已确认发放'); return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'request-supply') {
    const itemId = String(data.get('itemId'));
    const quantity = Math.max(1, Number(data.get('quantity')) || 1);
    const reason = String(data.get('reason') || '').trim();
    const item = ctx.state.inventory.find(entry => entry.id === itemId);
    if (!item || !reason) return true;
    if (quantity > item.stock) { ctx.toast(`库存不足：${item.name} 仅剩 ${item.stock} ${item.unit}`, 'warning'); return true; }
    const id = ctx.uid('require');
    ctx.commit(state => {
      state.requisitions.unshift({ id, itemId, memberId: state.currentMemberId, quantity, reason, status: 'pending', approverId: '', decisionNote: '', createdAt: new Date().toISOString(), decidedAt: '' });
      notify(state, '领用', '有新的领用申请', `${currentMember(state).name} 申请领用「${item.name} × ${quantity}」，等待审批。`, 'supplies', id);
    }, '提交领用申请', `${item.name} × ${quantity}`);
    ctx.closeModal(); ctx.refresh(); ctx.toast('申请已提交，等待审批'); return true;
  }
  if (form.dataset.form === 'add-supply-item') {
    const name = String(data.get('name') || '').trim();
    if (!name) return true;
    const stock = Math.max(0, Number(data.get('stock')) || 0);
    const capacity = Math.max(stock, Number(data.get('capacity')) || 10);
    ctx.commit(state => {
      state.inventory.push({ id: ctx.uid('inv'), name, category: String(data.get('category') || '日用'), unit: String(data.get('unit') || '件').trim() || '件', stock, capacity, safeStock: Math.max(0, Number(data.get('safeStock')) || 0), location: String(data.get('location') || '').trim(), note: String(data.get('note') || '').trim() });
    }, '新增公用物品', name);
    ctx.closeModal(); ctx.refresh(); ctx.toast('物品已入库'); return true;
  }
  if (form.dataset.form === 'restock-supply') {
    const id = String(data.get('id'));
    const quantity = Math.max(1, Number(data.get('quantity')) || 1);
    const item = ctx.state.inventory.find(entry => entry.id === id);
    ctx.commit(state => {
      const target = state.inventory.find(entry => entry.id === id);
      target.stock += quantity;
      target.capacity = Math.max(target.capacity, target.stock);
    }, '补货入库', `${item?.name || id} +${quantity}`);
    ctx.closeModal(); ctx.refresh(); ctx.toast(`已补货 ${quantity} ${item?.unit || ''}`); return true;
  }
  if (form.dataset.form === 'reject-supply') {
    const id = String(data.get('id'));
    const reason = String(data.get('reason') || '').trim();
    const request = ctx.state.requisitions.find(entry => entry.id === id);
    const item = request ? itemById(ctx.state, request.itemId) : null;
    ctx.commit(state => {
      const target = state.requisitions.find(entry => entry.id === id);
      target.status = 'rejected';
      target.approverId = state.currentMemberId;
      target.decidedAt = new Date().toISOString();
      target.decisionNote = reason;
      notify(state, '领用', '领用申请被驳回', `${memberById(state, target.memberId).name} 申请的「${item?.name || '物品'}」未通过：${reason}`, 'supplies', target.id);
    }, '驳回领用申请', reason.slice(0, 30));
    ctx.closeModal(); ctx.refresh(); ctx.toast('已驳回该申请'); return true;
  }
  return false;
}
