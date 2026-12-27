// 支付宝签名/验签测试：本机生成两对 RSA 2048 密钥，不联网
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildPagePayUrl,
  buildSignContent,
  formatTimestamp,
  formatYuan,
  signWithPrivateKey,
  toPem,
  verifyNotify,
  verifySign
} from '../src/alipay.js';

// 商户密钥对（下单签名）与支付宝密钥对（异步通知签名）
const merchantKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const alipayKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });

const merchantPrivatePem = merchantKeys.privateKey.export({ type: 'pkcs8', format: 'pem' });
const merchantPublicPem = merchantKeys.publicKey.export({ type: 'spki', format: 'pem' });
const alipayPrivatePem = alipayKeys.privateKey.export({ type: 'pkcs8', format: 'pem' });
const alipayPublicPem = alipayKeys.publicKey.export({ type: 'spki', format: 'pem' });

const config = {
  appId: '2021000000000001',
  privateKey: merchantPrivatePem,
  publicKey: alipayPublicPem,
  gateway: 'https://openapi.alipay.com/gateway.do',
  notifyUrl: 'https://jqe.example.com/api/alipay/notify',
  returnUrl: 'https://jqe.example.com/api/alipay/return'
};

// 去掉 PEM 头尾得到裸 base64
function bareBase64(pem) {
  return pem
    .split('\n')
    .filter(line => !line.startsWith('-----'))
    .join('');
}

function signedNotify(overrides = {}) {
  const params = {
    app_id: config.appId,
    charset: 'utf-8',
    notify_time: '2026-01-02 11:05:00',
    out_trade_no: 'JQE20260102001',
    trade_no: '2026010222001412345',
    trade_status: 'TRADE_SUCCESS',
    total_amount: '500.00',
    sign_type: 'RSA2',
    ...overrides
  };
  params.sign = signWithPrivateKey(buildSignContent(params), alipayPrivatePem);
  return params;
}

test('buildSignContent 过滤 sign/sign_type 与空值并按字典序拼接', () => {
  const content = buildSignContent({
    b: '2',
    a: '',
    sign: 'should-be-ignored',
    sign_type: 'RSA2',
    c: '3',
    d: null
  });
  assert.equal(content, 'b=2&c=3');
});

test('toPem 能为裸 base64 补齐 BEGIN/END 头', () => {
  const privatePem = toPem(bareBase64(merchantPrivatePem), 'private');
  assert.ok(privatePem.startsWith('-----BEGIN PRIVATE KEY-----'));
  assert.ok(privatePem.trim().endsWith('-----END PRIVATE KEY-----'));
  assert.ok(privatePem.split('\n')[1].length <= 64);

  const publicPem = toPem(bareBase64(merchantPublicPem), 'public');
  assert.ok(publicPem.startsWith('-----BEGIN PUBLIC KEY-----'));

  // 裸 base64 也能直接用于签名与验签
  const signature = signWithPrivateKey('hello=家圈儿', bareBase64(merchantPrivatePem));
  assert.equal(verifySign('hello=家圈儿', signature, bareBase64(merchantPublicPem)), true);
  assert.equal(verifySign('hello=家圈儿', signature, merchantPublicPem), true);
  assert.equal(verifySign('hello=别人的', signature, merchantPublicPem), false);
});

test('formatTimestamp / formatYuan 输出支付宝要求的格式', () => {
  assert.equal(formatTimestamp(new Date('2026-01-02T03:04:05Z')), '2026-01-02 11:04:05');
  assert.equal(formatYuan(1), '0.01');
  assert.equal(formatYuan(50000), '500.00');
  assert.equal(formatYuan(123456), '1234.56');
  assert.throws(() => formatYuan(1.5), /整数分/);
});

test('buildPagePayUrl 生成含签名与 biz_content 的支付链接', () => {
  const url = buildPagePayUrl(config, {
    outTradeNo: 'JQE20260102001',
    amountCents: 1,
    subject: '修缮绍兴祖屋',
    now: new Date('2026-01-02T03:04:05Z')
  });

  assert.ok(url.startsWith(`${config.gateway}?`), url);
  assert.ok(url.includes('sign='), url);

  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('app_id'), config.appId);
  assert.equal(parsed.searchParams.get('method'), 'alipay.trade.page.pay');
  assert.equal(parsed.searchParams.get('format'), 'JSON');
  assert.equal(parsed.searchParams.get('charset'), 'utf-8');
  assert.equal(parsed.searchParams.get('sign_type'), 'RSA2');
  assert.equal(parsed.searchParams.get('version'), '1.0');
  assert.equal(parsed.searchParams.get('timestamp'), '2026-01-02 11:04:05');
  assert.equal(parsed.searchParams.get('notify_url'), config.notifyUrl);
  assert.equal(parsed.searchParams.get('return_url'), config.returnUrl);

  const bizContent = JSON.parse(parsed.searchParams.get('biz_content'));
  assert.deepEqual(bizContent, {
    out_trade_no: 'JQE20260102001',
    total_amount: '0.01',
    subject: '修缮绍兴祖屋',
    product_code: 'FAST_INSTANT_TRADE_PAY'
  });

  // 链接里的签名必须能被商户公钥验证通过
  const params = Object.fromEntries(parsed.searchParams.entries());
  assert.equal(verifySign(buildSignContent(params), params.sign, merchantPublicPem), true);

  // 金额换算成两位小数的元
  const bigUrl = new URL(
    buildPagePayUrl(config, { outTradeNo: 'JQE20260102002', amountCents: 50000, subject: '助学金' })
  );
  assert.equal(JSON.parse(bigUrl.searchParams.get('biz_content')).total_amount, '500.00');
});

test('verifyNotify 校验通过正确的异步通知', () => {
  const result = verifyNotify(signedNotify(), config);
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.order.outTradeNo, 'JQE20260102001');
  assert.equal(result.order.tradeNo, '2026010222001412345');
  assert.equal(result.order.totalAmountCents, 50000);
  assert.equal(result.order.tradeStatus, 'TRADE_SUCCESS');

  // TRADE_FINISHED 也视为已收款
  assert.equal(verifyNotify(signedNotify({ trade_status: 'TRADE_FINISHED' }), config).ok, true);
});

test('verifyNotify 在金额被篡改后失败', () => {
  const tampered = signedNotify();
  tampered.total_amount = '0.01';
  const result = verifyNotify(tampered, config);
  assert.equal(result.ok, false);
  assert.match(result.reason, /验签失败/);
});

test('verifyNotify 拒绝缺少签名、错误 app_id 与不可处理状态', () => {
  assert.equal(verifyNotify({ out_trade_no: 'JQE1', total_amount: '1.00' }, config).ok, false);
  assert.equal(verifyNotify(signedNotify({ app_id: '2021999999999999' }), config).ok, false);
  assert.equal(verifyNotify(signedNotify({ trade_status: 'WAIT_BUYER_PAY' }), config).ok, false);
  assert.equal(verifyNotify(signedNotify({ trade_status: 'TRADE_CLOSED' }), config).ok, false);

  // 用错误的公钥验签必须失败
  const wrongPublic = config.publicKey;
  assert.equal(verifyNotify(signedNotify(), { ...config, publicKey: merchantPublicPem }).ok, false);
  assert.equal(verifyNotify(signedNotify(), { ...config, publicKey: wrongPublic }).ok, true);
});
