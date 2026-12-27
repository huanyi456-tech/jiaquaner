# 家圈儿 · JiaQuaner

一个面向家族的社交与互助 Web 应用：家族树、相册、任务墙、家族活动审批、网上祭奠、生活物品领用、心愿与奖励、家族众筹、扶贫帮扶，以及可选的**支付宝真实收款 + 复式记账**后端。

- 在线演示（本地演示模式）：<https://37saw5xqdfvvz1el2nw.traesite.cn>
- 前端：原生 ES Modules，零构建、零框架依赖，电脑与手机自适应，支持 PWA 离线缓存
- 后端：Node.js 22 + 内置 `node:sqlite`，同样零 npm 依赖，可自建部署

> 演示站默认只使用浏览器 localStorage，不产生真实资金流。真实收款需要你自己部署 `server/` 并配置支付宝商户参数。

## 功能

| 分组 | 模块 |
| --- | --- |
| 家庭空间 | 家庭首页、家族树、家庭相册、**网上祭奠**（献花/点烛/上香/留言、忌日提醒） |
| 一起行动 | 任务墙、**家族活动**（发起 → 审批 → 报名 → 投票 → 清单 → 回顾）、心愿墙、奖励墙 |
| 家族互助 | **生活物品领用审批**（库存、安全库存、审批、发放）、**家族众筹**（支付宝真实收款、退款、账目导出）、**扶贫帮扶**（对象台账、资金/物资/走访记录） |
| 连接与管理 | 消息中心、家庭工具箱、我的与家庭（成员、模式、数据备份） |
| 管理 | 运营管理后台（成员、动态、审计、导出） |

## 架构

```mermaid
flowchart LR
  A["浏览器 SPA<br/>原生 ES Modules + localStorage"] -->|"可选：连接支付服务"| B["Node 22 服务<br/>server/"]
  B --> C["支付宝电脑网站支付<br/>RSA2 签名 / 异步通知"]
  B --> D["SQLite 账本<br/>node:sqlite + WAL"]
  D --> E["复式分录<br/>借贷平衡 / 幂等"]
  C -->|"异步通知验签"| E
```

前端在未连接服务时完全离线可用；连接 `server/` 后，众筹与帮扶的资金数据改以服务端账本为准。

## 快速开始

### 1. 前端

```bash
# 任意静态服务器即可，无需安装依赖
python3 -m http.server 4173
# 打开 http://127.0.0.1:4173
```

### 2. 支付与账本后端（可选）

需要 Node.js ≥ 22（`node:sqlite`）。

```bash
cd server
cp .env.example .env
npm run seed      # 演示家庭 f1，邀请码 268518
npm start         # http://localhost:8787
```

在网页「家族众筹 → 连接支付服务」填入服务地址与邀请码即可切换到真实账本模式。

### 3. 支付宝配置

在 [支付宝开放平台](https://open.alipay.com/) 创建应用并签约「电脑网站支付」，然后在 `server/.env` 填写：

| 变量 | 说明 |
| --- | --- |
| `PAYMENT_MODE` | `alipay` 开启真实收款；`disabled` 只记账 |
| `ALIPAY_APP_ID` | 应用 APPID |
| `ALIPAY_PRIVATE_KEY` | 应用私钥，支持 PEM、裸 base64 或 `file:路径` |
| `ALIPAY_PUBLIC_KEY` | 支付宝公钥 |
| `ALIPAY_GATEWAY` | 生产默认 `https://openapi.alipay.com/gateway.do`，沙箱改 `https://openapi-sandbox.dl.alipaydev.com/gateway.do` |
| `ALIPAY_NOTIFY_URL` | 公网 HTTPS 的异步通知地址，默认 `${APP_BASE_URL}/api/alipay/notify` |
| `APP_BASE_URL` | 前端地址，用于支付完成后的同步跳回 |
| `APP_ORIGINS` | 允许跨域的前端来源，逗号分隔 |

生产环境请用 Nginx/Caddy 为后端配置 HTTPS；支付宝异步通知必须公网可达。退款接口已实现，但退款响应的支付宝签名校验仍需在生产开启（代码中有标注）。

## 复式账本

| 科目 | 名称 | 类型 | 方向 |
| --- | --- | --- | --- |
| `1001` | 支付宝在途资金 | 资产 | 借 |
| `1002` | 银行存款 | 资产 | 借 |
| `2001` | 众筹项目专项资金 | 负债 | 贷 |
| `5601` | 帮扶支出 | 费用 | 借 |

- 捐赠支付成功：`借 1001 / 贷 2001`
- 捐赠退款：`借 2001 / 贷 1001`（未结算场景）
- 帮扶资金支出：`借 5601 / 贷 1002`
- 每笔分录按 `(source_type, source_id)` 幂等，支付通知重复投递不会重复记账
- 结算到银行卡、手工调账可通过 `POST /api/ledger/entries` 生成分录
- 账本查询：`GET /api/ledger/summary`、`GET /api/ledger/entries`

## 项目结构

```text
.
├── index.html          # 应用外壳与 SVG 图标
├── styles.css          # 全站样式（含响应式）
├── script.js           # 启动入口（注册 Service Worker）
├── sw.js               # 离线缓存
├── web/
│   ├── app.js          # 路由与全局交互
│   ├── api.js          # 支付服务连接层（本地/真实双模式）
│   ├── data.js         # 导航与演示数据
│   ├── store.js        # 状态、家庭隔离、备份
│   ├── ui.js           # 通用组件
│   └── views/          # 15 个页面模块
└── server/
    ├── src/
    │   ├── alipay.js   # RSA2 签名/验签、下单、退款
    │   ├── ledger.js   # 复式记账与幂等
    │   ├── handlers.js # API 业务
    │   ├── db.js       # SQLite 连接与事务
    │   ├── schema.sql  # 数据表
    │   └── seed.js     # 演示数据
    └── tests/          # 账本、支付宝、API 测试
```

## 测试

```bash
cd server
npm run check   # 语法检查
npm test        # 17 项：账本、签名验签、完整 API 链路（离线，不联网）
```

前端可在浏览器直接验证；仓库未包含端到端测试脚本。

## 数据与隐私

- 演示数据全部为虚构人物，手机号已打码
- 未连接后端时，所有内容只保存在浏览器 localStorage，不上传服务器
- 连接后端后，家庭、订单与账目保存在你部署的 SQLite 数据库中，请自行备份 `server/data/`

## 安全与合规提醒

本项目是家庭内部工具，**不是开箱即用的生产支付系统**：

1. 登录依赖「家庭邀请码 + 成员标识」建立会话，不是实名认证；拿到邀请码的人可冒充成员操作。
2. 面向社会公众的扶贫募捐需要《慈善法》规定的公开募捐资格，或与具备资质的慈善组织合作；请勿用本项目直接对外公开募捐。
3. 上线前建议补充：短信/微信登录、接口限流、操作审计、数据库备份、HTTPS 与严格的 `APP_ORIGINS`。
4. 支付宝密钥只放在服务端环境变量或文件中，切勿提交到仓库。

## 开源协议

[MIT](LICENSE) © 2026 huanyi456-tech
