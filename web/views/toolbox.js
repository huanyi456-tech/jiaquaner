import { esc, icon, avatar, memberById, memberOptions, currentMember, formatDate, dateInput, relativeTime, statusBadge, emptyState, pageHeading, notify } from '../ui.js';

let monthOffset = 0;
let healthMemberId = 'all';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function monthMeta(offset) {
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const year = base.getFullYear();
  const month = base.getMonth();
  const firstDay = base.getDay();
  const days = new Date(year, month + 1, 0).getDate();
  return { year, month, firstDay, days };
}

function eventsOn(state, year, month, day) {
  const events = [];
  state.members.forEach(member => {
    if (!member.birthDate) return;
    const birth = new Date(member.birthDate);
    if (birth.getMonth() === month && birth.getDate() === day) events.push({ label: `${member.name}生日`, type: 'birthday' });
  });
  state.activities.forEach(activity => {
    const date = new Date(activity.dateTime);
    if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) events.push({ label: activity.title, type: 'activity' });
  });
  (state.events || []).forEach(event => {
    const date = new Date(event.date);
    if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) events.push({ label: event.title, type: 'custom' });
  });
  return events;
}

function calendarHTML(state) {
  const { year, month, firstDay, days } = monthMeta(monthOffset);
  const today = new Date();
  const cells = [];
  for (let index = 0; index < firstDay; index++) cells.push('<div></div>');
  for (let day = 1; day <= days; day++) {
    const events = eventsOn(state, year, month, day);
    const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
    cells.push(`<div class="calendar-day ${isToday ? 'today' : ''} ${events.length ? 'has-event' : ''}"><span>${day}</span>${events.slice(0, 2).map(event => `<span class="calendar-event">${esc(event.label)}</span>`).join('')}</div>`);
  }
  return `<div class="card"><div class="card-header"><div><h2>${year} 年 ${month + 1} 月</h2><p>生日、活动与家庭纪念日</p></div><div class="cluster"><button class="icon-button" data-action="calendar-prev" aria-label="上个月"><span style="display:inline-flex;transform:rotate(180deg)">${icon('chevron-right')}</span></button><button class="button button-ghost button-small" data-action="calendar-today">回到本月</button><button class="icon-button" data-action="calendar-next" aria-label="下个月">${icon('chevron-right')}</button></div></div><div class="card-body"><div class="calendar-grid">${WEEKDAYS.map(day => `<div class="calendar-weekday">${day}</div>`).join('')}${cells.slice(0, firstDay + days).join('')}</div></div><div class="card-footer"><button class="button button-secondary button-small" data-action="event-new">${icon('plus')} 添加纪念日</button></div></div>`;
}

function healthChart(state) {
  const records = state.healthRecords.filter(record => healthMemberId === 'all' || record.memberId === healthMemberId).slice().sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).slice(-12);
  if (records.length < 2) return `<p class="subtle" style="padding:10px 0">至少需要两条记录才能画出趋势。</p>`;
  const width = 600;
  const height = 180;
  const pad = 26;
  const values = records.map(record => record.systolic);
  const lows = records.map(record => record.diastolic);
  const max = Math.max(...values, 140) + 10;
  const min = Math.min(...lows, 70) - 10;
  const x = index => pad + index * ((width - pad * 2) / Math.max(1, records.length - 1));
  const y = value => height - pad - ((value - min) / (max - min)) * (height - pad * 2);
  const line = (list) => list.map((value, index) => `${x(index)},${y(value)}`).join(' ');
  return `<div class="health-chart"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="血压趋势"><line x1="${pad}" y1="${y(140)}" x2="${width - pad}" y2="${y(140)}" stroke="#e8e0d8" stroke-dasharray="4 4"/><polyline points="${line(values)}" fill="none" stroke="#E8684A" stroke-width="3" stroke-linecap="round"/><polyline points="${line(lows)}" fill="none" stroke="#7BA3C7" stroke-width="3" stroke-linecap="round"/>${records.map((record, index) => `<circle cx="${x(index)}" cy="${y(record.systolic)}" r="4" fill="#E8684A"/>`).join('')}<text x="${pad}" y="${height - 6}" font-size="11" fill="#8C7A6B">${formatDate(records[0].createdAt)}</text><text x="${width - pad - 80}" y="${height - 6}" font-size="11" fill="#8C7A6B">${formatDate(records[records.length - 1].createdAt)}</text></svg></div><div class="cluster" style="gap:14px"><span class="subtle" style="color:#E8684A">收缩压（高压）</span><span class="subtle" style="color:#7BA3C7">舒张压（低压）</span></div>`;
}

export function render(state) {
  const me = currentMember(state);
  const year = new Date().getFullYear();
  const postsThisYear = state.posts.filter(post => new Date(post.createdAt).getFullYear() === year);
  const photosThisYear = state.photos.filter(photo => new Date(photo.createdAt).getFullYear() === year);
  const doneTasks = state.tasks.filter(task => task.status === 'completed');
  const completedWishes = state.wishes.filter(wish => wish.status === 'completed');
  const finishedActivities = state.activities.filter(item => item.status === 'finished');
  const records = state.healthRecords.filter(record => healthMemberId === 'all' || record.memberId === healthMemberId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return `<section class="toolbox-page">${pageHeading('FAMILY TOOLBOX', '陪家人把日子过细一点', '家庭日历、健康记录、技能交换与年度回顾，都基于本地真实数据计算。', '')}
    <div class="tool-grid"><button class="tool-card card" data-action="jump" data-target="tool-calendar"><span class="setting-icon">${icon('calendar')}</span><h3>家庭日历</h3><p>生日、纪念日和活动，一眼看清这个月的重要日子。</p><span class="subtle">查看日历 ${icon('arrow-right')}</span></button><button class="tool-card card" data-action="jump" data-target="tool-health"><span class="setting-icon">${icon('heart')}</span><h3>健康记录</h3><p>帮长辈记录血压和用药，子女远程也能放心。</p><span class="subtle">记录健康 ${icon('arrow-right')}</span></button><button class="tool-card card" data-action="jump" data-target="tool-skills"><span class="setting-icon">${icon('users')}</span><h3>技能交换</h3><p>长辈教手艺，年轻人教手机，让彼此都被需要。</p><span class="subtle">发布技能 ${icon('arrow-right')}</span></button></div>
    <div id="tool-calendar" class="section-title"><div><h2>家庭日历</h2><p>生日与活动自动汇总，也可添加自己的纪念日</p></div></div>${calendarHTML(state)}
    <div id="tool-health" class="section-title"><div><h2>健康记录</h2><p>${records.length} 条记录${healthMemberId === 'all' ? ' · 全部成员' : ` · ${esc(memberById(state, healthMemberId).name)}`}</p></div><div class="cluster"><select class="select" data-change="health-filter" aria-label="选择成员"><option value="all">全部成员</option>${state.members.map(member => `<option value="${member.id}" ${healthMemberId === member.id ? 'selected' : ''}>${esc(member.name)}</option>`).join('')}</select><button class="button button-primary button-small" data-action="health-new">${icon('plus')} 新增记录</button></div></div>
    <div class="grid-2"><div class="card"><div class="card-header"><h2>血压趋势</h2><span class="subtle">最近 12 条</span></div><div class="card-body">${healthChart(state)}</div></div><div class="card"><div class="card-header"><h2>记录明细</h2><span class="subtle">${records.length} 条</span></div><div class="card-body" style="max-height:320px;overflow:auto">${records.length ? records.map(record => { const member = memberById(state, record.memberId); return `<div class="member-line" style="padding:9px 0;border-bottom:1px solid var(--line)">${avatar(member, 'xs')}<span style="flex:1"><strong>${esc(member.name)} · ${record.systolic}/${record.diastolic} mmHg</strong><small>${esc(record.medication || '未记录用药')}${record.note ? ` · ${esc(record.note)}` : ''}</small></span><span class="subtle">${formatDate(record.createdAt)}</span></div>`; }).join('') : '<p class="subtle">还没有健康记录。</p>'}</div></div></div>
    <div id="tool-skills" class="section-title"><div><h2>代际技能交换</h2><p>一项愿意教，一项想要学，就能配成一对</p></div><button class="button button-secondary button-small" data-action="skill-new">${icon('plus')} 发布技能</button></div>
    <div class="grid-2">${state.skills.length ? state.skills.map(skill => { const member = memberById(state, skill.memberId); const matches = state.skills.filter(item => item.kind !== skill.kind && item.id !== skill.id); return `<article class="card" style="padding:16px"><div class="cluster space-between">${statusBadge(skill.kind === 'teach' ? '我可以教' : '我想学', skill.kind === 'teach' ? 'green' : 'blue')}<span class="subtle">${esc(member.name)}</span></div><h3 style="margin:9px 0 5px;font-size:.9rem">${esc(skill.title)}</h3><p class="subtle">${esc(skill.description)}</p><div class="cluster space-between" style="margin-top:12px"><span class="subtle">${matches.length ? `可配对 ${matches.length} 项技能` : '等待家人发布对应技能'}</span><button class="button button-ghost button-small text-danger" data-action="skill-delete" data-id="${skill.id}">删除</button></div></article>`; }).join('') : emptyState('还没有技能交换', '发布“我可以教”或“我想学”，家人之间就能互相帮忙。')}</div>
    <div class="section-title"><div><h2>${year} 家庭年度回顾</h2><p>基于本地真实记录生成，不调用 AI</p></div><button class="button button-secondary button-small" data-action="review-export">${icon('download')} 导出文本</button></div>
    <div class="card" style="overflow:hidden"><div class="year-review-hero"><span class="eyebrow" style="color:#f3c9b9">FAMILY YEARBOOK</span><strong>${year}，我们在一起</strong><p>这一年，${esc(me.name)} 和家人一起留下了这些痕迹。</p></div><div class="grid-4" style="padding:18px"><div class="stat-card card" style="box-shadow:none"><span class="stat-icon">${icon('message')}</span><strong>${postsThisYear.length}</strong><span>条家庭动态</span></div><div class="stat-card card" style="box-shadow:none"><span class="stat-icon">${icon('image')}</span><strong>${photosThisYear.length}</strong><span>张照片</span></div><div class="stat-card card" style="box-shadow:none"><span class="stat-icon">${icon('check-square')}</span><strong>${doneTasks.length}</strong><span>个任务完成</span></div><div class="stat-card card" style="box-shadow:none"><span class="stat-icon">${icon('heart')}</span><strong>${completedWishes.length}</strong><span>个心愿实现</span></div></div><div class="card-body" style="border-top:1px solid var(--line)"><h3 style="font-size:.9rem;margin-bottom:10px">今年的相聚</h3>${finishedActivities.length ? finishedActivities.map(item => `<div class="mini-activity"><div><strong>${esc(item.title)}</strong><small>${formatDate(item.dateTime)} · ${esc(item.location)}</small><small>${esc(item.recap || '还没有写下回顾')}</small></div></div>`).join('') : '<p class="subtle">今年还没有已结束的活动记录。</p>'}<h3 style="font-size:.9rem;margin:16px 0 10px">最近的家庭记忆</h3>${state.posts.slice(0, 3).map(post => `<div class="mini-task"><div><strong>${esc(post.topic || '家庭动态')}</strong><small>${fmtSnippet(post.content)} · ${relativeTime(post.createdAt)}</small></div></div>`).join('') || '<p class="subtle">还没有动态。</p>'}</div></div>
    <div class="notice-banner warning" style="margin-top:18px">${icon('sparkles')}<span>AI 年度视频、老照片修复、智能推荐等能力需要接入外部 AI 服务，本地版本没有伪装调用。当前提供的是可核对的本地统计与文本导出。</span></div>
  </section>`;
}

function fmtSnippet(text = '') {
  return esc(String(text).slice(0, 40));
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  if (action === 'calendar-prev') { monthOffset -= 1; ctx.refresh(); return true; }
  if (action === 'calendar-next') { monthOffset += 1; ctx.refresh(); return true; }
  if (action === 'calendar-today') { monthOffset = 0; ctx.refresh(); return true; }
  if (action === 'jump') { document.querySelector(`#${el.dataset.target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; }
  if (action === 'event-new') {
    ctx.modal('添加家庭纪念日', `<form data-form="add-event"><div class="form-grid"><div class="form-field full"><label>纪念日名称</label><input name="title" required maxlength="30" placeholder="如：爸妈结婚纪念日"></div><div class="form-field"><label>日期</label><input type="date" name="date" required value="${new Date().toISOString().slice(0, 10)}"></div><div class="form-field"><label>提醒</label><select name="remind"><option value="3">提前3天提醒</option><option value="1">提前1天提醒</option><option value="7">提前7天提醒</option></select></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">添加</button></div></form>`);
    return true;
  }
  if (action === 'health-new') {
    ctx.modal('新增健康记录', `<form data-form="add-health"><div class="form-grid"><div class="form-field"><label>成员</label><select name="memberId">${memberOptions(state, healthMemberId === 'all' ? state.currentMemberId : healthMemberId)}</select></div><div class="form-field"><label>记录日期</label><input type="date" name="date" value="${new Date().toISOString().slice(0, 10)}"></div><div class="form-field"><label>收缩压（高压）</label><input type="number" name="systolic" min="60" max="250" required placeholder="120"></div><div class="form-field"><label>舒张压（低压）</label><input type="number" name="diastolic" min="40" max="160" required placeholder="80"></div><div class="form-field"><label>用药情况</label><input name="medication" maxlength="40" placeholder="已按时服用 / 未服药"></div><div class="form-field"><label>备注</label><input name="note" maxlength="60" placeholder="今天散步30分钟"></div></div><p class="form-help" style="margin-top:12px">健康数据仅保存在当前浏览器，请勿作为医疗诊断依据。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存记录</button></div></form>`);
    return true;
  }
  if (action === 'skill-new') {
    ctx.modal('发布技能交换', `<form data-form="add-skill"><div class="form-grid"><div class="form-field full"><label>技能名称</label><input name="title" required maxlength="30" placeholder="如：教孩子写毛笔字"></div><div class="form-field"><label>类型</label><select name="kind"><option value="teach">我可以教</option><option value="learn">我想学</option></select></div><div class="form-field"><label>发布人</label><select name="memberId">${memberOptions(state, state.currentMemberId)}</select></div><div class="form-field full"><label>说明</label><textarea name="description" maxlength="200" placeholder="可以教什么？希望怎么学？"></textarea></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">发布</button></div></form>`);
    return true;
  }
  if (action === 'skill-delete') {
    const skill = state.skills.find(item => item.id === el.dataset.id);
    if (!skill) return true;
    ctx.commit(draft => { draft.skills = draft.skills.filter(item => item.id !== skill.id); }, '删除技能交换', skill.title);
    ctx.refresh(); ctx.toast('已删除'); return true;
  }
  if (action === 'review-export') {
    const year = new Date().getFullYear();
    const lines = [`${year} 年家庭年度回顾`, `家庭：${state.families.find(item => item.id === state.currentFamilyId)?.name || ''}`, `动态：${state.posts.length} 条`, `照片：${state.photos.length} 张`, `任务完成：${state.tasks.filter(task => task.status === 'completed').length} 个`, `心愿实现：${state.wishes.filter(wish => wish.status === 'completed').length} 个`, `已结束活动：${state.activities.filter(item => item.status === 'finished').length} 次`, '', '最近动态：', ...state.posts.slice(0, 5).map(post => `- ${post.topic || '家庭动态'}：${post.content.slice(0, 60)}`)];
    ctx.download(`${year}家庭年度回顾.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    ctx.toast('年度回顾已导出'); return true;
  }
  return false;
}

export function handleChange(el, ctx) {
  if (el.dataset.change === 'health-filter') { healthMemberId = el.value; ctx.refresh(); return true; }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'add-event') {
    const title = String(data.get('title') || '').trim();
    if (!title || !data.get('date')) return true;
    ctx.commit(state => {
      state.events ||= [];
      state.events.push({ id: ctx.uid('event'), title, date: new Date(String(data.get('date'))).toISOString(), remind: Number(data.get('remind')) || 3, createdAt: new Date().toISOString() });
    }, '添加家庭纪念日', title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('纪念日已添加'); return true;
  }
  if (form.dataset.form === 'add-health') {
    const systolic = Number(data.get('systolic'));
    const diastolic = Number(data.get('diastolic'));
    if (!systolic || !diastolic) return true;
    ctx.commit(state => {
      state.healthRecords.unshift({ id: ctx.uid('health'), memberId: String(data.get('memberId')), systolic, diastolic, medication: String(data.get('medication') || ''), note: String(data.get('note') || ''), createdAt: data.get('date') ? new Date(String(data.get('date'))).toISOString() : new Date().toISOString() });
      if (systolic >= 160 || diastolic >= 100) notify(state, '系统', '血压记录偏高', `记录到 ${systolic}/${diastolic} mmHg，建议持续观察并咨询医生。`, 'toolbox', '');
    }, '新增健康记录', `${systolic}/${diastolic} mmHg`);
    ctx.closeModal(); ctx.refresh(); ctx.toast('健康记录已保存'); return true;
  }
  if (form.dataset.form === 'add-skill') {
    const title = String(data.get('title') || '').trim();
    if (!title) return true;
    ctx.commit(state => {
      state.skills.unshift({ id: ctx.uid('skill'), memberId: String(data.get('memberId')), kind: String(data.get('kind')), title, description: String(data.get('description') || '') });
      notify(state, '互动', '有新的技能交换', `${currentMember(state).name} 发布了「${title}」。`, 'toolbox', '');
    }, '发布技能交换', title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('技能已发布'); return true;
  }
  return false;
}
