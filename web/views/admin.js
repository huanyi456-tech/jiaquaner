import { esc, icon, avatar, memberById, currentMember, formatDate, relativeTime, statusBadge, pageHeading, notify } from '../ui.js';

const ROLE_LABEL = { creator: '创建者', admin: '管理员', member: '普通成员', elder: '长辈成员', child: '儿童账号' };
let familyQuery = '';

function dailyBuckets(state) {
  const days = [];
  for (let index = 6; index >= 0; index--) {
    const date = new Date();
    date.setDate(date.getDate() - index);
    const key = date.toISOString().slice(0, 10);
    const count = state.posts.filter(post => String(post.createdAt).slice(0, 10) === key).length
      + state.photos.filter(photo => String(photo.createdAt).slice(0, 10) === key).length
      + state.tasks.filter(task => String(task.completedAt || '').slice(0, 10) === key).length;
    days.push({ key, label: `${date.getMonth() + 1}/${date.getDate()}`, count });
  }
  return days;
}

export function render(state) {
  const me = currentMember(state);
  const allowed = ['creator', 'admin'].includes(me.role);
  const pendingReports = state.reports.filter(report => report.status === 'pending');
  const buckets = dailyBuckets(state);
  const maxBucket = Math.max(1, ...buckets.map(item => item.count));
  const features = [
    { label: '家庭动态', value: state.posts.length },
    { label: '家庭相册', value: state.photos.length },
    { label: '任务墙', value: state.tasks.length },
    { label: '活动组织', value: state.activities.length },
    { label: '心愿墙', value: state.wishes.length },
    { label: '家族成员', value: state.members.length }
  ];
  const maxFeature = Math.max(1, ...features.map(item => item.value));
  const families = state.families.filter(family => !familyQuery || family.name.toLowerCase().includes(familyQuery.toLowerCase()) || family.inviteCode.includes(familyQuery));
  return `<section class="admin-page admin-shell">${pageHeading('OPERATION CONSOLE', '运营管理后台', '面向家庭创建者与管理员：查看运行数据、管理家庭与成员、处理内容举报、发布站内公告。', `<button class="button button-secondary" data-action="admin-export">${icon('download')} 导出运营数据</button>`)}
    ${allowed ? '' : `<div class="notice-banner warning">${icon('shield')}<span>当前身份是「${ROLE_LABEL[me.role] || '普通成员'}」，后台操作已被限制。请切换到家庭创建者或管理员身份后再试。</span></div>`}
    <div class="admin-kpi"><div class="stat-card card"><span class="stat-icon">${icon('users')}</span><strong>${state.families.length}</strong><span>家庭总数</span><small>本地演示环境</small></div><div class="stat-card card green"><span class="stat-icon">${icon('user')}</span><strong>${state.members.length}</strong><span>家庭成员</span><small>平均每户 ${Math.max(1, Math.round(state.members.length / Math.max(1, state.families.length)))} 人</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('message')}</span><strong>${state.posts.length}</strong><span>家庭动态</span><small>${state.photos.length} 张照片</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('flag')}</span><strong>${pendingReports.length}</strong><span>待处理举报</span><small>${pendingReports.length ? '需要尽快复核' : '暂无待办'}</small></div></div>
    <div class="grid-2" style="margin-bottom:18px">
      <div class="chart-card card"><div class="card-header"><div><h2>近 7 天内容活跃度</h2><p>动态、照片与任务完成数合计</p></div></div><div class="bar-chart">${buckets.map(item => `<div class="bar-column"><strong>${item.count}</strong><div class="bar" style="height:${Math.max(4, Math.round(item.count / maxBucket * 150))}px"></div><small>${item.label}</small></div>`).join('')}</div></div>
      <div class="chart-card card"><div class="card-header"><div><h2>功能使用分布</h2><p>按当前家庭真实内容计数</p></div></div>${features.map(item => `<div class="usage-row"><span>${item.label}</span><div class="progress"><span style="width:${Math.round(item.value / maxFeature * 100)}%"></span></div><span>${item.value}</span></div>`).join('')}</div>
    </div>
    <div class="card" style="margin-bottom:18px"><div class="card-header"><div><h2>家庭管理</h2><p>共 ${state.families.length} 个家庭</p></div><form data-form="admin-search" class="cluster"><input class="input" name="query" value="${esc(familyQuery)}" placeholder="搜索家庭名称或邀请码" aria-label="搜索家庭" style="width:200px"><button class="button button-secondary button-small" type="submit">搜索</button></form></div><div class="table-wrap"><table class="data-table"><thead><tr><th>家庭</th><th>邀请码</th><th>成员</th><th>加入模式</th><th>创建时间</th><th>状态</th><th>操作</th></tr></thead><tbody>${families.map(family => `<tr><td><strong>${esc(family.name)}</strong><br><span class="subtle">${esc(family.slogan)}</span></td><td>${esc(family.inviteCode)}</td><td>${family.memberIds?.length || 0}</td><td>${family.joinMode === 'open' ? '自由加入' : family.joinMode === 'approval' ? '需审核' : '仅邀请'}</td><td>${formatDate(family.createdAt)}</td><td>${statusBadge(family.status === 'active' ? '正常' : '已停用', family.status === 'active' ? 'green' : 'danger')}</td><td><div class="table-actions"><button class="button button-secondary button-small" data-action="admin-family-toggle" data-id="${family.id}" ${allowed ? '' : 'disabled'}>${family.status === 'active' ? '停用' : '启用'}</button></div></td></tr>`).join('')}</tbody></table></div></div>
    <div class="card" style="margin-bottom:18px"><div class="card-header"><div><h2>成员与账号</h2><p>角色与状态管理</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>成员</th><th>关系</th><th>角色</th><th>电话</th><th>状态</th><th>操作</th></tr></thead><tbody>${state.members.map(member => { const user = state.users.find(item => item.memberId === member.id); return `<tr><td><span class="member-line">${avatar(member, 'xs')}<span><strong>${esc(member.name)}</strong><small>${esc(member.birthplace || '籍贯未填')}</small></span></span></td><td>${esc(member.relation)}</td><td>${ROLE_LABEL[member.role] || '普通成员'}</td><td>${esc(member.phone || '—')}</td><td>${statusBadge(user?.status === 'disabled' ? '已停用' : '正常', user?.status === 'disabled' ? 'danger' : 'green')}</td><td><div class="table-actions"><button class="button button-secondary button-small" data-action="admin-user-toggle" data-id="${member.id}" ${allowed ? '' : 'disabled'}>${user?.status === 'disabled' ? '启用' : '停用'}</button></div></td></tr>`; }).join('')}</tbody></table></div></div>
    <div class="grid-2" style="margin-bottom:18px">
      <div class="card"><div class="card-header"><div><h2>内容审核</h2><p>${pendingReports.length} 条待处理举报</p></div></div><div class="card-body">${pendingReports.length ? pendingReports.map(report => { const post = state.posts.find(item => item.id === report.postId); return `<div style="padding:12px 0;border-bottom:1px solid var(--line)"><div class="cluster space-between"><strong style="font-size:.82rem">${esc(post?.topic || '家庭成员动态')}</strong>${statusBadge('待处理', 'yellow')}</div><p class="subtle" style="margin:6px 0">${esc(post?.content?.slice(0, 60) || '原动态已被删除')}</p><p class="subtle">举报原因：${esc(report.reason)} · ${relativeTime(report.createdAt)}</p><div class="cluster" style="margin-top:9px"><button class="button button-secondary button-small" data-action="report-resolve" data-id="${report.id}" ${allowed ? '' : 'disabled'}>标记已处理</button><button class="button button-danger button-small" data-action="report-delete" data-id="${report.id}" ${allowed ? '' : 'disabled'}>删除动态</button></div></div>`; }).join('') : '<p class="subtle">没有待处理的举报，内容状态良好。</p>'}</div></div>
      <div class="card"><div class="card-header"><div><h2>发布家庭公告</h2><p>写入站内通知，不连接外部推送</p></div></div><div class="card-body"><form data-form="send-push"><div class="form-field"><label>公告标题</label><input name="title" required maxlength="30" placeholder="如：周末家庭聚餐提醒"></div><div class="form-field" style="margin-top:12px"><label>公告内容</label><textarea name="content" required maxlength="200" placeholder="写清楚时间、地点和需要准备的事"></textarea></div><div class="modal-actions" style="margin-top:14px"><button class="button button-primary" type="submit" ${allowed ? '' : 'disabled'}>${icon('send')} 发布公告</button></div></form></div></div>
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-header"><div><h2>公告发送记录</h2><p>${state.pushHistory.length} 条</p></div></div><div class="card-body" style="padding:0">${state.pushHistory.length ? state.pushHistory.map(item => `<div class="setting-row"><span class="setting-icon">${icon('bell')}</span><div><strong>${esc(item.title)}</strong><small>${esc(item.audience)} · 触达 ${item.sent} · 已读 ${item.read} · ${relativeTime(item.createdAt)}</small></div></div>`).join('') : '<p class="subtle" style="padding:16px">还没有发送过公告。</p>'}</div></div>
      <div class="card"><div class="card-header"><div><h2>操作日志</h2><p>最近 ${Math.min(12, state.auditLogs.length)} 条</p></div></div><div class="audit-log">${state.auditLogs.slice(0, 12).map(log => `<div class="audit-item"><span>${esc(log.actor)}</span><strong>${esc(log.action)}</strong><span class="subtle">${esc(log.detail || '')}</span><time>${relativeTime(log.createdAt)}</time></div>`).join('') || '<p class="subtle" style="padding:16px">暂无操作记录。</p>'}</div></div>
    </div>
  </section>`;
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const me = currentMember(state);
  const allowed = ['creator', 'admin'].includes(me.role);
  if (['admin-family-toggle', 'admin-user-toggle', 'report-resolve', 'report-delete'].includes(action) && !allowed) {
    ctx.toast('当前身份没有后台管理权限', 'warning');
    return true;
  }
  if (action === 'admin-family-toggle') {
    const family = state.families.find(item => item.id === el.dataset.id);
    if (!family) return true;
    ctx.commit(draft => {
      const target = draft.families.find(item => item.id === family.id);
      target.status = target.status === 'active' ? 'disabled' : 'active';
    }, '切换家庭状态', family.name);
    ctx.refresh(); ctx.toast('家庭状态已更新'); return true;
  }
  if (action === 'admin-user-toggle') {
    const member = state.members.find(item => item.id === el.dataset.id);
    if (!member) return true;
    ctx.commit(draft => {
      const user = draft.users.find(item => item.memberId === member.id);
      if (user) user.status = user.status === 'disabled' ? 'active' : 'disabled';
      else draft.users.push({ id: ctx.uid('user'), memberId: member.id, name: member.name, phone: member.phone || '', role: member.role, status: 'disabled', joinedAt: new Date().toISOString(), lastActive: new Date().toISOString() });
    }, '切换账号状态', member.name);
    ctx.refresh(); ctx.toast('账号状态已更新'); return true;
  }
  if (action === 'report-resolve') {
    const report = state.reports.find(item => item.id === el.dataset.id);
    if (!report) return true;
    ctx.commit(draft => { const target = draft.reports.find(item => item.id === report.id); if (target) target.status = 'resolved'; }, '处理内容举报', report.id);
    ctx.refresh(); ctx.toast('举报已标记处理'); return true;
  }
  if (action === 'report-delete') {
    const report = state.reports.find(item => item.id === el.dataset.id);
    if (!report) return true;
    ctx.confirm('删除被举报的动态？', '动态会从家庭时间轴移除，并记录到操作日志。', () => {
      ctx.commit(draft => {
        draft.posts = draft.posts.filter(item => item.id !== report.postId);
        const target = draft.reports.find(item => item.id === report.id);
        if (target) target.status = 'resolved';
      }, '删除被举报内容', report.postId);
      ctx.refresh(); ctx.toast('内容已删除'); 
    });
    return true;
  }
  if (action === 'admin-export') {
    const summary = {
      导出时间: new Date().toISOString(),
      家庭数: state.families.length,
      成员数: state.members.length,
      动态数: state.posts.length,
      照片数: state.photos.length,
      任务数: state.tasks.length,
      活动数: state.activities.length,
      心愿数: state.wishes.length,
      待处理举报: state.reports.filter(item => item.status === 'pending').length,
      家庭成员: state.members.map(member => ({ 姓名: member.name, 关系: member.relation, 角色: member.role }))
    };
    ctx.download('家圈儿运营数据.json', JSON.stringify(summary, null, 2));
    ctx.toast('运营数据已导出'); return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'admin-search') {
    familyQuery = String(data.get('query') || '');
    ctx.refresh();
    return true;
  }
  if (form.dataset.form === 'send-push') {
    const me = currentMember(ctx.state);
    if (!['creator', 'admin'].includes(me.role)) { ctx.toast('当前身份没有发布公告权限', 'warning'); return true; }
    const title = String(data.get('title') || '').trim();
    const content = String(data.get('content') || '').trim();
    if (!title || !content) return true;
    ctx.commit(state => {
      state.notifications.unshift({ id: ctx.uid('notice'), type: '系统', title, content, target: 'home', targetId: '', read: false, priority: 'high', createdAt: new Date().toISOString() });
      state.pushHistory.unshift({ id: ctx.uid('push'), title, audience: '全体家庭成员', sent: state.members.length, read: 0, createdAt: new Date().toISOString() });
      notify(state, '系统', '家庭公告已发布', title, 'messages', '');
    }, '发布家庭公告', title);
    ctx.refresh(); ctx.toast('公告已发布到站内消息'); return true;
  }
  return false;
}
