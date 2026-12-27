// 账本单元测试：分录校验、金额换算、过账幂等（node --test，不联网）
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../src/db.js';
import {
  LedgerError,
  centsToYuan,
  formatCents,
  getSummary,
  listEntries,
  postAidDisbursement,
  postDonationPaid,
  postDonationRefund,
  postEntry,
  validateLines,
  yuanToCents
} from '../src/ledger.js';

test('validateLines 接受合法的平衡分录并规范化输出', () => {
  const lines = validateLines([
    { accountCode: '1001', fundId: 'fd1', debit: 1000 },
    { accountCode: '2001', fundId: 'fd1', credit: 1000 }
  ]);
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0], { accountCode: '1001', fundId: 'fd1', debit: 1000, credit: 0 });
  assert.deepEqual(lines[1], { accountCode: '2001', fundId: 'fd1', debit: 0, credit: 1000 });
  // 未提供 fundId 时规范化为 null
  const plain = validateLines([
    { accountCode: '5601', debit: 500 },
    { accountCode: '1002', credit: 500 }
  ]);
  assert.equal(plain[0].fundId, null);
});

test('validateLines 拒绝空分录与单行分录', () => {
  assert.throws(() => validateLines([]), LedgerError);
  assert.throws(() => validateLines(null), /至少需要两行/);
  assert.throws(() => validateLines([{ accountCode: '1001', debit: 100, credit: 0 }]), /至少需要两行/);
});

test('validateLines 拒绝借贷不平衡', () => {
  assert.throws(
    () =>
      validateLines([
        { accountCode: '1001', debit: 100 },
        { accountCode: '2001', credit: 99 }
      ]),
    /借贷不平衡/
  );
});

test('validateLines 拒绝负数金额（含借方/贷方为负）', () => {
  assert.throws(
    () =>
      validateLines([
        { accountCode: '1001', debit: -100 },
        { accountCode: '2001', credit: -100 }
      ]),
    /不能为负数/
  );
});

test('validateLines 拒绝同一行同时有借有贷', () => {
  assert.throws(
    () =>
      validateLines([
        { accountCode: '1001', debit: 100, credit: 100 },
        { accountCode: '2001', credit: 0, debit: 0 }
      ]),
    /不能同时有借方和贷方/
  );
});

test('validateLines 拒绝缺少科目或金额全为 0 的行', () => {
  assert.throws(
    () =>
      validateLines([
        { accountCode: '', debit: 100 },
        { accountCode: '2001', credit: 100 }
      ]),
    /缺少科目编码/
  );
  assert.throws(
    () =>
      validateLines([
        { accountCode: '1001', debit: 0 },
        { accountCode: '2001', credit: 100 }
      ]),
    /必须有借方或贷方金额/
  );
});

test('金额换算：元与分互转、两位小数格式化', () => {
  assert.equal(yuanToCents(1), 100);
  assert.equal(yuanToCents('0.01'), 1);
  assert.equal(yuanToCents('12.34'), 1234);
  assert.equal(yuanToCents(30000), 3000000);
  assert.equal(centsToYuan(1234), 12.34);
  assert.equal(centsToYuan(1), 0.01);
  assert.equal(formatCents(1), '0.01');
  assert.equal(formatCents(50000), '500.00');
  assert.equal(formatCents(0), '0.00');
  assert.throws(() => yuanToCents('abc'), /金额格式不正确/);
  assert.throws(() => yuanToCents(1.234), /两位小数/);
  assert.throws(() => yuanToCents(-1), /不能为负数/);
  assert.throws(() => centsToYuan(1.5), LedgerError);
});

test('postEntry 按 source 幂等：同一来源只产生一条分录', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jqe-ledger-'));
  const db = openDatabase(path.join(dir, 'ledger.db'));
  try {
    const base = {
      familyId: 'f1',
      entryDate: '2026-01-02',
      memo: '众筹支持到账',
      sourceType: 'donation_paid',
      sourceId: 'o_test_1',
      lines: [
        { accountCode: '1001', fundId: 'fd1', debit: 50000 },
        { accountCode: '2001', fundId: 'fd1', credit: 50000 }
      ]
    };

    const first = postEntry(db, base);
    assert.equal(first.created, true);
    assert.equal(first.entry.entryNo, 1);
    assert.equal(first.entry.lines.length, 2);

    // 重复过账（即使金额被改动）也只返回原分录，不新增记账
    const second = postEntry(db, {
      ...base,
      lines: [
        { accountCode: '1001', debit: 1 },
        { accountCode: '2001', credit: 1 }
      ]
    });
    assert.equal(second.created, false);
    assert.equal(second.entry.id, first.entry.id);

    const entries = Number(db.prepare('SELECT COUNT(*) AS c FROM journal_entries').get().c);
    const lines = Number(db.prepare('SELECT COUNT(*) AS c FROM journal_lines').get().c);
    assert.equal(entries, 1);
    assert.equal(lines, 2);

    // 科目不存在时报错并整笔回滚
    assert.throws(
      () =>
        postEntry(db, {
          ...base,
          sourceId: 'o_test_2',
          lines: [
            { accountCode: '9999', debit: 100 },
            { accountCode: '2001', credit: 100 }
          ]
        }),
      /科目不存在/
    );
    assert.equal(Number(db.prepare('SELECT COUNT(*) AS c FROM journal_entries').get().c), 1);

    // 余额汇总：资产/费用按借方为正，负债按贷方为正
    const summary = getSummary(db, 'f1');
    assert.equal(summary.entryCount, 1);
    const account1001 = summary.accounts.find(account => account.code === '1001');
    const account2001 = summary.accounts.find(account => account.code === '2001');
    assert.equal(account1001.debit, 50000);
    assert.equal(account1001.balance, 50000);
    assert.equal(account2001.credit, 50000);
    assert.equal(account2001.balance, 50000);

    // 其它家庭看不到这些分录
    assert.equal(getSummary(db, 'f2').entryCount, 0);

    // 捐赠退款与帮扶支出的方向
    postDonationRefund(db, { familyId: 'f1', orderId: 'o_test_1', fundId: 'fd1', amountCents: 50000 });
    postAidDisbursement(db, { familyId: 'f1', recordId: 'ar_test_1', amountCents: 10000 });
    const summary2 = getSummary(db, 'f1');
    assert.equal(summary2.entryCount, 3);
    assert.equal(summary2.accounts.find(account => account.code === '1001').balance, 0);
    assert.equal(summary2.accounts.find(account => account.code === '2001').balance, 0);
    assert.equal(summary2.accounts.find(account => account.code === '5601').balance, 10000);
    assert.equal(summary2.accounts.find(account => account.code === '1002').balance, -10000);

    const listed = listEntries(db, 'f1', 10);
    assert.equal(listed.length, 3);
    assert.equal(listed[0].entryNo, 3);
    assert.equal(listed[0].sourceType, 'aid_disbursement');
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('postEntry 记录捐赠过账与支出过账的科目方向', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jqe-ledger-'));
  const db = openDatabase(path.join(dir, 'ledger.db'));
  try {
    postDonationPaid(db, { familyId: 'f1', orderId: 'o_1', fundId: 'fd2', amountCents: 100 });
    const entry = db.prepare("SELECT id FROM journal_entries WHERE source_type = 'donation_paid' AND source_id = 'o_1'").get();
    const lines = db.prepare('SELECT * FROM journal_lines WHERE entry_id = ? ORDER BY rowid').all(entry.id);
    assert.equal(lines[0].account_code, '1001');
    assert.equal(Number(lines[0].debit_cents), 100);
    assert.equal(lines[0].fund_id, 'fd2');
    assert.equal(lines[1].account_code, '2001');
    assert.equal(Number(lines[1].credit_cents), 100);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
