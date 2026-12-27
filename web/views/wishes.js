import { esc, icon, avatar, memberById, currentMember, formatDate, relativeTime, statusBadge, emptyState, pageHeading, addPoints, notify } from '../ui.js';

const CATEGORIES = ['全部', '物品', '旅行', '学习目标', '家庭目标', '个人心愿'];
const STATUS_META = {
  pending: { label: '待实现', tone: 'orange' },
  progress: { label: '进行中', tone: 'blue' },
  completed: { label: '已实现', tone: 'green' }
};
let category = '全部';
let wishDraftImage = '';

function progressOf(wish) {
  if (!wish.subgoals?.length) return wish.status === 'completed' ? 100 : 0;
  return Math.round(wish.subgoals.filter(goal => goal.done).length / wish.subgoals.length * 100);
}

function wishCard(state, wish) {
  const author = memberById(state, wish.authorId);
  const meta = STATUS_META[wish.status] || STATUS_META.pending;
  const progress = progressOf(wish);
  return `<article class="wish-card card ${wish.status === 'completed' ? 'wish-completed' : ''}">
    ${wish.media ? `<img class="wish-image" src="${esc(wish.media)}" alt="${esc(wish.title)}" loading="lazy">` : ''}
    <div class="wish-content">
      <div class="cluster space-between">${statusBadge(wish.category, 'neutral')}${statusBadge(meta.label, meta.tone)}</div>
      <h3>${esc(wish.title)}</h3>
      <p>${esc(wish.description)}</p>
      <div class="progress-label"><span>实现进度</span><span>${progress}%</span></div>
      <div class="progress ${wish.status === 'completed' ? 'green' : ''}"><span style="width:${progress}%"></span></div>
      <div class="wish-meta"><span class="member-line">${avatar(author, 'xs')}<span><strong>${esc(author.name)}</strong><small>${relativeTime(wish.createdAt)}</small></span></span><span class="points-pill">${wish.pointsCost ? `${wish.pointsCost} 积分` : '心意助力'}</span></div>
      <div class="cluster" style="margin-bottom:10px"><span class="subtle">${icon('users')} ${wish.helpers.length} 人助力 · ${icon('heart')} ${wish.cheers.length} 人加油</span></div>
      <div class="wish-actions"><button class="button button-secondary button-small" data-action="wish-detail" data-id="${wish.id}">看详情</button><button class="button button-ghost button-small ${wish.helpers.includes(state.currentMemberId) ? 'text-success' : ''}" data-action="wish-claim" data-id="${wish.id}">${wish.helpers.includes(state.currentMemberId) ? `${icon('check')} 已助力` : `${icon('users')} 助力`}</button><button class="button button-ghost button-small" data-action="wish-cheer" data-id="${wish.id}">${icon('heart')} 加油</button></div>
    </div>
  </article>`;
}

export function render(state) {
  const wishes = state.wishes.filter(wish => category === '全部' || wish.category === category).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const total = state.wishes.length;
  const done = state.wishes.filter(wish => wish.status === 'completed').length;
  const helping = state.wishes.reduce((sum, wish) => sum + wish.helpers.length, 0);
  return `<section class="wishes-page">${pageHeading('WISH TREE', '把心愿挂上树，一起让它开花', '说出想要实现的愿望，家人可以认领助力。达成那天，全家一起庆祝。', `<button class="button button-primary" data-action="wish-new">${icon('plus')} 许下心愿</button>`)}
    <div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('heart')}</span><strong>${total}</strong><span>家庭心愿</span><small>每个心愿都值得被看见</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('sparkles')}</span><strong>${state.wishes.filter(wish => wish.status === 'progress').length}</strong><span>正在实现</span><small>一步一步靠近</small></div><div class="stat-card card green"><span class="stat-icon">${icon('award')}</span><strong>${done}</strong><span>已经实现</span><small>一起庆祝过的时刻</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('users')}</span><strong>${helping}</strong><span>次家人助力</span><small>彼此成全的温暖</small></div></div>
    <div class="filter-tabs">${CATEGORIES.map(item => `<button class="${category === item ? 'active' : ''}" data-action="wish-filter" data-filter="${item}">${item}</button>`).join('')}</div>
    ${wishes.length ? `<div class="wish-grid">${wishes.map(wish => wishCard(state, wish)).join('')}</div>` : emptyState('这个分类还没有心愿', '许下一个愿望，让家人知道可以怎样帮你。', '<button class="button button-primary" data-action="wish-new">许下心愿</button>')}
  </section>`;
}

function wishDetail(state, wish, ctx) {
  const me = currentMember(state);
  const author = memberById(state, wish.authorId);
  const progress = progressOf(wish);
  const account = state.pointAccounts.find(item => item.memberId === me.id);
  ctx.modal(wish.title, `${wish.media ? `<img src="${esc(wish.media)}" alt="${esc(wish.title)}" style="width:100%;max-height:240px;object-fit:cover;border-radius:12px;margin-bottom:14px">` : ''}<div class="cluster space-between">${statusBadge(wish.category)}${statusBadge((STATUS_META[wish.status] || STATUS_META.pending).label, (STATUS_META[wish.status] || STATUS_META.pending).tone)}</div><p style="margin:14px 0;font-size:.86rem">${esc(wish.description)}</p><div class="progress-label"><span>实现进度</span><span>${progress}%</span></div><div class="progress ${wish.status === 'completed' ? 'green' : ''}"><span style="width:${progress}%"></span></div>
    <div class="activity-detail-section"><h3>分步目标</h3>${wish.subgoals?.length ? `<div class="subgoal-list">${wish.subgoals.map(goal => `<div class="subgoal-item ${goal.done ? 'done' : ''}"><input type="checkbox" ${goal.done ? 'checked' : ''} data-change="wish-goal" data-id="${wish.id}" data-goal="${goal.id}" aria-label="${esc(goal.text)}"><span>${esc(goal.text)}</span></div>`).join('')}</div>` : '<p class="subtle">还没有拆解，把大愿望分成小步骤会更容易实现。</p>'}<button class="button button-ghost button-small" data-action="wish-goal-add" data-id="${wish.id}">${icon('plus')} 添加小目标</button></div>
    <div class="activity-detail-section"><h3>助力的家人（${wish.helpers.length}）</h3><div class="cluster">${wish.helpers.length ? wish.helpers.map(id => `<span class="badge">${esc(memberById(state, id).name)}</span>`).join('') : '<span class="subtle">还没有人认领助力</span>'}</div></div>
    <div class="activity-detail-section"><h3>心愿信息</h3><dl class="detail-list"><dt>许愿人</dt><dd>${esc(author.name)} · ${esc(author.relation)}</dd><dt>所需积分</dt><dd>${wish.pointsCost ? `${wish.pointsCost} 积分` : '不需要积分，靠家人心意'}</dd><dt>创建时间</dt><dd>${formatDate(wish.createdAt)}</dd>${wish.thanks ? `<dt>实现感言</dt><dd>${esc(wish.thanks)}</dd>` : ''}</dl></div>
    <div class="modal-actions">${wish.status !== 'completed' ? `<button class="button button-secondary" data-action="wish-claim" data-id="${wish.id}">${wish.helpers.includes(me.id) ? '退出助力' : '认领助力'}</button>` : ''}${wish.pointsCost && wish.status !== 'completed' ? `<button class="button button-primary" data-action="wish-redeem" data-id="${wish.id}" ${(account?.balance || 0) < wish.pointsCost ? 'disabled' : ''}>${icon('award')} 用 ${wish.pointsCost} 积分兑换</button>` : ''}${wish.authorId === me.id && wish.status !== 'completed' ? `<button class="button button-success" data-action="wish-complete" data-id="${wish.id}">${icon('star')} 标记为已实现</button>` : ''}${wish.authorId === me.id ? `<button class="button button-ghost text-danger" data-action="wish-delete" data-id="${wish.id}">删除</button>` : ''}</div>`, true);
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const wish = state.wishes.find(item => item.id === el.dataset.id);
  if (action === 'wish-new') {
    wishDraftImage = '';
    ctx.modal('许下一个心愿', `<form data-form="create-wish"><div class="form-grid"><div class="form-field full"><label>心愿标题 <span class="required">*</span></label><input name="title" required maxlength="40" placeholder="如：全家一起去看一次海"></div><div class="form-field full"><label>说说这个心愿</label><textarea name="description" maxlength="300" placeholder="为什么想实现它？希望家人怎样帮你？"></textarea></div><div class="form-field"><label>心愿分类</label><select name="category">${CATEGORIES.slice(1).map(item => `<option>${item}</option>`).join('')}</select></div><div class="form-field"><label>需要的积分（可留空）</label><input type="number" name="pointsCost" min="0" max="2000" value="0"></div><div class="form-field full"><label>心愿图片</label><label class="file-picker">${icon('camera')}<span>可选，上传一张与心愿有关的照片</span><input type="file" accept="image/*" data-change="wish-image"></label><div class="upload-previews" id="wish-image-preview"></div></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">挂上心愿树</button></div></form>`, true);
    return true;
  }
  if (action === 'wish-filter') { category = el.dataset.filter; ctx.refresh(); return true; }
  if (!wish) return false;
  if (action === 'wish-detail') { wishDetail(state, wish, ctx); return true; }
  if (action === 'wish-claim') {
    const mine = wish.helpers.includes(state.currentMemberId);
    ctx.commit(draft => {
      const target = draft.wishes.find(item => item.id === wish.id);
      if (mine) target.helpers = target.helpers.filter(id => id !== state.currentMemberId);
      else {
        target.helpers.push(state.currentMemberId);
        if (target.status === 'pending') target.status = 'progress';
        notify(draft, '心愿', '有人认领了心愿助力', `${currentMember(state).name} 愿意帮助实现「${target.title}」。`, 'wishes', target.id);
      }
    }, mine ? '退出心愿助力' : '认领心愿助力', wish.title);
    ctx.refresh(); ctx.toast(mine ? '已退出助力' : '谢谢你愿意帮TA实现心愿'); return true;
  }
  if (action === 'wish-cheer') {
    const cheerKey = `${state.currentMemberId}`;
    const cheered = wish.cheers.includes(cheerKey);
    ctx.commit(draft => {
      const target = draft.wishes.find(item => item.id === wish.id);
      if (cheered) target.cheers = target.cheers.filter(id => id !== cheerKey);
      else {
        target.cheers.push(cheerKey);
        if (target.authorId !== state.currentMemberId) notify(draft, '心愿', '家人为你的心愿加油', `${currentMember(state).name} 为你加油：「${target.title}」一定可以实现。`, 'wishes', target.id);
      }
    }, cheered ? '取消心愿加油' : '为心愿加油', wish.title);
    ctx.refresh(); ctx.toast(cheered ? '已取消加油' : '已为TA加油'); return true;
  }
  if (action === 'wish-goal-add') {
    ctx.modal('添加一个小目标', `<form data-form="add-goal"><input type="hidden" name="id" value="${wish.id}"><div class="form-field"><label>目标内容</label><input name="text" required maxlength="60" placeholder="如：先攒够第一笔旅行基金"></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">添加</button></div></form>`);
    return true;
  }
  if (action === 'wish-redeem') {
    const account = state.pointAccounts.find(item => item.memberId === state.currentMemberId);
    if (!account || account.balance < wish.pointsCost) { ctx.toast('积分不足，先完成任务攒一攒吧', 'warning'); return true; }
    ctx.closeModal();
    ctx.confirm('用积分兑换这个心愿？', `将扣除 ${wish.pointsCost} 积分，心愿会进入“进行中”。`, () => {
      ctx.commit(draft => {
        const target = draft.wishes.find(item => item.id === wish.id);
        addPoints(draft, state.currentMemberId, -wish.pointsCost, '心愿兑换', target.title);
        if (!target.helpers.includes(state.currentMemberId)) target.helpers.push(state.currentMemberId);
        if (target.status === 'pending') target.status = 'progress';
        notify(draft, '心愿', '心愿被积分兑换支持', `${currentMember(state).name} 用 ${wish.pointsCost} 积分支持了「${target.title}」。`, 'wishes', target.id);
      }, '积分兑换心愿', wish.title);
      ctx.refresh(); ctx.toast('兑换成功，心愿开始实现'); return true;
    });
    return true;
  }
  if (action === 'wish-complete') {
    ctx.modal('心愿实现啦', `<form data-form="complete-wish"><input type="hidden" name="id" value="${wish.id}"><div class="form-grid"><div class="form-field full"><label>实现感言</label><textarea name="thanks" maxlength="200" placeholder="想对帮忙的家人说些什么？">${esc(wish.thanks || '')}</textarea></div><div class="form-field full"><label>达成照片</label><label class="file-picker">${icon('camera')}<span>上传一张实现心愿时的照片</span><input type="file" accept="image/*" data-change="wish-image"></label><div class="upload-previews" id="wish-image-preview">${wishDraftImage ? `<img src="${esc(wishDraftImage)}" alt="达成照片">` : ''}</div></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">${icon('star')} 完成心愿</button></div></form>`);
    return true;
  }
  if (action === 'wish-delete') {
    ctx.closeModal();
    ctx.confirm('删除这个心愿？', '心愿和助力记录都会被移除。', () => {
      ctx.commit(draft => { draft.wishes = draft.wishes.filter(item => item.id !== wish.id); }, '删除心愿', wish.title);
      ctx.refresh(); ctx.toast('心愿已删除');
    });
    return true;
  }
  return false;
}

export async function handleChange(el, ctx) {
  if (el.dataset.change === 'wish-image') {
    const files = await ctx.readFiles(el);
    if (files[0]) {
      wishDraftImage = files[0].url;
      const preview = document.querySelector('#wish-image-preview');
      if (preview) preview.innerHTML = `<img src="${esc(wishDraftImage)}" alt="心愿图片">`;
    }
    return true;
  }
  if (el.dataset.change === 'wish-goal') {
    ctx.commit(state => {
      const wish = state.wishes.find(item => item.id === el.dataset.id);
      const goal = wish.subgoals.find(item => item.id === el.dataset.goal);
      if (goal) goal.done = el.checked;
    }, '更新心愿小目标', el.dataset.id);
    ctx.refresh();
    return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'create-wish') {
    const title = String(data.get('title') || '').trim();
    if (!title) return true;
    const id = ctx.uid('wish');
    ctx.commit(state => {
      state.wishes.unshift({ id, title, description: String(data.get('description') || ''), authorId: state.currentMemberId, category: String(data.get('category')), status: 'pending', pointsCost: Number(data.get('pointsCost')) || 0, helpers: [], cheers: [], visibility: 'family', media: wishDraftImage, subgoals: [], thanks: '', createdAt: new Date().toISOString() });
      notify(state, '心愿', '家里多了一个心愿', `${currentMember(state).name} 许下心愿「${title}」，可以去看看能不能帮上忙。`, 'wishes', id);
    }, '发布心愿', title);
    wishDraftImage = '';
    ctx.closeModal(); ctx.refresh(); ctx.toast('心愿已经挂上家庭愿望树'); return true;
  }
  if (form.dataset.form === 'add-goal') {
    const id = String(data.get('id'));
    const text = String(data.get('text') || '').trim();
    if (!text) return true;
    ctx.commit(state => {
      const wish = state.wishes.find(item => item.id === id);
      wish.subgoals.push({ id: ctx.uid('goal'), text, done: false });
    }, '添加心愿小目标', text);
    ctx.closeModal(); ctx.refresh(); ctx.toast('小目标已添加'); return true;
  }
  if (form.dataset.form === 'complete-wish') {
    const id = String(data.get('id'));
    ctx.commit(state => {
      const wish = state.wishes.find(item => item.id === id);
      wish.status = 'completed';
      wish.thanks = String(data.get('thanks') || '');
      if (wishDraftImage) wish.media = wishDraftImage;
      wish.subgoals.forEach(goal => { goal.done = true; });
      if (wish.pointsCost > 0) addPoints(state, wish.authorId, 10, '特殊成就', `实现心愿：${wish.title}`);
      state.members.filter(member => member.id !== wish.authorId).slice(0, 6).forEach(member => member);
      notify(state, '心愿', '一个家庭心愿实现了', `「${wish.title}」已经实现，去看看照片和感言吧。`, 'wishes', wish.id);
    }, '心愿达成', id);
    wishDraftImage = '';
    ctx.closeModal();
    ctx.refresh();
    ctx.confetti();
    ctx.toast('心愿达成，恭喜你们一家人');
    return true;
  }
  return false;
}
