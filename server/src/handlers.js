// 业务接口实现：把 HTTP 请求翻译成对数据库/账本/支付宝的调用
// 约定：请求与响应中的业务金额为「元」，账本接口金额为「分」，数据库内部全部存「分」
import crypto from 'node:crypto';
import { nowIso, todayIso, withTransaction } from './db.js';
import {
  centsToYuan,
  getSummary,
  listEntries,
  postAidDisbursement,
  postDonationPaid,
  postDonationRefund,
  postEntry,
  yuanToCents
} from './ledger.js';
import { createSession, readSession } from './auth.js';
import { buildPagePayUrl, refund as alipayRefund, verifyNotify } from './alipay.js';

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

// 统一的字符串清洗：去首尾空格并截断长度
function str(value, maxLength) {
  return String(value === undefined || value === null ? '' : value).trim().slice(0, maxLength);
}

function jsonBody(request) {
  const raw = request.rawBody;
  if (!raw || raw.length === 0) return {};
  let parsed;
  try {
    parsed = JSON.parse(raw.toString('utf8'));
  } catch {
    throw new HttpError(400, 'INVALID_JSON', '请求体不是合法的 JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'INVALID_JSON', '请求体必须是 JSON 对象');
  }
  return parsed;
}

function formBody(request) {
  const raw = request.rawBody;
  if (!raw || raw.length === 0) return {};
  return Object.fromEntries(new URLSearchParams(raw.toString('utf8')));
}

function normalizePath(pathname) {
  const value = String(pathname || '/');
  if (value.length > 1 && value.endsWith('/')) return value.replace(/\/+$/, '');
  return value;
}

function parsePathParam(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizeDeadline(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function pickLimit(query) {
  const raw = query ? query.get('limit') : null;
  if (raw === null || raw === '') return 50;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 50;
  return Math.min(200, parsed);
}

export function createHandlers(context) {
  const { config, db } = context;
  const fetchImpl = context.fetchImpl || globalThis.fetch;

  // ---------- 通用辅助 ----------

  function requireSession(request) {
    const header = String(request.headers.authorization || request.headers.Authorization || '').trim();
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match) throw new HttpError(401, 'UNAUTHORIZED', '缺少登录凭证，请先建立家庭会话');
    const session = readSession(db, match[1], { ttlDays: config.sessionTtlDays });
    if (!session) throw new HttpError(401, 'SESSION_EXPIRED', '登录已过期，请重新进入家庭');
    return session;
  }

  function isManager(session) {
    return session.role === 'creator' || session.role === 'admin';
  }

  function requireManager(session) {
    if (!isManager(session)) {
      throw new HttpError(403, 'FORBIDDEN', '只有家庭创建者或管理员可以执行该操作');
    }
  }

  function findFund(familyId, fundId) {
    const fund = db.prepare('SELECT * FROM funds WHERE id = ? AND family_id = ?').get(fundId, familyId);
    if (!fund) throw new HttpError(404, 'FUND_NOT_FOUND', '众筹项目不存在');
    return fund;
  }

  // ---------- 视图序列化 ----------

  // 众筹项目视图：金额元，donations 只含已支付订单，匿名显示为「匿名家人」
  function toFundView(fund, orders) {
    const paid = (orders || []).filter(order => order.status === 'paid');
    const raisedCents = paid.reduce((sum, order) => sum + Number(order.amount_cents), 0);
    const donorIds = new Set(paid.map(order => order.member_id).filter(Boolean));
    return {
      id: fund.id,
      title: fund.title,
      purpose: fund.purpose,
      description: fund.description || '',
      targetAmount: centsToYuan(fund.target_cents),
      raisedAmount: centsToYuan(raisedCents),
      donorCount: donorIds.size,
      deadline: fund.deadline,
      status: fund.status,
      createdAt: fund.created_at,
      donations: paid.map(order => ({
        // 这里的 id 是订单 id，前端退款接口直接使用
        id: order.id,
        memberName: order.anonymous ? '匿名家人' : (order.member_name || '家人'),
        amount: centsToYuan(order.amount_cents),
        message: order.message || '',
        anonymous: Boolean(order.anonymous),
        createdAt: order.paid_at || order.created_at,
        status: order.status
      }))
    };
  }

  function toOrderView(order) {
    return {
      id: order.id,
      outTradeNo: order.out_trade_no,
      fundId: order.fund_id,
      memberId: order.member_id,
      amount: centsToYuan(order.amount_cents),
      message: order.message || '',
      anonymous: Boolean(order.anonymous),
      status: order.status,
      channel: order.channel,
      tradeNo: order.trade_no || '',
      paidAt: order.paid_at || null,
      refundedAt: order.refunded_at || null,
      createdAt: order.created_at
    };
  }

  function toRecordView(record) {
    return {
      id: record.id,
      memberName: record.member_name || '家人',
      type: record.type,
      amount: centsToYuan(record.amount_cents),
      content: record.content || '',
      createdAt: record.created_at
    };
  }

  function toCaseView(aidCase, records) {
    const list = records || [];
    const investedCents = list
      .filter(record => record.type === '资金')
      .reduce((sum, record) => sum + Number(record.amount_cents), 0);
    return {
      id: aidCase.id,
      name: aidCase.name,
      region: aidCase.region,
      category: aidCase.category,
      need: aidCase.need,
      story: aidCase.story || '',
      targetAmount: centsToYuan(aidCase.target_cents),
      contact: aidCase.contact || '',
      status: aidCase.status,
      createdAt: aidCase.created_at,
      investedAmount: centsToYuan(investedCents),
      records: list.map(toRecordView)
    };
  }

  function ordersOfFamily(familyId) {
    return db
      .prepare(
        `SELECT o.*, m.name AS member_name
         FROM orders o
         LEFT JOIN members m ON m.id = o.member_id
         WHERE o.family_id = ?
         ORDER BY COALESCE(o.paid_at, o.created_at) DESC`
      )
      .all(familyId);
  }

  function recordsOfFamily(familyId) {
    return db
      .prepare(
        `SELECT r.*, m.name AS member_name
         FROM aid_records r
         LEFT JOIN members m ON m.id = r.member_id
         WHERE r.family_id = ?
         ORDER BY r.created_at ASC`
      )
      .all(familyId);
  }

  // ---------- 路由 ----------

  async function handle(request) {
    const method = String(request.method || 'GET').toUpperCase();
    const path = normalizePath(request.pathname);
    let match;

    if (method === 'GET' && path === '/api/health') return health();
    if (method === 'POST' && path === '/api/session') return createSessionHandler(request);

    if (method === 'GET' && path === '/api/funds') return listFunds(request);
    if (method === 'POST' && path === '/api/funds') return createFund(request);
    if (method === 'POST' && (match = /^\/api\/funds\/([^/]+)\/close$/.exec(path))) {
      return closeFund(request, parsePathParam(match[1]));
    }
    if (method === 'POST' && (match = /^\/api\/funds\/([^/]+)\/orders$/.exec(path))) {
      return createOrder(request, parsePathParam(match[1]));
    }
    if (method === 'POST' && (match = /^\/api\/funds\/([^/]+)\/orders\/([^/]+)\/refund$/.exec(path))) {
      return refundOrder(request, parsePathParam(match[1]), parsePathParam(match[2]));
    }
    if (method === 'GET' && (match = /^\/api\/orders\/([^/]+)$/.exec(path))) {
      return getOrder(request, parsePathParam(match[1]));
    }

    if (method === 'POST' && path === '/api/alipay/notify') return alipayNotify(request);
    if (method === 'GET' && path === '/api/alipay/return') return alipayReturn(request);

    if (method === 'GET' && path === '/api/aid/cases') return listAidCases(request);
    if (method === 'POST' && path === '/api/aid/cases') return createAidCase(request);
    if (method === 'PATCH' && (match = /^\/api\/aid\/cases\/([^/]+)$/.exec(path))) {
      return patchAidCase(request, parsePathParam(match[1]));
    }
    if (method === 'POST' && (match = /^\/api\/aid\/cases\/([^/]+)\/records$/.exec(path))) {
      return createAidRecord(request, parsePathParam(match[1]));
    }

    if (method === 'GET' && path === '/api/ledger/summary') return ledgerSummary(request);
    if (method === 'GET' && path === '/api/ledger/entries') return ledgerEntries(request);
    if (method === 'POST' && path === '/api/ledger/entries') return createLedgerEntry(request);

    throw new HttpError(404, 'NOT_FOUND', `接口不存在：${method} ${path}`);
  }

  // ---------- 健康检查 ----------

  function health() {
    return {
      status: 200,
      body: { ok: true, mode: config.paymentMode === 'alipay' ? 'alipay' : 'disabled' }
    };
  }

  // ---------- 会话 ----------

  function createSessionHandler(request) {
    const body = jsonBody(request);
    const inviteCode = str(body.inviteCode, 32);
    if (!inviteCode) throw new HttpError(400, 'INVITE_CODE_REQUIRED', '请填写家庭邀请码');

    const family = db.prepare('SELECT * FROM families WHERE invite_code = ?').get(inviteCode);
    if (!family) throw new HttpError(401, 'INVITE_CODE_INVALID', '邀请码不存在，请核对后重试');

    const requestedId = str(body.memberId, 64);
    const memberName = str(body.memberName, 32) || '家人';

    const result = withTransaction(db, () => {
      let member = null;
      if (requestedId) {
        member = db.prepare('SELECT * FROM members WHERE id = ? AND family_id = ?').get(requestedId, family.id);
      }
      if (!member) {
        const countRow = db.prepare('SELECT COUNT(*) AS c FROM members WHERE family_id = ?').get(family.id);
        const role = Number(countRow.c) === 0 ? 'creator' : 'member';
        // 传入的 memberId 属于其它家庭时不能复用，重新生成
        const idTaken = requestedId ? db.prepare('SELECT 1 AS ok FROM members WHERE id = ?').get(requestedId) : null;
        const id = requestedId && !idTaken ? requestedId : `m_${crypto.randomBytes(8).toString('hex')}`;
        db.prepare('INSERT INTO members (id, family_id, name, role, created_at) VALUES (?, ?, ?, ?, ?)').run(
          id,
          family.id,
          memberName,
          role,
          nowIso()
        );
        member = db.prepare('SELECT * FROM members WHERE id = ?').get(id);
      }
      const token = createSession(db, { memberId: member.id, familyId: family.id });
      return { token, member };
    });

    return {
      status: 200,
      body: {
        token: result.token,
        familyId: family.id,
        memberId: result.member.id,
        name: result.member.name,
        role: result.member.role
      }
    };
  }

  // ---------- 众筹项目 ----------

  function listFunds(request) {
    const session = requireSession(request);
    const funds = db.prepare('SELECT * FROM funds WHERE family_id = ? ORDER BY created_at DESC').all(session.familyId);
    const orders = ordersOfFamily(session.familyId);
    const grouped = new Map();
    for (const order of orders) {
      if (!grouped.has(order.fund_id)) grouped.set(order.fund_id, []);
      grouped.get(order.fund_id).push(order);
    }
    return {
      status: 200,
      body: { funds: funds.map(fund => toFundView(fund, grouped.get(fund.id) || [])) }
    };
  }

  function createFund(request) {
    const session = requireSession(request);
    const body = jsonBody(request);
    const title = str(body.title, 60);
    if (!title) throw new HttpError(400, 'TITLE_REQUIRED', '请填写众筹项目标题');
    const purpose = str(body.purpose, 20) || '家族众筹';
    const description = str(body.description, 500);
    const targetCents = yuanToCents(body.targetAmount);
    if (targetCents < 100) throw new HttpError(400, 'TARGET_TOO_SMALL', '目标金额不能低于 1 元');
    const deadline = normalizeDeadline(body.deadline) || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const fundId = `fd_${crypto.randomBytes(8).toString('hex')}`;
    const fund = withTransaction(db, () => {
      db.prepare(
        `INSERT INTO funds (id, family_id, title, purpose, description, target_cents, deadline, creator_id, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(fundId, session.familyId, title, purpose, description, targetCents, deadline, session.memberId, 'raising', nowIso());
      return db.prepare('SELECT * FROM funds WHERE id = ?').get(fundId);
    });

    return { status: 201, body: { fund: toFundView(fund, []) } };
  }

  function closeFund(request, fundId) {
    const session = requireSession(request);
    requireManager(session);
    const fund = findFund(session.familyId, fundId);
    const updated = withTransaction(db, () => {
      if (fund.status === 'closed') throw new HttpError(409, 'FUND_ALREADY_CLOSED', '该项目已经结束');
      db.prepare("UPDATE funds SET status = 'closed' WHERE id = ?").run(fund.id);
      return db.prepare('SELECT * FROM funds WHERE id = ?').get(fund.id);
    });
    const orders = ordersOfFamily(session.familyId).filter(order => order.fund_id === fund.id);
    return { status: 200, body: { fund: toFundView(updated, orders) } };
  }

  // ---------- 支付订单 ----------

  function createOrder(request, fundId) {
    const session = requireSession(request);
    const fund = findFund(session.familyId, fundId);
    if (fund.status !== 'raising') {
      throw new HttpError(409, 'FUND_NOT_RAISING', '该项目已结束或已达成，暂时不能继续支持');
    }
    const body = jsonBody(request);
    const amountCents = yuanToCents(body.amount);
    if (amountCents < 1 || amountCents > 5000000) {
      throw new HttpError(400, 'AMOUNT_OUT_OF_RANGE', '支持金额需在 0.01 元至 50000 元之间');
    }
    const message = str(body.message, 200);
    const anonymous = body.anonymous ? 1 : 0;

    if (config.paymentMode !== 'alipay' || !config.alipay.ready) {
      throw new HttpError(
        503,
        'PAYMENT_NOT_CONFIGURED',
        '支付未配置：请在 server/.env 中设置 PAYMENT_MODE=alipay 并填写支付宝 APP ID 与应用私钥、支付宝公钥'
      );
    }

    const created = withTransaction(db, () => {
      const orderId = `o_${crypto.randomBytes(8).toString('hex')}`;
      const outTradeNo = `JQE${Date.now()}${crypto.randomBytes(4).toString('hex')}`;
      db.prepare(
        `INSERT INTO orders (id, out_trade_no, family_id, fund_id, member_id, amount_cents, message, anonymous, status, channel, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        orderId,
        outTradeNo,
        session.familyId,
        fund.id,
        session.memberId,
        amountCents,
        message,
        anonymous,
        'pending',
        'alipay',
        nowIso()
      );
      // 下单链接依赖支付宝密钥，放到事务里是为了生成失败时一并回滚订单
      const payUrl = buildPagePayUrl(config.alipay, {
        outTradeNo,
        amountCents,
        subject: fund.title,
        notifyUrl: config.alipay.notifyUrl,
        returnUrl: config.alipay.returnUrl
      });
      return { orderId, outTradeNo, payUrl };
    });

    return { status: 201, body: created };
  }

  function getOrder(request, orderId) {
    const session = requireSession(request);
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND family_id = ?').get(orderId, session.familyId);
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', '订单不存在');
    if (order.member_id !== session.memberId && !isManager(session)) {
      throw new HttpError(403, 'FORBIDDEN', '只能查看自己发起的订单');
    }
    return { status: 200, body: { order: toOrderView(order) } };
  }

  // 支付宝异步通知：验签 + 校验金额与订单 + 幂等置为已支付并过账
  function alipayNotify(request) {
    const params = formBody(request);
    const verified = verifyNotify(params, config.alipay);
    if (!verified.ok) return textResult('failure');

    const order = db.prepare('SELECT * FROM orders WHERE out_trade_no = ?').get(verified.order.outTradeNo);
    if (!order) return textResult('failure');
    // 金额必须与订单完全一致（分）
    if (verified.order.totalAmountCents !== Number(order.amount_cents)) return textResult('failure');

    withTransaction(db, () => {
      const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
      if (!fresh || fresh.status === 'paid' || fresh.status === 'refunded') return;
      db.prepare('UPDATE orders SET status = ?, trade_no = ?, paid_at = ?, raw_notify = ? WHERE id = ?').run(
        'paid',
        verified.order.tradeNo || fresh.trade_no || null,
        nowIso(),
        JSON.stringify(verified.order.params),
        fresh.id
      );
      postDonationPaid(db, {
        familyId: fresh.family_id,
        orderId: fresh.id,
        fundId: fresh.fund_id,
        amountCents: Number(fresh.amount_cents)
      });
    });

    return textResult('success');
  }

  function alipayReturn(request) {
    const outTradeNo = request.query ? request.query.get('out_trade_no') || '' : '';
    return { status: 302, redirect: `${config.appBaseUrl}/?paid=${encodeURIComponent(outTradeNo)}#funding` };
  }

  async function refundOrder(request, fundId, orderId) {
    const session = requireSession(request);
    requireManager(session);
    const fund = findFund(session.familyId, fundId);
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND family_id = ?').get(orderId, session.familyId);
    if (!order || order.fund_id !== fund.id) throw new HttpError(404, 'ORDER_NOT_FOUND', '订单不存在');
    if (order.status !== 'paid') throw new HttpError(409, 'ORDER_NOT_REFUNDABLE', '只有已支付的订单可以退款');
    if (config.paymentMode !== 'alipay' || !config.alipay.ready) {
      throw new HttpError(503, 'PAYMENT_NOT_CONFIGURED', '支付未配置：无法调用支付宝退款');
    }

    const body = jsonBody(request);
    const reason = str(body.reason, 100);

    const refunded = await alipayRefund(config.alipay, {
      outTradeNo: order.out_trade_no,
      tradeNo: order.trade_no || '',
      refundCents: Number(order.amount_cents),
      outRequestNo: `RF${Date.now()}${crypto.randomBytes(3).toString('hex')}`,
      fetchImpl
    });
    if (!refunded.ok) {
      throw new HttpError(400, 'REFUND_FAILED', `支付宝退款未成功：${refunded.reason}`);
    }

    const updated = withTransaction(db, () => {
      db.prepare("UPDATE orders SET status = 'refunded', refunded_at = ? WHERE id = ? AND status = 'paid'").run(
        nowIso(),
        order.id
      );
      // 退款分录：借 2001 / 贷 1001，source_id 用订单 id，保证重复调用不会重复记账
      postDonationRefund(db, {
        familyId: order.family_id,
        orderId: order.id,
        fundId: order.fund_id,
        amountCents: Number(order.amount_cents),
        memo: reason ? `众筹退款：${reason}` : '众筹支持退款'
      });
      return db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
    });

    return {
      status: 200,
      body: {
        order: toOrderView(updated),
        refundAmount: centsToYuan(order.amount_cents),
        fundChange: refunded.fundChange
      }
    };
  }

  // ---------- 扶贫帮扶 ----------

  function listAidCases(request) {
    const session = requireSession(request);
    const cases = db
      .prepare('SELECT * FROM aid_cases WHERE family_id = ? ORDER BY created_at DESC')
      .all(session.familyId);
    const records = recordsOfFamily(session.familyId);
    const grouped = new Map();
    for (const record of records) {
      if (!grouped.has(record.case_id)) grouped.set(record.case_id, []);
      grouped.get(record.case_id).push(record);
    }
    return {
      status: 200,
      body: { cases: cases.map(aidCase => toCaseView(aidCase, grouped.get(aidCase.id) || [])) }
    };
  }

  function createAidCase(request) {
    const session = requireSession(request);
    const body = jsonBody(request);
    const name = str(body.name, 40);
    if (!name) throw new HttpError(400, 'NAME_REQUIRED', '请填写帮扶对象名称');
    const region = str(body.region, 60);
    const category = str(body.category, 20) || '其他';
    const need = str(body.need, 200);
    if (!need) throw new HttpError(400, 'NEED_REQUIRED', '请填写帮扶需求');
    const story = str(body.story, 500);
    const contact = str(body.contact, 60);
    const targetCents = body.targetAmount === undefined || body.targetAmount === null || body.targetAmount === ''
      ? 0
      : yuanToCents(body.targetAmount);

    const caseId = `ac_${crypto.randomBytes(8).toString('hex')}`;
    const aidCase = withTransaction(db, () => {
      db.prepare(
        `INSERT INTO aid_cases (id, family_id, name, region, category, need, story, target_cents, contact, status, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(caseId, session.familyId, name, region, category, need, story, targetCents, contact, 'pending', session.memberId, nowIso());
      return db.prepare('SELECT * FROM aid_cases WHERE id = ?').get(caseId);
    });

    return { status: 201, body: { case: toCaseView(aidCase, []) } };
  }

  function patchAidCase(request, caseId) {
    const session = requireSession(request);
    const body = jsonBody(request);
    const status = str(body.status, 20);
    if (!['pending', 'helping', 'relieved'].includes(status)) {
      throw new HttpError(400, 'STATUS_INVALID', '状态只能是 pending、helping 或 relieved');
    }
    const aidCase = db.prepare('SELECT * FROM aid_cases WHERE id = ? AND family_id = ?').get(caseId, session.familyId);
    if (!aidCase) throw new HttpError(404, 'AID_CASE_NOT_FOUND', '帮扶对象不存在');
    // 标记「已脱贫」会关账，只有创建者/管理员可以操作
    if (status === 'relieved') requireManager(session);

    const updated = withTransaction(db, () => {
      db.prepare('UPDATE aid_cases SET status = ? WHERE id = ?').run(status, aidCase.id);
      return db.prepare('SELECT * FROM aid_cases WHERE id = ?').get(aidCase.id);
    });
    const records = recordsOfFamily(session.familyId).filter(record => record.case_id === aidCase.id);
    return { status: 200, body: { case: toCaseView(updated, records) } };
  }

  function createAidRecord(request, caseId) {
    const session = requireSession(request);
    const aidCase = db.prepare('SELECT * FROM aid_cases WHERE id = ? AND family_id = ?').get(caseId, session.familyId);
    if (!aidCase) throw new HttpError(404, 'AID_CASE_NOT_FOUND', '帮扶对象不存在');

    const body = jsonBody(request);
    const type = str(body.type, 20);
    if (!type) throw new HttpError(400, 'RECORD_TYPE_REQUIRED', '请选择帮扶记录类型');
    const amountCents = body.amount === undefined || body.amount === null || body.amount === ''
      ? 0
      : yuanToCents(body.amount);
    const content = str(body.content, 200);

    const created = withTransaction(db, () => {
      const recordId = `ar_${crypto.randomBytes(8).toString('hex')}`;
      let entryId = null;
      // 资金支出才过账：借 5601 帮扶支出 / 贷 1002 银行存款
      if (type === '资金' && amountCents > 0) {
        const posted = postAidDisbursement(db, {
          familyId: session.familyId,
          recordId,
          amountCents,
          entryDate: todayIso(),
          memo: `帮扶支出：${aidCase.name}`
        });
        entryId = posted.entry.id;
      }
      db.prepare(
        `INSERT INTO aid_records (id, family_id, case_id, member_id, type, amount_cents, content, entry_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(recordId, session.familyId, aidCase.id, session.memberId, type, amountCents, content, entryId, nowIso());

      // 有帮扶动作就不再停留在「待确认」
      if (aidCase.status === 'pending') {
        db.prepare("UPDATE aid_cases SET status = 'helping' WHERE id = ?").run(aidCase.id);
      }
      const record = db
        .prepare(
          `SELECT r.*, m.name AS member_name FROM aid_records r
           LEFT JOIN members m ON m.id = r.member_id WHERE r.id = ?`
        )
        .get(recordId);
      return { record, entryId };
    });

    return { status: 201, body: { record: toRecordView(created.record), entryId: created.entryId } };
  }

  // ---------- 账本 ----------

  function ledgerSummary(request) {
    const session = requireSession(request);
    requireManager(session);
    return { status: 200, body: getSummary(db, session.familyId) };
  }

  function ledgerEntries(request) {
    const session = requireSession(request);
    requireManager(session);
    return { status: 200, body: { entries: listEntries(db, session.familyId, pickLimit(request.query)) } };
  }

  function createLedgerEntry(request) {
    const session = requireSession(request);
    requireManager(session);
    const body = jsonBody(request);
    if (!Array.isArray(body.lines)) throw new HttpError(400, 'LINES_REQUIRED', '请提供分录行 lines');
    const memo = str(body.memo, 120) || '手工调账';
    // 账本接口金额单位为「分」
    const posted = postEntry(db, {
      familyId: session.familyId,
      entryDate: str(body.entryDate, 10) || todayIso(),
      memo,
      sourceType: 'manual',
      sourceId: `manual_${crypto.randomBytes(8).toString('hex')}`,
      lines: body.lines
    });
    return { status: 201, body: { entry: posted.entry } };
  }

  function textResult(text) {
    return { status: 200, text };
  }

  return handle;
}
