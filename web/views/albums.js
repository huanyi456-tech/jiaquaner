import { esc, icon, avatar, memberById, memberOptions, currentMember, formatDate, relativeTime, pageHeading, emptyState, statusBadge, notify } from '../ui.js';

let selectedAlbumId = '';
let photoFilter = 'all';
let uploadFiles = [];
let photoAudioDraft = '';
let recorder = null;
let recordingChunks = [];
let recordingPhotoId = '';

function canViewPhoto(state, photo) {
  const album = state.albums.find(item => item.id === photo.albumId);
  if (photo.visibility === 'private') return photo.ownerId === state.currentMemberId;
  if (album?.visibility === 'private') return album.ownerId === state.currentMemberId;
  return true;
}

function albumPhotos(state, albumId) {
  return state.photos.filter(photo => photo.albumId === albumId && canViewPhoto(state, photo)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function photoCard(state, photo) {
  const album = state.albums.find(item => item.id === photo.albumId);
  return `<article class="photo-card"><button class="photo-open" data-action="photo-detail" data-id="${photo.id}" aria-label="查看${esc(photo.scene || '家庭照片')}">${photo.type === 'video' ? `<video src="${esc(photo.url)}" preload="metadata" muted></video><span class="video-play">${icon('play')}</span>` : `<img src="${esc(photo.url)}" alt="${esc(photo.scene || '家庭照片')}" loading="lazy">`}</button><div class="photo-meta"><strong>${esc(photo.scene || '家庭时光')}</strong><small>${esc(photo.location || album?.title || '')} · ${formatDate(photo.createdAt)}</small><div class="photo-actions"><button data-action="photo-detail" data-id="${photo.id}">${icon('message')} ${photo.comments?.length || 0} 条评论</button><button data-action="edit-photo" data-id="${photo.id}">${icon('edit')} 编辑</button></div></div></article>`;
}

export function render(state) {
  const currentAlbum = state.albums.find(album => album.id === selectedAlbumId && (album.visibility !== 'private' || album.ownerId === state.currentMemberId));
  const now = new Date();
  let photos = state.photos.filter(photo => canViewPhoto(state, photo)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (currentAlbum) photos = photos.filter(photo => photo.albumId === currentAlbum.id);
  if (photoFilter === 'videos') photos = photos.filter(photo => photo.type === 'video');
  if (photoFilter === 'memory') photos = photos.filter(photo => {
    const date = new Date(photo.createdAt);
    return date.getFullYear() < now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
  });
  const title = currentAlbum ? currentAlbum.title : '把时光，留在照片里';
  const description = currentAlbum ? currentAlbum.description : '按相册整理家庭照片与短视频，让每一次团圆、成长和出发都有迹可循。';
  const actions = `${currentAlbum ? `<button class="button button-secondary" data-action="back-albums">${icon('arrow-right')} 返回相册</button>` : `<button class="button button-secondary" data-action="new-album">${icon('plus')} 新建相册</button>`}<button class="button button-primary" data-action="upload-photos">${icon('upload')} 上传照片</button>`;
  return `<section class="albums-page">${pageHeading('FAMILY ALBUM', title, description, actions)}
    <div class="notice-banner">${icon('shield')}<span>这是纯 Web 本地版本：新上传的媒体会压缩后保存在当前浏览器。清理浏览器数据前，请先在“我的与家庭”导出备份；云相册与人脸识别需要接入外部服务。</span></div>
    ${!currentAlbum ? `<div class="stats-grid"><div class="stat-card card"><span class="stat-icon">${icon('image')}</span><strong>${state.photos.length}</strong><span>家庭影像</span><small>${state.photos.filter(photo => photo.type === 'video').length} 个短视频</small></div><div class="stat-card card green"><span class="stat-icon">${icon('grid')}</span><strong>${state.albums.length}</strong><span>自定义相册</span><small>按主题珍藏每段时光</small></div><div class="stat-card card blue"><span class="stat-icon">${icon('map-pin')}</span><strong>${new Set(state.photos.map(photo => photo.location).filter(Boolean)).size}</strong><span>记录地点</span><small>从日常到远方</small></div><div class="stat-card card yellow"><span class="stat-icon">${icon('clock')}</span><strong>${state.photos.filter(photo => new Date(photo.createdAt).getFullYear() < now.getFullYear()).length}</strong><span>往年回忆</span><small>时间会过去，记忆会留下</small></div></div><div class="filter-tabs">${[['all', '全部相册与照片'], ['memory', '那年今日'], ['videos', '只看视频']].map(([id, label]) => `<button class="${photoFilter === id ? 'active' : ''}" data-action="photo-filter" data-filter="${id}">${label}</button>`).join('')}</div>` : ''}
    ${currentAlbum ? `<div class="album-overview card" style="padding:18px;margin-bottom:18px"><div class="member-line"><span class="family-emblem">${esc(currentAlbum.title.slice(0, 1))}</span><span><strong>${photos.length} 个影像</strong><small>${currentAlbum.visibility === 'private' ? '私密相册 · 仅自己可见' : '全家可见'} · 创建于${formatDate(currentAlbum.createdAt)}</small></span></div><div class="cluster" style="margin-top:12px"><button class="button button-secondary button-small" data-action="edit-album" data-id="${currentAlbum.id}">${icon('edit')} 编辑相册</button><button class="button button-ghost button-small text-danger" data-action="delete-album" data-id="${currentAlbum.id}">${icon('trash')} 删除相册</button></div></div>` : ''}
    ${!currentAlbum && photoFilter === 'all' ? `<div class="album-grid">${state.albums.filter(album => album.visibility !== 'private' || album.ownerId === state.currentMemberId).map(album => { const items = albumPhotos(state, album.id); const cover = album.cover || items[0]?.url; return `<article class="album-card card"><button class="album-cover" data-action="open-album" data-id="${album.id}">${cover ? `<img src="${esc(cover)}" alt="${esc(album.title)}" loading="lazy">` : ''}<span class="album-count">${items.length} 个影像</span></button><div class="album-info"><h3>${esc(album.title)}</h3><p>${esc(album.description)}</p><footer><span>${formatDate(album.createdAt)}</span><button class="button-ghost" style="border:0;background:none" data-action="edit-album" data-id="${album.id}">管理 ${icon('chevron-right')}</button></footer></div></article>`; }).join('')}<button class="album-new card" data-action="new-album">${icon('plus')}<span>创建一个新相册</span></button></div><div class="section-title"><div><h2>最近上传</h2><p>家庭影像时间轴</p></div></div>` : ''}
    ${currentAlbum || photoFilter !== 'all' ? (photos.length ? `<div class="photo-grid">${photos.map(photo => photoCard(state, photo)).join('')}</div>` : emptyState('暂时没有影像', photoFilter === 'memory' ? '去年今天没有留下照片，今年可以创造新的回忆。' : '上传第一批照片，开始整理这本家庭相册。', '<button class="button button-primary" data-action="upload-photos">上传照片</button>')) : (photos.length ? `<div class="photo-grid">${photos.slice(0, 8).map(photo => photoCard(state, photo)).join('')}</div>` : '')}
  </section>`;
}

function albumForm(album = null) {
  return `<form data-form="${album ? 'edit-album' : 'create-album'}">${album ? `<input type="hidden" name="id" value="${album.id}">` : ''}<div class="form-grid"><div class="form-field full"><label>相册名称 <span class="required">*</span></label><input name="title" required maxlength="40" value="${esc(album?.title || '')}" placeholder="如：2026春节团圆"></div><div class="form-field full"><label>相册简介</label><textarea name="description" maxlength="200" placeholder="这个相册珍藏着怎样的时光？">${esc(album?.description || '')}</textarea></div><div class="form-field full"><label>可见范围</label><select name="visibility"><option value="family" ${album?.visibility !== 'private' ? 'selected' : ''}>全家可见</option><option value="private" ${album?.visibility === 'private' ? 'selected' : ''}>私密相册 · 仅自己可见</option></select></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button type="submit" class="button button-primary">${album ? '保存修改' : '创建相册'}</button></div></form>`;
}

function openUpload(ctx) {
  const state = ctx.state;
  uploadFiles = [];
  if (!state.albums.length) { ctx.toast('请先创建一个相册', 'warning'); return; }
  ctx.modal('上传家庭影像', `<form data-form="upload-photos"><div class="form-grid"><div class="form-field full"><label>保存到相册</label><select name="albumId" required>${state.albums.filter(album => album.visibility !== 'private' || album.ownerId === state.currentMemberId).map(album => `<option value="${album.id}" ${album.id === selectedAlbumId ? 'selected' : ''}>${esc(album.title)}</option>`).join('')}</select></div><div class="form-field"><label>场景标签</label><select name="scene"><option>家庭日常</option><option>家庭合影</option><option>聚餐</option><option>成长记录</option><option>旅行</option><option>春节</option><option>家的味道</option></select></div><div class="form-field"><label>拍摄地点</label><input name="location" placeholder="如：杭州"></div><div class="form-field"><label>拍摄日期</label><input type="datetime-local" name="createdAt"></div><div class="form-field"><label>可见范围</label><select name="visibility"><option value="family">全家可见</option><option value="private">仅自己可见</option></select></div><div class="form-field full"><label>照片中的家人（可多选）</label><select name="people" multiple size="4">${memberOptions(state).replace('<option value="">请选择成员</option>', '')}</select><small>本地版使用手动标记，不伪造人脸自动识别。</small></div><div class="form-field full"><label>选择照片或视频（每次最多9个）</label><label class="file-picker">${icon('upload')}<span>支持批量选择；照片将压缩，单个文件不超过12MB</span><input type="file" accept="image/*,video/*" multiple required data-change="album-media"></label><div class="upload-previews" id="album-upload-previews"></div></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">${icon('upload')} 保存到家庭相册</button></div></form>`, true);
}

function openPhotoDetail(state, photo, ctx) {
  const people = (photo.people || []).map(id => memberById(state, id));
  ctx.modal(photo.scene || '家庭影像', `<div class="photo-detail">${photo.type === 'video' ? `<video src="${esc(photo.url)}" controls playsinline style="width:100%;max-height:55vh;border-radius:12px"></video>` : `<button style="width:100%;padding:0;border:0;background:none" data-action="preview-media" data-src="${esc(photo.url)}" data-type="image"><img src="${esc(photo.url)}" alt="${esc(photo.scene)}" style="width:100%;max-height:55vh;object-fit:contain;border-radius:12px;background:#f1ebe4"></button>`}<div class="cluster space-between" style="margin:12px 0"><span class="subtle">${formatDate(photo.createdAt, true)} · ${esc(photo.location || '地点未记录')}</span>${photo.visibility === 'private' ? statusBadge('仅自己可见', 'orange') : ''}</div>${people.length ? `<div class="cluster"><span class="subtle">照片中的家人：</span>${people.map(member => `<span class="badge">${esc(member.name)}</span>`).join('')}</div>` : ''}${photo.audioUrl ? `<div class="form-field" style="margin-top:14px"><label>${icon('mic')} 家人的语音解说</label><audio src="${esc(photo.audioUrl)}" controls style="width:100%"></audio></div>` : ''}<div class="section-title"><h3>照片旁的留言</h3><button class="button button-ghost button-small" data-action="record-photo-audio" data-id="${photo.id}">${icon('mic')} ${recorder && recordingPhotoId === photo.id ? '结束录音' : '录制解说'}</button></div><div class="stack">${photo.comments?.length ? photo.comments.map(comment => `<div class="comment">${avatar(memberById(state, comment.authorId), 'xs')}<div class="comment-bubble"><strong>${esc(memberById(state, comment.authorId).name)}</strong>${esc(comment.content)}<time>${relativeTime(comment.createdAt || photo.createdAt)}</time></div></div>`).join('') : '<p class="subtle">还没有留言，说说这张照片背后的故事吧。</p>'}</div><form class="comment-form" data-form="photo-comment"><input type="hidden" name="photoId" value="${photo.id}"><input name="content" required maxlength="200" placeholder="写下照片背后的故事……"><button class="button button-primary" type="submit">${icon('send')}</button></form><div class="modal-actions"><button class="button button-danger button-ghost" data-action="delete-photo" data-id="${photo.id}">删除影像</button><button class="button button-secondary" data-action="edit-photo" data-id="${photo.id}">${icon('edit')} 编辑信息</button></div></div>`, true);
}

export async function handleAction(action, el, ctx) {
  const state = ctx.state;
  const album = state.albums.find(item => item.id === el.dataset.id);
  const photo = state.photos.find(item => item.id === el.dataset.id);
  if (action === 'new-album') { ctx.modal('创建家庭相册', albumForm()); return true; }
  if (action === 'edit-album' && album) { ctx.modal('编辑相册', albumForm(album)); return true; }
  if (action === 'open-album' && album) { selectedAlbumId = album.id; photoFilter = 'all'; ctx.refresh(); return true; }
  if (action === 'back-albums') { selectedAlbumId = ''; ctx.refresh(); return true; }
  if (action === 'photo-filter') { photoFilter = el.dataset.filter; selectedAlbumId = ''; ctx.refresh(); return true; }
  if (action === 'upload-photos') { openUpload(ctx); return true; }
  if (action === 'photo-detail' && photo) { openPhotoDetail(state, photo, ctx); return true; }
  if (action === 'edit-photo' && photo) {
    photoAudioDraft = photo.audioUrl || '';
    ctx.modal('编辑影像信息', `<form data-form="edit-photo"><input type="hidden" name="id" value="${photo.id}"><div class="form-grid"><div class="form-field"><label>场景标签</label><input name="scene" value="${esc(photo.scene || '')}"></div><div class="form-field"><label>拍摄地点</label><input name="location" value="${esc(photo.location || '')}"></div><div class="form-field"><label>拍摄日期</label><input type="datetime-local" name="createdAt" value="${photo.createdAt ? new Date(new Date(photo.createdAt).getTime() - new Date(photo.createdAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}"></div><div class="form-field"><label>移动到相册</label><select name="albumId">${state.albums.filter(album => album.visibility !== 'private' || album.ownerId === state.currentMemberId).map(item => `<option value="${item.id}" ${item.id === photo.albumId ? 'selected' : ''}>${esc(item.title)}</option>`).join('')}</select></div><div class="form-field full"><label>可见范围</label><select name="visibility"><option value="family" ${photo.visibility !== 'private' ? 'selected' : ''}>全家可见</option><option value="private" ${photo.visibility === 'private' ? 'selected' : ''}>仅自己可见</option></select></div><div class="form-field full"><label>照片中的家人</label><select name="people" multiple size="4">${state.members.map(member => `<option value="${member.id}" ${photo.people?.includes(member.id) ? 'selected' : ''}>${esc(member.name)} · ${esc(member.relation)}</option>`).join('')}</select></div><div class="form-field full"><label>上传已有语音解说</label><input type="file" accept="audio/*" data-change="photo-audio"><small>也可以从照片详情中直接录制。</small></div></div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" type="submit">保存影像信息</button></div></form>`);
    return true;
  }
  if (action === 'delete-album' && album) {
    const count = albumPhotos(state, album.id).length;
    ctx.confirm('删除整个相册？', `将同时删除“${album.title}”中的 ${count} 个影像及其评论，此操作无法撤销。`, () => {
      ctx.commit(draft => { draft.albums = draft.albums.filter(item => item.id !== album.id); draft.photos = draft.photos.filter(item => item.albumId !== album.id); }, '删除家庭相册', album.title);
      selectedAlbumId = '';
      ctx.refresh();
      ctx.toast('相册已删除');
    });
    return true;
  }
  if (action === 'delete-photo' && photo) {
    ctx.confirm('删除这个影像？', '照片或视频及其评论将从家庭相册中移除。', () => {
      ctx.commit(draft => { draft.photos = draft.photos.filter(item => item.id !== photo.id); }, '删除家庭影像', photo.scene || photo.id);
      ctx.refresh();
      ctx.toast('影像已删除');
    });
    return true;
  }
  if (action === 'record-photo-audio' && photo) {
    if (recorder && recordingPhotoId === photo.id) { recorder.stop(); return true; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { ctx.toast('当前浏览器不支持录音，可上传已有音频文件', 'warning'); return true; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingChunks = [];
      recordingPhotoId = photo.id;
      recorder = new MediaRecorder(stream);
      recorder.addEventListener('dataavailable', event => { if (event.data.size) recordingChunks.push(event.data); });
      recorder.addEventListener('stop', () => {
        const blob = new Blob(recordingChunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          ctx.commit(draft => { const target = draft.photos.find(item => item.id === recordingPhotoId); if (target) target.audioUrl = reader.result; }, '录制照片语音解说', photo.id);
          stream.getTracks().forEach(track => track.stop());
          recorder = null;
          ctx.closeModal();
          ctx.refresh();
          ctx.toast('语音解说已保存');
        };
        reader.readAsDataURL(blob);
      });
      recorder.start();
      ctx.toast('正在录音，再点击“结束录音”保存', 'warning');
    } catch { ctx.toast('未获得麦克风权限，无法录制语音', 'error'); }
    return true;
  }
  return false;
}

export async function handleChange(el, ctx) {
  if (el.dataset.change === 'album-media') {
    const files = await ctx.readFiles(el);
    uploadFiles = [...uploadFiles, ...files].slice(0, 9);
    const preview = document.querySelector('#album-upload-previews');
    if (preview) preview.innerHTML = uploadFiles.map(file => file.type.startsWith('video/') ? `<video src="${esc(file.url)}" muted></video>` : `<img src="${esc(file.url)}" alt="待上传照片">`).join('');
    ctx.toast(`已选择 ${uploadFiles.length} 个影像`);
    return true;
  }
  if (el.dataset.change === 'photo-audio') {
    const files = await ctx.readFiles(el);
    if (files[0]) { photoAudioDraft = files[0].url; ctx.toast('语音文件已选择，保存后生效'); }
    return true;
  }
  return false;
}

export function handleSubmit(form, ctx) {
  const data = new FormData(form);
  if (form.dataset.form === 'create-album' || form.dataset.form === 'edit-album') {
    const editing = form.dataset.form === 'edit-album';
    const title = String(data.get('title')).trim();
    if (!title) return true;
    if (editing) {
      const id = String(data.get('id'));
      ctx.commit(state => { const album = state.albums.find(item => item.id === id); Object.assign(album, { title, description: String(data.get('description')), visibility: String(data.get('visibility')) }); }, '编辑家庭相册', title);
    } else {
      const id = ctx.uid('album');
      ctx.commit(state => { state.albums.unshift({ id, title, description: String(data.get('description')), cover: '', visibility: String(data.get('visibility')), ownerId: state.currentMemberId, createdAt: new Date().toISOString() }); }, '创建家庭相册', title);
      selectedAlbumId = id;
    }
    ctx.closeModal(); ctx.refresh(); ctx.toast(editing ? '相册信息已保存' : '新相册已创建'); return true;
  }
  if (form.dataset.form === 'upload-photos') {
    if (!uploadFiles.length) { ctx.toast('请先选择照片或视频', 'warning'); return true; }
    const albumId = String(data.get('albumId'));
    const createdAt = data.get('createdAt') ? new Date(String(data.get('createdAt'))).toISOString() : new Date().toISOString();
    const people = data.getAll('people').filter(Boolean);
    ctx.commit(state => {
      uploadFiles.forEach(file => state.photos.unshift({ id: ctx.uid('photo'), albumId, url: file.url, type: file.type.startsWith('video/') ? 'video' : 'image', people, scene: String(data.get('scene')), location: String(data.get('location')), visibility: String(data.get('visibility')), ownerId: state.currentMemberId, createdAt, comments: [], audioUrl: '' }));
      const album = state.albums.find(item => item.id === albumId);
      if (!album.cover && uploadFiles[0] && !uploadFiles[0].type.startsWith('video/')) album.cover = uploadFiles[0].url;
      notify(state, '互动', '家庭相册有新照片', `${currentMember(state).name} 向“${album.title}”上传了 ${uploadFiles.length} 个影像。`, 'albums', albumId);
    }, '上传家庭影像', `${uploadFiles.length}个文件`);
    selectedAlbumId = albumId;
    uploadFiles = [];
    ctx.closeModal(); ctx.refresh(); ctx.toast('家庭影像已保存'); return true;
  }
  if (form.dataset.form === 'photo-comment') {
    const id = String(data.get('photoId'));
    const content = String(data.get('content')).trim();
    if (!content) return true;
    ctx.commit(state => { const photo = state.photos.find(item => item.id === id); photo.comments ||= []; photo.comments.push({ id: ctx.uid('comment'), authorId: state.currentMemberId, content, createdAt: new Date().toISOString() }); }, '评论家庭照片', content.slice(0, 40));
    ctx.closeModal(); ctx.refresh(); ctx.toast('留言已保存'); return true;
  }
  if (form.dataset.form === 'edit-photo') {
    const id = String(data.get('id'));
    ctx.commit(state => { const photo = state.photos.find(item => item.id === id); Object.assign(photo, { scene: String(data.get('scene')), location: String(data.get('location')), albumId: String(data.get('albumId')), visibility: String(data.get('visibility')), people: data.getAll('people').filter(Boolean), audioUrl: photoAudioDraft }); if (data.get('createdAt')) photo.createdAt = new Date(String(data.get('createdAt'))).toISOString(); }, '编辑家庭影像', id);
    photoAudioDraft = '';
    ctx.closeModal(); ctx.refresh(); ctx.toast('影像信息已更新'); return true;
  }
  return false;
}
