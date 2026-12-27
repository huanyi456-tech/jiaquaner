// 演示数据：家庭「林家小院」+ 2 个众筹项目 + 2 个帮扶对象
// 可重复执行（INSERT OR IGNORE，不会产生重复数据）
import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.js';
import { openDatabase } from './db.js';

const DAY = 24 * 60 * 60 * 1000;

function daysLater(days) {
  return new Date(Date.now() + days * DAY).toISOString();
}

function daysAgo(days) {
  return new Date(Date.now() - days * DAY).toISOString();
}

export function seedDatabase(db) {
  const createdAt = new Date().toISOString();

  db.prepare('INSERT OR IGNORE INTO families (id, name, invite_code, created_at) VALUES (?, ?, ?, ?)').run(
    'f1',
    '林家小院',
    '268518',
    createdAt
  );

  const members = [
    ['m7', '林知夏', 'creator'],
    ['m5', '林建国', 'admin'],
    ['m6', '陈婉', 'admin'],
    ['m3', '林守根', 'member'],
    ['m9', '林晓宇', 'member']
  ];
  const insertMember = db.prepare(
    'INSERT OR IGNORE INTO members (id, family_id, name, role, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  for (const [id, name, role] of members) {
    insertMember.run(id, 'f1', name, role, createdAt);
  }

  const funds = [
    {
      id: 'fd1',
      title: '修缮绍兴祖屋',
      purpose: '祖屋修缮',
      description: '老屋的屋瓦和木梁需要整体检修，顺便把院子里的桂花树围起来。所有支出会逐笔记在账目里。',
      targetCents: 3000000,
      deadline: daysLater(45),
      creatorId: 'm3',
      createdAt: daysAgo(20)
    },
    {
      id: 'fd2',
      title: '晓宇建筑夏令营助学金',
      purpose: '教育助学',
      description: '晓宇入选了暑期建筑夏令营，家族一起帮他凑齐学费和往返路费。',
      targetCents: 800000,
      deadline: daysLater(18),
      creatorId: 'm5',
      createdAt: daysAgo(9)
    }
  ];
  const insertFund = db.prepare(
    `INSERT OR IGNORE INTO funds (id, family_id, title, purpose, description, target_cents, deadline, creator_id, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const fund of funds) {
    insertFund.run(
      fund.id,
      'f1',
      fund.title,
      fund.purpose,
      fund.description,
      fund.targetCents,
      fund.deadline,
      fund.creatorId,
      'raising',
      fund.createdAt
    );
  }

  const cases = [
    {
      id: 'ac1',
      name: '周小满一家',
      region: '浙江丽水 · 松阳县',
      category: '因病',
      need: '父亲长期治疗，两个孩子在上学，希望支持医疗费和学杂费。',
      story: '家里的主要劳动力因病无法外出务工，母亲在镇上打零工。孩子成绩都很好，姐姐今年读高二。',
      targetCents: 3000000,
      contact: '村委 · 周书记',
      status: 'helping',
      createdBy: 'm3',
      createdAt: daysAgo(62)
    },
    {
      id: 'ac2',
      name: '吴阿婆',
      region: '浙江衢州 · 常山县',
      category: '孤寡',
      need: '独居老人，需要每月生活物资与定期上门走访。',
      story: '子女早年外出后失联，阿婆一个人住在老房子里，腿脚不便，最需要的是有人常去看看。',
      targetCents: 600000,
      contact: '村委 · 林主任',
      status: 'helping',
      createdBy: 'm6',
      createdAt: daysAgo(40)
    }
  ];
  const insertCase = db.prepare(
    `INSERT OR IGNORE INTO aid_cases (id, family_id, name, region, category, need, story, target_cents, contact, status, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const item of cases) {
    insertCase.run(
      item.id,
      'f1',
      item.name,
      item.region,
      item.category,
      item.need,
      item.story,
      item.targetCents,
      item.contact,
      item.status,
      item.createdBy,
      item.createdAt
    );
  }

  return { familyId: 'f1', inviteCode: '268518', members: members.length, funds: funds.length, cases: cases.length };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const config = loadConfig();
  const db = openDatabase(config.dbFile);
  const result = seedDatabase(db);
  db.close();
  console.log(`[家圈儿] 演示数据已就绪：家庭 ${result.familyId}（邀请码 ${result.inviteCode}），成员 ${result.members} 位，众筹 ${result.funds} 个，帮扶对象 ${result.cases} 个`);
  console.log(`[家圈儿] 数据库文件：${config.dbFile}`);
}
