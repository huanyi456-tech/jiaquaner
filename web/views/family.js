import { esc, icon, avatar, memberById, memberOptions, currentMember, currentFamily, calculateAge, formatDate, pageHeading, statusBadge, notify } from '../ui.js';

let zoom = 1;
let focusMemberId = '';
let collapsedAfter = 5;
let memberAvatarDraft = '';
let directoryQuery = '';

function nodeHTML(member, currentId) {
  return `<button class="tree-node ${member.id === currentId ? 'current' : ''} ${member.generation >= collapsedAfter ? 'collapsed-node' : ''}" data-action="member-detail" data-id="${member.id}" data-tree-node="${member.id}">${avatar(member, 'lg')}<strong>${esc(member.name)}</strong><small>${esc(member.relation)} · ${calculateAge(member.birthDate) || '生年待补充'}</small><small class="node-age">第${member.generation}代</small></button>`;
}

function generationHTML(state, generation) {
  const members = state.members.filter(member => member.generation === generation).sort((a, b) => (a.birthDate || '').localeCompare(b.birthDate || ''));
  const used = new Set();
  const nodes = [];
  members.forEach(member => {
    if (used.has(member.id)) return;
    used.add(member.id);
    const spouse = state.members.find(item => item.id === member.spouseId && item.generation === generation && !used.has(item.id));
    if (spouse) {
      used.add(spouse.id);
      nodes.push(`<div class="tree-node-wrap">${nodeHTML(member, state.currentMemberId)}<span class="spouse-join">相伴</span>${nodeHTML(spouse, state.currentMemberId)}</div>`);
    } else nodes.push(`<div class="tree-node-wrap">${nodeHTML(member, state.currentMemberId)}</div>`);
  });
  return `<div class="tree-generation" data-generation="${generation}"><span class="generation-label">第 ${generation} 代</span>${nodes.join('')}</div>`;
}

function gedcomDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${Number(day)} ${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][Number(month) - 1]} ${year}`;
}

function createGEDCOM(state) {
  const pointer = memberId => `@I${state.members.findIndex(member => member.id === memberId) + 1}@`;
  const groups = new Map();
  const ensureGroup = parentIds => {
    const key = [...new Set(parentIds.filter(id => state.members.some(member => member.id === id)))].sort();
    if (!key.length) return null;
    if (!groups.has(key.join(','))) groups.set(key.join(','), { parents: key, children: [] });
    return groups.get(key.join(','));
  };
  state.members.forEach(member => {
    if (member.parents?.length) ensureGroup(member.parents)?.children.push(member.id);
  });
  state.members.forEach(member => {
    if (member.spouseId && member.id < member.spouseId) ensureGroup([member.id, member.spouseId]);
  });
  const families = [...groups.values()];
  const lines = ['0 HEAD', '1 SOUR JIAQUANER_WEB', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8'];
  state.members.forEach(member => {
    lines.push(`0 ${pointer(member.id)} INDI`, `1 NAME ${member.name}`, `1 SEX ${member.gender === 'female' ? 'F' : 'M'}`);
    if (member.birthDate) lines.push('1 BIRT', `2 DATE ${gedcomDate(member.birthDate)}`);
    if (member.birthplace) lines.push(`1 NOTE 籍贯: ${member.birthplace}`);
    if (member.story) lines.push(`1 NOTE 家族故事: ${member.story.replace(/\n/g, ' ')}`);
    families.forEach((family, index) => {
      if (family.children.includes(member.id)) lines.push(`1 FAMC @F${index + 1}@`);
      if (family.parents.includes(member.id)) lines.push(`1 FAMS @F${index + 1}@`);
    });
  });
  families.forEach((family, index) => {
    lines.push(`0 @F${index + 1}@ FAM`);
    const male = family.parents.find(id => state.members.find(member => member.id === id)?.gender === 'male');
    const female = family.parents.find(id => state.members.find(member => member.id === id)?.gender === 'female' && id !== male);
    if (male) lines.push(`1 HUSB ${pointer(male)}`);
    if (female) lines.push(`1 WIFE ${pointer(female)}`);
    family.parents.filter(id => id !== male && id !== female).forEach(id => lines.push(`1 NOTE 其他家长 ${pointer(id)}`));
    family.children.forEach(id => lines.push(`1 CHIL ${pointer(id)}`));
  });
  lines.push('0 TRLR');
  return lines.join('\n');
}

function parseGEDCOM(text) {
  const individuals = new Map();
  const families = [];
  let current = null;
  let dateContext = '';
  text.split(/\r?\n/).forEach(line => {
    let match = line.match(/^0 @([^@]+)@ (INDI|FAM)/);
    if (match) {
      if (match[2] === 'INDI') {
        current = { kind: 'INDI', data: { pointer: match[1], name: '未命名家人', gender: 'male', birthDate: '', birthplace: '', story: '', parents: [], spousePointers: [] } };
        individuals.set(match[1], current.data);
      } else {
        current = { kind: 'FAM', data: { pointer: match[1], parents: [], children: [] } };
        families.push(current.data);
      }
      dateContext = '';
      return;
    }
    if (/^0 /.test(line)) { current = null; return; }
    if (!current) return;
    if (current.kind === 'INDI') {
      match = line.match(/^1 NAME (.+)$/);
      if (match) current.data.name = match[1].replace(/\//g, '').trim();
      match = line.match(/^1 SEX ([MF])/);
      if (match) current.data.gender = match[1] === 'F' ? 'female' : 'male';
      if (/^1 BIRT/.test(line)) dateContext = 'birth';
      else if (/^1 /.test(line)) dateContext = '';
      match = line.match(/^2 DATE (?:(\d{1,2}) )?([A-Z]{3} )?(\d{4})$/);
      if (match && dateContext === 'birth') {
        const month = match[2] ? String(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'].indexOf(match[2].trim()) + 1).padStart(2, '0') : '01';
        const day = String(match[1] || 1).padStart(2, '0');
        current.data.birthDate = `${match[3]}-${month}-${day}`;
      }
      match = line.match(/^1 NOTE 籍贯:\s*(.*)$/);
      if (match) current.data.birthplace = match[1];
      match = line.match(/^1 NOTE 家族故事:\s*(.*)$/);
      if (match) current.data.story = match[1];
    } else {
      match = line.match(/^1 (HUSB|WIFE) @([^@]+)@/);
      if (match && !current.data.parents.includes(match[2])) current.data.parents.push(match[2]);
      match = line.match(/^1 CHIL @([^@]+)@/);
      if (match) current.data.children.push(match[1]);
    }
  });
  families.forEach(family => {
    if (family.parents.length > 1) {
      const [first, ...rest] = family.parents;
      rest.forEach(pointer => {
        if (individuals.get(first) && !individuals.get(first).spousePointers.includes(pointer)) individuals.get(first).spousePointers.push(pointer);
        if (individuals.get(pointer) && !individuals.get(pointer).spousePointers.includes(first)) individuals.get(pointer).spousePointers.push(first);
      });
    }
    family.children.forEach(childPointer => {
      const child = individuals.get(childPointer);
      if (child) child.parents.push(...family.parents.filter(pointer => !child.parents.includes(pointer)));
    });
  });
  return [...individuals.values()];
}

export function render(state) {
  const family = currentFamily(state);
  const generations = Math.max(1, ...state.members.map(member => member.generation || 1));
  const query = directoryQuery.trim().toLowerCase();
  const directory = state.members.filter(member => !query || `${member.name} ${member.relation} ${member.birthplace}`.toLowerCase().includes(query));
  const canManage = currentMember(state).role !== 'child';
  return `<section class="family-page">${pageHeading('FAMILY ROOTS', '一脉相连，五代同堂', '每一位家人都是故事的一部分。共同补充关系、籍贯和那些值得流传的回忆。', `<button class="button button-secondary" data-action="export-gedcom">${icon('download')} GEDCOM</button><button class="button button-primary" data-action="add-member" ${canManage ? '' : 'disabled'}>${icon('plus')} 添加家人</button>`)}
    <div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('users')}</span><strong>${state.members.length}</strong><span>家族成员</span><small>共同维护家族档案</small></div><div class="stat-card card green"><span class="stat-icon">${icon('users')}</span><strong>${generations}</strong><span>传承代际</span><small>从祖辈到新生代</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('map-pin')}</span><strong>${new Set(state.members.map(member => member.birthplace).filter(Boolean)).size}</strong><span>籍贯地点</span><small>记录根从哪里来</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('edit')}</span><strong>${state.members.filter(member => member.story).length}</strong><span>家族故事</span><small>让记忆不只停留在名字</small></div></div>
    <div class="family-overview card"><span class="family-emblem">${esc(family.name.slice(0, 1))}</span><div><h2>${esc(family.name)}家族图谱</h2><p>点击成员查看详情，拖动空白区域浏览，使用下方按钮缩放。</p></div><div class="generation-pills">${Array.from({ length: generations }, (_, index) => `<span>${['一', '二', '三', '四', '五', '六'][index] || index + 1}代</span>`).join('')}</div></div>
    <div class="tree-card card"><div class="tree-toolbar"><select class="select" data-change="family-focus" aria-label="定位家人"><option value="">定位到某位家人</option>${memberOptions(state, focusMemberId).replace('<option value="">请选择成员</option>', '')}</select><button class="button button-secondary button-small" data-action="center-me">${icon('user')} 定位到我</button><button class="button button-secondary button-small" data-action="toggle-generations">${icon('users')} ${collapsedAfter >= generations ? '只看前三代' : '展开全部世代'}</button><button class="button button-ghost button-small" data-action="print-tree">${icon('download')} 打印 / PDF</button><div class="tree-zoom"><button class="icon-button" data-action="tree-zoom-out" aria-label="缩小">−</button><span>${Math.round(zoom * 100)}%</span><button class="icon-button" data-action="tree-zoom-in" aria-label="放大">+</button><button class="button button-ghost button-small" data-action="tree-zoom-reset">重置</button></div></div><div class="family-tree-viewport" id="family-tree-viewport"><div class="family-tree-canvas" id="family-tree-canvas" style="transform:scale(${zoom})">${Array.from({ length: Math.min(collapsedAfter, generations) }, (_, index) => generationHTML(state, index + 1)).join('')}</div></div></div>
    <div class="member-directory"><div class="section-title"><div><h2>家族成员名录</h2><p>${directory.length} 位家人的档案与故事</p></div><div class="cluster"><form data-form="member-search"><input class="input" name="query" value="${esc(directoryQuery)}" placeholder="搜索姓名或籍贯" aria-label="搜索成员名录"></form><label class="button button-secondary button-small">${icon('upload')} 导入GEDCOM<input type="file" accept=".ged,.txt,text/plain" data-change="import-gedcom" hidden></label></div></div><div class="member-grid">${directory.map(member => `<button class="member-card card" data-action="member-detail" data-id="${member.id}">${avatar(member, 'lg')}<span><strong>${esc(member.name)} ${member.id === state.currentMemberId ? statusBadge('我', 'orange') : ''}</strong><small>${esc(member.relation)} · 第${member.generation}代 · ${calculateAge(member.birthDate) || '年龄待补充'}</small><small>${esc(member.birthplace || '籍贯待补充')} · 现居${esc(member.currentCity || '待补充')}</small></span>${icon('chevron-right')}</button>`).join('')}</div></div>
  </section>`;
}

function memberForm(state, member = null) {
  memberAvatarDraft = member?.avatar || '';
  const editing = Boolean(member);
  const selectedParents = member?.parents || [];
  return `<form data-form="${editing ? 'edit-member' : 'create-member'}">${editing ? `<input type="hidden" name="id" value="${member.id}">` : ''}<div class="form-grid"><div class="form-field"><label>姓名 <span class="required">*</span></label><input name="name" required maxlength="20" value="${esc(member?.name || '')}" placeholder="家人姓名"></div><div class="form-field"><label>家中称呼</label><input name="relation" maxlength="15" value="${esc(member?.relation || '')}" placeholder="如：姑姑、舅舅、儿子"></div><div class="form-field"><label>性别</label><select name="gender"><option value="male" ${member?.gender !== 'female' ? 'selected' : ''}>男</option><option value="female" ${member?.gender === 'female' ? 'selected' : ''}>女</option><option value="other" ${member?.gender === 'other' ? 'selected' : ''}>其他 / 不便透露</option></select></div><div class="form-field"><label>出生日期</label><input type="date" name="birthDate" value="${esc(member?.birthDate || '')}"></div><div class="form-field"><label>籍贯</label><input name="birthplace" value="${esc(member?.birthplace || '')}" placeholder="如：浙江绍兴"></div><div class="form-field"><label>现居地</label><input name="currentCity" value="${esc(member?.currentCity || '')}" placeholder="如：杭州"></div><div class="form-field"><label>联系电话</label><input name="phone" value="${esc(member?.phone || '')}" placeholder="可选，仅家庭成员可见"></div><div class="form-field"><label>账号角色</label><select name="role">${[['member', '普通成员'], ['elder', '长辈成员'], ['child', '儿童账号'], ['admin', '管理员']].map(([value, label]) => `<option value="${value}" ${member?.role === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>${!editing ? `<div class="form-field"><label>与谁建立关系</label><select name="relatedId"><option value="">暂不关联</option>${memberOptions(state).replace('<option value="">请选择成员</option>', '')}</select></div><div class="form-field"><label>亲属关系</label><select name="relationship"><option value="none">仅添加档案</option><option value="child">TA 的子女</option><option value="parent">TA 的父母</option><option value="spouse">TA 的配偶</option><option value="sibling">TA 的兄弟姐妹</option></select></div>` : `<div class="form-field"><label>世代编号</label><input type="number" name="generation" min="1" max="20" value="${member.generation || 1}"></div><div class="form-field"><label>配偶</label><select name="spouseId"><option value="">未设置</option>${state.members.filter(item => item.id !== member.id).map(item => `<option value="${item.id}" ${member.spouseId === item.id ? 'selected' : ''}>${esc(item.name)} · ${esc(item.relation)}</option>`).join('')}</select></div><div class="form-field full"><label>父母（可多选）</label><select name="parents" multiple size="3">${state.members.filter(item => item.id !== member.id).map(item => `<option value="${item.id}" ${selectedParents.includes(item.id) ? 'selected' : ''}>${esc(item.name)} · ${esc(item.relation)}</option>`).join('')}</select></div>`}<div class="form-field full"><label>个人简介</label><textarea name="bio" maxlength="300" placeholder="职业、爱好、性格，以及TA在这个家的样子">${esc(member?.bio || '')}</textarea></div><div class="form-field full"><label>家族故事 / 回忆录</label><textarea name="story" maxlength="2000" placeholder="记录一段值得后代知道的故事……">${esc(member?.story || '')}</textarea></div><div class="form-field full"><label>头像</label><label class="file-picker">${icon('camera')}<span>${memberAvatarDraft ? '已选择头像，可重新选择' : '上传一张家人照片（可选）'}</span><input type="file" accept="image/*" data-change="member-avatar"></label><div class="upload-previews" id="member-avatar-preview">${memberAvatarDraft ? `<img src="${esc(memberAvatarDraft)}" alt="成员头像">` : ''}</div></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">${editing ? '保存修改' : '添加到家族树'}</button></div></form>`;
}

function openMemberDetail(state, member, ctx) {
  const parents = (member.parents || []).map(id => memberById(state, id).name).filter(Boolean);
  const children = state.members.filter(item => item.parents?.includes(member.id));
  const spouse = member.spouseId ? memberById(state, member.spouseId) : null;
  const history = state.auditLogs.filter(log => log.detail?.includes(member.name) || log.detail?.includes(member.id)).slice(0, 3);
  ctx.modal(`${member.name} · 家族档案`, `<div class="member-detail-hero">${avatar(member, 'xl')}<div><h3>${esc(member.name)}</h3><p>${esc(member.relation)} · 第${member.generation}代 ${member.id === state.currentMemberId ? statusBadge('当前身份', 'orange') : ''}</p><div class="cluster" style="margin-top:8px">${statusBadge(member.role === 'admin' ? '管理员' : member.role === 'creator' ? '家庭创建者' : member.role === 'child' ? '儿童账号' : member.role === 'elder' ? '长辈成员' : '普通成员', 'green')}<span class="subtle">${calculateAge(member.birthDate)}</span></div></div></div><dl class="detail-list"><dt>出生日期</dt><dd>${member.birthDate ? formatDate(member.birthDate) : '待补充'}</dd><dt>籍贯 / 现居</dt><dd>${esc(member.birthplace || '待补充')} / ${esc(member.currentCity || '待补充')}</dd><dt>父母</dt><dd>${parents.length ? esc(parents.join('、')) : '未记录'}</dd><dt>配偶</dt><dd>${spouse ? esc(spouse.name) : '未记录'}</dd><dt>子女</dt><dd>${children.length ? esc(children.map(item => item.name).join('、')) : '未记录'}</dd><dt>联系电话</dt><dd>${esc(member.phone || '未公开')}</dd></dl><h3 style="font-size:.86rem;margin-bottom:7px">关于TA</h3><p style="font-size:.78rem">${esc(member.bio || '还没有个人简介。')}</p><div class="section-title"><h2>家族故事</h2><button class="button button-ghost button-small" data-action="edit-member" data-id="${member.id}">${icon('edit')} 补充故事</button></div><div class="story-paper">${esc(member.story || '每一段平凡的人生都值得记录。点击“补充故事”，为后代留下一份回忆。')}</div>${history.length ? `<div class="section-title"><h2>最近维护记录</h2></div>${history.map(log => `<p class="subtle">${formatDate(log.createdAt, true)} · ${esc(log.actor)} ${esc(log.action)}</p>`).join('')}` : ''}<div class="modal-actions"><button class="button button-danger button-ghost" data-action="delete-member" data-id="${member.id}" ${member.id === state.currentMemberId ? 'disabled' : ''}>删除档案</button><button class="button button-secondary" data-action="send-to-member" data-id="${member.id}">${icon('send')} 给TA留言</button><button class="button button-primary" data-action="edit-member" data-id="${member.id}">${icon('edit')} 编辑档案</button></div>`, true);
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const member = state.members.find(item => item.id === el.dataset.id);
  if (action === 'tree-zoom-in' || action === 'tree-zoom-out') {
    zoom = Math.max(.55, Math.min(1.6, zoom + (action === 'tree-zoom-in' ? .15 : -.15)));
    ctx.refresh();
    return true;
  }
  if (action === 'tree-zoom-reset') { zoom = 1; ctx.refresh(); return true; }
  if (action === 'center-me') { focusMemberId = state.currentMemberId; ctx.refresh(); return true; }
  if (action === 'toggle-generations') {
    const total = Math.max(1, ...state.members.map(member => member.generation || 1));
    collapsedAfter = collapsedAfter >= total ? Math.min(3, total) : total;
    ctx.refresh();
    return true;
  }
  if (action === 'add-member') { ctx.modal('添加一位家人', memberForm(state), true); return true; }
  if (action === 'edit-member' && member) { ctx.modal(`编辑 ${member.name} 的档案`, memberForm(state, member), true); return true; }
  if (action === 'member-detail' && member) { openMemberDetail(state, member, ctx); return true; }
  if (action === 'send-to-member' && member) {
    ctx.closeModal();
    sessionStorage.setItem('jiaquaner_directed_recipient', member.id);
    ctx.navigate('home');
    setTimeout(() => document.querySelector('[data-action="new-directed"]')?.click(), 80);
    return true;
  }
  if (action === 'delete-member' && member) {
    ctx.confirm(`删除 ${member.name} 的家族档案？`, '与其他成员的亲属关联会被移除，已发布的家庭动态和相册照片不会删除。', () => {
      ctx.commit(draft => {
        draft.members = draft.members.filter(item => item.id !== member.id);
        draft.members.forEach(item => {
          item.parents = (item.parents || []).filter(id => id !== member.id);
          if (item.spouseId === member.id) item.spouseId = null;
        });
        draft.families.forEach(family => { family.memberIds = (family.memberIds || []).filter(id => id !== member.id); });
      }, '删除家族成员', `${member.name} (${member.id})`);
      ctx.refresh();
      ctx.toast('成员档案已删除');
    });
    return true;
  }
  if (action === 'export-gedcom') {
    ctx.download(`${currentFamily(state).name}_家族树.ged`, createGEDCOM(state), 'text/plain;charset=utf-8');
    ctx.toast('GEDCOM 家族数据已导出');
    return true;
  }
  if (action === 'print-tree') { window.print(); return true; }
  return false;
}

export async function handleChange(el, ctx) {
  if (el.dataset.change === 'family-focus') { focusMemberId = el.value; ctx.refresh(); return true; }
  if (el.dataset.change === 'member-avatar') {
    const files = await ctx.readFiles(el);
    if (files[0]) {
      memberAvatarDraft = files[0].url;
      const preview = document.querySelector('#member-avatar-preview');
      if (preview) preview.innerHTML = `<img src="${esc(memberAvatarDraft)}" alt="成员头像">`;
    }
    return true;
  }
  if (el.dataset.change === 'import-gedcom') {
    const file = el.files?.[0];
    if (!file) return true;
    try {
      const text = await file.text();
      const imported = parseGEDCOM(text);
      if (!imported.length) throw new Error('没有识别到 INDI 成员记录');
      const pointerMap = {};
      ctx.commit(state => {
        imported.forEach(item => {
          const id = ctx.uid('member');
          pointerMap[item.pointer] = id;
          state.members.push({ id, name: item.name, relation: '导入成员', gender: item.gender, birthDate: item.birthDate, birthplace: item.birthplace, currentCity: '', parents: [], spouseId: null, generation: 1, color: '#9b8d7f', bio: '通过 GEDCOM 文件导入，请继续完善档案。', story: item.story, role: 'member', phone: '', status: 'active' });
        });
        imported.forEach(item => {
          const member = state.members.find(entry => entry.id === pointerMap[item.pointer]);
          member.parents = item.parents.map(pointer => pointerMap[pointer]).filter(Boolean);
          member.spouseId = pointerMap[item.spousePointers[0]] || null;
        });
        for (let pass = 0; pass < 20; pass++) {
          imported.forEach(item => {
            const member = state.members.find(entry => entry.id === pointerMap[item.pointer]);
            const parentGenerations = member.parents.map(id => state.members.find(parent => parent.id === id)?.generation || 0);
            if (parentGenerations.length) member.generation = Math.max(...parentGenerations) + 1;
          });
        }
        const family = currentFamily(state);
        family.memberIds = [...new Set([...(family.memberIds || []), ...imported.map(item => pointerMap[item.pointer])])];
      }, '导入GEDCOM家族树', `${imported.length}位成员`);
      ctx.refresh();
      ctx.toast(`已导入 ${imported.length} 位成员，请检查并完善亲属关系`);
    } catch (error) { ctx.toast(`导入失败：${error.message}`, 'error'); }
    return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  if (form.dataset.form === 'member-search') {
    directoryQuery = String(new FormData(form).get('query') || '');
    ctx.refresh();
    return true;
  }
  if (!['create-member', 'edit-member'].includes(form.dataset.form)) return false;
  const data = new FormData(form);
  const editing = form.dataset.form === 'edit-member';
  const name = String(data.get('name') || '').trim();
  if (!name) { ctx.toast('请填写家人姓名', 'warning'); return true; }
  if (editing) {
    const id = String(data.get('id'));
    ctx.commit(state => {
      const member = state.members.find(item => item.id === id);
      const oldSpouse = member.spouseId;
      Object.assign(member, { name, relation: String(data.get('relation')) || '家人', gender: String(data.get('gender')), birthDate: String(data.get('birthDate')), birthplace: String(data.get('birthplace')), currentCity: String(data.get('currentCity')), phone: String(data.get('phone')), role: String(data.get('role')), bio: String(data.get('bio')), story: String(data.get('story')), generation: Number(data.get('generation')) || member.generation, spouseId: String(data.get('spouseId')) || null, parents: data.getAll('parents').filter(parentId => parentId !== id), avatar: memberAvatarDraft });
      if (oldSpouse && oldSpouse !== member.spouseId) {
        const previous = state.members.find(item => item.id === oldSpouse);
        if (previous?.spouseId === id) previous.spouseId = null;
      }
      if (member.spouseId) {
        const spouse = state.members.find(item => item.id === member.spouseId);
        if (spouse) spouse.spouseId = id;
      }
    }, '编辑家族成员', `${name} (${id})`);
  } else {
    const id = ctx.uid('member');
    const relatedId = String(data.get('relatedId') || '');
    const relationship = String(data.get('relationship'));
    const related = ctx.state.members.find(item => item.id === relatedId);
    let generation = 1;
    let parents = [];
    let spouseId = null;
    if (related) {
      if (relationship === 'child') { generation = related.generation + 1; parents = [related.id, related.spouseId].filter(Boolean); }
      else if (relationship === 'parent') generation = Math.max(1, related.generation - 1);
      else if (relationship === 'spouse') { generation = related.generation; spouseId = related.id; }
      else if (relationship === 'sibling') { generation = related.generation; parents = [...(related.parents || [])]; }
      else generation = related.generation;
    }
    ctx.commit(state => {
      state.members.push({ id, name, relation: String(data.get('relation')) || '家人', gender: String(data.get('gender')), birthDate: String(data.get('birthDate')), birthplace: String(data.get('birthplace')), currentCity: String(data.get('currentCity')), parents, spouseId, generation, color: '#9b8d7f', avatar: memberAvatarDraft, bio: String(data.get('bio')), story: String(data.get('story')), role: String(data.get('role')), phone: String(data.get('phone')), status: 'active' });
      if (related) {
        const target = state.members.find(item => item.id === related.id);
        if (relationship === 'parent' && !target.parents.includes(id)) target.parents.push(id);
        if (relationship === 'spouse') target.spouseId = id;
      }
      const family = currentFamily(state);
      family.memberIds = [...new Set([...(family.memberIds || []), id])];
      notify(state, '系统', '家族树新增一位成员', `${name} 已加入家族档案。`, 'family', id);
    }, '添加家族成员', `${name} (${id})`);
  }
  memberAvatarDraft = '';
  ctx.closeModal();
  ctx.refresh();
  ctx.toast(editing ? '家族档案已更新' : `${name} 已加入家族树`);
  return true;
}

export function onMount() {
  const viewport = document.querySelector('#family-tree-viewport');
  if (!viewport) return;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let scrollLeft = 0;
  let scrollTop = 0;
  viewport.addEventListener('pointerdown', event => {
    if (event.target.closest('button, input, select')) return;
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
    scrollLeft = viewport.scrollLeft;
    scrollTop = viewport.scrollTop;
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    if (!dragging) return;
    viewport.scrollLeft = scrollLeft - (event.clientX - startX);
    viewport.scrollTop = scrollTop - (event.clientY - startY);
  });
  viewport.addEventListener('pointerup', () => { dragging = false; });
  if (focusMemberId) {
    const node = viewport.querySelector(`[data-tree-node="${focusMemberId}"]`);
    if (node) {
      viewport.scrollLeft = Math.max(0, node.offsetLeft - viewport.clientWidth / 2);
      viewport.scrollTop = Math.max(0, node.offsetTop - viewport.clientHeight / 3);
    }
  }
}
