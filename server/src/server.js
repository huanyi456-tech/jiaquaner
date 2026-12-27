// 服务入口：加载配置 → 打开数据库 → 启动 HTTP 服务
import http from 'node:http';
import { loadConfig } from './config.js';
import { openDatabase } from './db.js';
import { createApp } from './app.js';

const config = loadConfig();
const db = openDatabase(config.dbFile);
const server = http.createServer(createApp({ config, db }));

server.listen(config.port, () => {
  console.log(`[家圈儿] 支付与账本服务已启动：http://localhost:${config.port}`);
  console.log(`[家圈儿] 数据库文件：${config.dbFile}`);
  const readyHint = config.paymentMode === 'alipay' && !config.alipay.ready ? '（密钥不完整，暂不能下单）' : '';
  console.log(`[家圈儿] 支付模式：${config.paymentMode}${readyHint}`);
  console.log(`[家圈儿] 健康检查：GET /api/health`);
});

let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`[家圈儿] 收到 ${signal}，正在关闭服务...`);
  server.close(() => {
    try {
      db.close();
    } catch {
      // 数据库可能已关闭，忽略
    }
    process.exit(0);
  });
  // 兜底：5 秒内没有正常退出则强制结束
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
