// 接口集成测试：临时数据库 + 真实 HTTP 服务 + 注入假 fetch（不联网）
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { createServer } from '../src/app.js';
import { buildSignContent, signWithPrivateKey } from '../src/alipay.js';
import { seedDatabase } from '../src/seed.js';

function countEntries(db, where) {
  const row = db.prepare(`SELECT COUNT(*) AS c FROM journal_entries WHERE ${where}`).get();
  return Number(row.c);
}

function sumAccounts(accounts) {
  return accounts.reduce(
    (acc, account) => ({ debit: acc.debit + account.debit, credit: acc.credit + account.credit }),
    { debit: 0, credit: 0 }
  );
}

test('支付宝下单 → 异步通知 → 记账 → 帮扶支出 → 退款 的完整链路', async () => {
  // 两对密钥：商户用私钥签下单链接，支付宝用私钥签异步通知
  const merchantKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const alipayKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const merchantPrivatePem = merchantKeys.privateKey.export({ type: 'pkcs8', format: 'pem' });
  const alipayPrivatePem = alipayKeys.privateKey.export({ type: 'pkcs8', format: 'pem' });
  const alipayPublicPem = alipayKeys.publicKey.export({ type: 'spki', format: 'pem' });

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jqe-api-'));
  const dbFile = path.join(dir, 'jiaquaner.db');

  const config = loadConfig({
    PORT: '0',
    DB_FILE: dbFile,
    APP_BASE_URL: 'http://127.0.0.1:5173',
    APP_ORIGINS: 'http://127.0.0.1:5173',
    PAYMENT_MODE: 'alipay',
    ALIPAY_APP_ID: '2021000000000001',
    ALIPAY_PRIVATE_KEY: merchantPrivatePem,
    ALIPAY_PUBLIC_KEY: alipayPublicPem
  });
  assert.equal(config.paymentMode, 'alipay');
  assert.equal(config.alipay.ready, true);

  const db = openDatabase(dbFile);
  seedDatabase(db);

  // 假退款网关：记录调用并返回 fund_change=Y 的成功响应
  const refundCalls = [];
  const fakeFetch = async (url, options) => {
    const form = new URLSearchParams(String(options.body));
    refundCalls.push({ url, form });
    const bizContent = JSON.parse(form.get('biz_content'));
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          alipay_trade_refund_response: {
            code: '10000',
            msg: 'Success',
            fund_change: 'Y',
            out_trade_no: bizContent.out_trade_no,
            refund_fee: bizContent.refund_amount
          }
        });
      }
    };
  };

  const server = createServer({ config, db, fetchImpl: fakeFetch });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function api(pathname, { token, method = 'GET', body } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${base}${pathname}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
  }

  function signedNotify({ outTradeNo, totalAmount, tradeStatus = 'TRADE_SUCCESS' }) {
    const params = {
      app_id: config.alipay.appId,
      charset: 'utf-8',
      notify_time: '2026-01-02 11:05:00',
      out_trade_no: outTradeNo,
      trade_no: `20260102220${String(outTradeNo).slice(-8)}`,
      trade_status: tradeStatus,
      total_amount: totalAmount,
      sign_type: 'RSA2'
    };
    params.sign = signWithPrivateKey(buildSignContent(params), alipayPrivatePem);
    return new URLSearchParams(params);
  }

  async function postNotify(params) {
    const response = await fetch(`${base}/api/alipay/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params
    });
    return { status: response.status, text: await response.text() };
  }

  try {
    // 1. 健康检查
    const health = await api('/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(health.data, { ok: true, mode: 'alipay' });

    // 2. CORS 预检
    const preflight = await fetch(`${base}/api/funds`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://127.0.0.1:5173', 'Access-Control-Request-Method': 'POST' }
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5173');

    // 3. 建立会话（创建者/管理员/普通成员各一个）
    const creatorSession = await api('/api/session', {
      method: 'POST',
      body: { inviteCode: '268518', memberId: 'm7', memberName: '林知夏' }
    });
    assert.equal(creatorSession.status, 200);
    assert.equal(creatorSession.data.role, 'creator');
    assert.equal(creatorSession.data.memberId, 'm7');
    assert.equal(creatorSession.data.familyId, 'f1');
    const token = creatorSession.data.token;

    const adminSession = await api('/api/session', {
      method: 'POST',
      body: { inviteCode: '268518', memberId: 'm5', memberName: '林建国' }
    });
    assert.equal(adminSession.data.role, 'admin');
    const adminToken = adminSession.data.token;

    const memberSession = await api('/api/session', {
      method: 'POST',
      body: { inviteCode: '268518', memberId: 'm3', memberName: '林守根' }
    });
    assert.equal(memberSession.data.role, 'member');
    const memberToken = memberSession.data.token;

    // 邀请码错误 → 401
    const badInvite = await api('/api/session', { method: 'POST', body: { inviteCode: '000000', memberId: 'm1' } });
    assert.equal(badInvite.status, 401);
    assert.equal(badInvite.data.error.code, 'INVITE_CODE_INVALID');

    // 4. 未认证请求 → 401
    const anonymous = await api('/api/funds');
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.data.error.code, 'UNAUTHORIZED');

    // 5. 众筹列表
    const fundsRes = await api('/api/funds', { token });
    assert.equal(fundsRes.status, 200);
    assert.equal(fundsRes.data.funds.length, 2);
    const fundBefore = fundsRes.data.funds.find(item => item.id === 'fd1');
    assert.equal(fundBefore.targetAmount, 30000);
    assert.equal(fundBefore.raisedAmount, 0);
    assert.equal(fundBefore.donorCount, 0);

    // 6. 下单
    const orderRes = await api('/api/funds/fd1/orders', {
      token,
      method: 'POST',
      body: { amount: 500, message: '老屋是根', anonymous: false }
    });
    assert.equal(orderRes.status, 201, JSON.stringify(orderRes.data));
    const { orderId, outTradeNo, payUrl } = orderRes.data;
    assert.ok(outTradeNo.startsWith('JQE'));
    assert.ok(payUrl.startsWith(`${config.alipay.gateway}?`));
    assert.ok(payUrl.includes('sign='));

    // 金额越界 → 400
    const tooMuch = await api('/api/funds/fd1/orders', { token, method: 'POST', body: { amount: 50001 } });
    assert.equal(tooMuch.status, 400);
    assert.equal(tooMuch.data.error.code, 'AMOUNT_OUT_OF_RANGE');

    // 7. 支付宝异步通知
    const notify = await postNotify(signedNotify({ outTradeNo, totalAmount: '500.00' }));
    assert.equal(notify.status, 200);
    assert.equal(notify.text, 'success');

    const orderDetail = await api(`/api/orders/${orderId}`, { token });
    assert.equal(orderDetail.status, 200);
    assert.equal(orderDetail.data.order.status, 'paid');
    assert.equal(orderDetail.data.order.amount, 500);

    const fundsAfter = await api('/api/funds', { token });
    const fundAfter = fundsAfter.data.funds.find(item => item.id === 'fd1');
    assert.equal(fundAfter.raisedAmount, 500);
    assert.equal(fundAfter.donorCount, 1);
    assert.equal(fundAfter.donations.length, 1);
    // donations[].id 必须是订单 id，且带 status='paid'
    assert.equal(fundAfter.donations[0].id, orderId);
    assert.equal(fundAfter.donations[0].status, 'paid');
    assert.equal(fundAfter.donations[0].amount, 500);
    assert.equal(fundAfter.donations[0].memberName, '林知夏');

    // 8. 账本：借贷平衡，且只有一条 donation_paid 分录
    const summary1 = await api('/api/ledger/summary', { token });
    assert.equal(summary1.status, 200);
    assert.equal(summary1.data.entryCount, 1);
    const totals1 = sumAccounts(summary1.data.accounts);
    assert.equal(totals1.debit, 50000);
    assert.equal(totals1.credit, 50000);
    assert.equal(summary1.data.accounts.find(account => account.code === '1001').debit, 50000);
    assert.equal(summary1.data.accounts.find(account => account.code === '2001').credit, 50000);
    assert.equal(countEntries(db, "source_type = 'donation_paid'"), 1);
    assert.equal(countEntries(db, "source_type = 'donation_paid' AND source_id = '" + orderId + "'"), 1);

    // 普通成员不能看账本
    const forbiddenSummary = await api('/api/ledger/summary', { token: memberToken });
    assert.equal(forbiddenSummary.status, 403);

    // 9. 重复通知不得重复记账
    const repeat = await postNotify(signedNotify({ outTradeNo, totalAmount: '500.00' }));
    assert.equal(repeat.text, 'success');
    const summary2 = await api('/api/ledger/summary', { token });
    assert.equal(summary2.data.entryCount, 1);
    assert.equal(countEntries(db, "source_type = 'donation_paid'"), 1);

    // 10. 金额不一致的通知必须失败，订单保持 pending
    const secondOrder = await api('/api/funds/fd1/orders', { token, method: 'POST', body: { amount: 10 } });
    assert.equal(secondOrder.status, 201);
    const badNotify = await postNotify(signedNotify({ outTradeNo: secondOrder.data.outTradeNo, totalAmount: '20.00' }));
    assert.equal(badNotify.text, 'failure');
    const secondDetail = await api(`/api/orders/${secondOrder.data.orderId}`, { token });
    assert.equal(secondDetail.data.order.status, 'pending');
    assert.equal(countEntries(db, "source_type = 'donation_paid'"), 1);

    // 篡改金额的签名通知（验签失败）同样失败
    const tampered = signedNotify({ outTradeNo: secondOrder.data.outTradeNo, totalAmount: '10.00' });
    tampered.set('total_amount', '0.01');
    const tamperedResult = await postNotify(tampered);
    assert.equal(tamperedResult.text, 'failure');

    // 11. 帮扶资金记录 → 多一条 aid_disbursement 分录
    const casesRes = await api('/api/aid/cases', { token });
    assert.equal(casesRes.status, 200);
    assert.equal(casesRes.data.cases.length, 2);
    const caseBefore = casesRes.data.cases.find(item => item.id === 'ac1');
    assert.equal(caseBefore.contact, '村委 · 周书记');
    assert.equal(caseBefore.investedAmount, 0);
    assert.deepEqual(caseBefore.records, []);

    const recordRes = await api('/api/aid/cases/ac1/records', {
      token,
      method: 'POST',
      body: { type: '资金', amount: 1000, content: '先转一笔医疗费' }
    });
    assert.equal(recordRes.status, 201, JSON.stringify(recordRes.data));
    assert.ok(recordRes.data.entryId);
    assert.equal(recordRes.data.record.amount, 1000);

    const summary3 = await api('/api/ledger/summary', { token });
    assert.equal(summary3.data.entryCount, 2);
    assert.equal(countEntries(db, "source_type = 'aid_disbursement'"), 1);
    assert.equal(summary3.data.accounts.find(account => account.code === '5601').debit, 100000);
    assert.equal(summary3.data.accounts.find(account => account.code === '1002').credit, 100000);
    const totals3 = sumAccounts(summary3.data.accounts);
    assert.equal(totals3.debit, totals3.credit);

    const casesAfter = await api('/api/aid/cases', { token });
    const caseAfter = casesAfter.data.cases.find(item => item.id === 'ac1');
    assert.equal(caseAfter.investedAmount, 1000);
    assert.equal(caseAfter.records.length, 1);
    assert.equal(caseAfter.records[0].memberName, '林知夏');

    // 12. 分录列表
    const entriesRes = await api('/api/ledger/entries?limit=10', { token });
    assert.equal(entriesRes.status, 200);
    assert.equal(entriesRes.data.entries.length, 2);
    const donationEntry = entriesRes.data.entries.find(entry => entry.sourceType === 'donation_paid');
    assert.equal(donationEntry.lines.length, 2);
    const lineDebit = donationEntry.lines.reduce((sum, line) => sum + line.debit, 0);
    const lineCredit = donationEntry.lines.reduce((sum, line) => sum + line.credit, 0);
    assert.equal(lineDebit, lineCredit);

    // 13. 退款：注入的假网关返回成功，退款项过账且幂等
    const refundRes = await api(`/api/funds/fd1/orders/${orderId}/refund`, {
      token: adminToken,
      method: 'POST',
      body: { reason: '家人重复支持' }
    });
    assert.equal(refundRes.status, 200, JSON.stringify(refundRes.data));
    assert.equal(refundRes.data.order.status, 'refunded');
    assert.equal(refundRes.data.fundChange, 'Y');
    assert.equal(refundCalls.length, 1);
    assert.equal(refundCalls[0].form.get('method'), 'alipay.trade.refund');
    assert.equal(JSON.parse(refundCalls[0].form.get('biz_content')).refund_amount, '500.00');

    const refundEntry = db
      .prepare("SELECT * FROM journal_entries WHERE source_type = 'donation_refund' AND source_id = ?")
      .get(orderId);
    assert.ok(refundEntry);
    const refundLines = db.prepare('SELECT * FROM journal_lines WHERE entry_id = ? ORDER BY rowid').all(refundEntry.id);
    assert.equal(refundLines.length, 2);
    assert.equal(refundLines[0].account_code, '2001');
    assert.equal(Number(refundLines[0].debit_cents), 50000);
    assert.equal(refundLines[1].account_code, '1001');
    assert.equal(Number(refundLines[1].credit_cents), 50000);

    const summary4 = await api('/api/ledger/summary', { token });
    assert.equal(summary4.data.entryCount, 3);
    assert.equal(summary4.data.accounts.find(account => account.code === '1001').balance, 0);
    assert.equal(summary4.data.accounts.find(account => account.code === '2001').balance, 0);

    const fundsAfterRefund = await api('/api/funds', { token });
    assert.equal(fundsAfterRefund.data.funds.find(item => item.id === 'fd1').raisedAmount, 0);

    // 重复退款被拒绝
    const refundAgain = await api(`/api/funds/fd1/orders/${orderId}/refund`, {
      token: adminToken,
      method: 'POST',
      body: { reason: '再来一次' }
    });
    assert.equal(refundAgain.status, 409);
    assert.equal(countEntries(db, "source_type = 'donation_refund'"), 1);

    // 普通成员不能退款
    const refundForbidden = await api(`/api/funds/fd1/orders/${orderId}/refund`, {
      token: memberToken,
      method: 'POST',
      body: { reason: '越权' }
    });
    assert.equal(refundForbidden.status, 403);

    // 14. 手工分录：平衡通过、不平衡报 400
    const manual = await api('/api/ledger/entries', {
      token,
      method: 'POST',
      body: {
        memo: '手工调账测试',
        lines: [
          { accountCode: '1001', debit: 100, fundId: null },
          { accountCode: '2001', credit: 100, fundId: null }
        ]
      }
    });
    assert.equal(manual.status, 201, JSON.stringify(manual.data));
    assert.equal(manual.data.entry.sourceType, 'manual');

    const unbalanced = await api('/api/ledger/entries', {
      token,
      method: 'POST',
      body: {
        memo: '不平衡',
        lines: [
          { accountCode: '1001', debit: 100 },
          { accountCode: '2001', credit: 99 }
        ]
      }
    });
    assert.equal(unbalanced.status, 400);
    assert.equal(unbalanced.data.error.code, 'LEDGER_UNBALANCED');
    assert.equal(countEntries(db, "source_type = 'manual'"), 1);

    // 15. 支付未配置时下单返回 503
    const disabledConfig = loadConfig({ ...process.env, PAYMENT_MODE: 'disabled', DB_FILE: dbFile });
    const disabledServer = createServer({ config: disabledConfig, db, fetchImpl: fakeFetch });
    await new Promise((resolve, reject) => {
      disabledServer.once('error', reject);
      disabledServer.listen(0, '127.0.0.1', resolve);
    });
    try {
      const disabledBase = `http://127.0.0.1:${disabledServer.address().port}`;
      const disabledHealth = await (await fetch(`${disabledBase}/api/health`)).json();
      assert.deepEqual(disabledHealth, { ok: true, mode: 'disabled' });
      const disabledOrder = await fetch(`${disabledBase}/api/funds/fd1/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount: 1 })
      });
      assert.equal(disabledOrder.status, 503);
      const disabledBody = await disabledOrder.json();
      assert.equal(disabledBody.error.code, 'PAYMENT_NOT_CONFIGURED');
      assert.match(disabledBody.error.message, /支付未配置/);
    } finally {
      await new Promise(resolve => {
        disabledServer.close(() => resolve());
        disabledServer.closeAllConnections();
      });
    }
  } finally {
    await new Promise(resolve => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
