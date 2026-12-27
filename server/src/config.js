// 配置加载：优先读取 process.env，其次读取 server/.env（简单 KEY=VALUE 解析）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
// server/ 根目录
export const SERVER_ROOT = path.resolve(SRC_DIR, '..');

const DEFAULT_GATEWAY = 'https://openapi.alipay.com/gateway.do';

// 解析 .env 文本：忽略空行与 # 注释，支持单/双引号包裹，支持 \n 转义
export function parseEnvFile(text) {
  const result = {};
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
      value = value.slice(1, -1);
    }
    result[key] = value.replace(/\\n/g, '\n');
  }
  return result;
}

function readEnvFile(file) {
  try {
    return parseEnvFile(fs.readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}

// 密钥既可以直接写在配置里，也可以用 file: 指向文件
function resolveSecret(value) {
  const text = String(value === undefined || value === null ? '' : value).trim();
  if (!text) return '';
  if (!text.startsWith('file:')) return text.replace(/\\n/g, '\n');
  const target = text.slice('file:'.length).trim();
  const full = path.isAbsolute(target) ? target : path.resolve(SERVER_ROOT, target);
  try {
    return fs.readFileSync(full, 'utf8').trim();
  } catch (error) {
    throw new Error(`无法读取密钥文件：${full}（${error.message}）`);
  }
}

function splitList(value) {
  return String(value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

export function loadConfig(env = process.env) {
  const fileEnv = readEnvFile(path.join(SERVER_ROOT, '.env'));
  const merged = { ...fileEnv };
  for (const [key, value] of Object.entries(env || {})) {
    if (value !== undefined && value !== null) merged[key] = value;
  }

  const port = Number.parseInt(merged.PORT, 10) > 0 ? Number.parseInt(merged.PORT, 10) : 8787;

  const dbFileValue = String(merged.DB_FILE || '').trim();
  const dbFile = dbFileValue
    ? (path.isAbsolute(dbFileValue) ? dbFileValue : path.resolve(SERVER_ROOT, dbFileValue))
    : path.join(SERVER_ROOT, 'data', 'jiaquaner.db');

  const appBaseUrl = String(merged.APP_BASE_URL || '').trim().replace(/\/+$/, '') || `http://localhost:${port}`;
  const appOrigins = splitList(merged.APP_ORIGINS);

  const ttl = Number.parseInt(merged.SESSION_TTL_DAYS, 10);
  const sessionTtlDays = Number.isFinite(ttl) && ttl > 0 ? ttl : 30;

  const paymentMode = String(merged.PAYMENT_MODE || 'disabled').trim().toLowerCase() === 'alipay' ? 'alipay' : 'disabled';

  const alipay = {
    appId: String(merged.ALIPAY_APP_ID || '').trim(),
    privateKey: resolveSecret(merged.ALIPAY_PRIVATE_KEY),
    publicKey: resolveSecret(merged.ALIPAY_PUBLIC_KEY),
    gateway: String(merged.ALIPAY_GATEWAY || '').trim() || DEFAULT_GATEWAY,
    notifyUrl: String(merged.ALIPAY_NOTIFY_URL || '').trim() || `${appBaseUrl}/api/alipay/notify`,
    returnUrl: String(merged.ALIPAY_RETURN_URL || '').trim() || `${appBaseUrl}/api/alipay/return`
  };
  // 三项齐全才认为支付宝已配置完成
  alipay.ready = Boolean(alipay.appId && alipay.privateKey && alipay.publicKey);

  return {
    port,
    dbFile,
    appBaseUrl,
    appOrigins: appOrigins.length ? appOrigins : ['*'],
    sessionTtlDays,
    paymentMode,
    alipay
  };
}
