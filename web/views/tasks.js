import { esc, icon, avatar, memberById, memberOptions, currentMember, formatDate, dateInput, statusBadge, emptyState, pageHeading, addPoints, notify } from '../ui.js';

const COLUMNS = [
  { id: 'pending', label: '待接收' },
  { id: 'progress', label: '进行中' },
  { id: 'review', label: '待审核' },
  { id: 'completed', label: '已完成' }
];
const TYPES = ['日常家务', '学习任务', '亲情任务', '活动准备', '特殊成就'];
const filters = { assignee: 'all', type: 'all', status: 'all' };
let boardMode = true;
let proofDraft = [];

function isOverdue(task) {
  return task.status !== 'completed' && new Date(task.dueDate).getTime() < Date.now();
}

function taskCard(state, task) {
  const assignee = memberById(state, task.assigneeId);
  const nextLabel = task.status === 'pending' ? '接受任务' : task.status === 'progress' ? '更新进度' : task.status === 'review' ? '查看审核' : '查看记录';
  return `<article class="task-card ${isOverdue(task) ? 'overdue' : ''}">
    <div class="cluster space-between">${statusBadge(task.type)}<span class="points-pill">+${task.points} 积分</span></div>
    <h3>${esc(task.title)}</h3>
    <p>${esc(task.description || '暂无详细说明')}</p>
    ${task.progress ? `<div class="task-progress-text">${esc(task.progress)}</div>` : ''}
    <div class="task-card-footer"><span class="member-line">${avatar(assignee, 'xs')}<span><strong>${esc(assignee.name)}</strong><small>${isOverdue(task) ? '已逾期 · ' : ''}${formatDate(task.dueDate)} 截止</small></span></span><button class="button button-secondary button-small" data-action="task-detail" data-id="${task.id}">${nextLabel}</button></div>
  </article>`;
}

function taskRow(state, task) {
  const assignee = memberById(state, task.assigneeId);
  const creator = memberById(state, task.creatorId);
  return `<article class="task-list-row card ${isOverdue(task) ? 'task-card overdue' : ''}" style="border-left:${isOverdue(task) ? '3px solid var(--red)' : '1px solid var(--line)'}">${avatar(assignee, 'md')}<div><h3>${esc(task.title)} <span class="subtle">· ${esc(task.type)}</span></h3><p>${esc(task.description)}</p><p class="subtle">${esc(creator.name)} 指派 · ${formatDate(task.dueDate)} 截止 · ${task.points} 积分</p></div><div class="cluster">${statusBadge(COLUMNS.find(item => item.id === task.status)?.label, task.status === 'completed' ? 'green' : task.status === 'review' ? 'yellow' : task.status === 'progress' ? 'blue' : 'orange')}<button class="button button-secondary button-small" data-action="task-detail" data-id="${task.id}">查看</button></div></article>`;
}

function habitCard(state, habit) {
  const owner = memberById(state, habit.assigneeId);
  const today = new Date();
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    return date;
  });
  const isMine = habit.assigneeId === state.currentMemberId;
  return `<article class="habit-card card"><div class="cluster space-between"><div class="member-line">${avatar(owner, 'sm')}<span><strong>${esc(habit.title)}</strong><small>${esc(owner.name)} · 本周 ${habit.days.length}/${habit.target} 天</small></span></div>${statusBadge(`${habit.days.length}天`, 'green')}</div><div class="habit-days">${days.map(date => {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const done = habit.days.includes(key);
    const gap = Math.round((today - date) / 86400000);
    const canMakeup = isMine && !done && gap <= 3 && gap > 0;
    const canToday = isMine && !done && gap === 0;
    const label = ['日', '一', '二', '三', '四', '五', '六'][date.getDay()];
    if (done) return `<span class="habit-day done" title="${key} 已打卡">${label}</span>`;
    if (canToday) return `<button class="habit-day" data-action="habit-checkin" data-id="${habit.id}" title="今日打卡 +5积分">${label}</button>`;
    if (canMakeup) return `<button class="habit-day" data-action="habit-makeup" data-id="${habit.id}" data-day="${key}" title="补打卡 -10积分">${label}</button>`;
    return `<span class="habit-day" title="${key}">${label}</span>`;
  }).join('')}</div><div class="cluster space-between" style="margin-top:12px"><span class="subtle">${isMine ? '点击日期即可打卡，3天内可补签' : '仅本人可打卡'}</span>${isMine ? `<button class="button button-ghost button-small text-danger" data-action="habit-delete" data-id="${habit.id}">${icon('trash')} 删除</button>` : ''}</div></article>`;
}

export function render(state) {
  const me = currentMember(state);
  const tasks = state.tasks.filter(task => (filters.assignee === 'all' || task.assigneeId === filters.assignee) && (filters.type === 'all' || task.type === filters.type) && (filters.status === 'all' || task.status === filters.status));
  const counts = Object.fromEntries(COLUMNS.map(column => [column.id, state.tasks.filter(task => task.status === column.id).length]));
  const mine = state.tasks.filter(task => task.assigneeId === me.id && task.status !== 'completed').length;
  const review = state.tasks.filter(task => task.status === 'review').length;
  return `<section class="tasks-page">${pageHeading('FAMILY TASKS', '一起把家里的事做好', '长辈可以安排，孩子可以认领。每一件小事完成后，都会变成看得见的成长。', `<button class="button button-secondary" data-action="task-toggle-view">${icon(boardMode ? 'grid' : 'check-square')} ${boardMode ? '列表视图' : '看板视图'}</button><button class="button button-primary" data-action="task-new">${icon('plus')} 发布任务</button>`)}
    <div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('check-square')}</span><strong>${state.tasks.length}</strong><span>家庭任务</span><small>覆盖家务、学习与亲情互动</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('user')}</span><strong>${mine}</strong><span>我的待办</span><small>还需要我完成的任务</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('star')}</span><strong>${review}</strong><span>等待审核</span><small>完成后记得请家人确认</small></div><div class="stat-card card green"><span class="stat-icon">${icon('award')}</span><strong>${counts.completed}</strong><span>已完成</span><small>坚持就有积分奖励</small></div></div>
    <div class="toolbar card"><select class="select" data-change="task-filter" data-field="assignee" aria-label="按负责人筛选">${memberOptions(state, filters.assignee, true)}</select><select class="select" data-change="task-filter" data-field="type" aria-label="按类型筛选"><option value="all">全部类型</option>${TYPES.map(type => `<option value="${type}" ${filters.type === type ? 'selected' : ''}>${type}</option>`).join('')}</select><select class="select" data-change="task-filter" data-field="status" aria-label="按状态筛选"><option value="all">全部状态</option>${COLUMNS.map(column => `<option value="${column.id}" ${filters.status === column.id ? 'selected' : ''}>${column.label}</option>`).join('')}</select><span class="toolbar-spacer"></span><button class="button button-ghost button-small" data-action="task-export">${icon('download')} 导出任务</button></div>
    ${boardMode ? `<div class="task-board">${COLUMNS.map(column => `<section class="task-column"><header class="task-column-header"><h3>${column.label}</h3><span>${tasks.filter(task => task.status === column.id).length}</span></header>${tasks.filter(task => task.status === column.id).map(task => taskCard(state, task)).join('') || '<p class="subtle" style="padding:8px">暂时没有任务</p>'}</section>`).join('')}</div>` : `<div class="stack">${tasks.length ? tasks.map(task => taskRow(state, task)).join('') : emptyState('没有符合条件的任务', '调整筛选条件，或者发布一个新任务。', '<button class="button button-primary" data-action="task-new">发布任务</button>')}</div>`}
    <div class="section-title"><div><h2>习惯养成</h2><p>每天一点点，把关心变成习惯</p></div><button class="button button-secondary button-small" data-action="habit-new">${icon('plus')} 新建习惯</button></div>
    <div class="habit-grid">${state.habits.length ? state.habits.map(habit => habitCard(state, habit)).join('') : emptyState('还没有习惯计划', '比如“每天给奶奶打个电话”，让关心有固定的节奏。')}</div>
  </section>`;
}

function taskForm(state) {
  return `<form data-form="create-task"><div class="form-grid"><div class="form-field full"><label>任务标题 <span class="required">*</span></label><input name="title" required maxlength="40" placeholder="如：周六陪爷爷去公园散步"></div><div class="form-field full"><label>任务说明</label><textarea name="description" maxlength="300" placeholder="把要求说清楚，孩子更容易完成。"></textarea></div><div class="form-field"><label>任务类型</label><select name="type">${TYPES.map(type => `<option>${type}</option>`).join('')}</select></div><div class="form-field"><label>负责人 <span class="required">*</span></label><select name="assigneeId" required>${memberOptions(state, state.currentMemberId === 'm7' ? 'm10' : '')}</select></div><div class="form-field"><label>截止时间</label><input type="datetime-local" name="dueDate" value="${dateInput(new Date(Date.now() + 86400000).toISOString())}"></div><div class="form-field"><label>完成积分</label><input type="number" name="points" min="0" max="500" value="20"></div><div class="form-field full checkbox-line"><input type="checkbox" name="remind24h" id="remind24h" checked><label for="remind24h">到期前提醒负责人（站内通知）</label></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">发布任务</button></div></form>`;
}

function taskDetail(state, task, ctx) {
  const me = currentMember(state);
  const assignee = memberById(state, task.assigneeId);
  const creator = memberById(state, task.creatorId);
  const canReview = task.status === 'review' && (['creator', 'admin', 'elder'].includes(me.role) || task.creatorId === me.id);
  const isAssignee = task.assigneeId === me.id;
  const timeline = [
    { label: '发布', time: task.createdAt },
    { label: '完成', time: task.completedAt }
  ].filter(step => step.time);
  ctx.modal(task.title, `<div class="cluster space-between">${statusBadge(COLUMNS.find(item => item.id === task.status)?.label, 'orange')}<span class="points-pill">完成可得 ${task.points} 积分</span></div><p style="margin:14px 0;font-size:.86rem">${esc(task.description || '暂无说明')}</p><dl class="detail-list"><dt>任务类型</dt><dd>${esc(task.type)}</dd><dt>发布人</dt><dd>${esc(creator.name)}</dd><dt>负责人</dt><dd>${esc(assignee.name)} · ${esc(assignee.relation)}</dd><dt>截止时间</dt><dd>${formatDate(task.dueDate, true)}${isOverdue(task) ? ' <span class="badge badge-danger">已逾期</span>' : ''}</dd><dt>当前状态</dt><dd>${COLUMNS.find(item => item.id === task.status)?.label}</dd></dl>${task.progress ? `<div class="task-progress-text">最新进度：${esc(task.progress)}</div>` : ''}${task.proof?.length ? `<div class="upload-previews">${task.proof.map(item => `<img src="${esc(item)}" alt="完成凭证" data-action="preview-media" data-src="${esc(item)}" data-type="image">`).join('')}</div>` : ''}<div class="section-title"><h2>任务进度</h2></div>${timeline.map(step => `<p class="subtle">${esc(step.label)} · ${formatDate(step.time, true)}</p>`).join('')}
    <div class="modal-actions">
      <button class="button button-ghost text-danger" data-action="task-delete" data-id="${task.id}">删除</button>
      ${task.status === 'pending' && isAssignee ? `<button class="button button-secondary" data-action="task-accept" data-id="${task.id}">接受任务</button>` : ''}
      ${task.status !== 'completed' && isAssignee ? `<button class="button button-primary" data-action="task-progress" data-id="${task.id}">${icon('edit')} 更新进度</button>` : ''}
      ${task.status === 'progress' && isAssignee ? `<button class="button button-primary" data-action="task-submit" data-id="${task.id}">提交审核</button>` : ''}
      ${canReview ? `<button class="button button-secondary" data-action="task-reject" data-id="${task.id}">退回修改</button><button class="button button-success" data-action="task-approve" data-id="${task.id}">${icon('check')} 审核通过</button>` : ''}
      ${task.status !== 'completed' && task.creatorId === me.id ? `<button class="button button-ghost" data-action="task-remind" data-id="${task.id}">${icon('bell')} 提醒TA</button>` : ''}
    </div>`, true);
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const task = state.tasks.find(item => item.id === el.dataset.id);
  if (action === 'task-new') { ctx.modal('发布家庭任务', taskForm(state), true); return true; }
  if (action === 'task-toggle-view') { boardMode = !boardMode; ctx.refresh(); return true; }
  if (action === 'task-export') {
    const header = ['任务', '类型', '负责人', '状态', '积分', '截止时间', '进度'];
    const rows = state.tasks.map(task => [task.title, task.type, memberById(state, task.assigneeId).name, COLUMNS.find(item => item.id === task.status)?.label, task.points, formatDate(task.dueDate), task.progress || '']);
    ctx.download('家庭任务清单.csv', [header, ...rows].map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv;charset=utf-8');
    return true;
  }
  if (!task && !action.startsWith('habit-')) return false;
  if (action === 'task-detail') { taskDetail(state, task, ctx); return true; }
  if (action === 'task-accept') {
    ctx.closeModal();
    ctx.commit(draft => {
      const target = draft.tasks.find(item => item.id === task.id);
      target.status = 'progress';
      notify(draft, '任务', '任务已被接受', `${memberById(state, task.assigneeId).name} 接受了「${task.title}」。`, 'tasks', task.id);
    }, '接受任务', task.title);
    ctx.refresh(); ctx.toast('任务已接受，开始行动吧'); return true;
  }
  if (action === 'task-progress') {
    proofDraft = [...(task.proof || [])];
    ctx.modal('更新任务进度', `<form data-form="task-progress"><input type="hidden" name="id" value="${task.id}"><div class="form-grid"><div class="form-field full"><label>当前进度说明</label><textarea name="progress" maxlength="300" placeholder="做到哪一步了？遇到了什么困难？">${esc(task.progress || '')}</textarea></div><div class="form-field full"><label>提交照片凭证</label><label class="file-picker">${icon('camera')}<span>可上传完成照片，最多9张</span><input type="file" accept="image/*" multiple data-change="task-proof"></label><div class="upload-previews" id="task-proof-previews">${proofDraft.map(url => `<img src="${esc(url)}" alt="任务凭证">`).join('')}</div></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存进度</button></div></form>`);
    return true;
  }
  if (action === 'task-submit') {
    ctx.closeModal();
    ctx.commit(draft => {
      const target = draft.tasks.find(item => item.id === task.id);
      target.status = 'review';
      notify(draft, '任务', '任务等待审核', `${memberById(state, task.assigneeId).name} 提交了「${task.title}」，请确认完成情况。`, 'tasks', task.id);
    }, '提交任务审核', task.title);
    ctx.refresh(); ctx.toast('已提交，等待家人审核'); return true;
  }
  if (action === 'task-approve') {
    ctx.closeModal();
    ctx.commit(draft => {
      const target = draft.tasks.find(item => item.id === task.id);
      target.status = 'completed';
      target.completedAt = new Date().toISOString();
      addPoints(draft, task.assigneeId, task.points, '任务奖励', task.title);
      notify(draft, '任务', '任务已完成', `「${task.title}」审核通过，+${task.points} 积分已到账。`, 'tasks', task.id);
      state.members.filter(member => member.id === task.creatorId).forEach(member => member);
    }, '审核通过任务', task.title);
    ctx.refresh();
    ctx.confetti();
    ctx.toast(`审核通过，已为 ${memberById(state, task.assigneeId).name} 加 ${task.points} 积分`);
    return true;
  }
  if (action === 'task-reject') {
    ctx.closeModal();
    ctx.commit(draft => {
      const target = draft.tasks.find(item => item.id === task.id);
      target.status = 'progress';
      notify(draft, '任务', '任务需要修改', `「${task.title}」被退回，请补充完成情况后重新提交。`, 'tasks', task.id);
    }, '退回任务', task.title);
    ctx.refresh(); ctx.toast('已退回给负责人'); return true;
  }
  if (action === 'task-remind') {
    ctx.closeModal();
    ctx.commit(draft => { notify(draft, '任务', '家人在提醒你', `记得完成「${task.title}」，${formatDate(task.dueDate)} 截止。`, 'tasks', task.id); }, '提醒任务', task.title);
    ctx.toast('已发送站内提醒'); return true;
  }
  if (action === 'task-delete') {
    ctx.closeModal();
    ctx.confirm('删除这个任务？', '任务记录将被移除，已获得的积分不会退回。', () => {
      ctx.commit(draft => { draft.tasks = draft.tasks.filter(item => item.id !== task.id); }, '删除任务', task.title);
      ctx.refresh(); ctx.toast('任务已删除');
    });
    return true;
  }
  if (action === 'habit-new') {
    ctx.modal('新建习惯计划', `<form data-form="create-habit"><div class="form-grid"><div class="form-field full"><label>习惯内容 <span class="required">*</span></label><input name="title" required maxlength="40" placeholder="如：每天给爷爷奶奶问好"></div><div class="form-field"><label>由谁坚持</label><select name="assigneeId">${memberOptions(state, state.currentMemberId)}</select></div><div class="form-field"><label>每周目标天数</label><input type="number" name="target" min="1" max="7" value="7"></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">创建习惯</button></div></form>`);
    return true;
  }
  if (action === 'habit-checkin') {
    const habit = state.habits.find(item => item.id === el.dataset.id);
    if (!habit || habit.assigneeId !== state.currentMemberId) { ctx.toast('只能为自己打卡', 'warning'); return true; }
    const key = new Date().toISOString().slice(0, 10);
    if (habit.days.includes(key)) { ctx.toast('今天已经打过卡了', 'warning'); return true; }
    ctx.commit(draft => {
      const target = draft.habits.find(item => item.id === habit.id);
      target.days.push(key);
      addPoints(draft, state.currentMemberId, 5, '每日签到', `习惯打卡：${habit.title}`);
    }, '习惯打卡', habit.title);
    ctx.refresh(); ctx.toast('打卡成功，+5 积分'); return true;
  }
  if (action === 'habit-makeup') {
    const habit = state.habits.find(item => item.id === el.dataset.id);
    const day = el.dataset.day;
    if (!habit || habit.assigneeId !== state.currentMemberId) return true;
    const account = state.pointAccounts.find(item => item.memberId === state.currentMemberId);
    if (!account || account.balance < 10) { ctx.toast('补打卡需要 10 积分，当前积分不足', 'warning'); return true; }
    ctx.commit(draft => {
      const target = draft.habits.find(item => item.id === habit.id);
      if (!target.days.includes(day)) target.days.push(day);
      addPoints(draft, state.currentMemberId, -10, '补打卡', `${day} 补打卡：${habit.title}`);
    }, '补打卡', `${habit.title} ${day}`);
    ctx.refresh(); ctx.toast('已补打卡，扣除 10 积分'); return true;
  }
  if (action === 'habit-delete') {
    const habit = state.habits.find(item => item.id === el.dataset.id);
    if (!habit) return true;
    ctx.confirm('删除这个习惯计划？', '已经获得的积分不会退回。', () => {
      ctx.commit(draft => { draft.habits = draft.habits.filter(item => item.id !== habit.id); }, '删除习惯', habit.title);
      ctx.refresh(); ctx.toast('习惯已删除');
    });
    return true;
  }
  return false;
}

export async function handleChange(el, ctx) {
  if (el.dataset.change === 'task-filter') {
    filters[el.dataset.field] = el.value;
    ctx.refresh();
    return true;
  }
  if (el.dataset.change === 'task-proof') {
    const files = await ctx.readFiles(el);
    proofDraft = [...proofDraft, ...files.filter(file => file.type.startsWith('image/')).map(file => file.url)].slice(0, 9);
    const preview = document.querySelector('#task-proof-previews');
    if (preview) preview.innerHTML = proofDraft.map(url => `<img src="${esc(url)}" alt="任务凭证">`).join('');
    return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'create-task') {
    const title = String(data.get('title') || '').trim();
    if (!title) { ctx.toast('请填写任务标题', 'warning'); return true; }
    const id = ctx.uid('task');
    ctx.commit(state => {
      state.tasks.unshift({ id, title, description: String(data.get('description') || ''), type: String(data.get('type')), creatorId: state.currentMemberId, assigneeId: String(data.get('assigneeId')), status: 'pending', points: Number(data.get('points')) || 0, dueDate: data.get('dueDate') ? new Date(String(data.get('dueDate'))).toISOString() : new Date(Date.now() + 86400000).toISOString(), createdAt: new Date().toISOString(), progress: '', proof: [], remind24h: Boolean(data.get('remind24h')) });
      notify(state, '任务', '你有一个新任务', `${currentMember(state).name} 给你安排了「${title}」。`, 'tasks', id);
    }, '发布任务', title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('任务已发布'); return true;
  }
  if (form.dataset.form === 'task-progress') {
    const id = String(data.get('id'));
    ctx.commit(state => {
      const task = state.tasks.find(item => item.id === id);
      task.progress = String(data.get('progress') || '');
      task.proof = [...proofDraft];
      if (task.status === 'pending') task.status = 'progress';
    }, '更新任务进度', id);
    proofDraft = [];
    ctx.closeModal(); ctx.refresh(); ctx.toast('进度已保存'); return true;
  }
  if (form.dataset.form === 'create-habit') {
    const title = String(data.get('title') || '').trim();
    if (!title) return true;
    ctx.commit(state => {
      state.habits.unshift({ id: ctx.uid('habit'), title, assigneeId: String(data.get('assigneeId')) || state.currentMemberId, days: [], target: Number(data.get('target')) || 7, createdAt: new Date().toISOString() });
    }, '创建习惯', title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('习惯计划已创建'); return true;
  }
  return false;
}
