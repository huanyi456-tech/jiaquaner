import { esc, icon, avatar, memberById, memberOptions, currentMember, formatDate, relativeTime, statusBadge, emptyState, pageHeading, notify } from '../ui.js';

const TYPES = ['全部', '任务', '活动', '互动', '系统', '纪念日', '心愿', '奖励'];
let noticeType = '全部';
let onlyUnread = false;
let recorder = null;
let chunks = [];

function noticeTargetLabel(state, notice) {
  const member = notice.targetId ? state.members.find(item => item.id === notice.targetId) : null;
  return member ? member.name : '';
}

function noticeIcon(type) {
  return { 任务: 'check-square', 活动: 'calendar', 互动: 'message', 系统: 'bell', 纪念日: 'heart', 心愿: 'sparkles', 奖励: 'award' }[type] || 'bell';
}

function visibleChat(state) {
  return state.chatMessages.filter(message => {
    if (!message.recipientId) return true;
    return message.senderId === state.currentMemberId || message.recipientId === state.currentMemberId;
  });
}

export function render(state) {
  const me = currentMember(state);
  const notices = state.notifications.filter(notice => (noticeType === '全部' || notice.type === noticeType) && (!onlyUnread || !notice.read));
  const unread = state.notifications.filter(notice => !notice.read).length;
  const chat = visibleChat(state);
  return `<section class="messages-page">${pageHeading('MESSAGE CENTER', '家里的大小事，都不会错过', '任务提醒、活动邀请、家人的留言都会汇总在这里。站内消息无需授权即可查看。', `<button class="button button-secondary" data-action="notice-read-all">${icon('check')} 全部标为已读</button>`)}
    <div class="message-layout">
      <div class="card message-list">
        <div class="card-header"><div><h2>通知</h2><p>${unread ? `${unread} 条未读` : '全部已读'}</p></div>${statusBadge(`${state.notifications.length} 条`, 'neutral')}</div>
        <div class="toolbar" style="margin:0;border-bottom:1px solid var(--line)"><div class="filter-tabs" style="margin:0;flex:1">${TYPES.map(type => `<button class="${noticeType === type ? 'active' : ''}" data-action="notice-filter" data-filter="${type}">${type}</button>`).join('')}</div><label class="checkbox-line"><input type="checkbox" data-change="notice-unread" ${onlyUnread ? 'checked' : ''}>只看未读</label></div>
        ${notices.length ? notices.map(notice => `<div class="message-item ${notice.read ? '' : 'unread'}"><span class="message-icon">${icon(noticeIcon(notice.type))}</span><button class="message-content" style="border:0;background:none;padding:0;text-align:left" data-action="notice-open" data-id="${notice.id}"><strong>${esc(notice.title)} ${notice.priority === 'high' ? statusBadge('重要', 'danger') : ''}</strong><p>${esc(notice.content)}</p><time>${esc(notice.type)} · ${relativeTime(notice.createdAt)}${noticeTargetLabel(state, notice) ? ` · ${esc(noticeTargetLabel(state, notice))}` : ''}</time></button><button class="icon-button" data-action="notice-delete" data-id="${notice.id}" aria-label="删除通知">${icon('x')}</button></div>`).join('') : emptyState('暂时没有通知', onlyUnread ? '所有通知都已经读过了。' : '家人有新动态时会出现在这里。')}
      </div>
      <div class="card chat-card">
        <div class="card-header"><div><h2>家庭群聊</h2><p>${chat.length} 条消息 · 仅家庭成员可见</p></div><span class="cluster">${[...new Set(chat.slice(-6).map(item => item.senderId))].map(id => avatar(memberById(state, id), 'xs')).join('')}</span></div>
        <div class="chat-messages" id="chat-messages">${chat.map(message => {
          const sender = memberById(state, message.senderId);
          const mine = message.senderId === me.id;
          const recipient = message.recipientId ? memberById(state, message.recipientId) : null;
          return `<div class="chat-message ${mine ? 'mine' : ''}">${avatar(sender, 'xs')}<div class="chat-bubble">${recipient ? `<span class="chat-target">${icon('send')} 定向给 ${esc(recipient.name)}</span>` : ''}<strong>${esc(sender.name)}${mine ? '（我）' : ''}</strong>${message.type === 'audio' ? `<audio src="${esc(message.audioUrl)}" controls preload="metadata" style="max-width:100%"></audio>` : esc(message.content)}<time>${relativeTime(message.createdAt)}</time></div></div>`;
        }).join('') || emptyState('群聊还很安静', '发出第一句话，问问家人今天过得怎么样。')}</div>
        <form class="chat-form" data-form="chat-send"><div class="chat-options"><select class="select" name="recipientId" aria-label="发送对象"><option value="">发给全家人</option>${memberOptions(state).replace('<option value="">请选择成员</option>', '')}</select><span class="subtle">定向消息只有对方和你可见</span></div><div class="chat-input-row"><input name="content" maxlength="300" placeholder="说点什么……" aria-label="输入消息"><button type="button" class="icon-button" data-action="chat-record" aria-label="录制语音">${icon('mic')}</button><button type="submit" class="button button-primary" style="border-radius:20px">${icon('send')} 发送</button></div></form>
      </div>
    </div>
    <div class="notice-banner" style="margin-top:18px">${icon('shield')}<span>站内通知和群聊保存在当前浏览器，不连接微信订阅消息。若需要家人真实收到推送，需要在 Web 端接入外部消息服务并完成授权。</span></div>
  </section>`;
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const notice = state.notifications.find(item => item.id === el.dataset.id);
  if (action === 'notice-filter') { noticeType = el.dataset.filter; ctx.refresh(); return true; }
  if (action === 'notice-read-all') {
    const unread = state.notifications.filter(item => !item.read).length;
    if (!unread) { ctx.toast('没有未读通知', 'warning'); return true; }
    ctx.commit(draft => { draft.notifications.forEach(item => { item.read = true; }); }, '全部通知标为已读', `${unread}条`);
    ctx.refresh(); ctx.toast('已全部标为已读'); return true;
  }
  if (!notice) return false;
  if (action === 'notice-delete') {
    ctx.commit(draft => { draft.notifications = draft.notifications.filter(item => item.id !== notice.id); }, '删除通知', notice.title);
    ctx.refresh(); return true;
  }
  if (action === 'notice-open') {
    ctx.commit(draft => { const target = draft.notifications.find(item => item.id === notice.id); if (target) target.read = true; }, '阅读通知', notice.title);
    if (notice.target) {
      ctx.navigate(notice.target);
      ctx.toast(`已跳转到对应页面：${notice.title}`);
    } else {
      ctx.refresh();
      ctx.toast(notice.content, 'success');
    }
    return true;
  }
  if (action === 'chat-record') {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { ctx.toast('当前浏览器不支持录音，可以先发送文字', 'warning'); return true; }
    if (recorder) { recorder.stop(); return true; }
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        chunks = [];
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onload = () => {
            ctx.commit(draft => { draft.chatMessages.push({ id: ctx.uid('msg'), senderId: draft.currentMemberId, content: '语音留言', createdAt: new Date().toISOString(), type: 'audio', audioUrl: reader.result }); }, '发送语音留言', '群聊');
            stream.getTracks().forEach(track => track.stop());
            recorder = null;
            ctx.refresh();
            ctx.toast('语音留言已发送');
          };
          reader.readAsDataURL(blob);
        };
        recorder.start();
        ctx.toast('正在录音，再次点击麦克风结束', 'warning');
      } catch { ctx.toast('未获得麦克风权限，无法录音', 'error'); }
    })();
    return true;
  }
  return false;
}

export async function handleChange(el, ctx) {
  if (el.dataset.change === 'notice-unread') { onlyUnread = el.checked; ctx.refresh(); return true; }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'chat-send') {
    const content = String(data.get('content') || '').trim();
    if (!content) { ctx.toast('请先输入消息内容', 'warning'); return true; }
    const recipientId = String(data.get('recipientId') || '');
    ctx.commit(state => {
      state.chatMessages.push({ id: ctx.uid('msg'), senderId: state.currentMemberId, content, createdAt: new Date().toISOString(), type: 'text', recipientId: recipientId || '' });
      if (recipientId) notify(state, '互动', '你收到一条定向留言', `${currentMember(state).name}：${content.slice(0, 40)}`, 'messages', '');
    }, recipientId ? '发送定向留言' : '发送群聊消息', content.slice(0, 40));
    ctx.refresh();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { const box = document.querySelector('#chat-messages'); if (box) box.scrollTop = box.scrollHeight; });
    ctx.toast('消息已发送');
    return true;
  }
  return false;
}

export function onMount() {
  const box = document.querySelector('#chat-messages');
  if (box) box.scrollTop = box.scrollHeight;
}
