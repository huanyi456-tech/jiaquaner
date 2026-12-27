import { esc, icon, avatar, memberById, memberOptions, currentMember, currentFamily, relativeTime, formatDate, statusBadge, mediaGrid, pageHeading, emptyState, addPoints, notify } from '../ui.js';

let feedFilter = 'all';
let draftMedia = [];
const openComments = new Set();
const openReactions = new Set();

const reactionMeta = {
  hug: { label: '抱抱', icon: 'users' },
  flower: { label: '送花', icon: 'leaf' },
  heart: { label: '比心', icon: 'heart' },
  clap: { label: '鼓掌', icon: 'award' }
};

function canView(post, memberId, role = 'member') {
  if (post.status === 'removed') return false;
  if (post.status === 'pending_review' && post.authorId !== memberId && !['creator', 'admin'].includes(role)) return false;
  if (post.visibility === 'private') return post.authorId === memberId;
  if (post.visibility === 'specific') return post.authorId === memberId || post.recipientIds?.includes(memberId);
  return true;
}

function nextBirthday(member) {
  if (!member.birthDate) return null;
  const now = new Date();
  const birth = new Date(member.birthDate);
  const next = new Date(now.getFullYear(), birth.getMonth(), birth.getDate());
  if (next < new Date(now.getFullYear(), now.getMonth(), now.getDate())) next.setFullYear(now.getFullYear() + 1);
  const days = Math.ceil((next - now) / 86400000);
  return { days, date: next };
}

function postCard(state, post) {
  const currentId = state.currentMemberId;
  const author = memberById(state, post.authorId);
  const liked = post.likes.includes(currentId);
  const saved = post.savedBy?.includes(currentId);
  const commentsOpen = openComments.has(post.id);
  const reactionsOpen = openReactions.has(post.id);
  const comments = post.comments || [];
  const rootComments = comments.filter(comment => !comment.parentId);
  const commentHTML = comment => {
    const commenter = memberById(state, comment.authorId);
    const replies = comments.filter(item => item.parentId === comment.id);
    return `<div class="comment ${comment.parentId ? 'comment-reply' : ''}">${avatar(commenter, 'xs')}<div class="comment-bubble"><strong>${esc(commenter.name)}</strong>${esc(comment.content)}<time>${relativeTime(comment.createdAt)} · <button class="button-ghost" data-action="reply-comment" data-post-id="${post.id}" data-id="${comment.id}">回复</button></time></div></div>${replies.map(commentHTML).join('')}`;
  };
  const reactionCount = Object.values(post.reactions || {}).reduce((sum, ids) => sum + ids.length, 0);
  return `<article class="post-card card ${post.type === 'elder' ? 'elder-post' : ''} ${post.pinned ? 'pinned' : ''}" id="post-${post.id}">
    <div class="post-head">${avatar(author, 'md')}<div class="member-line"><span><strong>${esc(author.name)} <span class="subtle">· ${esc(author.relation)}</span></strong><time>${formatDate(post.createdAt, true)} · ${post.visibility === 'private' ? '仅自己可见' : post.visibility === 'specific' ? '定向留言' : '全家可见'}</time></span></div>${post.pinned ? statusBadge('置顶', 'orange') : ''}${post.status === 'pending_review' ? statusBadge('待家长审核', 'yellow') : ''}${post.authorId === currentId || ['creator', 'admin'].includes(currentMember(state).role) ? `<button class="icon-button" data-action="post-menu" data-id="${post.id}" aria-label="动态管理">${icon('more')}</button>` : ''}</div>
    ${post.topic ? `<span class="post-topic">${esc(post.topic)}</span>` : ''}
    ${post.type === 'elder' || post.visibility === 'specific' ? `<div class="post-recipients">${icon('send')}<span>写给 ${post.recipientIds?.length ? post.recipientIds.map(id => esc(memberById(state, id).name)).join('、') : '全家人'}</span></div>` : ''}
    <div class="post-content">${esc(post.content)}</div>
    ${mediaGrid(post.media || [])}
    <div class="post-stats"><span>${post.likes.length} 人点赞</span><span>${reactionCount} 份情感回应</span><span>${comments.length} 条评论</span></div>
    <div class="post-actions"><button class="${liked ? 'active' : ''}" data-action="toggle-like" data-id="${post.id}">${icon('heart')}<span>${liked ? '已点赞' : '点赞'}</span></button><button class="${reactionsOpen ? 'active' : ''}" data-action="toggle-reactions" data-id="${post.id}">${icon('sparkles')}<span>送温暖</span></button><button data-action="toggle-comments" data-id="${post.id}">${icon('message')}<span>评论</span></button><button class="${saved ? 'active' : ''}" data-action="toggle-save" data-id="${post.id}">${icon('bookmark')}<span>${saved ? '已收藏' : '收藏'}</span></button></div>
    ${reactionsOpen ? `<div class="reaction-panel">${Object.entries(reactionMeta).map(([key, meta]) => `<button class="${post.reactions?.[key]?.includes(currentId) ? 'active' : ''}" data-action="react-post" data-id="${post.id}" data-reaction="${key}">${icon(meta.icon)} ${meta.label} ${post.reactions?.[key]?.length || ''}</button>`).join('')}</div>` : ''}
    ${commentsOpen ? `<div class="comments">${rootComments.length ? rootComments.map(commentHTML).join('') : '<p class="subtle">还没有评论，来说句暖心的话吧。</p>'}<form class="comment-form" data-form="post-comment"><input type="hidden" name="postId" value="${post.id}"><input name="content" maxlength="200" required placeholder="回复 ${esc(author.name)}……" aria-label="发表评论"><button class="button button-primary" type="submit" aria-label="发送评论">${icon('send')}</button></form></div>` : ''}
  </article>`;
}

export function render(state) {
  const me = currentMember(state);
  const family = currentFamily(state);
  const allPosts = state.posts.filter(post => canView(post, me.id, me.role)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || new Date(b.createdAt) - new Date(a.createdAt));
  const posts = allPosts.filter(post => {
    if (feedFilter === 'saved') return post.savedBy?.includes(me.id);
    if (feedFilter === 'image') return post.media?.some(item => item.type === 'image');
    return feedFilter === 'all' || post.type === feedFilter;
  });
  const now = new Date();
  const memory = allPosts.find(post => {
    const date = new Date(post.createdAt);
    return date.getFullYear() < now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
  });
  const myTasks = state.tasks.filter(task => task.assigneeId === me.id && task.status !== 'completed').slice(0, 3);
  const upcoming = state.activities.filter(item => new Date(item.dateTime) >= now).sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime))[0];
  const birthdays = state.members.map(member => ({ member, birthday: nextBirthday(member) })).filter(item => item.birthday && item.birthday.days <= 45).sort((a, b) => a.birthday.days - b.birthday.days).slice(0, 3);
  const interactions = state.posts.reduce((sum, post) => sum + post.likes.length + post.comments.length, 0);
  const temperature = Math.min(99, 68 + interactions % 30);
  const hour = now.getHours();
  const greeting = hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  return `<section class="home-page">
    <div class="home-welcome card"><div><span class="eyebrow">${now.getMonth() + 1}月${now.getDate()}日 · ${esc(family.name)}</span><h1>${greeting}，${esc(me.name)}</h1><p>家不是时时刻刻在一起，而是始终彼此惦记。</p></div><div class="family-temperature"><div><span>今日家庭温度</span><strong>${temperature}°</strong></div><div class="temperature-hearts">温暖 · 相伴 · 惦念</div></div></div>
    <div class="quick-actions"><button class="quick-action" data-action="new-post">${icon('edit')}<span>记录家庭日常</span>${icon('chevron-right')}</button><button class="quick-action" data-action="new-directed">${icon('send')}<span>给家人留句话</span>${icon('chevron-right')}</button><button class="quick-action" data-route="activities">${icon('calendar')}<span>组织一次相聚</span>${icon('chevron-right')}</button><button class="quick-action" data-route="albums">${icon('camera')}<span>珍藏家庭照片</span>${icon('chevron-right')}</button></div>
    ${memory ? `<div class="memory-banner card">${icon('clock')}<div><h3>那年今日 · 记忆被轻轻翻开</h3><p>${new Date(memory.createdAt).getFullYear()}年的今天，${esc(memberById(state, memory.authorId).name)}记录了「${esc(memory.topic || '家庭时光')}」。</p></div><button class="button button-secondary button-small" data-action="show-memory">看看回忆</button></div>` : ''}
    <div class="content-sidebar"><div class="feed-column"><div class="post-composer card">${avatar(me, 'md')}<button data-action="new-post">今天家里有什么新鲜事？</button><div class="composer-icon-buttons"><button class="icon-button" data-action="new-post" aria-label="发布图片">${icon('image')}</button><button class="icon-button" data-action="new-directed" aria-label="定向留言">${icon('mic')}</button></div></div>
      <div class="feed-filters">${[['all', '全部'], ['elder', '长辈的话'], ['image', '照片'], ['memory', '回忆'], ['saved', '我的收藏']].map(([id, label]) => `<button class="${feedFilter === id ? 'active' : ''}" data-action="filter-feed" data-filter="${id}">${label}</button>`).join('')}</div>
      <div id="family-feed">${posts.length ? posts.map(post => postCard(state, post)).join('') : emptyState('这里还很安静', feedFilter === 'saved' ? '收藏一条想反复看看的家庭动态吧。' : '写下第一句话，开启家里的温暖时光。', '<button class="button button-primary" data-action="new-post">发布动态</button>')}</div>
    </div><aside class="sticky-sidebar"><section class="side-widget card"><h3>${icon('calendar')}即将到来的相聚</h3>${upcoming ? `<div class="mini-activity"><div><strong>${esc(upcoming.title)}</strong><small>${formatDate(upcoming.dateTime, true)}</small><small>${esc(upcoming.location)}</small></div><button class="icon-button" data-route="activities">${icon('chevron-right')}</button></div><div class="cluster" style="margin-top:10px"><span class="avatar-stack">${upcoming.participants.slice(0, 4).map(item => avatar(memberById(state, item.memberId), 'xs')).join('')}</span><span class="subtle">${upcoming.participants.reduce((sum, item) => sum + Number(item.count || 1), 0)} 人参加</span></div>` : '<p>还没有近期活动，发起一次家庭相聚吧。</p>'}</section>
      <section class="side-widget card"><h3>${icon('check-square')}我的待办</h3>${myTasks.length ? myTasks.map(task => `<div class="mini-task"><div><strong>${esc(task.title)}</strong><small>${task.status === 'review' ? '等待审核' : `${formatDate(task.dueDate)} 截止`} · ${task.points}积分</small></div><button class="icon-button" data-route="tasks">${icon('chevron-right')}</button></div>`).join('') : '<p>任务都完成了，去陪陪家人吧。</p>'}</section>
      <section class="side-widget card"><h3>${icon('heart')}家人的生日</h3>${birthdays.length ? birthdays.map(({ member, birthday }) => `<div class="birthday-item">${avatar(member, 'sm')}<div><strong>${esc(member.name)} · ${esc(member.relation)}</strong><small>${birthday.days === 0 ? '今天生日，记得送上祝福' : `${birthday.days}天后 · ${birthday.date.getMonth() + 1}月${birthday.date.getDate()}日`}</small></div></div>`).join('') : '<p>近期没有家人生日。</p>'}<button class="button button-ghost button-small button-block" data-route="toolbox">查看家庭日历 ${icon('arrow-right')}</button></section>
    </aside></div>
  </section>`;
}

export function handleAction(action, el, ctx) {
  const state = ctx.state;
  const post = state.posts.find(item => item.id === el.dataset.id);
  if (action === 'new-post' || action === 'new-directed') {
    const directed = action === 'new-directed';
    draftMedia = [];
    const me = currentMember(state);
    const recipients = directed ? '<option value="all">全家人</option>' : '';
    const preferredRecipient = directed ? sessionStorage.getItem('jiaquaner_directed_recipient') || '' : '';
    if (directed) sessionStorage.removeItem('jiaquaner_directed_recipient');
    ctx.modal(directed ? '给家人留句话' : '记录家庭日常', `<form data-form="create-post"><div class="form-grid"><div class="form-field full"><label>${directed ? '想对TA说的话' : '记录这一刻'} <span class="required">*</span></label><textarea name="content" required maxlength="500" placeholder="${directed ? '把惦念和嘱咐写下来，只有指定的家人能看到……' : '分享家里的新鲜事，也可以用 @家人姓名 提及家人……'}"></textarea><small>最多500字；内容保存在当前浏览器。</small></div><div class="form-field"><label>动态分类</label><select name="topic"><option>${directed ? '长辈的话' : '家庭日常'}</option><option>家的味道</option><option>成长记录</option><option>长辈的话</option><option>家庭合影</option><option>那年今日</option></select></div><div class="form-field"><label>可见范围</label><select name="visibility" data-change="post-visibility"><option value="family">全家可见</option><option value="specific" ${directed ? 'selected' : ''}>指定成员可见</option><option value="private">仅自己可见</option></select></div><div class="form-field full recipient-select-wrap" ${directed ? '' : 'hidden'}><label>接收家人（可多选）</label><select name="recipientIds" multiple size="4">${recipients}${memberOptions(state, preferredRecipient)}</select><small>电脑可按 Ctrl / Command 多选。</small></div><div class="form-field full"><label>照片或短视频（最多9个）</label><label class="file-picker">${icon('camera')}<span>选择照片或60秒内短视频，单个文件不超过12MB</span><input type="file" accept="image/*,video/*" multiple data-change="post-media"></label><div class="upload-previews" id="post-upload-previews"></div></div></div><input type="hidden" name="directed" value="${directed || me.role === 'elder' ? '1' : ''}"><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button type="submit" class="button button-primary">${icon('send')} ${directed ? '发送留言' : '发布动态'}</button></div></form>`, true);
    return true;
  }
  if (action === 'filter-feed') { feedFilter = el.dataset.filter; ctx.refresh(); return true; }
  if (action === 'show-memory') { feedFilter = 'memory'; ctx.refresh(); return true; }
  if (!post) return false;
  if (action === 'toggle-like') {
    ctx.commit(draft => {
      const target = draft.posts.find(item => item.id === post.id);
      const index = target.likes.indexOf(state.currentMemberId);
      if (index >= 0) target.likes.splice(index, 1);
      else {
        target.likes.push(state.currentMemberId);
        if (target.authorId !== state.currentMemberId) {
          target.likeRewardedBy ||= [];
          if (!target.likeRewardedBy.includes(state.currentMemberId)) {
            addPoints(draft, target.authorId, 1, '家庭互动', '动态收到家人点赞');
            target.likeRewardedBy.push(state.currentMemberId);
          }
          notify(draft, '互动', '你的动态收到点赞', `${currentMember(state).name} 点赞了你的动态。`, 'home', target.id);
        }
      }
    }, '点赞动态', post.id);
    ctx.refresh();
    return true;
  }
  if (action === 'toggle-comments') {
    openComments.has(post.id) ? openComments.delete(post.id) : openComments.add(post.id);
    ctx.refresh();
    return true;
  }
  if (action === 'toggle-reactions') {
    openReactions.has(post.id) ? openReactions.delete(post.id) : openReactions.add(post.id);
    ctx.refresh();
    return true;
  }
  if (action === 'react-post') {
    const key = el.dataset.reaction;
    ctx.commit(draft => {
      const target = draft.posts.find(item => item.id === post.id);
      target.reactions ||= {};
      target.reactions[key] ||= [];
      const ids = target.reactions[key];
      const index = ids.indexOf(state.currentMemberId);
      index >= 0 ? ids.splice(index, 1) : ids.push(state.currentMemberId);
    }, '情感回应', `${reactionMeta[key].label} · ${post.id}`);
    ctx.refresh();
    return true;
  }
  if (action === 'toggle-save') {
    ctx.commit(draft => {
      const target = draft.posts.find(item => item.id === post.id);
      target.savedBy ||= [];
      const index = target.savedBy.indexOf(state.currentMemberId);
      index >= 0 ? target.savedBy.splice(index, 1) : target.savedBy.push(state.currentMemberId);
    }, '收藏动态', post.id);
    ctx.refresh();
    return true;
  }
  if (action === 'reply-comment') {
    const comment = post.comments.find(item => item.id === el.dataset.id);
    ctx.modal(`回复 ${memberById(state, comment.authorId).name}`, `<form data-form="post-comment"><input type="hidden" name="postId" value="${post.id}"><input type="hidden" name="parentId" value="${comment.id}"><div class="form-field"><textarea name="content" required maxlength="200" placeholder="写下你的回复……"></textarea></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">发送回复</button></div></form>`);
    return true;
  }
  if (action === 'post-menu') {
    ctx.modal('动态管理', `<div class="stack">${post.status === 'pending_review' && ['creator', 'admin'].includes(currentMember(state).role) ? `<button class="button button-success button-block" data-action="approve-post" data-id="${post.id}">${icon('check')} 审核通过并公开</button>` : ''}<button class="button button-secondary button-block" data-action="toggle-pin" data-id="${post.id}">${icon('bookmark')} ${post.pinned ? '取消置顶' : '置顶这条动态'}</button><button class="button button-secondary button-block" data-action="share-post" data-id="${post.id}">${icon('share')} 复制动态文字</button><button class="button button-danger button-block" data-action="delete-post" data-id="${post.id}">${icon('trash')} 删除动态</button></div>`);
    return true;
  }
  if (action === 'approve-post') {
    ctx.closeModal();
    ctx.commit(draft => {
      const target = draft.posts.find(item => item.id === post.id);
      target.status = 'published';
      notify(draft, '系统', '你的动态已通过审核', '家长已确认，这条动态现在对家庭可见。', 'home', target.id);
    }, '审核儿童动态', post.id);
    ctx.refresh();
    ctx.toast('动态已审核通过');
    return true;
  }
  if (action === 'toggle-pin') {
    ctx.closeModal();
    ctx.commit(draft => {
      const target = draft.posts.find(item => item.id === post.id);
      if (!target.pinned) draft.posts.forEach(item => { item.pinned = false; });
      target.pinned = !target.pinned;
    }, '调整动态置顶', post.id);
    ctx.refresh();
    return true;
  }
  if (action === 'share-post') { ctx.copy(`${post.content}\n\n—— 来自家圈儿 · ${memberById(state, post.authorId).name}`); return true; }
  if (action === 'delete-post') {
    ctx.closeModal();
    ctx.confirm('删除这条动态？', '删除后将不再出现在家庭时间轴中，此操作会记录在审计日志。', () => {
      ctx.commit(draft => { draft.posts = draft.posts.filter(item => item.id !== post.id); }, '删除动态', post.content.slice(0, 30));
      ctx.refresh();
      ctx.toast('动态已删除');
    });
    return true;
  }
  return false;
}

export async function handleChange(el, ctx) {
  if (el.dataset.change === 'post-visibility') {
    const wrap = el.closest('form').querySelector('.recipient-select-wrap');
    wrap.hidden = el.value !== 'specific';
    return true;
  }
  if (el.dataset.change === 'post-media') {
    const files = await ctx.readFiles(el);
    draftMedia = [...draftMedia, ...files.map(file => ({ type: file.type.startsWith('video/') ? 'video' : 'image', url: file.url, name: file.name }))].slice(0, 9);
    const preview = document.querySelector('#post-upload-previews');
    if (preview) preview.innerHTML = draftMedia.map(item => item.type === 'video' ? `<video src="${esc(item.url)}" muted></video>` : `<img src="${esc(item.url)}" alt="待发布图片">`).join('');
    if (files.length) ctx.toast(`已添加 ${files.length} 个文件${draftMedia.length >= 9 ? '，已达到9个上限' : ''}`);
    return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  if (form.dataset.form === 'create-post') {
    const data = new FormData(form);
    const content = String(data.get('content')).trim();
    if (!content) { ctx.toast('请先写下想分享的内容', 'warning'); return true; }
    const visibility = String(data.get('visibility'));
    let recipientIds = data.getAll('recipientIds').filter(Boolean);
    if (recipientIds.includes('all')) recipientIds = ctx.state.members.map(member => member.id);
    if (visibility === 'specific' && !recipientIds.length) { ctx.toast('请选择至少一位接收家人', 'warning'); return true; }
    const mentionIds = ctx.state.members.filter(member => content.includes(`@${member.name}`)).map(member => member.id);
    const directed = Boolean(data.get('directed'));
    const needsReview = currentMember(ctx.state).role === 'child';
    const postId = ctx.uid('post');
    ctx.commit(state => {
      state.posts.unshift({ id: postId, authorId: state.currentMemberId, content, type: directed ? 'elder' : draftMedia.length ? 'image' : 'text', visibility, recipientIds, mentionIds, media: [...draftMedia], topic: String(data.get('topic')), createdAt: new Date().toISOString(), likes: [], reactions: {}, comments: [], savedBy: [], pinned: false, status: currentMember(state).role === 'child' ? 'pending_review' : 'published' });
      [...new Set([...recipientIds, ...mentionIds])].filter(id => id !== state.currentMemberId).forEach(id => notify(state, '互动', directed ? '你收到一条家人留言' : '有人在动态中提到你', `${currentMember(state).name}：${content.slice(0, 45)}`, 'home', postId));
      if (needsReview) notify(state, '系统', '有一条儿童动态等待审核', `${currentMember(state).name} 发布了「${content.slice(0, 30)}」，请家长确认。`, 'home', postId);
    }, directed ? '发布定向留言' : '发布家庭动态', content.slice(0, 40));
    draftMedia = [];
    ctx.closeModal();
    ctx.refresh();
    ctx.toast(needsReview ? '动态已提交，等待家长审核' : directed ? '留言已送给家人' : '这一刻已珍藏到家庭时间轴');
    return true;
  }
  if (form.dataset.form === 'post-comment') {
    const data = new FormData(form);
    const content = String(data.get('content')).trim();
    if (!content) return true;
    const postId = String(data.get('postId'));
    ctx.commit(state => {
      const post = state.posts.find(item => item.id === postId);
      post.comments.push({ id: ctx.uid('comment'), authorId: state.currentMemberId, content, createdAt: new Date().toISOString(), parentId: data.get('parentId') || null });
      if (post.authorId !== state.currentMemberId) notify(state, '互动', '你的动态有了新评论', `${currentMember(state).name}：${content}`, 'home', post.id);
    }, '评论家庭动态', content.slice(0, 40));
    openComments.add(postId);
    ctx.closeModal();
    ctx.refresh();
    ctx.toast('评论已发送');
    return true;
  }
  return false;
}
