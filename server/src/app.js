// HTTP 层：CORS、请求体解析（1MB 上限）、统一 JSON 错误格式、静态路由分发
import http from 'node:http';
import { createHandlers, HttpError } from './handlers.js';
import { LedgerError } from './ledger.js';

const MAX_BODY_BYTES = 1024 * 1024;

function applyCors(res, origin, origins) {
  const list = Array.isArray(origins) && origins.length ? origins : ['*'];
  let allow = '';
  if (list.includes('*')) allow = origin || '*';
  else if (origin && list.includes(origin)) allow = origin;
  if (allow) {
    res.setHeader('Access-Control-Allow-Origin', allow);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let aborted = false;
    req.on('data', chunk => {
      if (aborted) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        // 超出上限后不再缓存，等连接自然结束，避免直接断开导致客户端拿不到 JSON 错误
        aborted = true;
        chunks.length = 0;
        reject(new HttpError(400, 'PAYLOAD_TOO_LARGE', '请求体超过 1MB 上限'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!aborted) resolve(Buffer.concat(chunks));
    });
    req.on('error', error => {
      if (!aborted) reject(error);
    });
  });
}

function writeResult(res, result) {
  const outcome = result || {};
  if (outcome.redirect) {
    res.writeHead(302, { Location: outcome.redirect, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  if (outcome.text !== undefined) {
    const payload = String(outcome.text);
    res.writeHead(outcome.status || 200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(payload)
    });
    res.end(payload);
    return;
  }
  const payload = JSON.stringify(outcome.body === undefined ? {} : outcome.body);
  res.writeHead(outcome.status || 200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload)
  });
  res.end(payload);
}

function writeError(res, error) {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = '服务内部错误，请稍后重试';

  if (error instanceof HttpError) {
    status = error.status;
    code = error.code;
    message = error.message;
  } else if (error instanceof LedgerError) {
    status = 400;
    code = error.code;
    message = error.message;
  } else {
    console.error('[家圈儿] 未处理的服务错误：', error);
  }

  const payload = JSON.stringify({ error: { code, message } });
  if (res.headersSent) {
    res.end();
    return;
  }
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload)
  });
  res.end(payload);
}

export function createApp(context) {
  const handle = createHandlers(context);
  const origins = (context && context.config && context.config.appOrigins) || ['*'];

  return async function requestListener(req, res) {
    applyCors(res, req.headers.origin, origins);
    try {
      if (String(req.method || 'GET').toUpperCase() === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const rawBody = await readBody(req);
      const result = await handle({
        method: req.method,
        pathname: url.pathname,
        query: url.searchParams,
        rawBody,
        headers: req.headers
      });
      writeResult(res, result);
    } catch (error) {
      writeError(res, error);
    }
  };
}

export function createServer(context) {
  return http.createServer(createApp(context));
}
