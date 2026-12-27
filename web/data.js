export const STORAGE_KEY = 'jiaquaner_web_v1';

export const NAVIGATION = [
  { id: 'home', label: '家庭首页', short: '首页', icon: 'home', group: '家庭空间' },
  { id: 'family', label: '家族树', short: '家族', icon: 'users', group: '家庭空间' },
  { id: 'albums', label: '家庭相册', short: '相册', icon: 'image', group: '家庭空间' },
  { id: 'memorial', label: '网上祭奠', short: '祭奠', icon: 'flower', group: '家庭空间' },
  { id: 'tasks', label: '任务墙', short: '任务', icon: 'check-square', group: '一起行动' },
  { id: 'activities', label: '家族活动', short: '活动', icon: 'calendar', group: '一起行动' },
  { id: 'wishes', label: '心愿墙', short: '心愿', icon: 'heart', group: '一起行动' },
  { id: 'rewards', label: '奖励墙', short: '奖励', icon: 'award', group: '一起行动' },
  { id: 'supplies', label: '生活物品领用', short: '领用', icon: 'box', group: '家族互助' },
  { id: 'funding', label: '家族众筹', short: '众筹', icon: 'coins', group: '家族互助' },
  { id: 'aid', label: '扶贫帮扶', short: '帮扶', icon: 'hand-heart', group: '家族互助' },
  { id: 'messages', label: '消息中心', short: '消息', icon: 'bell', group: '连接与管理' },
  { id: 'toolbox', label: '家庭工具箱', short: '工具', icon: 'grid', group: '连接与管理' },
  { id: 'profile', label: '我的与家庭', short: '我的', icon: 'user', group: '连接与管理' },
  { id: 'admin', label: '运营管理后台', short: '后台', icon: 'bar-chart', group: '管理' }
];

export const ROUTE_TITLES = Object.fromEntries(NAVIGATION.map(item => [item.id, item.label]));

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function day(offset = 0, hour = 12) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function lastYearToday() {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 1);
  date.setHours(10, 0, 0, 0);
  return date.toISOString();
}

export function createSeed() {
  const photo = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=82`;
  const members = [
    { id: 'm1', name: '林德山', relation: '曾祖父', gender: 'male', birthDate: '1920-03-12', birthplace: '浙江绍兴', currentCity: '绍兴', parents: [], spouseId: 'm2', generation: 1, color: '#8A9A7B', bio: '林家第一代记录人，喜欢木工和绍兴黄酒。', story: '年轻时做过木匠，家里许多老家具都出自他的手。总说做人要像木头一样，正直、有年轮。', role: 'elder', phone: '', status: 'active' },
    { id: 'm2', name: '周桂珍', relation: '曾祖母', gender: 'female', birthDate: '1924-11-02', birthplace: '浙江宁波', currentCity: '绍兴', parents: [], spouseId: 'm1', generation: 1, color: '#C49A88', bio: '擅长腌制和针线，保留了许多家庭老照片。', story: '一本旧相册、一台缝纫机，是她留给这个家的温柔记忆。', role: 'elder', phone: '', status: 'active' },
    { id: 'm3', name: '林守根', relation: '爷爷', gender: 'male', birthDate: '1948-08-18', birthplace: '浙江绍兴', currentCity: '杭州', parents: ['m1', 'm2'], spouseId: 'm4', generation: 2, color: '#758D72', bio: '退休语文教师，喜欢下棋、种兰草。', story: '执教三十六年，珍藏着一个装满了学生来信的铁盒。周末最开心的事，就是等儿孙回家吃饭。', role: 'elder', phone: '138****0101', status: 'active' },
    { id: 'm4', name: '王秀兰', relation: '奶奶', gender: 'female', birthDate: '1951-05-26', birthplace: '浙江湖州', currentCity: '杭州', parents: [], spouseId: 'm3', generation: 2, color: '#C78E7A', bio: '做一手好吃的梅干菜扣肉，喜欢看越剧。', story: '她记得每个家人的口味，也总能把普通的食材变成一桌团圆。', role: 'elder', phone: '138****0102', status: 'active' },
    { id: 'm5', name: '林建国', relation: '爸爸', gender: 'male', birthDate: '1975-02-10', birthplace: '浙江绍兴', currentCity: '杭州', parents: ['m3', 'm4'], spouseId: 'm6', generation: 3, color: '#68899A', bio: '建筑工程师，家里可靠的修理能手。', story: '工作再忙也会参加孩子的每一次家长会，他相信陪伴不是说出来的，是做出来的。', role: 'admin', phone: '138****0103', status: 'active' },
    { id: 'm6', name: '陈婉', relation: '妈妈', gender: 'female', birthDate: '1978-09-16', birthplace: '浙江温州', currentCity: '杭州', parents: [], spouseId: 'm5', generation: 3, color: '#D18D87', bio: '小学教师，热爱烘焙，是家里的活动组织者。', story: '从第一次全家旅行到每一次生日，她都用照片和文字认真记下。', role: 'admin', phone: '138****0104', status: 'active' },
    { id: 'm7', name: '林知夏', relation: '我', gender: 'female', birthDate: '1998-06-21', birthplace: '浙江杭州', currentCity: '上海', parents: ['m5', 'm6'], spouseId: 'm8', generation: 4, color: '#E88969', bio: '产品设计师，喜欢摄影和记录家庭小故事。', story: '在外地工作以后，才发现家人发来的每一张日常照片都值得收藏。', role: 'creator', phone: '138****2026', status: 'active' },
    { id: 'm8', name: '张远', relation: '爱人', gender: 'male', birthDate: '1996-12-08', birthplace: '江苏苏州', currentCity: '上海', parents: [], spouseId: 'm7', generation: 4, color: '#6F9291', bio: '软件工程师，负责家庭旅行的路线规划。', story: '看似沉默，却总会提前做好攻略、订好车票，把照顾藏进行动里。', role: 'member', phone: '138****0106', status: 'active' },
    { id: 'm9', name: '林晓宇', relation: '弟弟', gender: 'male', birthDate: '2010-04-03', birthplace: '浙江杭州', currentCity: '杭州', parents: ['m5', 'm6'], spouseId: null, generation: 4, color: '#7399C6', bio: '高中生，篮球队成员，梦想成为建筑师。', story: '喜欢跟着爸爸看工地，也喜欢听爷爷讲过去的事。', role: 'member', phone: '', status: 'active' },
    { id: 'm10', name: '林糖糖', relation: '女儿', gender: 'female', birthDate: '2022-01-15', birthplace: '上海', currentCity: '上海', parents: ['m7', 'm8'], spouseId: null, generation: 5, color: '#E7A2A9', bio: '幼儿园小朋友，喜欢画画、唱歌和帮奶奶浇花。', story: '她的每一幅画都是家里的珍宝，最近正在学习自己整理玩具。', role: 'child', phone: '', status: 'active' }
  ];

  return {
    version: 1,
    currentUserId: 'u1',
    currentMemberId: 'm7',
    currentFamilyId: 'f1',
    users: [
      { id: 'u1', memberId: 'm7', name: '林知夏', phone: '138****2026', role: 'creator', status: 'active', joinedAt: day(-320), lastActive: day(0, 9) },
      { id: 'u2', memberId: 'm5', name: '林建国', phone: '138****0103', role: 'admin', status: 'active', joinedAt: day(-300), lastActive: day(-1) },
      { id: 'u3', memberId: 'm6', name: '陈婉', phone: '138****0104', role: 'admin', status: 'active', joinedAt: day(-300), lastActive: day(0, 8) },
      { id: 'u4', memberId: 'm3', name: '林守根', phone: '138****0101', role: 'member', status: 'active', joinedAt: day(-250), lastActive: day(0, 7) },
      { id: 'u5', memberId: 'm9', name: '林晓宇', phone: '', role: 'member', status: 'active', joinedAt: day(-180), lastActive: day(-2) }
    ],
    families: [
      { id: 'f1', name: '林家小院', slogan: '一家人，一个圈，一辈子', inviteCode: '268518', joinMode: 'approval', creatorId: 'u1', memberIds: members.map(member => member.id), status: 'active', createdAt: '2025-02-09T08:00:00.000Z' },
      { id: 'f2', name: '陈家暖窝', slogan: '寻常日子，也有光', inviteCode: '519326', joinMode: 'invite', creatorId: 'u3', memberIds: ['m7', 'm8', 'm10'], status: 'active', createdAt: day(-140) }
    ],
    members,
    posts: [
      { id: 'p1', authorId: 'm3', content: '建国，天气转凉了，你出门在外要记得添衣服。这周末要是得空，带着孩子们回来吃饭，你妈妈已经念叨好几天了。', type: 'elder', visibility: 'specific', recipientIds: ['m5'], mentionIds: ['m5'], media: [], topic: '爷爷的话', createdAt: day(0, 7), likes: ['m4', 'm6', 'm7'], reactions: { hug: ['m7'], flower: ['m6'], heart: ['m5'] }, comments: [{ id: 'c1', authorId: 'm5', content: '知道了爸，这周六我们一定回来。您和妈也注意身体。', createdAt: day(0, 8), parentId: null }], savedBy: ['m5', 'm7'], pinned: true, status: 'published' },
      { id: 'p2', authorId: 'm6', content: '今天在家包了荠菜饺子，给爸妈送了一盒过去。厨房的烟火气，就是家的味道。下周谁想回来吃？', type: 'image', visibility: 'family', recipientIds: [], mentionIds: [], media: [{ type: 'image', url: photo('photo-1547592180-85f173990554') }, { type: 'image', url: photo('photo-1563245372-f21724e3856d') }, { type: 'image', url: photo('photo-1498837167922-ddd27525d352') }], topic: '家的味道', createdAt: day(-1, 17), likes: ['m3', 'm4', 'm5', 'm7', 'm9'], reactions: { heart: ['m7'], clap: ['m9'] }, comments: [{ id: 'c2', authorId: 'm7', content: '给我留一份！周末我回去。', createdAt: day(-1, 18), parentId: null }, { id: 'c3', authorId: 'm6', content: '好，给你冻一盒带着。', createdAt: day(-1, 19), parentId: 'c2' }], savedBy: ['m7'], pinned: false, status: 'published' },
      { id: 'p3', authorId: 'm10', content: '今天在幼儿园得到了第一朵小红花，老师说我帮助了同学。回家我要把它贴在爷爷奶奶也能看到的地方！', type: 'image', visibility: 'family', recipientIds: [], mentionIds: ['m3', 'm4'], media: [{ type: 'image', url: photo('photo-1503454537195-1dcabb73ffb9') }], topic: '成长记录', createdAt: day(-2, 15), likes: ['m3', 'm4', 'm5', 'm6', 'm7', 'm8'], reactions: { clap: ['m7', 'm8'], heart: ['m4'] }, comments: [], savedBy: ['m7'], pinned: false, status: 'published' },
      { id: 'p4', authorId: 'm7', content: '去年今天，我们在西湖边拍下了这张合影。时间走了，笑容一直留着。', type: 'memory', visibility: 'family', recipientIds: [], mentionIds: [], media: [{ type: 'image', url: photo('photo-1511895426328-dc8714191300') }, { type: 'image', url: photo('photo-1511632765486-a01980e01a18') }], topic: '那年今日', createdAt: lastYearToday(), likes: ['m3', 'm4', 'm5', 'm6'], reactions: { flower: ['m4'] }, comments: [], savedBy: ['m6'], pinned: false, status: 'published' }
    ],
    tasks: [
      { id: 't1', title: '给奶奶打一个视频电话', description: '问问奶奶最近身体怎么样，听她讲讲这周的新鲜事。', type: '亲情任务', creatorId: 'm3', assigneeId: 'm9', status: 'pending', points: 15, dueDate: day(2, 20), createdAt: day(0, 8), progress: '', proof: [], remind24h: true },
      { id: 't2', title: '整理自己的玩具和书桌', description: '把玩具分类放回箱子里，书桌保持整洁，完成后拍照。', type: '日常家务', creatorId: 'm7', assigneeId: 'm10', status: 'progress', points: 20, dueDate: day(1, 18), createdAt: day(-1, 9), progress: '玩具已经收好了，还差书桌。', proof: [], remind24h: true },
      { id: 't3', title: '阅读《中国建筑史》30分钟', description: '记录三个最感兴趣的建筑，周末和家人分享。', type: '学习任务', creatorId: 'm5', assigneeId: 'm9', status: 'review', points: 10, dueDate: day(0, 22), createdAt: day(-3, 10), progress: '已完成阅读，最喜欢应县木塔。', proof: [], remind24h: true },
      { id: 't4', title: '准备家庭聚餐采购清单', description: '统计全家人的饮食偏好，列出需要采购的食材。', type: '活动准备', creatorId: 'm6', assigneeId: 'm7', status: 'completed', points: 25, dueDate: day(-2, 18), createdAt: day(-5, 10), progress: '清单已放到活动页面。', proof: [], completedAt: day(-2, 16), remind24h: false },
      { id: 't5', title: '帮爷爷给阳台的花浇水', description: '兰花少浇一点，绿萝可以多一些。', type: '日常家务', creatorId: 'm3', assigneeId: 'm10', status: 'progress', points: 10, dueDate: day(-1, 18), createdAt: day(-3, 11), progress: '', proof: [], remind24h: true }
    ],
    activities: [
      { id: 'e1', template: 'dinner', title: '岁末团圆家宴', description: '这一年辛苦了，一起热热闹闹吃顿饭。', dateTime: day(5, 18), location: '奶奶家 · 杭州', creatorId: 'm6', status: 'open', maxParticipants: 20, feeMode: 'free', estimatedCost: 0, participants: [{ memberId: 'm3', count: 2, preference: '少油少盐', status: 'going' }, { memberId: 'm5', count: 3, preference: '不辣', status: 'going' }, { memberId: 'm7', count: 3, preference: '宝宝餐一份', status: 'going' }], votingOptions: [{ id: 'v1', label: '梅干菜扣肉', votes: ['m3', 'm5', 'm7'] }, { id: 'v2', label: '清蒸鲈鱼', votes: ['m4', 'm6'] }, { id: 'v3', label: '荠菜饺子', votes: ['m7', 'm9'] }], checklist: [{ id: 'k1', text: '采购食材', done: true }, { id: 'k2', text: '准备宝宝餐椅', done: false }, { id: 'k3', text: '全家合影', done: false }], itinerary: [], crossFamily: null, photos: [], recap: null, createdAt: day(-4) },
      { id: 'e2', template: 'outing', title: '林家 × 张家西溪踏青', description: '两家人一起散步、野餐，让孩子们认识新朋友。', dateTime: day(12, 9), location: '杭州西溪湿地', creatorId: 'm7', status: 'pending_review', maxParticipants: 16, feeMode: 'aa', estimatedCost: 800, participants: [{ memberId: 'm7', count: 3, preference: '带野餐垫', status: 'going' }], votingOptions: [{ id: 'v4', label: '西溪湿地', votes: ['m7', 'm8'] }, { id: 'v5', label: '良渚公园', votes: ['m10'] }], checklist: [{ id: 'k4', text: '野餐垫和垃圾袋', done: false }, { id: 'k5', text: '儿童防晒用品', done: false }], itinerary: [{ time: '09:00', text: '南门集合' }, { time: '10:00', text: '绿道徒步' }, { time: '12:00', text: '草坪野餐' }], crossFamily: { familyName: '张家', approved: false }, photos: [], recap: null, createdAt: day(-1) },
      { id: 'e3', template: 'birthday', title: '糖糖四岁生日会', description: '气球、蛋糕和一家人在一起的下午。', dateTime: day(-350, 15), location: '上海家中', creatorId: 'm7', status: 'finished', maxParticipants: 12, feeMode: 'free', estimatedCost: 0, participants: [{ memberId: 'm7', count: 8, preference: '', status: 'going' }], votingOptions: [], checklist: [], itinerary: [], crossFamily: null, photos: [photo('photo-1530103862676-de8c9debad1d'), photo('photo-1464349153735-7db50ed83c84')], recap: '八个家人一起唱了生日歌。糖糖许下的愿望是：每年都要和大家在一起。', createdAt: day(-370) }
    ],
    memorials: [
      { id: 'me1', name: '陈国栋', relation: '外公', gender: 'male', birthDate: '1936-04-12', deathDate: '2020-11-08', hometown: '浙江温州', restingPlace: '温州瓯海 · 家族墓园', color: '#8A9A7B', epitaph: '一生勤俭，把最好的都留给了孩子。', bio: '做了四十多年木匠，家里的八仙桌和樟木箱都出自他的手。晚年最爱坐在门口，等女儿带着外孙女回来。', createdBy: 'm6', createdAt: day(-210) },
      { id: 'me2', name: '张桂英', relation: '外婆', gender: 'female', birthDate: '1938-09-02', deathDate: '2019-03-16', hometown: '浙江温州', restingPlace: '温州瓯海 · 家族墓园', color: '#C49A88', epitaph: '灶台的烟火里，藏着她一生的温柔。', bio: '做得一手好菜，糖醋排骨是每年年夜饭的固定节目。她总说，人回来了，饭才香。', createdBy: 'm7', createdAt: day(-420) },
      { id: 'me3', name: '林德水', relation: '二爷爷', gender: 'male', birthDate: '1935-01-20', deathDate: '2015-06-30', hometown: '浙江绍兴', restingPlace: '绍兴皋埠 · 祖坟', color: '#758D72', epitaph: '爱唱越剧，也爱替人修补旧物。', bio: '年轻时在剧团拉二胡，退休后在巷口支了个修理摊。院子里那株桂花，是他亲手栽的。', createdBy: 'm3', createdAt: day(-620) }
    ],
    tributes: [
      { id: 'tr1', memorialId: 'me2', memberId: 'm7', type: 'flower', message: '外婆，今年我学会做您那道糖醋排骨了，就是还差一点火候。', createdAt: day(-3) },
      { id: 'tr2', memorialId: 'me2', memberId: 'm6', type: 'message', message: '妈，家里都好，糖糖也会自己穿鞋了，您别挂念。', createdAt: day(-10) },
      { id: 'tr3', memorialId: 'me2', memberId: 'm4', type: 'incense', message: '', createdAt: day(-15) },
      { id: 'tr4', memorialId: 'me1', memberId: 'm6', type: 'incense', message: '', createdAt: day(-1) },
      { id: 'tr5', memorialId: 'me1', memberId: 'm7', type: 'candle', message: '外公，我把您做的箱子擦干净了。', createdAt: day(-2) },
      { id: 'tr6', memorialId: 'me3', memberId: 'm3', type: 'flower', message: '二哥，老屋的院子修好了，桂花今年开得不错。', createdAt: day(-30) }
    ],
    inventory: [
      { id: 'inv1', name: '东北大米', category: '粮油', unit: '袋（10kg）', stock: 12, capacity: 20, safeStock: 5, location: '储藏间 · 下层', note: '家宴常用，按月补货' },
      { id: 'inv2', name: '食用油', category: '粮油', unit: '桶（5L）', stock: 6, capacity: 10, safeStock: 3, location: '储藏间 · 下层', note: '' },
      { id: 'inv3', name: '洗衣液', category: '清洁', unit: '瓶（3L）', stock: 2, capacity: 6, safeStock: 3, location: '卫生间 · 柜内', note: '低于安全库存' },
      { id: 'inv4', name: '儿童牙膏', category: '母婴', unit: '支', stock: 8, capacity: 10, safeStock: 3, location: '上海家中 · 儿童柜', note: '糖糖专用' },
      { id: 'inv5', name: '家庭医药箱', category: '药品', unit: '盒', stock: 3, capacity: 5, safeStock: 2, location: '客厅 · 边柜', note: '每季度检查有效期' },
      { id: 'inv6', name: '电池（5号）', category: '日用', unit: '板（4节）', stock: 0, capacity: 5, safeStock: 2, location: '储藏间 · 抽屉', note: '已用完，待补货' }
    ],
    requisitions: [
      { id: 'rq1', itemId: 'inv1', memberId: 'm9', quantity: 3, reason: '周末家族聚餐，厨房用米不够。', status: 'pending', approverId: '', decisionNote: '', createdAt: day(0, 8), decidedAt: '' },
      { id: 'rq2', itemId: 'inv2', memberId: 'm3', quantity: 2, reason: '爷爷奶奶家日常做饭用。', status: 'pending', approverId: '', decisionNote: '', createdAt: day(-1, 19), decidedAt: '' },
      { id: 'rq3', itemId: 'inv3', memberId: 'm6', quantity: 1, reason: '家里洗衣液快用完了。', status: 'approved', approverId: 'm5', decisionNote: '已核准，请到储藏间领取。', createdAt: day(-2, 10), decidedAt: day(-2, 15) },
      { id: 'rq4', itemId: 'inv5', memberId: 'm4', quantity: 1, reason: '补充常用感冒药。', status: 'issued', approverId: 'm6', decisionNote: '已领取。', createdAt: day(-9, 9), decidedAt: day(-9, 11), issuedAt: day(-8, 18) },
      { id: 'rq5', itemId: 'inv6', memberId: 'm9', quantity: 2, reason: '遥控器和手电筒需要换电池。', status: 'rejected', approverId: 'm5', decisionNote: '库存为 0，已安排集中补货，下周再申请。', createdAt: day(-4, 16), decidedAt: day(-4, 20) }
    ],
    funds: [
      { id: 'fd1', title: '修缮绍兴祖屋', purpose: '祖屋修缮', description: '老屋的屋瓦和木梁需要整体检修，顺便把院子里的桂花树围起来。所有支出会逐笔记在账目里。', targetAmount: 30000, deadline: day(45), creatorId: 'm3', status: 'raising', createdAt: day(-20) },
      { id: 'fd2', title: '晓宇建筑夏令营助学金', purpose: '教育助学', description: '晓宇入选了暑期建筑夏令营，家族一起帮他凑齐学费和往返路费。', targetAmount: 8000, deadline: day(18), creatorId: 'm5', status: 'raising', createdAt: day(-9) },
      { id: 'fd3', title: '奶奶年度体检基金', purpose: '长辈健康', description: '为奶奶预约一次全面体检，包含心脑血管和骨密度检查。', targetAmount: 4000, deadline: day(-40), creatorId: 'm6', status: 'success', createdAt: day(-70) }
    ],
    donations: [
      { id: 'dn1', fundId: 'fd1', memberId: 'm3', amount: 3000, message: '先垫上第一笔，把屋瓦换掉。', anonymous: false, createdAt: day(-19) },
      { id: 'dn2', fundId: 'fd1', memberId: 'm5', amount: 5000, message: '', anonymous: false, createdAt: day(-18) },
      { id: 'dn3', fundId: 'fd1', memberId: 'm6', amount: 2000, message: '木梁的钱算我一份。', anonymous: false, createdAt: day(-17) },
      { id: 'dn4', fundId: 'fd1', memberId: 'm7', amount: 5000, message: '帮爷爷把老屋修好。', anonymous: false, createdAt: day(-16) },
      { id: 'dn5', fundId: 'fd1', memberId: 'm8', amount: 2000, message: '', anonymous: false, createdAt: day(-14) },
      { id: 'dn6', fundId: 'fd1', memberId: 'm4', amount: 1000, message: '老屋是根。', anonymous: false, createdAt: day(-12) },
      { id: 'dn7', fundId: 'fd1', memberId: 'm9', amount: 500, message: '我的压岁钱。', anonymous: false, createdAt: day(-6) },
      { id: 'dn8', fundId: 'fd2', memberId: 'm5', amount: 2000, message: '', anonymous: false, createdAt: day(-8) },
      { id: 'dn9', fundId: 'fd2', memberId: 'm7', amount: 1500, message: '好好看，回来讲给我们听。', anonymous: false, createdAt: day(-7) },
      { id: 'dn10', fundId: 'fd2', memberId: 'm3', amount: 1000, message: '', anonymous: false, createdAt: day(-5) },
      { id: 'dn11', fundId: 'fd2', memberId: 'm6', amount: 1000, message: '', anonymous: false, createdAt: day(-4) },
      { id: 'dn12', fundId: 'fd3', memberId: 'm5', amount: 1500, message: '', anonymous: false, createdAt: day(-66) },
      { id: 'dn13', fundId: 'fd3', memberId: 'm7', amount: 1500, message: '体检的事我来约。', anonymous: false, createdAt: day(-64) },
      { id: 'dn14', fundId: 'fd3', memberId: 'm9', amount: 500, message: '', anonymous: false, createdAt: day(-60) },
      { id: 'dn15', fundId: 'fd3', memberId: 'm4', amount: 700, message: '', anonymous: false, createdAt: day(-55) }
    ],
    aidCases: [
      { id: 'ac1', name: '周小满一家', region: '浙江丽水 · 松阳县', householdSize: 4, category: '因病', need: '父亲长期治疗，两个孩子在上学，希望支持医疗费和学杂费。', story: '家里的主要劳动力因病无法外出务工，母亲在镇上打零工。孩子成绩都很好，姐姐今年读高二。', targetAmount: 30000, contact: '村委 · 周书记', status: 'helping', createdBy: 'm3', createdAt: day(-62) },
      { id: 'ac2', name: '吴阿婆', region: '浙江衢州 · 常山县', householdSize: 1, category: '孤寡', need: '独居老人，需要每月生活物资与定期上门走访。', story: '子女早年外出后失联，阿婆一个人住在老房子里，腿脚不便，最需要的是有人常去看看。', targetAmount: 6000, contact: '村委 · 林主任', status: 'helping', createdBy: 'm6', createdAt: day(-40) },
      { id: 'ac3', name: '陈家姐弟', region: '江西上饶 · 鄱阳县', householdSize: 2, category: '因学', need: '姐弟二人的学杂费、住宿费和每月生活费。', story: '父母在外打工时发生意外，姐弟跟着外婆生活。两人都在读书，成绩稳定。', targetAmount: 12000, contact: '学校 · 王老师', status: 'pending', createdBy: 'm7', createdAt: day(-8) },
      { id: 'ac4', name: '王家小院', region: '安徽六安 · 金寨县', householdSize: 5, category: '因灾', need: '暴雨后屋顶漏雨，需要修缮房屋和更换被褥。', story: '去年暴雨把屋顶冲坏了一角，家里老人和孩子都受了潮。今年春天已经修好，家庭也恢复了生产。', targetAmount: 20000, contact: '村委 · 王主任', status: 'relieved', createdBy: 'm5', createdAt: day(-180) }
    ],
    aidRecords: [
      { id: 'ar1', caseId: 'ac1', memberId: 'm5', type: '资金', amount: 5000, content: '先转一笔医疗费，已收到村委回执。', createdAt: day(-52) },
      { id: 'ar2', caseId: 'ac1', memberId: 'm6', type: '物资', amount: 800, content: '米、面、油和两床冬被。', createdAt: day(-44) },
      { id: 'ar3', caseId: 'ac1', memberId: 'm3', type: '走访', amount: 0, content: '和村委一起去家里看了看，孩子状态不错。', createdAt: day(-20) },
      { id: 'ar4', caseId: 'ac2', memberId: 'm4', type: '物资', amount: 600, content: '送去一个月的米面和常用药。', createdAt: day(-32) },
      { id: 'ar5', caseId: 'ac2', memberId: 'm7', type: '走访', amount: 0, content: '陪阿婆聊了一下午，帮她修好了院门。', createdAt: day(-12) },
      { id: 'ar6', caseId: 'ac4', memberId: 'm5', type: '资金', amount: 12000, content: '房屋修缮款，由村委代管并公示票据。', createdAt: day(-150) },
      { id: 'ar7', caseId: 'ac4', memberId: 'm6', type: '物资', amount: 1200, content: '被褥、雨具和孩子的书包。', createdAt: day(-120) }
    ],
    wishes: [
      { id: 'w1', title: '全家一起去一次海边', description: '想带爷爷奶奶看看海，拍一张五代同堂的全家福。', authorId: 'm7', category: '家庭目标', status: 'progress', pointsCost: 300, helpers: ['m5', 'm6', 'm8'], cheers: ['m3', 'm4'], visibility: 'family', media: photo('photo-1507525428034-b723cf961d3e'), subgoals: [{ id: 's1', text: '确定大家都有空的日期', done: true }, { id: 's2', text: '选择适合长辈的住宿', done: false }, { id: 's3', text: '准备旅行基金', done: false }], thanks: '', createdAt: day(-12) },
      { id: 'w2', title: '想要一套建筑积木', description: '想搭一座自己的应县木塔，送给爷爷当生日礼物。', authorId: 'm9', category: '物品', status: 'pending', pointsCost: 120, helpers: [], cheers: ['m5', 'm7'], visibility: 'family', media: '', subgoals: [], thanks: '', createdAt: day(-3) },
      { id: 'w3', title: '学会骑两轮自行车', description: '这个春天不用再要辅助轮啦！', authorId: 'm10', category: '学习目标', status: 'completed', pointsCost: 50, helpers: ['m8'], cheers: ['m3', 'm4', 'm7'], visibility: 'family', media: photo('photo-1485965120184-e220f721d03e'), subgoals: [{ id: 's4', text: '学会保持平衡', done: true }, { id: 's5', text: '独立骑行100米', done: true }], thanks: '谢谢爸爸每个周末都陪我练习。', createdAt: day(-60) },
      { id: 'w4', title: '出版一本自己的诗集', description: '把这些年写给家人的诗整理好，印成一本小书。', authorId: 'm3', category: '个人心愿', status: 'pending', pointsCost: 0, helpers: ['m7'], cheers: ['m4', 'm5', 'm6'], visibility: 'family', media: '', subgoals: [], thanks: '', createdAt: day(-20) }
    ],
    pointAccounts: [
      { memberId: 'm3', balance: 180, level: 4 }, { memberId: 'm5', balance: 460, level: 7 }, { memberId: 'm6', balance: 520, level: 8 }, { memberId: 'm7', balance: 680, level: 9 }, { memberId: 'm8', balance: 260, level: 5 }, { memberId: 'm9', balance: 320, level: 6 }, { memberId: 'm10', balance: 120, level: 3 }
    ],
    pointLogs: [
      { id: 'pt1', memberId: 'm7', type: '任务奖励', amount: 25, note: '准备家庭聚餐采购清单', createdAt: day(-2, 16) },
      { id: 'pt2', memberId: 'm9', type: '每日签到', amount: 5, note: '连续签到第6天', createdAt: day(-1, 7) },
      { id: 'pt3', memberId: 'm10', type: '家庭互动', amount: 3, note: '收到家人的点赞', createdAt: day(-2, 18) },
      { id: 'pt4', memberId: 'm7', type: '特殊成就', amount: 20, note: '首次建立完整五代家族树', createdAt: day(-20, 12) }
    ],
    checkins: {},
    habits: [
      { id: 'h1', title: '每天阅读30分钟', assigneeId: 'm9', days: [day(-3).slice(0, 10), day(-2).slice(0, 10), day(-1).slice(0, 10)], target: 7, createdAt: day(-6) },
      { id: 'h2', title: '给爷爷奶奶问好', assigneeId: 'm7', days: [day(-1).slice(0, 10)], target: 7, createdAt: day(-4) }
    ],
    rewards: [
      { id: 'r1', title: '周末去游乐园', description: '可以选择一个喜欢的项目多玩一次。', cost: 180, stock: 2, category: '家庭活动', status: 'active' },
      { id: 'r2', title: '30分钟自由游戏时间', description: '完成学习安排后使用。', cost: 60, stock: 10, category: '亲子特权', status: 'active' },
      { id: 'r3', title: '挑选一本喜欢的书', description: '由家人陪你一起挑选。', cost: 100, stock: 5, category: '学习奖励', status: 'active' }
    ],
    redemptions: [{ id: 'rd1', rewardId: 'r3', memberId: 'm9', cost: 100, status: 'pending', createdAt: day(-1, 20) }],
    albums: [
      { id: 'a1', title: '我们的日常', description: '平凡日子，也值得珍藏', cover: photo('photo-1511895426328-dc8714191300'), visibility: 'family', createdAt: day(-100) },
      { id: 'a2', title: '糖糖成长记', description: '每一个小小的第一次', cover: photo('photo-1503454537195-1dcabb73ffb9'), visibility: 'family', createdAt: day(-300) },
      { id: 'a3', title: '2025春节团圆', description: '红红火火的一家人', cover: photo('photo-1511632765486-a01980e01a18'), visibility: 'family', createdAt: '2025-01-28T12:00:00.000Z' }
    ],
    photos: [
      { id: 'ph1', albumId: 'a1', url: photo('photo-1511895426328-dc8714191300'), type: 'image', people: ['m3', 'm4', 'm5', 'm6', 'm7'], scene: '家庭合影', location: '杭州', createdAt: lastYearToday(), comments: [{ authorId: 'm4', content: '这张要洗出来放客厅。' }] },
      { id: 'ph2', albumId: 'a1', url: photo('photo-1511632765486-a01980e01a18'), type: 'image', people: ['m5', 'm6', 'm7', 'm8'], scene: '聚餐', location: '杭州', createdAt: day(-35), comments: [] },
      { id: 'ph3', albumId: 'a2', url: photo('photo-1503454537195-1dcabb73ffb9'), type: 'image', people: ['m10'], scene: '成长记录', location: '上海', createdAt: day(-2), comments: [] },
      { id: 'ph4', albumId: 'a2', url: photo('photo-1471286174890-9c112ffca5b4'), type: 'image', people: ['m10', 'm7'], scene: '亲子时光', location: '上海', createdAt: day(-80), comments: [] },
      { id: 'ph5', albumId: 'a3', url: photo('photo-1547592180-85f173990554'), type: 'image', people: ['m4', 'm6'], scene: '家的味道', location: '杭州', createdAt: '2025-01-28T12:00:00.000Z', comments: [] },
      { id: 'ph6', albumId: 'a3', url: photo('photo-1529333166437-7750a6dd5a70'), type: 'image', people: ['m3', 'm4', 'm9'], scene: '春节', location: '杭州', createdAt: '2025-01-29T12:00:00.000Z', comments: [] },
      { id: 'ph7', albumId: 'a1', url: photo('photo-1507525428034-b723cf961d3e'), type: 'image', people: [], scene: '旅行', location: '厦门', createdAt: day(-150), comments: [] },
      { id: 'ph8', albumId: 'a1', url: photo('photo-1542037104857-ffbb0b9155fb'), type: 'image', people: ['m7', 'm8'], scene: '旅行', location: '苏州', createdAt: day(-220), comments: [] }
    ],
    notifications: [
      { id: 'n1', type: '任务', title: '任务等待你审核', content: '晓宇提交了「阅读《中国建筑史》30分钟」，请确认完成。', target: 'tasks', targetId: 't3', read: false, priority: 'high', createdAt: day(0, 9) },
      { id: 'n2', type: '活动', title: '岁末团圆家宴报名中', content: '已有8位家人参加，记得填写你的菜品偏好。', target: 'activities', targetId: 'e1', read: false, priority: 'normal', createdAt: day(0, 8) },
      { id: 'n3', type: '互动', title: '妈妈回复了你', content: '好，给你冻一盒带着。', target: 'home', targetId: 'p2', read: false, priority: 'normal', createdAt: day(-1, 19) },
      { id: 'n4', type: '纪念日', title: '爷爷的生日还有3天', content: '记得送上一句祝福，或为他准备一份小心意。', target: 'family', targetId: 'm3', read: true, priority: 'high', createdAt: day(-1, 10) },
      { id: 'n5', type: '系统', title: '家族树有新的完善', content: '你补充的曾祖父故事已保存到家族记忆。', target: 'family', targetId: 'm1', read: true, priority: 'low', createdAt: day(-3, 14) },
      { id: 'n6', type: '活动', title: '家族活动待审批', content: '「林家 × 张家西溪踏青」等待确认后才会开放报名。', target: 'activities', targetId: 'e2', read: false, priority: 'high', createdAt: day(0, 10) },
      { id: 'n7', type: '领用', title: '生活物品领用待审批', content: '晓宇申请领用东北大米 3 袋，请确认库存后处理。', target: 'supplies', targetId: 'rq1', read: false, priority: 'normal', createdAt: day(0, 8) }
    ],
    chatMessages: [
      { id: 'msg1', senderId: 'm6', content: '这周六都回来吃饭吗？', createdAt: day(0, 8), type: 'text' },
      { id: 'msg2', senderId: 'm7', content: '我们下午三点左右到，糖糖说想奶奶了。', createdAt: day(0, 8), type: 'text' },
      { id: 'msg3', senderId: 'm3', content: '好，我给你们泡茶。路上不用着急。', createdAt: day(0, 9), type: 'text' }
    ],
    healthRecords: [{ id: 'hr1', memberId: 'm3', systolic: 128, diastolic: 76, medication: '已按时服用', note: '今天散步30分钟', createdAt: day(0, 7) }],
    skills: [{ id: 'sk1', memberId: 'm3', kind: 'teach', title: '教孩子写毛笔字', description: '从握笔和基本笔画开始。' }, { id: 'sk2', memberId: 'm9', kind: 'learn', title: '想学手机摄影', description: '希望给爷爷奶奶拍好看的照片。' }],
    settings: { mode: 'standard', fontScale: 1, notifications: true, quietStart: '22:00', quietEnd: '07:00', dailyLimit: 3, watermark: false, autoSync: true, voiceAssist: false },
    analytics: { familyTotal: 128, userTotal: 864, dailyActive: 326, newFamilies: 12, trend: [42, 55, 48, 68, 73, 82, 96], featureUsage: [{ label: '家庭动态', value: 86 }, { label: '家庭相册', value: 72 }, { label: '任务墙', value: 54 }, { label: '活动组织', value: 41 }] },
    reports: [{ id: 'rep1', postId: 'p2', reporter: '家庭成员', reason: '照片中可能包含住址信息，请复核', status: 'pending', createdAt: day(0, 8) }],
    pushHistory: [{ id: 'push1', title: '周末团圆提醒', audience: '全体家庭成员', sent: 5, read: 4, createdAt: day(-3, 10) }],
    auditLogs: [{ id: 'log1', actor: '林知夏', action: '创建活动', detail: '岁末团圆家宴', createdAt: day(-4) }],
    redactionStatus: 'ready'
  };
}
