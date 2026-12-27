// 复式记账核心：分录校验、幂等过账、余额汇总
// 金额一律使用整数「分」
import crypto from 'node:crypto';
import { withTransaction } from './db.js';

export class LedgerError extends Error {
  constructor(message, code = 'LEDGER_INVALID') {
    super(message);
    this.name = 'LedgerError';
    this.code = code;
  }
}

// 科目编码常量
export const ACCOUNT = {
  ALIPAY_IN_TRANSIT: '1001', // 支付宝在途资金
  BANK_DEPOSIT: '1002', // 银行存款
  FUND_RESTRICTED: '2001', // 众筹项目专项资金
  AID_EXPENSE: '5601' // 帮扶支出
};

// 元（数字或字符串）转成分，最多保留两位小数
export function yuanToCents(value) {
  if (value === undefined || value === null || value === '') {
    throw new LedgerError('金额不能为空', 'AMOUNT_INVALID');
  }
  const number = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(number)) {
    throw new LedgerError('金额格式不正确', 'AMOUNT_INVALID');
  }
  const cents = Math.round(number * 100);
  if (Math.abs(number * 100 - cents) > 1e-6) {
    throw new LedgerError('金额最多保留两位小数', 'AMOUNT_INVALID');
  }
  if (cents < 0) {
    throw new LedgerError('金额不能为负数', 'AMOUNT_INVALID');
  }
  return cents;
}

// 分转元，用于 API 对外展示
export function centsToYuan(cents) {
  const value = Number(cents);
  if (!Number.isInteger(value)) {
    throw new LedgerError('金额必须是整数分', 'AMOUNT_INVALID');
  }
  return value / 100;
}

// 分转「元」字符串，固定两位小数（避免浮点误差）
export function formatCents(cents) {
  const value = Number(cents);
  if (!Number.isInteger(value)) {
    throw new LedgerError('金额必须是整数分', 'AMOUNT_INVALID');
  }
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

// 分录里的金额必须是整数分
function lineCents(value) {
  if (value === undefined || value === null || value === '') return 0;
  const number = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(number)) {
    throw new LedgerError('分录金额格式不正确', 'AMOUNT_INVALID');
  }
  if (!Number.isInteger(number)) {
    throw new LedgerError('分录金额必须是整数分', 'AMOUNT_INVALID');
  }
  if (number < 0) {
    throw new LedgerError('分录金额不能为负数', 'AMOUNT_INVALID');
  }
  return number;
}

// 校验并规范化分录行：至少两行、借贷平衡、非负、单行不能同时有借有贷
export function validateLines(lines) {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new LedgerError('分录至少需要两行', 'LEDGER_LINES_INVALID');
  }
  let totalDebit = 0;
  let totalCredit = 0;
  const normalized = lines.map((line, index) => {
    const accountCode = String(line && line.accountCode ? line.accountCode : '').trim();
    if (!accountCode) {
      throw new LedgerError(`第 ${index + 1} 行缺少科目编码`, 'LEDGER_LINES_INVALID');
    }
    const debit = lineCents(line.debit);
    const credit = lineCents(line.credit);
    if (debit > 0 && credit > 0) {
      throw new LedgerError(`第 ${index + 1} 行不能同时有借方和贷方`, 'LEDGER_LINES_INVALID');
    }
    if (debit === 0 && credit === 0) {
      throw new LedgerError(`第 ${index + 1} 行必须有借方或贷方金额`, 'LEDGER_LINES_INVALID');
    }
    totalDebit += debit;
    totalCredit += credit;
    return {
      accountCode,
      fundId: line.fundId === undefined || line.fundId === null || line.fundId === '' ? null : String(line.fundId),
      debit,
      credit
    };
  });
  if (totalDebit !== totalCredit) {
    throw new LedgerError(`借贷不平衡：借方 ${totalDebit} 分，贷方 ${totalCredit} 分`, 'LEDGER_UNBALANCED');
  }
  if (totalDebit <= 0) {
    throw new LedgerError('分录金额必须大于 0', 'LEDGER_LINES_INVALID');
  }
  return normalized;
}

function mapEntryRow(row) {
  return {
    id: row.id,
    entryNo: Number(row.entry_no),
    entryDate: row.entry_date,
    memo: row.memo || '',
    sourceType: row.source_type,
    sourceId: row.source_id,
    createdAt: row.created_at
  };
}

function mapLineRow(row) {
  return {
    accountCode: row.account_code,
    accountName: row.account_name || '',
    fundId: row.fund_id === null ? null : row.fund_id,
    debit: Number(row.debit_cents),
    credit: Number(row.credit_cents)
  };
}

// 读取单条分录（含分录行）
export function getEntry(db, entryId) {
  if (!entryId) return null;
  const row = db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(entryId);
  if (!row) return null;
  const lines = db
    .prepare(
      `SELECT l.account_code, l.fund_id, l.debit_cents, l.credit_cents, a.name AS account_name
       FROM journal_lines l
       LEFT JOIN ledger_accounts a ON a.code = l.account_code
       WHERE l.entry_id = ?
       ORDER BY l.rowid`
    )
    .all(entryId);
  return { ...mapEntryRow(row), lines: lines.map(mapLineRow) };
}

// 过账：按 (source_type, source_id) 幂等，重复过账直接返回已有分录
export function postEntry(db, entry) {
  const { familyId, entryDate, memo = '', sourceType, sourceId, lines } = entry || {};
  if (!familyId) throw new LedgerError('缺少家庭标识', 'LEDGER_INVALID');
  if (!sourceType || !sourceId) throw new LedgerError('分录必须提供来源类型与来源 ID', 'LEDGER_INVALID');
  const normalized = validateLines(lines);

  return withTransaction(db, () => {
    const existing = db
      .prepare('SELECT id FROM journal_entries WHERE source_type = ? AND source_id = ?')
      .get(String(sourceType), String(sourceId));
    if (existing) {
      return { entry: getEntry(db, existing.id), created: false };
    }

    const accountExists = db.prepare('SELECT 1 AS ok FROM ledger_accounts WHERE code = ?');
    const missing = [...new Set(normalized.map(line => line.accountCode))].filter(code => !accountExists.get(code));
    if (missing.length) {
      throw new LedgerError(`科目不存在：${missing.join('、')}`, 'ACCOUNT_NOT_FOUND');
    }

    const maxRow = db
      .prepare('SELECT COALESCE(MAX(entry_no), 0) AS max_no FROM journal_entries WHERE family_id = ?')
      .get(familyId);
    const entryNo = Number(maxRow.max_no) + 1;
    const id = `je_${crypto.randomBytes(10).toString('hex')}`;
    const createdAt = new Date().toISOString();

    db.prepare(
      `INSERT INTO journal_entries (id, family_id, entry_no, entry_date, memo, source_type, source_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, familyId, entryNo, entryDate || createdAt.slice(0, 10), String(memo || ''), String(sourceType), String(sourceId), createdAt);

    const insertLine = db.prepare(
      `INSERT INTO journal_lines (id, entry_id, account_code, fund_id, debit_cents, credit_cents)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const line of normalized) {
      insertLine.run(`jl_${crypto.randomBytes(10).toString('hex')}`, id, line.accountCode, line.fundId, line.debit, line.credit);
    }

    return { entry: getEntry(db, id), created: true };
  });
}

// 捐赠支付成功：借 1001 支付宝在途资金 / 贷 2001 众筹项目专项资金
export function postDonationPaid(db, { familyId, orderId, fundId, amountCents, entryDate, memo }) {
  return postEntry(db, {
    familyId,
    entryDate,
    memo: memo || '众筹支持到账',
    sourceType: 'donation_paid',
    sourceId: orderId,
    lines: [
      { accountCode: ACCOUNT.ALIPAY_IN_TRANSIT, fundId, debit: amountCents },
      { accountCode: ACCOUNT.FUND_RESTRICTED, fundId, credit: amountCents }
    ]
  });
}

// 捐赠退款：借 2001 / 贷 1001
// 说明：此处按「款项仍在支付宝在途、尚未提现结算」处理；
// 若资金已结算到银行账户，应改为 借 2001 / 贷 1002（银行存款）。
export function postDonationRefund(db, { familyId, orderId, fundId, amountCents, entryDate, memo }) {
  return postEntry(db, {
    familyId,
    entryDate,
    memo: memo || '众筹支持退款',
    sourceType: 'donation_refund',
    sourceId: orderId,
    lines: [
      { accountCode: ACCOUNT.FUND_RESTRICTED, fundId, debit: amountCents },
      { accountCode: ACCOUNT.ALIPAY_IN_TRANSIT, fundId, credit: amountCents }
    ]
  });
}

// 帮扶资金支出：借 5601 帮扶支出 / 贷 1002 银行存款
export function postAidDisbursement(db, { familyId, recordId, amountCents, entryDate, memo }) {
  return postEntry(db, {
    familyId,
    entryDate,
    memo: memo || '帮扶资金支出',
    sourceType: 'aid_disbursement',
    sourceId: recordId,
    lines: [
      { accountCode: ACCOUNT.AID_EXPENSE, debit: amountCents },
      { accountCode: ACCOUNT.BANK_DEPOSIT, credit: amountCents }
    ]
  });
}

// 科目余额汇总（分）：资产/费用类余额 = 借 - 贷；负债/权益/收入类余额 = 贷 - 借
export function getSummary(db, familyId) {
  const rows = db
    .prepare(
      `SELECT a.code, a.name, a.type, a.normal_side,
        COALESCE((SELECT SUM(l.debit_cents) FROM journal_lines l
          JOIN journal_entries e ON e.id = l.entry_id
          WHERE l.account_code = a.code AND e.family_id = ?), 0) AS debit_cents,
        COALESCE((SELECT SUM(l.credit_cents) FROM journal_lines l
          JOIN journal_entries e ON e.id = l.entry_id
          WHERE l.account_code = a.code AND e.family_id = ?), 0) AS credit_cents
       FROM ledger_accounts a
       ORDER BY a.code`
    )
    .all(familyId, familyId);

  const accounts = rows.map(row => {
    const debit = Number(row.debit_cents);
    const credit = Number(row.credit_cents);
    const balance = row.normal_side === 'credit' ? credit - debit : debit - credit;
    return { code: row.code, name: row.name, type: row.type, debit, credit, balance };
  });
  const countRow = db.prepare('SELECT COUNT(*) AS c FROM journal_entries WHERE family_id = ?').get(familyId);
  return { accounts, entryCount: Number(countRow.c) };
}

// 分录列表（按分录号倒序）
export function listEntries(db, familyId, limit = 50) {
  const rows = db
    .prepare('SELECT * FROM journal_entries WHERE family_id = ? ORDER BY entry_no DESC LIMIT ?')
    .all(familyId, limit);
  return rows.map(row => getEntry(db, row.id));
}
