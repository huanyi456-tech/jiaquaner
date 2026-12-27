// 支付宝开放平台能力（纯 node:crypto 实现，不引入官方 SDK）
// 覆盖：RSA2 签名/验签、电脑网站支付下单链接、异步通知验签、退款
import crypto from 'node:crypto';

const DEFAULT_GATEWAY = 'https://openapi.alipay.com/gateway.do';

// 把 PEM 或裸 base64 统一成 PEM：裸 base64 自动补 BEGIN/END 头并按 64 字符换行
// 注意：若拿到的是 PKCS1 私钥（BEGIN RSA PRIVATE KEY），请直接传入完整 PEM
export function toPem(value, kind) {
  const text = String(value === undefined || value === null ? '' : value).replace(/\\n/g, '\n').trim();
  if (!text) return '';
  if (text.includes('-----BEGIN')) return text;
  const body = text.replace(/\s+/g, '');
  const label = kind === 'private' ? 'PRIVATE KEY' : 'PUBLIC KEY';
  const chunks = body.match(/.{1,64}/g) || [];
  return `-----BEGIN ${label}-----\n${chunks.join('\n')}\n-----END ${label}-----`;
}

// RSA2 = SHA256WithRSA
export function signWithPrivateKey(content, privateKey) {
  const key = toPem(privateKey, 'private');
  if (!key) throw new Error('缺少支付宝应用私钥');
  return crypto.createSign('RSA-SHA256').update(String(content), 'utf8').sign(key, 'base64');
}

export function verifySign(content, signature, publicKey) {
  const key = toPem(publicKey, 'public');
  if (!key || !signature) return false;
  try {
    return crypto
      .createVerify('RSA-SHA256')
      .update(String(content), 'utf8')
      .verify(key, String(signature), 'base64');
  } catch {
    return false;
  }
}

// 待签名字符串：过滤 sign、sign_type 与空值，按 key 字典序，用原始未编码值拼 k=v&k=v
export function buildSignContent(params) {
  const source = params || {};
  return Object.keys(source)
    .filter(key => key !== 'sign' && key !== 'sign_type')
    .filter(key => {
      const value = source[key];
      return value !== undefined && value !== null && String(value).trim() !== '';
    })
    .sort()
    .map(key => `${key}=${source[key]}`)
    .join('&');
}

// 支付宝要求北京时间，格式 YYYY-MM-DD HH:mm:ss
export function formatTimestamp(date = new Date()) {
  const target = date instanceof Date ? date : new Date(date);
  const beijing = new Date(target.getTime() + 8 * 60 * 60 * 1000);
  return beijing.toISOString().slice(0, 19).replace('T', ' ');
}

// 分 → 元字符串（保留两位小数）
export function formatYuan(cents) {
  const value = Number(cents);
  if (!Number.isInteger(value) || value < 0) throw new Error('金额必须是整数分');
  return `${Math.floor(value / 100)}.${String(value % 100).padStart(2, '0')}`;
}

// 元字符串 → 分（用于异步通知校验）
function parseYuanToCents(value) {
  const number = Number(String(value === undefined || value === null ? '' : value).trim());
  if (!Number.isFinite(number)) return null;
  return Math.round(number * 100);
}

// 电脑网站支付：签名后拼出可直接跳转的 URL
export function buildPagePayUrl(alipayConfig, order = {}) {
  const config = alipayConfig || {};
  const { outTradeNo, amountCents, subject, notifyUrl, returnUrl, now } = order;
  if (!config.appId || !config.privateKey) throw new Error('支付宝支付未配置：缺少 APP ID 或应用私钥');
  if (!outTradeNo) throw new Error('缺少商户订单号');

  const bizContent = {
    out_trade_no: outTradeNo,
    total_amount: formatYuan(amountCents),
    subject: String(subject || '家圈儿家族众筹'),
    product_code: 'FAST_INSTANT_TRADE_PAY'
  };

  const params = {
    app_id: config.appId,
    method: 'alipay.trade.page.pay',
    format: 'JSON',
    charset: 'utf-8',
    sign_type: 'RSA2',
    timestamp: formatTimestamp(now),
    version: '1.0',
    notify_url: notifyUrl || config.notifyUrl || '',
    return_url: returnUrl || config.returnUrl || '',
    biz_content: JSON.stringify(bizContent)
  };
  params.sign = signWithPrivateKey(buildSignContent(params), config.privateKey);

  const gateway = config.gateway || DEFAULT_GATEWAY;
  const query = Object.keys(params)
    .filter(key => String(params[key]).trim() !== '')
    .map(key => `${key}=${encodeURIComponent(params[key])}`)
    .join('&');
  return `${gateway}${gateway.includes('?') ? '&' : '?'}${query}`;
}

// 异步通知验签：去 sign/sign_type 后验签，并校验 app_id 与交易状态
export function verifyNotify(params, alipayConfig = {}) {
  const source = params || {};
  const sign = source.sign;
  if (!sign) return { ok: false, reason: '异步通知缺少 sign 参数' };
  if (source.sign_type && source.sign_type !== 'RSA2') {
    return { ok: false, reason: `不支持的签名类型：${source.sign_type}` };
  }
  if (!verifySign(buildSignContent(source), sign, alipayConfig.publicKey)) {
    return { ok: false, reason: '异步通知验签失败' };
  }
  if (!alipayConfig.appId || String(source.app_id || '') !== String(alipayConfig.appId)) {
    return { ok: false, reason: '异步通知 app_id 与配置不一致' };
  }
  const tradeStatus = String(source.trade_status || '');
  if (tradeStatus !== 'TRADE_SUCCESS' && tradeStatus !== 'TRADE_FINISHED') {
    return { ok: false, reason: `交易状态不可处理：${tradeStatus || '空'}` };
  }
  const totalAmountCents = parseYuanToCents(source.total_amount);
  if (totalAmountCents === null) return { ok: false, reason: '异步通知金额格式不正确' };

  return {
    ok: true,
    reason: '',
    order: {
      outTradeNo: String(source.out_trade_no || ''),
      tradeNo: String(source.trade_no || ''),
      totalAmountCents,
      tradeStatus,
      params: source
    }
  };
}

// 退款：alipay.trade.refund，POST 表单到网关；fetchImpl 可注入，便于离线测试
export async function refund(alipayConfig, options = {}) {
  const config = alipayConfig || {};
  const { outTradeNo, tradeNo, refundCents, outRequestNo, fetchImpl, now } = options;
  if (!config.appId || !config.privateKey) throw new Error('支付宝支付未配置：缺少 APP ID 或应用私钥');
  const doFetch = fetchImpl || globalThis.fetch;
  if (typeof doFetch !== 'function') throw new Error('当前运行环境缺少 fetch，无法调用支付宝退款');

  const bizContent = {
    refund_amount: formatYuan(refundCents),
    out_request_no: outRequestNo
  };
  if (outTradeNo) bizContent.out_trade_no = outTradeNo;
  if (tradeNo) bizContent.trade_no = tradeNo;

  const params = {
    app_id: config.appId,
    method: 'alipay.trade.refund',
    format: 'JSON',
    charset: 'utf-8',
    sign_type: 'RSA2',
    timestamp: formatTimestamp(now),
    version: '1.0',
    biz_content: JSON.stringify(bizContent)
  };
  params.sign = signWithPrivateKey(buildSignContent(params), config.privateKey);

  const body = new URLSearchParams(params).toString();
  let payload;
  try {
    const response = await doFetch(config.gateway || DEFAULT_GATEWAY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body
    });
    payload = await response.text();
  } catch (error) {
    return { ok: false, reason: `请求支付宝网关失败：${error.message}` };
  }

  let parsed;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { ok: false, reason: '支付宝返回内容不是合法 JSON' };
  }
  const result = (parsed && parsed.alipay_trade_refund_response) || {};

  // 生产提醒：支付宝的响应本身也带签名，需要按响应签名规则（对 alipay_trade_refund_response 原文）
  // 用支付宝公钥验签；这里先只校验业务码与资金变动标记，避免把网关异常误判为退款成功。
  if (result.code !== '10000') {
    const detail = [result.code, result.sub_msg || result.msg].filter(Boolean).join(' ');
    return { ok: false, reason: detail || '支付宝退款失败', response: result };
  }
  if (result.fund_change !== 'Y') {
    return { ok: false, reason: '退款未确认资金变动（fund_change 不为 Y）', response: result };
  }
  return { ok: true, reason: '', fundChange: result.fund_change, response: result };
}
