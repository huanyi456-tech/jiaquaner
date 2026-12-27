import { esc, icon, avatar, memberById, currentMember, currentFamily, formatDate, calculateAge, statusBadge, pageHeading, notify } from '../ui.js';

const MODES = [
  { id: 'standard', label: '标准模式', desc: '适合大多数家庭成员' },
  { id: 'elder', label: '长辈模式', desc: '放大字号、加大按钮、提高对比度' },
  { id: 'child', label: '儿童模式', desc: '更活泼的配色，内容需家长审核' }
];
const ROLES = [
  { id: 'creator', label: '家庭创建者', desc: '拥有全部权限：解散家庭、分配管理员、导出数据' },
  { id: 'admin', label: '管理员', desc: '日常管理：审核内容、管理相册、发布公告' },
  { id: 'member', label: '普通成员', desc: '发布动态、评论、上传照片、参与活动' },
  { id: 'child', label: '儿童账号', desc: '发布内容需家长确认，积分消费需审批' }
];
const ROLE_LABEL = { creator: '创建者', admin: '管理员', member: '普通成员', elder: '长辈成员', child: '儿童账号' };

export function render(state) {
  const me = currentMember(state);
  const family = currentFamily(state);
  const settings = state.settings;
  const canManageRole = ['creator', 'admin'].includes(me.role);
  const members = state.members;
  return `<section class="profile-page">${pageHeading('MY FAMILY', '我的资料与家庭设置', '在这里管理身份、家庭、显示模式和本地数据备份。', `<button class="button button-primary" data-action="profile-edit">${icon('edit')} 编辑资料</button>`)}
    <div class="profile-hero card">${avatar(me, 'xl')}<div><h1>${esc(me.name)}</h1><p>${esc(me.relation)} · 第${me.generation}代 · ${calculateAge(me.birthDate) || '年龄待补充'} · ${esc(me.currentCity || '现居待补充')}</p><div class="profile-badges">${statusBadge(ROLE_LABEL[me.role] || '普通成员', 'orange')}${statusBadge(family.name, 'green')}${me.role === 'child' ? statusBadge('发布需审核', 'yellow') : ''}</div></div><button class="button button-secondary" data-action="mode-cycle">${icon('eye')} 切换显示模式</button></div>
    <div class="grid-2">
      <div class="stack">
        <div class="card"><div class="card-header"><div><h2>显示与提醒</h2><p>长辈与儿童可以一键切换</p></div></div><div class="settings-list">
          ${MODES.map(mode => `<div class="setting-row"><span class="setting-icon">${icon(mode.id === 'elder' ? 'eye' : mode.id === 'child' ? 'sparkles' : 'user')}</span><div><strong>${mode.label}${settings.mode === mode.id ? ' · 当前' : ''}</strong><small>${mode.desc}</small></div><button class="button ${settings.mode === mode.id ? 'button-primary' : 'button-secondary'} button-small" data-action="mode-set" data-mode="${mode.id}">${settings.mode === mode.id ? '使用中' : '切换'}</button></div>`).join('')}
          <div class="setting-row"><span class="setting-icon">${icon('search')}</span><div><strong>字号缩放</strong><small>当前 ${Math.round((settings.fontScale || 1) * 100)}%，长辈模式会自动放大</small></div><button class="button button-secondary button-small" data-action="font-dec">A-</button><button class="button button-secondary button-small" data-action="font-inc">A+</button></div>
          <div class="setting-row"><span class="setting-icon">${icon('bell')}</span><div><strong>站内通知</strong><small>任务、活动与互动提醒</small></div><button class="switch ${settings.notifications ? 'on' : ''}" data-action="setting-toggle" data-key="notifications" aria-label="切换通知"></button></div>
          <div class="setting-row"><span class="setting-icon">${icon('clock')}</span><div><strong>免打扰时段</strong><small>${esc(settings.quietStart)} - ${esc(settings.quietEnd)}，期间不提醒</small></div><button class="button button-ghost button-small" data-action="quiet-edit">修改</button></div>
          <div class="setting-row"><span class="setting-icon">${icon('shield')}</span><div><strong>照片水印</strong><small>导出照片时附带家庭名称水印（本地演示）</small></div><button class="switch ${settings.watermark ? 'on' : ''}" data-action="setting-toggle" data-key="watermark" aria-label="切换水印"></button></div>
          <div class="setting-row"><span class="setting-icon">${icon('mic')}</span><div><strong>语音辅助提示</strong><small>为长辈提供更明显的操作反馈</small></div><button class="switch ${settings.voiceAssist ? 'on' : ''}" data-action="setting-toggle" data-key="voiceAssist" aria-label="切换语音辅助"></button></div>
        </div></div>
        <div class="card"><div class="card-header"><div><h2>家庭与邀请</h2><p>当前家庭：${esc(family.name)}</p></div><button class="button button-secondary button-small" data-action="family-new">${icon('plus')} 创建家庭</button></div><div class="card-body"><div class="invite-code"><span class="subtle">家庭邀请码</span><strong>${esc(family.inviteCode)}</strong><p>加入模式：${family.joinMode === 'open' ? '自由加入' : family.joinMode === 'approval' ? '需创建者审核' : '仅邀请'} · ${family.memberIds?.length || 0} 位成员</p><div class="cluster" style="justify-content:center;margin-top:10px"><button class="button button-secondary button-small" data-action="invite-copy">${icon('copy')} 复制邀请码</button><button class="button button-primary button-small" data-action="family-switch-list">切换 / 加入家庭</button></div></div></div></div>
        <div class="card"><div class="card-header"><div><h2>成员与角色</h2><p>${canManageRole ? '创建者和管理员可以调整角色' : '仅创建者与管理员可调整角色'}</p></div></div><div class="card-body" style="padding:0">${members.map(member => `<div class="setting-row"><span class="member-line">${avatar(member, 'sm')}<span><strong>${esc(member.name)}${member.id === me.id ? ' · 我' : ''}</strong><small>${esc(member.relation)} · ${ROLE_LABEL[member.role] || '普通成员'}</small></span></span>${canManageRole && member.role !== 'creator' && member.id !== me.id ? `<select class="select" style="width:auto;min-height:32px;padding:4px 8px;font-size:.7rem" data-change="member-role" data-id="${member.id}" aria-label="调整${esc(member.name)}的角色">${['admin', 'member', 'elder', 'child'].map(role => `<option value="${role}" ${member.role === role ? 'selected' : ''}>${ROLE_LABEL[role]}</option>`).join('')}</select><button class="button button-ghost button-small text-danger" data-action="member-remove" data-id="${member.id}">移出</button>` : statusBadge(ROLE_LABEL[member.role] || '普通成员', 'neutral')}</div>`).join('')}</div></div>
      </div>
      <div class="stack">
        <div class="card"><div class="card-header"><div><h2>四级角色权限</h2><p>权限按家庭内部角色生效</p></div></div><div class="card-body"><div class="role-grid">${ROLES.map(role => `<div class="role-card"><h3>${role.label}</h3><p>${role.desc}</p></div>`).join('')}</div></div></div>
        <div class="card"><div class="card-header"><div><h2>数据与备份</h2><p>所有内容保存在当前浏览器</p></div></div><div class="settings-list">
          <button class="setting-row" data-action="export-data" style="width:100%;border:0;background:none;text-align:left"><span class="setting-icon">${icon('download')}</span><div><strong>导出家庭数据</strong><small>下载 JSON 备份，可在其他浏览器恢复</small></div>${icon('chevron-right')}</button>
          <button class="setting-row" data-action="import-trigger" style="width:100%;border:0;background:none;text-align:left"><span class="setting-icon">${icon('upload')}</span><div><strong>导入备份</strong><small>选择之前导出的 JSON 文件</small></div>${icon('chevron-right')}</button>
          <button class="setting-row" data-action="reset-data" style="width:100%;border:0;background:none;text-align:left"><span class="setting-icon">${icon('leaf')}</span><div><strong>恢复演示数据</strong><small>清空当前修改，回到初始家庭示例</small></div>${icon('chevron-right')}</button>
          <button class="setting-row" data-action="clear-data" style="width:100%;border:0;background:none;text-align:left"><span class="setting-icon" style="background:#f9e7e7;color:var(--red)">${icon('trash')}</span><div><strong class="text-danger">清空本地数据</strong><small>删除当前浏览器中的全部家圈儿数据</small></div>${icon('chevron-right')}</button>
        </div></div>
        <div class="card"><div class="card-header"><div><h2>账号与安全</h2><p>本地演示账号</p></div></div><div class="card-body"><dl class="detail-list"><dt>登录方式</dt><dd>本地演示身份（无微信授权）</dd><dt>手机号</dt><dd>${esc(me.phone || '未填写')}</dd><dt>数据位置</dt><dd>浏览器 localStorage</dd><dt>家庭数量</dt><dd>${state.families.length} 个</dd></dl><p class="form-help">本地版不会上传任何内容到服务器。如需真正的多设备同步，需要部署后端服务并完成登录鉴权。</p></div></div>
      </div>
    </div>
  </section>`;
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const settings = state.settings;
  if (action === 'profile-edit') {
    const me = currentMember(state);
    ctx.modal('编辑我的资料', `<form data-form="edit-profile"><div class="form-grid"><div class="form-field"><label>姓名</label><input name="name" required maxlength="20" value="${esc(me.name)}"></div><div class="form-field"><label>家中称呼</label><input name="relation" maxlength="15" value="${esc(me.relation)}"></div><div class="form-field"><label>现居地</label><input name="currentCity" maxlength="20" value="${esc(me.currentCity || '')}"></div><div class="form-field"><label>联系电话</label><input name="phone" maxlength="20" value="${esc(me.phone || '')}"></div><div class="form-field full"><label>个人简介</label><textarea name="bio" maxlength="300">${esc(me.bio || '')}</textarea></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存</button></div></form>`);
    return true;
  }
  if (action === 'mode-cycle') {
    const order = ['standard', 'elder', 'child'];
    const next = order[(order.indexOf(settings.mode) + 1) % order.length];
    ctx.commit(draft => { draft.settings.mode = next; }, '切换显示模式', next);
    ctx.refresh(); ctx.toast(`已切换到${MODES.find(item => item.id === next).label}`); return true;
  }
  if (action === 'mode-set') {
    ctx.commit(draft => { draft.settings.mode = el.dataset.mode; }, '切换显示模式', el.dataset.mode);
    ctx.refresh(); ctx.toast(`已切换到${MODES.find(item => item.id === el.dataset.mode).label}`); return true;
  }
  if (action === 'font-inc' || action === 'font-dec') {
    const next = Math.min(1.6, Math.max(0.85, Math.round(((settings.fontScale || 1) + (action === 'font-inc' ? 0.1 : -0.1)) * 100) / 100));
    ctx.commit(draft => { draft.settings.fontScale = next; }, '调整字号', `${Math.round(next * 100)}%`);
    ctx.refresh(); return true;
  }
  if (action === 'setting-toggle') {
    const key = el.dataset.key;
    ctx.commit(draft => { draft.settings[key] = !draft.settings[key]; }, '修改设置', key);
    ctx.refresh(); return true;
  }
  if (action === 'quiet-edit') {
    ctx.modal('免打扰时段', `<form data-form="edit-quiet"><div class="form-grid"><div class="form-field"><label>开始时间</label><input type="time" name="quietStart" value="${esc(settings.quietStart)}"></div><div class="form-field"><label>结束时间</label><input type="time" name="quietEnd" value="${esc(settings.quietEnd)}"></div><div class="form-field"><label>每日最多通知</label><input type="number" name="dailyLimit" min="1" max="10" value="${settings.dailyLimit}"></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存</button></div></form>`);
    return true;
  }
  if (action === 'invite-copy') { ctx.copy(currentFamily(state).inviteCode); return true; }
  if (action === 'family-new') {
    ctx.modal('创建一个新家庭', `<form data-form="create-family"><div class="form-grid"><div class="form-field full"><label>家庭名称 <span class="required">*</span></label><input name="name" required maxlength="20" placeholder="如：外婆家的小院"></div><div class="form-field full"><label>家庭口号</label><input name="slogan" maxlength="30" placeholder="一家人，一个圈，一辈子"></div><div class="form-field full"><label>加入模式</label><select name="joinMode"><option value="invite">仅邀请</option><option value="approval">需要审核</option><option value="open">自由加入</option></select></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">创建家庭</button></div></form>`);
    return true;
  }
  if (action === 'family-switch-list') {
    ctx.modal('切换或加入家庭', `<div class="family-choice-list">${state.families.map(family => `<button class="family-choice ${family.id === state.currentFamilyId ? 'selected' : ''}" data-action="family-switch" data-id="${family.id}"><span class="family-emblem">${esc(family.name.slice(0, 1))}</span><span><strong>${esc(family.name)}</strong><small>${esc(family.slogan)} · ${family.memberIds?.length || 0} 位成员</small></span>${family.id === state.currentFamilyId ? icon('check') : icon('chevron-right')}</button>`).join('')}</div><div class="divider"></div><form data-form="join-family"><div class="form-field"><label>用邀请码加入其他家庭</label><input name="code" maxlength="6" placeholder="输入6位邀请码" required></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">加入</button></div></form>`);
    return true;
  }
  if (action === 'family-switch') {
    const familyId = el.dataset.id;
    ctx.commit(draft => {
      draft.currentFamilyId = familyId;
      const target = draft.families.find(item => item.id === familyId);
      target.memberIds ||= [];
      if (!target.memberIds.includes(draft.currentMemberId)) target.memberIds.push(draft.currentMemberId);
    }, '切换家庭', state.families.find(item => item.id === familyId)?.name || '');
    ctx.closeModal(); ctx.refresh(); ctx.toast('已切换家庭'); return true;
  }
  if (action === 'member-remove') {
    const member = state.members.find(item => item.id === el.dataset.id);
    if (!member) return true;
    if (member.role === 'creator') { ctx.toast('不能移出家庭创建者', 'warning'); return true; }
    ctx.confirm(`将 ${member.name} 移出家庭？`, 'TA 的动态与照片会保留，但不再出现在成员列表中。', () => {
      ctx.commit(draft => {
        const family = draft.families.find(item => item.id === draft.currentFamilyId);
        family.memberIds = (family.memberIds || []).filter(id => id !== member.id);
      }, '移出家庭成员', member.name);
      ctx.refresh(); ctx.toast('成员已移出家庭');
    });
    return true;
  }
  if (action === 'export-data') {
    ctx.download(`家圈儿备份-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state, null, 2));
    ctx.toast('备份已导出，请妥善保存'); return true;
  }
  if (action === 'import-trigger') {
    document.querySelector('#global-file-input')?.click();
    return true;
  }
  if (action === 'reset-data') {
    ctx.confirm('恢复演示数据？', '当前所有修改都会被初始示例数据替换，建议先导出备份。', () => {
      ctx.resetData();
      ctx.toast('已恢复演示数据');
    });
    return true;
  }
  if (action === 'clear-data') {
    ctx.confirm('清空本地数据？', '这会删除当前浏览器中的全部家圈儿数据，且无法撤销。', () => {
      try { localStorage.clear(); } catch { /* 忽略隐私模式限制 */ }
      ctx.resetData();
      ctx.toast('本地数据已清空并重建示例');
    });
    return true;
  }
  return false;
}

export function handleChange(el, ctx) {
  if (el.dataset.change === 'member-role') {
    const member = ctx.state.members.find(item => item.id === el.dataset.id);
    if (!member) return true;
    ctx.commit(state => {
      const target = state.members.find(item => item.id === el.dataset.id);
      target.role = el.value;
      const user = state.users.find(item => item.memberId === el.dataset.id);
      if (user) user.role = el.value;
      notify(state, '系统', '你的家庭角色已更新', `你现在是${ROLE_LABEL[el.value] || '普通成员'}。`, 'profile', '');
    }, '调整成员角色', `${member.name} → ${ROLE_LABEL[el.value]}`);
    ctx.refresh(); ctx.toast('角色已更新'); return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'edit-profile') {
    ctx.commit(state => {
      const me = state.members.find(item => item.id === state.currentMemberId);
      Object.assign(me, { name: String(data.get('name')), relation: String(data.get('relation')), currentCity: String(data.get('currentCity')), phone: String(data.get('phone')), bio: String(data.get('bio')) });
      const user = state.users.find(item => item.memberId === me.id);
      if (user) { user.name = me.name; user.phone = me.phone; }
    }, '编辑个人资料', String(data.get('name')));
    ctx.closeModal(); ctx.refresh(); ctx.toast('资料已保存'); return true;
  }
  if (form.dataset.form === 'edit-quiet') {
    ctx.commit(state => {
      state.settings.quietStart = String(data.get('quietStart'));
      state.settings.quietEnd = String(data.get('quietEnd'));
      state.settings.dailyLimit = Number(data.get('dailyLimit')) || 3;
    }, '修改免打扰设置', '');
    ctx.closeModal(); ctx.refresh(); ctx.toast('设置已保存'); return true;
  }
  if (form.dataset.form === 'create-family') {
    const name = String(data.get('name') || '').trim();
    if (!name) return true;
    const id = ctx.uid('family');
    ctx.commit(state => {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      state.families.push({ id, name, slogan: String(data.get('slogan') || '一家人，一个圈，一辈子'), inviteCode: code, joinMode: String(data.get('joinMode')), creatorId: state.users.find(user => user.memberId === state.currentMemberId)?.id || 'u1', memberIds: [state.currentMemberId], status: 'active', createdAt: new Date().toISOString() });
      state.currentFamilyId = id;
    }, '创建家庭', name);
    ctx.closeModal(); ctx.refresh(); ctx.toast('家庭已创建并切换'); return true;
  }
  if (form.dataset.form === 'join-family') {
    const code = String(data.get('code') || '').trim();
    const family = ctx.state.families.find(item => item.inviteCode === code);
    if (!family) { ctx.toast('邀请码不存在，请向家人确认', 'error'); return true; }
    ctx.commit(state => {
      const target = state.families.find(item => item.id === family.id);
      target.memberIds ||= [];
      if (!target.memberIds.includes(state.currentMemberId)) target.memberIds.push(state.currentMemberId);
      state.currentFamilyId = target.id;
    }, '加入家庭', family.name);
    ctx.closeModal(); ctx.refresh(); ctx.toast(`已加入「${family.name}」`); return true;
  }
  return false;
}
