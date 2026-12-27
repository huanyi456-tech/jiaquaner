import { esc, icon, avatar, memberById, currentMember, formatDate, relativeTime, statusBadge, emptyState, pageHeading, notify } from '../ui.js';

const TRIBUTE_META = {
  flower: { label: '献花', icon: 'flower', verb: '已献上一束花' },
  candle: { label: '点烛', icon: 'sparkles', verb: '已点亮一支烛' },
  incense: { label: '上香', icon: 'leaf', verb: '已敬上一炷香' },
  message: { label: '留言', icon: 'message', verb: '已留下寄语' }
};
const COLORS = [
  { value: '#8A9A7B', label: '松柏绿' },
  { value: '#C49A88', label: '暖陶色' },
  { value: '#7BA3C7', label: '远山蓝' },
  { value: '#B98A6B', label: '旧木色' },
  { value: '#9C8AA6', label: '暮紫' }
];
let filter = 'all';

function daysToAnniversary(dateText) {
  if (!dateText) return null;
  const source = new Date(dateText);
  const now = new Date();
  const next = new Date(now.getFullYear(), source.getMonth(), source.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (next < today) next.setFullYear(next.getFullYear() + 1);
  return Math.round((next - today) / 86400000);
}

function lifeText(memorial) {
  const year = value => (value ? new Date(value).getFullYear() : '?');
  return `${year(memorial.birthDate)} — ${year(memorial.deathDate)}`;
}

function anniversaryBadge(memorial) {
  const days = daysToAnniversary(memorial.deathDate);
  if (days === null) return '';
  const text = days === 0 ? '今日忌日' : `${days} 天后忌日`;
  return statusBadge(text, days === 0 ? 'orange' : days <= 30 ? 'yellow' : 'neutral');
}

function portrait(memorial, size = '') {
  return `<span class="memorial-portrait ${size}" style="--avatar:${esc(memorial.color || '#8A9A7B')}" aria-hidden="true">${esc(memorial.name.slice(0, 1))}</span>`;
}

function memorialTributes(state, memorialId) {
  return state.tributes.filter(item => item.memorialId === memorialId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function memorialCard(state, memorial) {
  const tributes = memorialTributes(state, memorial.id);
  const messages = tributes.filter(item => item.type === 'message' && item.message);
  const latest = messages[0];
  return `<article class="memorial-card card">
    <div class="memorial-top">${portrait(memorial)}<div class="memorial-title"><span class="eyebrow">${esc(memorial.relation || '亲人')}</span><h3>${esc(memorial.name)}</h3><p>${lifeText(memorial)} · ${esc(memorial.hometown || '故里未记录')}</p></div>${anniversaryBadge(memorial)}</div>
    <p class="memorial-epitaph">${esc(memorial.epitaph || '把想念留在心里。')}</p>
    <div class="memorial-counts"><span>${icon('flower')} ${tributes.filter(item => item.type === 'flower').length} 束花</span><span>${icon('sparkles')} ${tributes.filter(item => item.type === 'candle').length} 支烛</span><span>${icon('message')} ${messages.length} 条留言</span></div>
    ${latest ? `<p class="memorial-latest">${icon('message')}<span>${esc(memberById(state, latest.memberId).name)}：${esc(latest.message)}</span></p>` : ''}
    <div class="memorial-actions"><button class="button button-secondary button-small" data-action="memorial-detail" data-id="${memorial.id}">进入纪念</button><button class="button button-primary button-small" data-action="memorial-tribute" data-type="flower" data-id="${memorial.id}">${icon('flower')} 献花</button></div>
  </article>`;
}

export function render(state) {
  const me = currentMember(state);
  const memorials = state.memorials.slice().sort((a, b) => (daysToAnniversary(a.deathDate) ?? 999) - (daysToAnniversary(b.deathDate) ?? 999));
  const visible = memorials.filter(memorial => {
    if (filter === 'soon') { const days = daysToAnniversary(memorial.deathDate); return days !== null && days <= 30; }
    if (filter === 'mine') return state.tributes.some(item => item.memorialId === memorial.id && item.memberId === me.id);
    return true;
  });
  const soonCount = memorials.filter(memorial => { const days = daysToAnniversary(memorial.deathDate); return days !== null && days <= 30; }).length;
  const messageCount = state.tributes.filter(item => item.type === 'message' && item.message).length;
  return `<section class="memorial-page">${pageHeading('IN MEMORIAM', '把想念，安放在一个安静的地方', '为逝去的亲人建立纪念档案，献一束花、点一支烛、留一句话。所有内容仅保存在本机浏览器，不公开、不上传。', `<button class="button button-primary" data-action="memorial-new">${icon('plus')} 建立纪念档案</button>`)}
    <div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('flower')}</span><strong>${memorials.length}</strong><span>纪念档案</span><small>被记住的亲人</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('calendar')}</span><strong>${soonCount}</strong><span>30 天内忌日</span><small>记得回家看看</small></div><div class="stat-card card green"><span class="stat-icon">${icon('heart')}</span><strong>${state.tributes.length}</strong><span>累计祭奠</span><small>花、烛与香火</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('message')}</span><strong>${messageCount}</strong><span>思念留言</span><small>想说的话有人听见</small></div></div>
    <div class="filter-tabs">${[['all', '全部'], ['soon', '近期纪念日'], ['mine', '我的祭奠']].map(([id, label]) => `<button class="${filter === id ? 'active' : ''}" data-action="memorial-filter" data-filter="${id}">${label}</button>`).join('')}</div>
    ${visible.length ? `<div class="memorial-grid">${visible.map(memorial => memorialCard(state, memorial)).join('')}</div>` : emptyState(filter === 'mine' ? '你还没有留下祭奠' : '还没有纪念档案', filter === 'mine' ? '选一位亲人，献一束花或写下一句话。' : '建立一份纪念档案，把亲人的故事和想念留在家族里。', '<button class="button button-primary" data-action="memorial-new">建立纪念档案</button>')}
    <div class="notice-banner warning" style="margin-top:18px">${icon('shield')}<span>本地演示边界：祭奠与留言只保存在当前浏览器，不会出现在公开网络，也不会同步到其他设备。请勿在此填写身份证号、住址等敏感信息。</span></div>
  </section>`;
}

function memorialDetail(state, memorial, ctx) {
  const me = currentMember(state);
  const tributes = memorialTributes(state, memorial.id);
  const messages = tributes.filter(item => item.type === 'message' && item.message);
  const canManage = memorial.createdBy === me.id || ['creator', 'admin'].includes(me.role);
  return `<div class="memorial-hero">${portrait(memorial, 'lg')}<div><span class="eyebrow">${esc(memorial.relation || '亲人')}</span><h3>${esc(memorial.name)}</h3><p>${lifeText(memorial)} · ${esc(memorial.hometown || '故里未记录')}</p><div class="cluster" style="margin-top:6px">${anniversaryBadge(memorial)}</div></div></div>
    <p class="memorial-epitaph">${esc(memorial.epitaph || '把想念留在心里。')}</p>
    <dl class="detail-list"><dt>出生日期</dt><dd>${memorial.birthDate ? formatDate(memorial.birthDate) : '待补充'}</dd><dt>离去日期</dt><dd>${memorial.deathDate ? formatDate(memorial.deathDate) : '待补充'}</dd><dt>籍贯</dt><dd>${esc(memorial.hometown || '待补充')}</dd><dt>安息之地</dt><dd>${esc(memorial.restingPlace || '待补充')}</dd><dt>建档人</dt><dd>${esc(memberById(state, memorial.createdBy).name)}</dd></dl>
    <p class="memorial-bio">${esc(memorial.bio || '还没有写下生平故事。')}</p>
    <div class="tribute-actions">${['flower', 'candle', 'incense', 'message'].map(type => { const meta = TRIBUTE_META[type]; const count = type === 'message' ? messages.length : tributes.filter(item => item.type === type).length; return `<button class="tribute-button" data-action="${type === 'message' ? 'memorial-message' : 'memorial-tribute'}" data-type="${type}" data-id="${memorial.id}">${icon(meta.icon)}<span>${meta.label}</span><small>${count}</small></button>`; }).join('')}</div>
    <div class="section-title"><div><h3>留言与思念</h3><p>${messages.length} 条</p></div></div>
    <div class="tribute-wall">${messages.length ? messages.map(item => { const member = memberById(state, item.memberId); return `<div class="tribute-item">${avatar(member, 'xs')}<div><strong>${esc(member.name)} <span class="subtle">${esc(member.relation)}</span></strong><p>${esc(item.message)}</p><time>${relativeTime(item.createdAt)}</time></div></div>`; }).join('') : '<p class="subtle">还没有留言，写下第一句想说的话吧。</p>'}</div>
    <form data-form="memorial-message"><input type="hidden" name="memorialId" value="${memorial.id}"><div class="form-field"><label>写下想说的话</label><textarea name="message" required maxlength="200" placeholder="如：今年家里都好，您别挂念。"></textarea></div><div class="modal-actions"><button type="button" class="button button-ghost" data-action="close-modal">取消</button><button class="button button-primary" type="submit">${icon('send')} 留下寄语</button></div></form>
    <div class="modal-actions"><button class="button button-ghost" data-action="memorial-log" data-id="${memorial.id}">${icon('clock')} 祭奠记录</button>${canManage ? `<button class="button button-secondary" data-action="memorial-edit" data-id="${memorial.id}">${icon('edit')} 编辑档案</button><button class="button button-ghost text-danger" data-action="memorial-delete" data-id="${memorial.id}">删除</button>` : ''}</div>`;
}

function memorialForm(state, memorial = {}) {
  return `<form data-form="${memorial.id ? 'edit-memorial' : 'create-memorial'}">${memorial.id ? `<input type="hidden" name="id" value="${memorial.id}">` : ''}<div class="form-grid">
    <div class="form-field"><label>姓名 <span class="required">*</span></label><input name="name" required maxlength="20" value="${esc(memorial.name || '')}" placeholder="亲人的姓名"></div>
    <div class="form-field"><label>家族称呼</label><input name="relation" maxlength="15" value="${esc(memorial.relation || '')}" placeholder="如：外公 / 二爷爷"></div>
    <div class="form-field"><label>出生日期</label><input type="date" name="birthDate" value="${esc(memorial.birthDate || '')}"></div>
    <div class="form-field"><label>离去日期 <span class="required">*</span></label><input type="date" name="deathDate" required value="${esc(memorial.deathDate || '')}"></div>
    <div class="form-field"><label>籍贯</label><input name="hometown" maxlength="20" value="${esc(memorial.hometown || '')}" placeholder="如：浙江温州"></div>
    <div class="form-field"><label>安息之地</label><input name="restingPlace" maxlength="30" value="${esc(memorial.restingPlace || '')}" placeholder="如：家族墓园"></div>
    <div class="form-field full"><label>一句话纪念</label><input name="epitaph" maxlength="60" value="${esc(memorial.epitaph || '')}" placeholder="如：灶台的烟火里，藏着她一生的温柔。"></div>
    <div class="form-field full"><label>生平故事</label><textarea name="bio" maxlength="400" placeholder="写下TA的一生，让后辈也能认识TA。">${esc(memorial.bio || '')}</textarea></div>
    <div class="form-field"><label>纪念色</label><select name="color">${COLORS.map(color => `<option value="${color.value}" ${memorial.color === color.value ? 'selected' : ''}>${color.label}</option>`).join('')}</select></div>
    </div><p class="form-help" style="margin-top:14px">纪念档案只保存在当前浏览器，不会公开，也不会同步到其他设备。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存纪念档案</button></div></form>`;
}

function tributeLog(state, memorial, ctx) {
  const tributes = memorialTributes(state, memorial.id);
  ctx.modal(`祭奠记录 · ${memorial.name}`, `<p class="subtle">按时间倒序，记录家人留下的每一次祭奠。</p><div class="tribute-log">${tributes.length ? tributes.map(item => `<div class="tribute-log-item">${icon(TRIBUTE_META[item.type]?.icon || 'flower')}<div><strong>${esc(memberById(state, item.memberId).name)} · ${esc(TRIBUTE_META[item.type]?.label || '祭奠')}</strong>${item.message ? `<p>${esc(item.message)}</p>` : ''}<time>${formatDate(item.createdAt, true)}</time></div></div>`).join('') : '<p class="subtle">还没有祭奠记录。</p>'}</div><div class="modal-actions"><button class="button button-secondary" data-action="close-modal">关闭</button></div>`);
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const memorial = state.memorials.find(item => item.id === el.dataset.id);
  if (action === 'memorial-new') { ctx.modal('建立纪念档案', memorialForm(state), true); return true; }
  if (action === 'memorial-filter') { filter = el.dataset.filter; ctx.refresh(); return true; }
  if (!memorial) return false;
  if (action === 'memorial-detail') { ctx.modal(`${memorial.name} · 纪念`, memorialDetail(state, memorial, ctx), true); return true; }
  if (action === 'memorial-tribute') {
    const meta = TRIBUTE_META[el.dataset.type] || TRIBUTE_META.flower;
    ctx.commit(draft => {
      draft.tributes.unshift({ id: ctx.uid('tribute'), memorialId: memorial.id, memberId: draft.currentMemberId, type: el.dataset.type, message: '', createdAt: new Date().toISOString() });
    }, '网上祭奠', `${memorial.name} · ${meta.label}`);
    const updated = ctx.state.memorials.find(item => item.id === memorial.id);
    ctx.closeModal();
    ctx.modal(`${memorial.name} · 纪念`, memorialDetail(ctx.state, updated, ctx), true);
    ctx.toast(meta.verb);
    return true;
  }
  if (action === 'memorial-message') {
    ctx.modal(`给 ${memorial.name} 留言`, `<form data-form="memorial-message"><input type="hidden" name="memorialId" value="${memorial.id}"><div class="form-field"><label>想对TA说的话</label><textarea name="message" required maxlength="200" placeholder="如：今年家里都好，您别挂念。"></textarea></div><p class="form-help" style="margin-top:12px">留言仅家族成员在本机可见。</p><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">${icon('send')} 留下寄语</button></div></form>`);
    return true;
  }
  if (action === 'memorial-log') { tributeLog(state, memorial, ctx); return true; }
  if (action === 'memorial-edit') {
    const me = currentMember(state);
    if (memorial.createdBy !== me.id && !['creator', 'admin'].includes(me.role)) { ctx.toast('只有建档人、创建者或管理员可以编辑', 'warning'); return true; }
    ctx.modal('编辑纪念档案', memorialForm(state, memorial), true);
    return true;
  }
  if (action === 'memorial-delete') {
    ctx.closeModal();
    ctx.confirm(`删除 ${memorial.name} 的纪念档案？`, '档案与全部祭奠、留言都会一并删除，且无法恢复。', () => {
      ctx.commit(draft => {
        draft.memorials = draft.memorials.filter(item => item.id !== memorial.id);
        draft.tributes = draft.tributes.filter(item => item.memorialId !== memorial.id);
      }, '删除纪念档案', memorial.name);
      ctx.refresh(); ctx.toast('纪念档案已删除');
    });
    return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'create-memorial' || form.dataset.form === 'edit-memorial') {
    const name = String(data.get('name') || '').trim();
    const deathDate = String(data.get('deathDate') || '');
    if (!name || !deathDate) return true;
    const payload = {
      name,
      relation: String(data.get('relation') || '').trim(),
      birthDate: String(data.get('birthDate') || ''),
      deathDate,
      hometown: String(data.get('hometown') || '').trim(),
      restingPlace: String(data.get('restingPlace') || '').trim(),
      epitaph: String(data.get('epitaph') || '').trim(),
      bio: String(data.get('bio') || '').trim(),
      color: String(data.get('color') || '#8A9A7B')
    };
    if (form.dataset.form === 'edit-memorial') {
      const id = String(data.get('id'));
      ctx.commit(state => { const target = state.memorials.find(item => item.id === id); if (target) Object.assign(target, payload); }, '编辑纪念档案', name);
      ctx.closeModal(); ctx.refresh(); ctx.toast('纪念档案已更新'); return true;
    }
    const id = ctx.uid('memorial');
    ctx.commit(state => {
      state.memorials.unshift({ id, ...payload, gender: '', createdBy: state.currentMemberId, createdAt: new Date().toISOString() });
      notify(state, '纪念', '新的纪念档案已建立', `${currentMember(state).name} 为${payload.relation || '亲人'}“${name}”建立了纪念档案。`, 'memorial', id);
    }, '建立纪念档案', name);
    ctx.closeModal(); ctx.refresh(); ctx.toast('纪念档案已建立'); return true;
  }
  if (form.dataset.form === 'memorial-message') {
    const memorialId = String(data.get('memorialId'));
    const message = String(data.get('message') || '').trim();
    if (!message) return true;
    const memorial = ctx.state.memorials.find(item => item.id === memorialId);
    ctx.commit(state => {
      state.tributes.unshift({ id: ctx.uid('tribute'), memorialId, memberId: state.currentMemberId, type: 'message', message, createdAt: new Date().toISOString() });
    }, '网上祭奠留言', `${memorial?.name || ''} · ${message.slice(0, 20)}`);
    ctx.closeModal();
    if (memorial) ctx.modal(`${memorial.name} · 纪念`, memorialDetail(ctx.state, memorial, ctx), true);
    ctx.toast('寄语已留下');
    return true;
  }
  return false;
}
