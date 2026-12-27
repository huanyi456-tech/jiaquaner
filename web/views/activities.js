import { esc, icon, avatar, memberById, currentMember, formatDate, dateInput, statusBadge, emptyState, pageHeading, notify, csvEscape } from '../ui.js';

const TEMPLATES = [
  { id: 'dinner', label: '家族聚餐', desc: '定时间、选菜品', icon: 'heart' },
  { id: 'outing', label: '家族出游', desc: '投票目的地', icon: 'map-pin' },
  { id: 'birthday', label: '生日会', desc: '准备惊喜', icon: 'award' },
  { id: 'festival', label: '节日聚会', desc: '团圆过节', icon: 'star' }
];
const STATUS_META = {
  pending_review: { label: '待审批', tone: 'yellow' },
  open: { label: '报名中', tone: 'green' },
  rejected: { label: '已驳回', tone: 'red' },
  finished: { label: '已结束', tone: 'neutral' },
  cancelled: { label: '已取消', tone: 'red' }
};
let statusFilter = 'all';

function templateLabel(id) {
  return TEMPLATES.find(item => item.id === id)?.label || '家族活动';
}

function totalPeople(activity) {
  return activity.participants.reduce((sum, item) => sum + Number(item.count || 1), 0);
}

// 仅活动发起人与创建者/管理员可以审批
function canManageActivity(state, activity) {
  const me = currentMember(state);
  return activity.creatorId === me.id || ['creator', 'admin'].includes(me.role);
}

function activityCard(state, activity) {
  const creator = memberById(state, activity.creatorId);
  const meta = STATUS_META[activity.status] || STATUS_META.open;
  const joined = activity.participants.some(item => item.memberId === state.currentMemberId);
  const canManage = canManageActivity(state, activity);
  const footerAction = activity.status === 'pending_review'
    ? (canManage ? `<button class="button button-primary button-small" data-action="activity-detail" data-id="${activity.id}">${icon('shield')} 去审批</button>` : '<span class="subtle">等待发起人或管理员审批</span>')
    : activity.status === 'open'
      ? `<button class="button ${joined ? 'button-ghost' : 'button-primary'} button-small" data-action="activity-join" data-id="${activity.id}">${joined ? '修改报名' : '我要报名'}</button>`
      : '';
  return `<article class="activity-card card">
    <div class="activity-card-top"><div class="cluster space-between">${statusBadge(templateLabel(activity.template), 'orange')}${statusBadge(meta.label, meta.tone)}</div><h3>${esc(activity.title)}</h3><p>${esc(activity.description)}</p></div>
    <div class="activity-info"><span>${icon('calendar')} ${formatDate(activity.dateTime, true)}</span><span>${icon('map-pin')} ${esc(activity.location)}</span><span>${icon('users')} ${totalPeople(activity)} 人报名</span><span>${icon('award')} ${activity.feeMode === 'aa' ? `AA 约 ${Math.round(activity.estimatedCost / Math.max(1, totalPeople(activity)))} 元/人` : '费用由发起人承担'}</span></div>
    ${activity.status === 'rejected' ? `<p class="subtle" style="padding:0 20px 4px">驳回原因：${esc(activity.rejectReason || '未填写')}</p>` : ''}
    <div class="activity-card-footer"><span class="cluster"><span class="avatar-stack">${activity.participants.slice(0, 4).map(item => avatar(memberById(state, item.memberId), 'xs')).join('')}</span><span class="subtle">${esc(creator.name)} 发起</span></span><span class="cluster"><button class="button button-secondary button-small" data-action="activity-detail" data-id="${activity.id}">详情</button>${footerAction}</span></div>
  </article>`;
}

export function render(state) {
  const activities = state.activities.filter(item => statusFilter === 'all' || item.status === statusFilter).sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));
  const pending = state.activities.filter(item => item.status === 'pending_review');
  const upcoming = state.activities.filter(item => new Date(item.dateTime) > new Date() && item.status === 'open');
  return `<section class="activities-page">${pageHeading('FAMILY GATHERINGS', '把家族的时间，凑成一段相聚', '从一顿饭到一次远行：发起家族活动、提交审批、报名、投票、分工，结束后还能生成回顾。', `<button class="button button-primary" data-action="activity-new">${icon('plus')} 发起家族活动</button>`)}
    <div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('calendar')}</span><strong>${state.activities.length}</strong><span>家族活动</span><small>聚餐、出游与生日会</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('shield')}</span><strong>${pending.length}</strong><span>待审批</span><small>仅发起人与管理员可审批</small></div><div class="stat-card card green"><span class="stat-icon">${icon('check-square')}</span><strong>${upcoming.length}</strong><span>正在报名</span><small>等待家人确认时间</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('star')}</span><strong>${state.activities.filter(item => item.status === 'finished').length}</strong><span>精彩回顾</span><small>照片与故事已留存</small></div></div>
    <div class="filter-tabs">${[['all', '全部'], ['pending_review', '待审批'], ['open', '报名中'], ['finished', '已结束'], ['rejected', '已驳回']].map(([id, label]) => `<button class="${statusFilter === id ? 'active' : ''}" data-action="activity-filter" data-filter="${id}">${label}</button>`).join('')}</div>
    ${activities.length ? `<div class="activity-grid">${activities.map(activity => activityCard(state, activity)).join('')}</div>` : emptyState('还没有活动', '选一个模板，三步就能发起一次家族相聚。', '<button class="button button-primary" data-action="activity-new">发起家族活动</button>')}
  </section>`;
}

function activityDetail(state, activity, ctx) {
  const meta = STATUS_META[activity.status] || STATUS_META.open;
  const me = currentMember(state);
  const joined = activity.participants.find(item => item.memberId === me.id);
  const people = totalPeople(activity);
  const perPerson = activity.feeMode === 'aa' ? Math.round(activity.estimatedCost / Math.max(1, people)) : 0;
  const canManage = canManageActivity(state, activity);
  const approverName = activity.approverId ? memberById(state, activity.approverId).name : '';
  return `<div class="cluster space-between">${statusBadge(templateLabel(activity.template), 'orange')}${statusBadge(meta.label, meta.tone)}</div><p style="margin:12px 0;font-size:.86rem">${esc(activity.description)}</p><dl class="detail-list"><dt>时间</dt><dd>${formatDate(activity.dateTime, true)}</dd><dt>地点</dt><dd>${esc(activity.location)}</dd><dt>人数上限</dt><dd>${activity.maxParticipants} 人（已报名 ${people} 人）</dd><dt>费用方式</dt><dd>${activity.feeMode === 'aa' ? `AA 制，预计总额 ${activity.estimatedCost} 元，人均约 ${perPerson} 元` : '发起人承担'}</dd>${activity.crossFamily ? `<dt>联合家庭</dt><dd>${esc(activity.crossFamily.familyName)}</dd>` : ''}${approverName ? `<dt>审批人</dt><dd>${esc(approverName)}</dd>` : ''}</dl>
    ${activity.status === 'pending_review' ? `<div class="activity-detail-section"><h3>活动审批</h3><p class="subtle">${canManage ? '你是本次活动可审批人，确认时间、地点和费用后即可开放报名。' : `等待 ${esc(memberById(state, activity.creatorId).name)} 或管理员审批后才能报名。`}</p>${canManage ? `<div class="cluster" style="margin-top:10px"><button class="button button-primary" data-action="activity-approve" data-id="${activity.id}">${icon('check')} 通过并开放报名</button><button class="button button-secondary" data-action="activity-reject" data-id="${activity.id}">驳回活动</button></div>` : ''}</div>` : ''}
    ${activity.status === 'rejected' ? `<div class="activity-detail-section"><h3>驳回原因</h3><p style="font-size:.82rem">${esc(activity.rejectReason || '未填写原因')}</p>${canManage ? `<div class="cluster" style="margin-top:10px"><button class="button button-secondary button-small" data-action="activity-approve" data-id="${activity.id}">${icon('check')} 重新通过</button></div>` : ''}</div>` : ''}
    <div class="activity-detail-section"><h3>报名名单（${activity.participants.length} 户 / ${people} 人）</h3>${activity.participants.length ? activity.participants.map(item => { const member = memberById(state, item.memberId); return `<div class="member-line" style="padding:7px 0">${avatar(member, 'xs')}<span style="flex:1"><strong>${esc(member.name)}</strong><small>${item.count} 人${item.preference ? ` · ${esc(item.preference)}` : ''}</small></span><button class="button button-ghost button-small text-danger" data-action="activity-leave" data-id="${activity.id}" data-member="${item.memberId}">取消</button></div>`; }).join('') : '<p class="subtle">还没有人报名，先报个名带动一下气氛。</p>'}</div>
    ${activity.votingOptions?.length ? `<div class="activity-detail-section"><h3>投票</h3>${activity.votingOptions.map(option => { const percent = Math.round(option.votes.length / Math.max(1, activity.votingOptions.reduce((sum, entry) => sum + entry.votes.length, 0)) * 100); return `<div class="vote-row"><span>${esc(option.label)}</span><button class="button ${option.votes.includes(me.id) ? 'button-ghost' : 'button-secondary'} button-small" data-action="activity-vote" data-id="${activity.id}" data-option="${option.id}">${option.votes.includes(me.id) ? '已投' : '投票'} ${option.votes.length}</button><div class="progress"><span style="width:${percent}%"></span></div></div>`; }).join('')}<button class="button button-ghost button-small" data-action="activity-option-add" data-id="${activity.id}">${icon('plus')} 添加选项</button></div>` : ''}
    ${activity.checklist?.length ? `<div class="activity-detail-section"><h3>准备清单</h3>${activity.checklist.map(item => `<label class="checklist-item ${item.done ? 'done' : ''}"><input type="checkbox" ${item.done ? 'checked' : ''} data-change="activity-check" data-id="${activity.id}" data-key="${item.id}"><span>${esc(item.text)}</span></label>`).join('')}<button class="button button-ghost button-small" data-action="activity-checklist-add" data-id="${activity.id}">${icon('plus')} 添加准备事项</button></div>` : ''}
    ${activity.itinerary?.length ? `<div class="activity-detail-section"><h3>行程安排</h3>${activity.itinerary.map((item, index) => `<div class="itinerary-item"><time>${esc(item.time)}</time><span style="flex:1">${esc(item.text)}</span>${canManage ? `<button class="icon-button" data-action="activity-itinerary-delete" data-id="${activity.id}" data-index="${index}" aria-label="删除行程">${icon('x')}</button>` : ''}</div>`).join('')}</div>` : ''}
    ${activity.status === 'finished' ? `<div class="activity-detail-section"><h3>活动回顾</h3><p style="font-size:.82rem">${esc(activity.recap || '还没有写下回顾。')}</p>${activity.photos?.length ? `<div class="upload-previews">${activity.photos.map(url => `<img src="${esc(url)}" alt="活动照片" data-action="preview-media" data-src="${esc(url)}" data-type="image">`).join('')}</div>` : ''}</div>` : ''}
    <div class="modal-actions">
      <button class="button button-ghost" data-action="activity-export" data-id="${activity.id}">${icon('download')} 导出名单</button>
      ${activity.status === 'open' && canManage ? `<button class="button button-secondary" data-action="activity-finish" data-id="${activity.id}">结束活动</button>` : ''}
      ${activity.status === 'finished' && canManage ? `<button class="button button-secondary" data-action="activity-recap" data-id="${activity.id}">${icon('edit')} 写回顾</button>` : ''}
      ${activity.status === 'open' ? `<button class="button button-primary" data-action="activity-join" data-id="${activity.id}">${joined ? '修改报名' : '我要报名'}</button>` : ''}
      ${canManage ? `<button class="button button-ghost text-danger" data-action="activity-delete" data-id="${activity.id}">删除</button>` : ''}
    </div>`;
}

function joinForm(activity, existing) {
  return `<form data-form="join-activity"><input type="hidden" name="id" value="${activity.id}"><div class="form-grid"><div class="form-field"><label>参加人数 <span class="required">*</span></label><input type="number" name="count" min="1" max="20" value="${existing?.count || 1}" required></div><div class="form-field"><label>饮食或出行偏好</label><input name="preference" maxlength="60" value="${esc(existing?.preference || '')}" placeholder="如：不吃辣 / 需要儿童餐椅"></div></div><p class="form-help" style="margin-top:12px">报名信息仅家族成员可见，人数会实时统计到活动总人数。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">确认报名</button></div></form>`;
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const activity = state.activities.find(item => item.id === el.dataset.id);
  if (action === 'activity-new') {
    ctx.modal('发起家族活动', `<form data-form="create-activity"><div class="template-grid">${TEMPLATES.map((template, index) => `<label class="template-card"><input type="radio" name="template" value="${template.id}" ${index === 0 ? 'checked' : ''} style="display:none">${icon(template.icon)}<strong>${template.label}</strong><small>${template.desc}</small></label>`).join('')}</div><div class="form-grid"><div class="form-field full"><label>活动名称 <span class="required">*</span></label><input name="title" required maxlength="40" placeholder="如：岁末团圆家宴"></div><div class="form-field full"><label>活动说明</label><textarea name="description" maxlength="300" placeholder="这次相聚想做点什么？"></textarea></div><div class="form-field"><label>时间 <span class="required">*</span></label><input type="datetime-local" name="dateTime" required value="${dateInput(new Date(Date.now() + 5 * 86400000).toISOString())}"></div><div class="form-field"><label>地点 <span class="required">*</span></label><input name="location" required maxlength="40" placeholder="如：奶奶家 / 西溪湿地"></div><div class="form-field"><label>人数上限</label><input type="number" name="maxParticipants" min="2" max="100" value="20"></div><div class="form-field"><label>费用方式</label><select name="feeMode"><option value="free">发起人承担</option><option value="aa">AA 制分摊</option></select></div><div class="form-field"><label>预计总费用（AA 时填写）</label><input type="number" name="estimatedCost" min="0" value="0"></div><div class="form-field"><label>联合家庭（可选）</label><input name="crossFamily" maxlength="20" placeholder="如：张家"></div></div><p class="form-help" style="margin-top:14px">提交后进入“待审批”，通过审批才会开放报名。发起人本人、家族创建者与管理员可以审批。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">提交审批</button></div></form>`, true);
    return true;
  }
  if (action === 'activity-filter') { statusFilter = el.dataset.filter; ctx.refresh(); return true; }
  if (!activity) return false;
  if (action === 'activity-detail') { ctx.modal(activity.title, activityDetail(state, activity, ctx), true); return true; }
  if (action === 'activity-join') {
    if (activity.status !== 'open') { ctx.toast('活动尚未通过审批或已结束，暂不能报名', 'warning'); return true; }
    const existing = activity.participants.find(item => item.memberId === state.currentMemberId);
    ctx.modal(`报名 · ${activity.title}`, joinForm(activity, existing));
    return true;
  }
  if (action === 'activity-leave') {
    ctx.commit(draft => {
      const target = draft.activities.find(item => item.id === activity.id);
      target.participants = target.participants.filter(item => item.memberId !== el.dataset.member);
    }, '取消活动报名', activity.title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('已取消报名'); return true;
  }
  if (action === 'activity-vote') {
    ctx.commit(draft => {
      const target = draft.activities.find(item => item.id === activity.id);
      const option = target.votingOptions.find(entry => entry.id === el.dataset.option);
      target.votingOptions.forEach(entry => { entry.votes = entry.votes.filter(id => id !== state.currentMemberId); });
      option.votes.push(state.currentMemberId);
    }, '活动投票', `${activity.title} · ${el.dataset.option}`);
    const updated = state.activities.find(item => item.id === activity.id);
    ctx.closeModal();
    ctx.modal(activity.title, activityDetail(state, updated, ctx), true);
    return true;
  }
  if (action === 'activity-option-add') {
    ctx.modal('添加投票选项', `<form data-form="add-option"><input type="hidden" name="id" value="${activity.id}"><div class="form-field"><label>选项内容</label><input name="label" required maxlength="30" placeholder="如：去良渚公园"></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">添加</button></div></form>`);
    return true;
  }
  if (action === 'activity-checklist-add') {
    ctx.modal('添加准备事项', `<form data-form="add-checklist"><input type="hidden" name="id" value="${activity.id}"><div class="form-field"><label>事项内容</label><input name="text" required maxlength="40" placeholder="如：带上儿童餐椅"></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">添加</button></div></form>`);
    return true;
  }
  if (action === 'activity-approve') {
    if (!canManageActivity(state, activity)) { ctx.toast('只有发起人、家族创建者或管理员可以审批', 'warning'); return true; }
    ctx.commit(draft => {
      const target = draft.activities.find(item => item.id === activity.id);
      target.status = 'open';
      target.approverId = draft.currentMemberId;
      target.approvedAt = new Date().toISOString();
      target.rejectReason = '';
      if (target.crossFamily) target.crossFamily.approved = true;
      notify(draft, '活动', '家族活动已通过审批', `「${target.title}」已开放报名，可以去看看时间安排。`, 'activities', target.id);
    }, '审批通过家族活动', activity.title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('已通过审批，活动开放报名'); return true;
  }
  if (action === 'activity-reject') {
    if (!canManageActivity(state, activity)) { ctx.toast('只有发起人、家族创建者或管理员可以审批', 'warning'); return true; }
    ctx.modal('驳回家族活动', `<form data-form="reject-activity"><input type="hidden" name="id" value="${activity.id}"><div class="form-field"><label>驳回原因 <span class="required">*</span></label><textarea name="reason" required maxlength="120" placeholder="如：时间与家族聚餐冲突，建议改期"></textarea></div><p class="form-help" style="margin-top:12px">驳回后发起人可以修改信息并重新提交审批。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-danger" type="submit">确认驳回</button></div></form>`);
    return true;
  }
  if (action === 'activity-finish') {
    ctx.commit(draft => {
      const target = draft.activities.find(item => item.id === activity.id);
      target.status = 'finished';
    }, '结束活动', activity.title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('活动已结束，可以写回顾了'); return true;
  }
  if (action === 'activity-recap') {
    ctx.modal('活动回顾', `<form data-form="edit-recap"><input type="hidden" name="id" value="${activity.id}"><div class="form-field"><label>写下这次相聚</label><textarea name="recap" maxlength="400" placeholder="谁来了，发生了什么有趣的事？">${esc(activity.recap || '')}</textarea></div><div class="form-field" style="margin-top:12px"><label>补充照片</label><label class="file-picker">${icon('camera')}<span>上传活动照片（最多9张）</span><input type="file" accept="image/*" multiple data-change="activity-photos"></label><div class="upload-previews" id="activity-photo-preview"></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存回顾</button></div></form>`);
    return true;
  }
  if (action === 'activity-export') {
    const header = ['成员', '参加人数', '偏好', '状态'];
    const rows = activity.participants.map(item => [memberById(state, item.memberId).name, item.count, item.preference || '', item.status === 'going' ? '参加' : '待定']);
    const content = [`活动,${csvEscape(activity.title)}`, `时间,${csvEscape(formatDate(activity.dateTime, true))}`, `地点,${csvEscape(activity.location)}`, '', header.map(csvEscape).join(','), ...rows.map(row => row.map(csvEscape).join(','))].join('\n');
    ctx.download(`${activity.title}-报名名单.csv`, `\ufeff${content}`, 'text/csv;charset=utf-8');
    ctx.toast('报名名单已导出'); return true;
  }
  if (action === 'activity-delete') {
    ctx.closeModal();
    ctx.confirm('删除这个活动？', '报名、投票和回顾都会一并删除。', () => {
      ctx.commit(draft => { draft.activities = draft.activities.filter(item => item.id !== activity.id); }, '删除活动', activity.title);
      ctx.refresh(); ctx.toast('活动已删除');
    });
    return true;
  }
  return false;
}

export async function handleChange(el, ctx) {
  if (el.dataset.change === 'activity-check') {
    ctx.commit(state => {
      const activity = state.activities.find(item => item.id === el.dataset.id);
      const item = activity.checklist.find(entry => entry.id === el.dataset.key);
      if (item) item.done = el.checked;
    }, '更新活动清单', el.dataset.id);
    ctx.refresh();
    return true;
  }
  if (el.dataset.change === 'activity-photos') {
    const files = await ctx.readFiles(el);
    const urls = files.filter(file => file.type.startsWith('image/')).map(file => file.url).slice(0, 9);
    const formId = el.closest('form')?.querySelector('input[name="id"]')?.value;
    if (urls.length && formId) {
      ctx.commit(state => {
        const activity = state.activities.find(item => item.id === formId);
        if (activity) activity.photos = [...(activity.photos || []), ...urls];
      }, '添加活动照片', `${urls.length}张`);
      const preview = document.querySelector('#activity-photo-preview');
      if (preview) preview.innerHTML = urls.map(url => `<img src="${esc(url)}" alt="活动照片">`).join('');
      ctx.toast('照片已添加，保存回顾后生效');
    }
    return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'create-activity') {
    const title = String(data.get('title') || '').trim();
    if (!title) return true;
    const crossFamily = String(data.get('crossFamily') || '').trim();
    const id = ctx.uid('activity');
    ctx.commit(state => {
      state.activities.unshift({ id, template: String(data.get('template')), title, description: String(data.get('description') || ''), dateTime: data.get('dateTime') ? new Date(String(data.get('dateTime'))).toISOString() : new Date().toISOString(), location: String(data.get('location')), creatorId: state.currentMemberId, status: 'pending_review', maxParticipants: Number(data.get('maxParticipants')) || 20, feeMode: String(data.get('feeMode')), estimatedCost: Number(data.get('estimatedCost')) || 0, participants: [], votingOptions: [], checklist: [], itinerary: [], crossFamily: crossFamily ? { familyName: crossFamily, approved: false } : null, photos: [], recap: null, approverId: '', approvedAt: '', rejectReason: '', createdAt: new Date().toISOString() });
      notify(state, '活动', '有新的家族活动待审批', `${currentMember(state).name} 发起了「${title}」，${formatDate(data.get('dateTime'), true)} 在${data.get('location')}。`, 'activities', id);
    }, '发起家族活动', title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('活动已提交审批，通过后会开放报名'); return true;
  }
  if (form.dataset.form === 'reject-activity') {
    const id = String(data.get('id'));
    const reason = String(data.get('reason') || '').trim();
    const activity = ctx.state.activities.find(item => item.id === id);
    ctx.commit(state => {
      const target = state.activities.find(item => item.id === id);
      target.status = 'rejected';
      target.rejectReason = reason;
      target.approverId = state.currentMemberId;
      target.approvedAt = '';
      notify(state, '活动', '家族活动被驳回', `「${target.title}」未通过审批：${reason}`, 'activities', target.id);
    }, '驳回家族活动', activity?.title || id);
    ctx.closeModal(); ctx.refresh(); ctx.toast('已驳回，发起人可以修改后重新提交'); return true;
  }
  if (form.dataset.form === 'join-activity') {
    const id = String(data.get('id'));
    const count = Math.max(1, Number(data.get('count')) || 1);
    const preference = String(data.get('preference') || '');
    ctx.commit(state => {
      const activity = state.activities.find(item => item.id === id);
      const existing = activity.participants.find(item => item.memberId === state.currentMemberId);
      if (existing) { existing.count = count; existing.preference = preference; existing.status = 'going'; }
      else activity.participants.push({ memberId: state.currentMemberId, count, preference, status: 'going' });
      notify(state, '活动', '有家人报名了活动', `${currentMember(state).name} 报名「${activity.title}」，共 ${count} 人。`, 'activities', id);
    }, '活动报名', `${count}人`);
    ctx.closeModal(); ctx.refresh(); ctx.toast('报名成功，记得准时参加'); return true;
  }
  if (form.dataset.form === 'add-option') {
    const id = String(data.get('id'));
    const label = String(data.get('label') || '').trim();
    if (!label) return true;
    ctx.commit(state => {
      const activity = state.activities.find(item => item.id === id);
      activity.votingOptions.push({ id: ctx.uid('vote'), label, votes: [state.currentMemberId] });
    }, '添加投票选项', label);
    ctx.closeModal(); ctx.refresh(); ctx.toast('选项已添加'); return true;
  }
  if (form.dataset.form === 'add-checklist') {
    const id = String(data.get('id'));
    const text = String(data.get('text') || '').trim();
    if (!text) return true;
    ctx.commit(state => {
      const activity = state.activities.find(item => item.id === id);
      activity.checklist.push({ id: ctx.uid('check'), text, done: false });
    }, '添加活动准备事项', text);
    ctx.closeModal(); ctx.refresh(); ctx.toast('准备事项已添加'); return true;
  }
  if (form.dataset.form === 'edit-recap') {
    const id = String(data.get('id'));
    ctx.commit(state => {
      const activity = state.activities.find(item => item.id === id);
      activity.recap = String(data.get('recap') || '');
      activity.status = 'finished';
    }, '保存活动回顾', id);
    ctx.closeModal(); ctx.refresh(); ctx.toast('回顾已保存'); return true;
  }
  return false;
}
