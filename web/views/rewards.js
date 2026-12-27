import { esc, icon, avatar, memberById, currentMember, formatDate, relativeTime, statusBadge, emptyState, pageHeading, addPoints, notify, getLevel, getAccount } from '../ui.js';

const REWARD_CATEGORIES = ['家庭活动', '亲子特权', '学习奖励', '小心愿', '其他'];

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function rewardCard(state, reward) {
  const account = state.pointAccounts.find(item => item.memberId === state.currentMemberId);
  const affordable = (account?.balance || 0) >= reward.cost;
  return `<article class="reward-card card"><div class="reward-icon">${icon('award')}</div><div class="cluster space-between">${statusBadge(reward.category, 'neutral')}${reward.stock > 0 ? statusBadge(`剩 ${reward.stock}`, 'green') : statusBadge('已兑完', 'danger')}</div><h3>${esc(reward.title)}</h3><p>${esc(reward.description)}</p><div class="reward-card-footer"><span class="points-pill">${reward.cost} 积分</span><button class="button ${affordable && reward.stock > 0 ? 'button-primary' : 'button-secondary'} button-small" data-action="reward-redeem" data-id="${reward.id}" ${affordable && reward.stock > 0 ? '' : 'disabled'}>兑换</button></div></article>`;
}

export function render(state) {
  const me = currentMember(state);
  const account = getAccount(state, me.id);
  const level = getLevel(account.balance);
  const checkins = state.checkins?.[me.id] || [];
  const checkedToday = checkins.includes(todayKey());
  const ranked = [...state.pointAccounts].sort((a, b) => b.balance - a.balance);
  const pendingRedemptions = state.redemptions.filter(item => item.status === 'pending');
  const activeRewards = state.rewards.filter(reward => reward.status === 'active');
  const logs = state.pointLogs.filter(log => log.memberId === me.id).slice(0, 10);
  const topMember = ranked[0] ? memberById(state, ranked[0].memberId) : null;
  const canAudit = ['creator', 'admin'].includes(me.role);
  return `<section class="rewards-page">${pageHeading('POINTS & REWARDS', '把成长，攒成看得见的积分', '完成任务、坚持习惯、陪伴家人都会获得积分。积分可以兑换奖励，也可以支持心愿。', `<button class="button button-secondary" data-action="reward-new">${icon('plus')} 添加奖励</button>`)}
    <div class="points-hero card"><div class="points-balance"><span class="eyebrow">${esc(me.name)} 的积分账户</span><strong>${account.balance}</strong><span>${level.title} · 距离下一等级还差 ${Math.max(0, level.next - level.current)} 积分</span><div class="progress" style="margin-top:10px;max-width:320px"><span style="width:${Math.round(level.current / level.next * 100)}%"></span></div></div><div class="cluster" style="gap:16px"><div class="level-medal"><div><strong>Lv.${level.level}</strong><small>${level.title}</small></div></div><button class="button ${checkedToday ? 'button-secondary' : 'button-primary'}" data-action="rewards-checkin" ${checkedToday ? 'disabled' : ''}>${icon(checkedToday ? 'check' : 'star')} ${checkedToday ? '今日已签到' : '每日签到 +5'}</button></div></div>
    <div class="content-sidebar"><div>
      <div class="section-title"><div><h2>奖励兑换</h2><p>用积分兑换家人都认可的奖励</p></div></div>
      ${activeRewards.length ? `<div class="reward-grid">${activeRewards.map(reward => rewardCard(state, reward)).join('')}</div>` : emptyState('还没有可兑换的奖励', '家长可以先添加一些奖励项目。', '<button class="button button-primary" data-action="reward-new">添加奖励</button>')}
      ${canAudit && pendingRedemptions.length ? `<div class="section-title"><div><h2>待审批的兑换</h2><p>儿童账号消费需要家长确认</p></div></div><div class="card">${pendingRedemptions.map(item => { const reward = state.rewards.find(reward => reward.id === item.rewardId); const member = memberById(state, item.memberId); return `<div class="setting-row"><div class="member-line">${avatar(member, 'sm')}<span><strong>${esc(member.name)}</strong><small>兑换「${esc(reward?.title || '已下架奖励')}」· ${item.cost} 积分</small></span></div><button class="button button-secondary button-small" data-action="redemption-reject" data-id="${item.id}">拒绝</button><button class="button button-primary button-small" data-action="redemption-approve" data-id="${item.id}">批准</button></div>`; }).join('')}</div>` : ''}
      <div class="section-title"><div><h2>我的积分明细</h2><p>最近的积分变化</p></div></div>
      <div class="card points-log">${logs.length ? logs.map(log => `<div class="points-log-item"><span class="setting-icon">${icon(log.amount > 0 ? 'star' : 'award')}</span><div><strong>${esc(log.type)}</strong><small>${esc(log.note)} · ${relativeTime(log.createdAt)}</small></div><span class="points-amount ${log.amount < 0 ? 'negative' : ''}">${log.amount > 0 ? '+' : ''}${log.amount}</span></div>`).join('') : '<p class="subtle" style="padding:16px">还没有积分记录，完成一个任务试试。</p>'}</div>
    </div><aside class="sticky-sidebar">
      <section class="side-widget card"><h3>${icon('bar-chart')} 家庭积分榜</h3><div class="rank-list">${ranked.map((item, index) => { const member = memberById(state, item.memberId); return `<div class="rank-item"><span class="rank-number">${index + 1}</span>${avatar(member, 'sm')}<div><strong>${esc(member.name)}${member.id === me.id ? ' · 我' : ''}</strong><small>Lv.${getLevel(item.balance).level} ${getLevel(item.balance).title}</small></div><span class="rank-points">${item.balance}</span></div>`; }).join('')}</div></section>
      <section class="side-widget card"><h3>${icon('award')} 家庭颁奖典礼</h3><p>根据当前积分自动生成，每月给自己一次正式的肯定。</p>${topMember ? `<div class="birthday-item" style="margin-top:10px">${avatar(topMember, 'sm')}<div><strong>本期家庭之星</strong><small>${esc(topMember.name)} · ${ranked[0].balance} 积分</small></div></div>` : ''}<div class="birthday-item">${icon('heart')}<div><strong>最暖心成员</strong><small>${esc(memberById(state, state.wishes.reduce((best, wish) => wish.helpers.length > (state.wishes.find(item => item.id === best)?.helpers.length || 0) ? wish.id : best, '')?.authorId || me.id).name)} 发起的心愿获得最多助力</small></div></div><button class="button button-ghost button-small button-block" data-action="awards-announce">${icon('send')} 在群里公布颁奖</button></section>
      <section class="side-widget card"><h3>${icon('star')} 积分规则</h3><p>每日签到 +5 · 完成任务 +10~50 · 收到点赞 +1 · 心愿达成 +10 · 补打卡 -10</p></section>
    </aside></div>
  </section>`;
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const me = currentMember(state);
  if (action === 'rewards-checkin') {
    const key = todayKey();
    const list = state.checkins?.[me.id] || [];
    if (list.includes(key)) { ctx.toast('今天已经签到过了', 'warning'); return true; }
    ctx.commit(draft => {
      draft.checkins ||= {};
      draft.checkins[me.id] ||= [];
      draft.checkins[me.id].push(key);
      addPoints(draft, me.id, 5, '每日签到', '每日签到 +5');
    }, '每日签到', me.name);
    ctx.refresh(); ctx.toast('签到成功，+5 积分'); return true;
  }
  if (action === 'reward-new') {
    ctx.modal('添加奖励项目', `<form data-form="create-reward"><div class="form-grid"><div class="form-field full"><label>奖励名称 <span class="required">*</span></label><input name="title" required maxlength="30" placeholder="如：周末去游乐园"></div><div class="form-field full"><label>奖励说明</label><textarea name="description" maxlength="200" placeholder="说明兑换规则与使用方式"></textarea></div><div class="form-field"><label>所需积分</label><input type="number" name="cost" min="1" max="5000" value="100"></div><div class="form-field"><label>可兑换次数</label><input type="number" name="stock" min="1" max="99" value="5"></div><div class="form-field full"><label>分类</label><select name="category">${REWARD_CATEGORIES.map(item => `<option>${item}</option>`).join('')}</select></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">添加奖励</button></div></form>`);
    return true;
  }
  if (action === 'reward-redeem') {
    const reward = state.rewards.find(item => item.id === el.dataset.id);
    if (!reward) return true;
    const account = getAccount(state, me.id);
    if (reward.stock <= 0) { ctx.toast('这个奖励已经兑完了', 'warning'); return true; }
    if (account.balance < reward.cost) { ctx.toast('积分不足，先完成任务攒积分吧', 'warning'); return true; }
    const needsApproval = me.role === 'child';
    ctx.confirm(needsApproval ? '提交兑换申请？' : '确认兑换这个奖励？', needsApproval ? `儿童账号需要家长审批，申请后不立即扣积分。` : `将扣除 ${reward.cost} 积分兑换「${reward.title}」。`, () => {
      ctx.commit(draft => {
        const target = draft.rewards.find(item => item.id === reward.id);
        const memberAccount = getAccount(draft, me.id);
        const redemption = { id: ctx.uid('redemption'), rewardId: reward.id, memberId: me.id, cost: reward.cost, status: needsApproval ? 'pending' : 'approved', createdAt: new Date().toISOString() };
        draft.redemptions.unshift(redemption);
        if (!needsApproval) {
          addPoints(draft, me.id, -reward.cost, '奖励兑换', target.title);
          target.stock = Math.max(0, target.stock - 1);
          notify(draft, '奖励', '奖励兑换成功', `${me.name} 兑换了「${target.title}」，剩余积分 ${memberAccount.balance}。`, 'rewards', target.id);
        } else {
          notify(draft, '奖励', '有一条兑换申请等待审批', `${me.name} 申请兑换「${target.title}」，需要 ${reward.cost} 积分。`, 'rewards', target.id);
        }
      }, needsApproval ? '提交奖励兑换申请' : '兑换奖励', reward.title);
      ctx.refresh();
      ctx.toast(needsApproval ? '已提交，等待家长审批' : '兑换成功');
      return true;
    });
    return true;
  }
  if (action === 'reward-toggle') {
    const reward = state.rewards.find(item => item.id === el.dataset.id);
    if (!reward) return true;
    ctx.commit(draft => {
      const target = draft.rewards.find(item => item.id === reward.id);
      target.status = target.status === 'active' ? 'inactive' : 'active';
    }, '调整奖励上架状态', reward.title);
    ctx.refresh(); ctx.toast('奖励状态已更新'); return true;
  }
  if (action === 'reward-delete') {
    const reward = state.rewards.find(item => item.id === el.dataset.id);
    if (!reward) return true;
    ctx.confirm('删除这个奖励？', '已提交的兑换记录会保留。', () => {
      ctx.commit(draft => { draft.rewards = draft.rewards.filter(item => item.id !== reward.id); }, '删除奖励', reward.title);
      ctx.refresh(); ctx.toast('奖励已删除');
    });
    return true;
  }
  if (action === 'redemption-approve' || action === 'redemption-reject') {
    const redemption = state.redemptions.find(item => item.id === el.dataset.id);
    if (!redemption) return true;
    if (!['creator', 'admin'].includes(me.role)) { ctx.toast('只有家庭创建者或管理员可以审批', 'warning'); return true; }
    const reward = state.rewards.find(item => item.id === redemption.rewardId);
    ctx.commit(draft => {
      const target = draft.redemptions.find(item => item.id === redemption.id);
      const member = memberById(state, redemption.memberId);
      if (action === 'redemption-approve') {
        const account = getAccount(draft, redemption.memberId);
        if (account.balance < redemption.cost) {
          target.status = 'rejected';
          notify(draft, '奖励', '兑换申请未通过', `${member.name} 的积分不足，申请已关闭。`, 'rewards', target.id);
          return;
        }
        target.status = 'approved';
        addPoints(draft, redemption.memberId, -redemption.cost, '奖励兑换', reward?.title || '奖励');
        const item = draft.rewards.find(entry => entry.id === redemption.rewardId);
        if (item) item.stock = Math.max(0, item.stock - 1);
        notify(draft, '奖励', '兑换申请已通过', `你兑换的「${reward?.title || '奖励'}」已通过，扣除 ${redemption.cost} 积分。`, 'rewards', target.id);
      } else {
        target.status = 'rejected';
        notify(draft, '奖励', '兑换申请被拒绝', `「${reward?.title || '奖励'}」的兑换申请未通过，积分未扣除。`, 'rewards', target.id);
      }
    }, action === 'redemption-approve' ? '批准奖励兑换' : '拒绝奖励兑换', reward?.title || '');
    ctx.refresh(); ctx.toast(action === 'redemption-approve' ? '已批准并扣除积分' : '已拒绝申请'); return true;
  }
  if (action === 'awards-announce') {
    const ranked = [...state.pointAccounts].sort((a, b) => b.balance - a.balance);
    const star = ranked[0] ? memberById(state, ranked[0].memberId) : null;
    ctx.commit(draft => {
      notify(draft, '系统', '本期家庭颁奖典礼', `本期的家庭之星是 ${star?.name || '大家'}，感谢每一位家人的付出。`, 'rewards', '');
    }, '公布家庭颁奖', star?.name || '');
    ctx.toast('颁奖消息已发到消息中心'); return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'create-reward') {
    const title = String(data.get('title') || '').trim();
    if (!title) return true;
    ctx.commit(state => {
      state.rewards.unshift({ id: ctx.uid('reward'), title, description: String(data.get('description') || ''), cost: Number(data.get('cost')) || 1, stock: Number(data.get('stock')) || 1, category: String(data.get('category')), status: 'active' });
    }, '添加奖励项目', title);
    ctx.closeModal(); ctx.refresh(); ctx.toast('奖励已添加'); return true;
  }
  return false;
}
