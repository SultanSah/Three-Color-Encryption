# PrismSeal / Three-Color-Encryption 项目白皮书

<a id="toc"></a>

## 目录导航

1. [文档定位](#section-1)
2. [项目是什么](#section-2)
3. [它解决什么问题](#section-3)
4. [这个项目不是什么](#section-4)
5. [核心概念说明](#section-5)
6. [项目工作原理](#section-6)
7. [为什么采用这种设计](#section-7)
8. [系统组成结构](#section-8)
9. [支持的主要使用方式](#section-9)
10. [典型使用场景](#section-10)
11. [对零基础用户最重要的理解](#section-11)
12. [项目安全边界](#section-12)
13. [对初次发布者的意义](#section-13)
14. [推荐的学习顺序](#section-14)
15. [常见误解澄清](#section-15)
16. [一句话总结](#section-16)

> **2027-01 · v9.1.0 “Prism Atelier / 极简工坊” 修订说明**
>
> **v9.1.0 更新（当前版本，最新稳定基线 v9.0.0 “Quorum Gate / 阈值工作台”）**：**仅做 UI/UX 与展示文案改版**，不新增密文/文件格式、密码学原语、AAD 域、密钥材料、CLI、核心 API、测试行为或不变量脚本内容。站点改为 **Obsidian Prism / Atelier** 极简视觉：近黑曜石背景（`#05060a`）、暖象牙文字、玫瑰/薄荷/蔚蓝/香槟棱镜强调色、细微极光与颗粒、仅系统字体、内联 SVG 主视觉（三束光汇入棱镜并散出光谱扇）、无外部字体/CDN/资源、细微动画遵循 `prefers-reduced-motion`。页面结构为细顶栏（棱镜标 + `PRISMSEAL` + `v9.1.0` + “使用方法 / 工作台 / 安全边界”锚点 + GitHub）、Hero `#top` 标题 **“三色为钥。/ 人为闸。/ 光为证。”**、2 个 CTA（“开始使用 →” 至 `#workbench` / “了解使用方法” 至 `#how-to`）、3 个信任标签（本地计算 / 零上传 / 零账户）、玻璃质感 **LIVE PREVIEW** 卡片（`#previewPanel`，保留全部所需 ID）、`#how-to`“三步，封存你的秘密。”（01 设钥 / 02 加封 / 03 共享）、极简 `#workbench`（紧凑密钥栏 + 控制台）、各人类气闸卡片技术长文移入 **10 个默认折叠的 `<details class="spec-details">`**、页脚 `#boundary` 极简品牌/链接 + 折叠“安全边界与版本”。**147 个既有 ID（0 缺失）、6 个页签顺序、全部控件、v3–v8 功能与 WebAuthn 流程均保留**；技术说明是折叠而非删除，完整细节仍在本白皮书、使用说明书与 `docs/` 中。可见文案缩减（初始加载、默认单条页签、details 关闭、1320/1440 视口）：`document.body.innerText.length` 5,895 → **1,023**（−82.6%）；可见 CJK 2,238 → **348**（−84.4%）；完整 DOM `textContent` 35,439 → **22,874**（−35.5%）；初始页面高度 5,189 → **2,630 px**（−49.3%）；人类气闸页签可见文案约 2,247 字符（原约 19,516）。`app.js` 仅改展示文案与页签语义（`getActiveModeText()` 中文短句、单行 `globalStatus`、较短空卡提示、`activateMode()` 维护 `aria-selected` / 标记 `role="tab"`、本地化骨架标签），无逻辑变化。`npm test` 仍为 **91 项**，`npm run verify:invariants` 不变；浏览器 smoke 新增设计断言（Hero motif/eyebrow、2 CTA、3 信任标签、3 步骤 01/02/03、顶栏 3 锚点 + GitHub、`svg.prism-art`、Hero 预览、10 个默认关闭 details、页脚 4 链接、可见文案预算 ≤1,100 字符 / ≤380 CJK）并保留全部 v3–v8/真实 WebAuthn 测试，无页面错误；截图 **1440 × 2390 px / 1,492,414 bytes**。**没有新增密码学/格式/API/CLI 能力；v1–v9（含 v9.1 UI 改版）仍无独立第三方审计或形式化证明。**
>
> **2027-01 · v9.0.0 “Quorum Gate / 阈值工作台” 修订说明（历史记录：前稳定基线）**
>
> **v9.0.0 更新（历史记录；当时最新稳定基线 v8.0.0 “Prism Policy Stream / 棱镜策略流”）**：不新增密文/文件格式；核心交付为 **v6 Quorum Stream 阈值流文件的完整网页 UI**：人类气闸 k-of-n 卡片新增 `#quorumFileInput`/`#quorumFileRunBtn`（“加密所选文件为 v6 阈值流”）/`#quorumFileStatus`（≥2 位完整参与者、threshold 1..人数、固定 1 MiB 分块、metadata title 取文件名、下载 `<原文件名>.pseal`、无需当前 Prism Card、仅勾选行顺序创建 passkey、无 v6 JSON/HTML 导出；加密前先以 `validateQuorumFileSetup` 校验参与者/阈值/KDF 预算/重复卡片与相同因子保护/块大小，校验失败先于任何 WebAuthn 返回）；“多人类阈值 / Prism Policy 解密”区的 `#quorumPolicyFileInput` 通用为“导入 v6 阈值流 / v8 策略流 .pseal 文件”，只读 ≤65,556 字节公开头并按魔数分派 v6/v8，其它文件报错并引导 v3/v5 去文件面板；v6 解密用 `createFileDecryptorV6(header, null, {credentials})` 流式读取 meta/data 并以与 v8 相同的帧/边界校验恢复文件、自动下载、明文文本框留空、核心错误原样显示；任意 k 份有效份额解锁，PRF 只对已填写的 passkey 行请求，k 份纯卡行 0 次 PRF；含 passkey 时普通按钮只给中性提示；v6/v8 文件状态与 JSON/HTML 密文包状态互斥；全部人类气闸加密流程共享忙碌/来源锁；文件面板仍处理 v3/v5/v2 单份额文件并把 v6 与 v8 `.pseal` 都重定向到人类气闸解密区；v6 仍无导出页/批量/迁移/轮换/重打包/断点续传，`rotate-file` 拒绝 v5/v6/v8，CLI 不变。核心导出 **`validateQuorumFileSetup(participants, options)`**：同步返回 `{threshold, total, chunkSize}`、不派生密钥；校验 1–16 参与者、threshold 默认 total 或整数 1..total、三色/卡/口令/KDF 边界、聚合 KDF 预算、threshold>1 重复 Prism Card/相同因子保护、chunkSize 64 KiB–4 MiB 默认 1 MiB；`createFileEncryptorV6` 共用内部 `prepareQuorumFileSetupV6`，行为/错误与 CLI 不变。可重复的不变量校验脚本 **`scripts/verify-invariants.mjs` / `npm run verify:invariants`** 已加入 CI/Pages/Release 的独立步骤（仅公开 core API + PBKDF2 600k，约 25 秒；v7 策略包 + v8 策略流 4 人类 2 条款真值表 16/16 子集、v6 2-of-3 阈值矩阵 8/8 子集、策略结构保护（未引用人类/重复成员/重复条款 id）与 v6 setup 保护（`validateQuorumFileSetup` 有效配置、threshold>1 重复卡拒绝、threshold=1 允许、threshold 越界拒绝、Argon2id 聚合预算拒绝；所有负向断言校验具体错误消息并拒绝 TypeError/RangeError）、v6/v8 解析器魔数互拒、v6/v8 多块（2 chunks、70,000 B）容器篡改探针（头部 JSON、元数据记录、非最终数据块、最终数据块、截断、尾部追加字节）；输出逐行给出 16/16、8/8、`policy structure guards, v6 setup duplicate-factor/threshold/KDF-budget guards, and v6/v8 header-magic separation OK`、`v6/v8 multi-chunk header, metadata, non-final data, final data, truncation, and trailing-byte tamper probes OK` 与 `Note: this is a repeatable invariant harness, not an independent audit or formal proof.`（并显式声明它不是独立审计或形式化证明））。测试仍为 **91 项**（v6 断言在既有测试中扩展，无新增测试文件/数量；不变量脚本不计入 91）；最终 UI 由 UI agent/lead 复跑 `npm run build` + `npm run smoke:browser` 通过（no page errors；当时历史截图 984×3051，当前 v9.1.0 截图为 1440 × 2390 px / 1,492,414 bytes）。v8/v7/v6/v5/v4 格式与 v3 默认不变；**没有形式化证明或独立第三方审计（v1–v9）**；不变量脚本只是可重复测试；策略/头部元数据公开；去重保护不证明不同真人；v6/v8 为单容器；v6 UI 缓冲分块到 Blob 下载；WebAuthn 先决条件不变。详见 `docs/HUMAN-WALL.md`（4.13）、`docs/CRYPTOGRAPHY.md`（v9 章节）、`docs/SCHEMA.md`（v9 节）、`docs/THREAT_MODEL.md` 与 `CHANGELOG.md` 的 9.0.0 条目。
>

> **2027-01 · v8.0.0 “Prism Policy Stream / 棱镜策略流” 修订说明**
>
> **v8.0.0 更新（历史记录，当时最新稳定基线 v7.0.0）**：把 Prism Policy 从密文包扩展到**分块流式 `.pseal` 文件**（`tri-color-file/v8`，魔数 `PRISMSEALFILEv8\n`，策略 schema 仍为 `prism-policy/v1`）。策略规则与 v7 完全一致：1–8 个阈值条款的析取（OR），覆盖 1–16 位人类（≤64 条款-成员槽位，每位人类 1..N 至少被引用一次，唯一条款 id/可选 label/同条款成员不重复/threshold 1..成员数/按条款 threshold>1 重复因子保护）。每位人类的 v8 KEK 只派生一次（三色 + 可选口令 + 必须的 Prism Card + 可选 passkey PRF，v8 密钥材料域）；每个条款独立用 Shamir GF(2^8) 把同一个随机 32 字节 CEK 拆成 threshold-of-members 的 32 字节子份额，逐成员用该人类 KEK + 新 `wrapIv` + v8 条款 AAD（绑定 `fileId`/`policyId`/策略/条款/成员位置/人类描述）做 AES-GCM-256 包装；不同条款份额不能混用。元数据与数据块只加密一次（AES-GCM-256，nonce 由头部 IV + 计数器派生，4 字节大端长度帧），每条记录带 v8 chunk AAD 绑定完整公开头（版本、`fileId`、`policyId`、完整策略、全部条款成员 `wrapIv`/`wrappedShare`、全部人类描述、`packetSalt`、`iv`、混合色/色调、`chunkSize`）及 `kind`/`index`/`isFinal`。公开头 JSON ≤64 KiB，**不含文件名、标题、MIME、`createdAt`**（这些只在 ≤16 KiB 加密元数据记录中）；数据上限 16 GiB、最多 16,384 块、块大小 64 KiB–4 MiB（默认 1 MiB）。任一满足门槛的条款解锁整个文件；纯卡片条款 0 PRF 可解；passkey 人类只在被满足条款实际使用时才需 PRF。v8 域：密钥材料 `["PrismSeal:key-material","v8",...]`、AAD `["PrismSealAAD","v8",...]`、surface `PrismSeal:v8:surface|`、fileId `PrismSeal:v8:file-id|`、policyId `PrismSeal:v8:policy-id|`；`policyId`/`fileId` 为前 16 位十六进制，绑定在 AAD 中、只校验格式不同步重算，不是签名/密钥校验器。v8 **仅文件格式**（无 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传；`rotate-file` 拒绝 v5/v6/v8；`encrypt`/`batch`/`decrypt` 拒绝 `--format v8`）；核心 API `parseFileHeaderV8`/`createFileEncryptorV8`/`createFileDecryptorV8`/`encryptPolicyFileBytes` 与 v8 感知的 `encryptFileBytes`/`decryptFileBytes`；CLI `encrypt-file --format v8 --participant-file ... --policy-file ...`（1–16 个参与者文件、恰好一个策略文件、无 `--threshold`、因子只在参与者 JSON）与 `decrypt-file --credential-file ...`（自动识别 v8、必须重复凭证 JSON、顶层因子旗标被拒绝）；网页 Prism Policy 卡片新增 `#policyFileInput`/`#policyFileRunBtn`（“加密所选文件为 v8 策略流”）/`#policyFileStatus`（固定 1 MiB 分块、下载 `<原文件名>.pseal`、仅勾选行顺序创建 passkey、无需当前 Prism Card、无 JSON/HTML 导出），人类气闸“多人类阈值 / Prism Policy 解密”区新增 `#quorumPolicyFileInput`（读取 ≤64 KiB 公开头、按人类行填写、只对已填写的 passkey 行取 PRF、纯卡条款 0 PRF、流式解密自动下载、含 passkey 人类时普通按钮只给中性提示、无 passkey 文件正常解密、导入 JSON/HTML 密文包会清除 v8 状态、反之亦然、文件面板把 v6 与 v8 `.pseal` 都重定向到这里）。v7 密文包/v7 导出页、v6 阈值文件（已在 v9.0.0 补齐网页支持）、v5 单条/阈值包/单分享文件、v4 包、v3 默认均保留；完整测试 **91 项**（新增 v8 核心 5 项 + CLI 1 项；断言增强覆盖 65 槽位策略拒绝、非字符串 `wrapIv` 拒绝、重复 `encryptRecord` 拒绝，v5/v6 测试补重复 `encryptRecord`，CLI 补冲突别名用例）；最终 UI 已由 lead 复跑 `npm run build` + `npm run smoke:browser` 通过（no page errors；当时历史截图 984×3051，当前 v9.1.0 截图为 1440 × 2390 px / 1,492,414 bytes）；v3/v5/v6/v8 流式加密器对同一实例同一 `(kind,index)` 重复 `encryptRecord` 报错（防 AES-GCM nonce 复用）；CLI 严格 JSON 拒绝冲突别名（`color`+`colors`、`cardCode`+`cardFile`、`passkey`+`passkeyFile`）与非字符串 base64（`<field> must be valid base64.`）；`help` usage 分行展示 v3/v5 单因子与 v6/v8 participant/credential JSON 形式。**没有形式化证明或独立第三方审计（v1–v9）**，v7/v8 的访问结构构造、跨条款份额独立性与 v8 chunk/AAD 绑定均未经独立审计；策略结构/标签/人类描述/包装份额/`policyId`（v7 还有标题/`createdAt`）是公开且受认证的，v8 公开头（≤64 KiB）还含 `fileId`/`surface`/`chunkSize`；文件级 metadata（filename/title/MIME/`createdAt`）加密。没有 NOT/否决/时间/顺序/加权/隐藏策略、策略签名/见证/审计日志、活体检测/attestation/认证器信任策略。v6 阈值文件已由 v9.0.0 补齐完整网页 UI；v8 策略流文件网页支持。
>
> 本文档初版描述的是 1.0.0（v1）设计。审计发现 v1 公开的 `triFingerprint` 与 `mixedColor` 会把三色密钥的离线搜索空间从约 `2^69.42` 压缩到几千个候选，因此 v1 已降级为“兼容解密”格式，不再适合加密新内容。v2 改用 PBKDF2-SHA256、32 字节盐、AES-GCM-256 与结构化 AAD，并移除公开三色指纹。v3 进一步使用 Argon2id 作为默认 KDF，支持可选第四口令与 PBKDF2 回退、批量封套、16 GiB 分块流式 `.pseal`、轮换与迁移、发布签名。v4 引入 **Human Wall（人类气闸）**：面向 AI 时代的可选单条/阈值格式，使用离线 **Prism Card**（160-bit 卡码 + 二维码 + 12 个校验色块）与 **k-of-n 人类阈值**（Shamir 秘密共享 + 每人独立三色/口令/卡片包装）。v5 引入 **Human Wall 2.0（人类气闸 2.0）**：在 v4 的每份份额上可选增加 **WebAuthn Passkey PRF** 因子（32 字节 PRF，仅保存 `{credentialId, salt, rpId}` 描述，PRF 不写入密文/文件/导出页；浏览器中要求用户手势、用户验证和来源/RP ID 绑定），并新增**单共享流式 v5 `.pseal` 文件**（threshold=1, total=1，最多 16 GiB / 16,384 块）。v6 “Quorum Stream” 新增 **k-of-n 阈值流式 v6 `.pseal` 文件**（`tri-color-file/v6`，1–16 份份额，threshold 1..total，可选每份额 passkey，v6 独立密钥材料/AAD/surface/fileId 域，头部 JSON ≤64 KiB，元数据加密，任意 k 份有效份额可解密）；v6 阈值文件已在 v9.0.0 补齐完整网页 UI（k-of-n 卡片加密 + 通用 `.pseal` 导入/解密）。**v7.0.0 引入 “Prism Policy / 棱镜条款” 密文包阶段（历史版本，当时稳定基线 v6.0.0；后续 v8.0.0 增加策略流文件、v9.0.0 增加 v6 网页 UI）**：新增 **Prism Policy 密文包**（`tri-color-cipher/v7`，策略 schema `prism-policy/v1`）——把访问结构定义为 **1–8 个阈值条款的析取（OR）**，覆盖 **1–16 位人类份额**（总条款-成员槽位 ≤64，每位人类 1..N 至少被引用一次，同一人类可出现在多个条款）。每个条款独立用 Shamir GF(2^8)（AES 多项式 `0x11b`）把同一个随机 32 字节 CEK 拆成阈值 t 的成员子份额；每个子份额由该人类的 v7 KEK（三色 + 可选口令 + Prism Card 秘密 + 可选 32 字节 passkey PRF，每人只派生一次并复用于所属条款）以 AES-GCM-256 包装；**明文只加密一次**，任一满足门槛的条款即可解锁；不同条款份额不能混用。v7 支持自包含 v7 导出页（顶部显示条款摘要、策略统计、`policyId`、`packetId`、混合色、`createdAt`，按人类显示输入区与 passkey 手动 PRF 输入）、CLI `encrypt --format v7 --participant-file ... --policy-file ...` / `decrypt --credential-file ...`、网页 Prism Policy 编辑器与阈值/策略解密；**v7 仅密文包**（没有 v7 文件/批量/迁移/轮换，`rotate-file` 只接受 v2/v3 并拒绝 v5/v6/v8）；策略结构/标签/阈值/成员/人类描述/`policyId`/标题/`createdAt` 是公开且受认证的，`policyId` 是绑定 AAD 的公开标识符（只校验 16 位十六进制格式、不同步重算），不是签名或密钥校验器；重复因子保护按条款应用于 threshold>1 的条款成员。v5 单条/阈值包与 v5 单共享文件格式未变、仍可解密；v6 阈值文件格式不变；v4 密文包仍可解密；v3 仍是普通内容默认格式；v4/v5/v7 密文包不支持批量/迁移/轮换。**没有形式化证明或独立第三方审计（v1–v9）**，v7 的访问结构构造与跨条款份额独立性同样未经独立审计。完整证据与边界见 `docs/HUMAN-WALL.md`、`docs/ANALYSIS-2027-01.md`、`docs/CRYPTOGRAPHY.md`、`docs/SCHEMA.md`、`docs/THREAT_MODEL.md` 与 `SECURITY.md`。

<a id="section-1"></a>
## 1. 文档定位

这份文档面向以下读者：

- 想知道这个项目到底是做什么的人
- 第一次接触“前端静态加密工具”的人
- 没有任何开发基础，但想理解项目整体逻辑的人
- 需要向团队、客户、合作方介绍该项目的人

如果你更关心“我应该怎么一步步操作”，请优先阅读根目录下的 `USER_MANUAL.zh-CN.md`。

<a id="section-2"></a>
## 2. 项目是什么

`Three-Color-Encryption` 是一个基于“三原色密钥”概念构建的浏览器端静态加密工具，品牌界面名为 `PrismSeal`。

这个项目的核心思想非常简单：

1. 用户输入三组原始颜色代码，并可选择一个可选的第四口令（PASSPHRASE）；人类气闸 v4/v5/v7/v8 还可按份额使用离线 Prism Card，v5/v7/v8 再可选使用 WebAuthn Passkey PRF；v7/v8 Prism Policy 可把解锁条件写成 1–8 个阈值条款的 OR（任一满足门槛的条款解锁；v7 用于密文包，v8 用于分块流式 `.pseal` 文件）。
2. 系统把这三组颜色视为同一把“颜色密钥”，顺序不影响结果。
3. 系统把规范化颜色、三进制骨架与可选口令组合成密钥材料，用 Argon2id（默认）或 PBKDF2-SHA256 回退派生密钥。
4. 系统用 AES-GCM-256 加密文本，并用结构化 AAD 认证版本、KDF 参数、口令模式、标题、时间、公开表面与包 ID。
5. 用户对外展示或分享的是“混合色页面”“密文 JSON”“批量封套”“导出的 HTML 页面”或 `.pseal` 文件。
6. 真正用于解密的，仍然是最初那三组颜色代码（以及设置过的口令）。

换句话说，这不是一个传统的“输入密码字符串”的工具，而是一个把“三组颜色代码”当作密码来使用的前端加密工具。

<a id="section-3"></a>
## 3. 它解决什么问题

这个项目主要解决以下几类需求：

- 希望用一种更直观、更有记忆点的方式代替普通文本密码
- 希望让密钥表现形式更具视觉特征
- 希望在浏览器里直接完成加密和解密，不依赖后端服务器
- 希望把密文导出为可单独分享的 HTML 页面
- 希望一次性处理多条信息，并打包导出 ZIP

它特别适合：

- 创意型项目演示
- 轻量级私密信息封装
- 概念验证与原型展示
- 静态网站场景下的前端加密交互

<a id="section-4"></a>
## 4. 这个项目不是什么

为了避免误解，这里必须说清楚它不适合替代以下系统：

- 企业级密钥管理系统
- 银行级或军工级安全基础设施
- 带完整权限控制、审计日志、合规流程的安全平台
- 需要服务器端托管密钥的强管控环境

这个项目适合“浏览器端静态加密和展示”，不等于“万能安全平台”。

<a id="section-5"></a>
## 5. 核心概念说明

### 5.1 三原色密钥

用户必须输入三组颜色代码，例如：

- `#FF0033`
- `#00C853`
- `#2979FF`

这三组颜色共同组成一把密钥。少一个、错一个、换成别的颜色，都无法正确解密。

### 5.2 顺序无关

假设你设置的三组颜色是：

- 红色 `#FF0033`
- 绿色 `#00C853`
- 蓝色 `#2979FF`

那么以下输入顺序都视为同一把密钥：

- 红 -> 绿 -> 蓝
- 蓝 -> 红 -> 绿
- 绿 -> 蓝 -> 红

系统只关心“是不是这三种颜色”，不关心“你按什么顺序输入”。

### 5.3 混合色页面

在本地界面中，三组原色会生成一个“混合后的视觉预览”。真正写入 v2/v3 密文包/导出页面的 `mixedColor` 不再是三组颜色的直接平均，而是由密钥输出加随机盐/IV 派生的公开表面色（v3 使用独立的 `PrismSeal:v3:surface|` 域）；测试一个颜色候选必须完成完整 KDF 运算，不能靠 24 位颜色做廉价预筛。

需要注意：v1 旧包的 `mixedColor` 是三组颜色平均，且与 `triFingerprint` 一起泄露了大量搜索线索，因此 v1 只保留解密兼容；新内容请使用 v3，旧 v2 内容也应尽快迁移。

### 5.4 三进制骨架

系统会把每个颜色转换成固定长度的三进制片段，最终拼成一个三进制指纹。你可以把它理解为：

- 颜色密钥的内部结构摘要
- 系统派生加密密钥时的重要中间表示

### 5.5 密文包

密文包通常是一个 JSON 结构，里面包含：

- 标题
- 版本信息
- KDF 参数与随机盐值（v3 内含 `kdf: {name, salt, ...}`）
- 随机 IV
- 加密后的正文
- 口令模式（`hasPassphrase`）以及公开表面色、公开 `packetId`
- v1 的旧 `triFingerprint` 在 v2/v3 中已移除
- 人类气闸 v4 的包包含 `gate`（gate v1）与每个份额的 Prism Card 包装；v5 的包包含 `gate`（gate v2）与每个份额可选的 `passkey` 描述 `{credentialId, salt, rpId}` 或 `null`，PRF 输出不写入密文包
- v7 Prism Policy 包没有 `gate`，包含 `humans`（按 index 1..N 排序，每人有 label/KDF/hasPassphrase/passkey 描述）、`policyId`、`policy`（`prism-policy/v1` + 1–8 个条款，每个条款有 id/label/threshold 与带 `{index, wrapIv, wrappedShare}` 的成员）、`packetSalt`、`iv`、混合色/色调、`packetId`、`cipherText`；没有顶层 kdf/passphrase/passkey。策略定义 JSON 只是输入（CLI `--policy-file`、网页 `#policyText`），不是密文包格式。v8 策略流文件不使用密文包 JSON：它由 16 字节魔数 `PRISMSEALFILEv8\n`、4 字节大端头长、≤64 KiB 公开头 JSON、加密元数据记录与数据块组成；公开头包含 `version`、`policyId`、`humans`、`policy`（同一 `prism-policy/v1` 条款结构，成员含 `index`/`wrapIv`/`wrappedShare`）、`packetSalt`、`iv`、混合色/色调、`fileId`、`chunkSize`，没有文件名/标题/MIME/`createdAt`，也没有 `gate` 或顶层 kdf/passphrase/passkey

### 5.6 批量容器

当你一次性加密多条内容时，系统会输出一个批量容器。你可以把它理解为“一个装着多条密文的总包裹”。

### 5.7 独立 HTML 页面

系统可以把单条密文或批量结果导出为独立的 HTML 页面。这个页面本身就带有解密界面，便于分享、归档或离线保存。

人类气闸 v4/v5 导出页面按份额显示三色、可选口令和 Prism Card 码；v5 的 passkey 份额还会显示 `share-prf` 输入框。由于 passkey 绑定来源/RP ID，导出页面不能直接调用 WebAuthn，需要用户粘贴在原来源（工作台）或通过 CLI/其他工具取得的 32 字节 base64 PRF；PRF 输入属于敏感秘密，页面不内嵌卡码、口令、明文或 PRF 输出。**v7 Prism Policy 导出页面**是新的自包含页面：顶部显示条款摘要（`label (id): threshold of members humans — member labels`）、策略统计、`policyId`、`packetId`、混合色和 `createdAt`，按人类显示三色、需要时的口令、Prism Card 码和 passkey 人类的 `.share-prf` 手动 PRF 输入框，本地调用 v7 解密运行时，任一满足门槛的条款即可解锁；页面不加载外部资源、不能调用 WebAuthn、不内嵌卡码/口令/明文/PRF，标签与描述符已转义并有 XSS 测试。**v6 没有导出页格式**（v6 只提供 `.pseal` 阈值文件）；**v8 也没有导出页格式**（v8 是策略流 `.pseal` 文件，解密在人类气闸策略流解密区或 CLI/core，不能导出为 HTML 包）。

<a id="section-6"></a>
## 6. 项目工作原理

下面用非技术语言解释整个过程。

### 第一步：输入三组颜色

用户提供三组颜色值，系统会先把它们统一整理成标准格式，例如全部转换为 `#RRGGBB` 的形式。

### 第二步：去掉输入顺序影响

系统会自动排序，确保同一组三色无论按什么顺序输入，最终都得到同一个内部结果。

### 第三步：生成颜色指纹

每个颜色被转换成固定长度的三进制片段，三组颜色拼接后形成一条唯一的颜色指纹。

### 第四步：派生真实加密密钥

系统默认通过 Argon2id（19,456 KiB 内存、2 次迭代、1 并行度、32 字节随机盐）把颜色+可选口令材料派生成 `AES-GCM-256` 所需的对称密钥；也可以显式选择 PBKDF2-HMAC-SHA256 回退（默认 600,000 次迭代，范围 600,000–2,000,000）。每个密文包使用独立随机 IV，并把版本、KDF 参数、口令模式、标题、时间、公开表面、包 ID 与 IV 放入结构化 AAD 进行认证。KDF 参数与口令模式被校验且受认证保护，不能悄悄降级。

### 第五步：加密文本

你的明文内容会使用这把对称密钥进行加密，得到一段无法直接阅读的密文数据。

### 第六步：输出结果

系统可输出多种形式：

- 单条 JSON 密文包
- 批量 JSON 封套（v3 使用 `batchId` + `batchSalt`/`batchMac` 认证标题、时间、数量、顺序与包 ID）
- 独立 HTML 页面
- 批量 ZIP 压缩包
- 二进制 `.pseal` 文件容器（v3 分块流式，文件名、类型、标题、时间和内容都加密在记录中；格式上限 16 GiB）

### 第七步：解密

只要再次输入完全一致的三组原始颜色（以及设置过的口令），系统就能重新派生出同一把密钥，并完成解密。解密失败时不会泄露具体是颜色错、口令错还是数据被篡改。

### 人类气闸 v4/v5/v6/v7/v8 的工作方式（补充）

人类气闸不直接用三色密钥加密正文，而是先为每个密文包（或 v5/v6/v8 文件）生成一个随机 256-bit 内容密钥（CEK），用 CEK 以 AES-GCM-256 加密正文；再把 CEK 用 Shamir 秘密共享拆成 k-of-n 份（v5 文件固定为 1-of-1；v6 文件为 1..total；v8 文件按策略的每个条款独立拆分同一 CEK）。每份份额由该人类自己的三色 + 可选口令 + 离线 Prism Card 秘密（20 字节/160-bit）派生 KEK 包装（AES-GCM-256）；v5/v6/v7/v8 若该份额/人类启用 passkey，则 KEK 的材料还包含 WebAuthn PRF 的 32 字节输出（base64）或 JSON `null`。密文包的 AAD 认证整个 gate（schema、threshold、total、所有份额的 KDF、口令模式、wrap 信息、wrappedShare 以及 passkey 描述）；v5 文件对每条记录再认证整个 gate 和记录序号/是否最后一条；v6 文件使用独立 v6 域（密钥材料、AAD、surface、fileId），每条记录认证完整 gate（含所有 wrappedShare 与 passkey 描述）及记录序号/是否最后一条，文件头 JSON 上限 64 KiB；v8 文件使用独立 v8 域，条款 AAD 绑定 `fileId`/`policyId`/策略/条款/成员位置/人类描述，每条 meta/data 记录的 chunk AAD 绑定完整公开头（含全部条款成员 `wrapIv`/`wrappedShare`、人类描述、salt/IV/surface、`chunkSize`）、`kind`、`index`、`isFinal`，公开头 JSON ≤64 KiB、元数据 ≤16 KiB 加密。解密时每份凭证只尝试目标份额，凑够 k 份有效份额即可恢复 CEK；v7/v8 任意一个满足门槛的条款即可恢复 CEK；没有卡、口令或 PRF（如该份额/人类需要）就无法解出对应份额。v6 阈值文件由网页 k-of-n 卡片加密（`validateQuorumFileSetup` 先于 WebAuthn）与通用 `.pseal` 导入解密支持，也支持 CLI/core（参与者/凭证 JSON 传递因子）；v8 策略流文件由 CLI `encrypt-file --format v8` / `decrypt-file --credential-file` 及网页 Prism Policy 文件控件 + 人类气闸策略流解密区支持。

**v7 Prism Policy 的补充**：v7 把“单一阈值”推广为 **1–8 个阈值条款的析取（OR）**（单调访问结构；与 Ito–Saito–Nishizeki / Benaloh–Leichter 风格的阈值 DNF 秘密共享理论相关，属于项目自定义规则系统，并非声称发明秘密共享）。每个条款独立把**同一个**随机 CEK 拆成成员子份额（阈值 t、成员顺序 x=1..m），逐成员用该人类的 v7 KEK 包装；**明文只加密一次**（条款只包装 CEK 子份额，不复制密文）。每位人类的 KEK 在一次解密中只派生一次并复用于其所属的所有条款；子份额的条款位置、条款 id/标签/阈值、完整成员索引列表与人类描述都绑定在 clause-member wrap AAD 中，payload AAD 认证完整策略、所有条款成员条目（含 wrapIv 与 wrappedShare）、所有人类描述、盐/IV/表面、标题与时间。`policyId` 是规范化策略（`[schema, clauses.map([id,label,threshold,memberIndices])]`）的 SHA-256 前 16 位十六进制，绑定在 AAD 中，只校验格式、不同步重算，不是密钥校验器或签名。任意一个条款的 threshold 份有效成员份额即可用 Lagrange 还原 CEK；不同条款的份额不能拼合（独立随机多项式）；纯卡条款可 0 PRF 解密，passkey 人类只在被满足条款实际使用其份额时才需要 PRF。重复因子检查按条款应用于 threshold>1 的条款成员（threshold=1 条款允许重复；不同卡共享三色/口令允许；不同条款可复用卡，只要不同时出现在某 threshold>1 条款中）。v7 仅密文包：没有 v7 文件/批量/迁移/轮换；CLI 使用 `--policy-file` + 1–16 个 `--participant-file`，解密必须重复 `--credential-file`；网页有 Prism Policy 编辑器与阈值/策略解密区；v7 导出页自包含、不能调用 WebAuthn。**没有形式化证明或独立第三方审计（v1–v9）**，跨条款份额独立性、策略构造与 AAD/policyId 处理均未经独立审计。

<a id="section-7"></a>
**v8 Prism Policy Stream 的补充**：v8 把同一策略 schema 与规则应用到分块流式 `.pseal` 文件（`tri-color-file/v8`，魔数 `PRISMSEALFILEv8\n`，公开头 JSON ≤64 KiB，元数据记录 ≤16 KiB 加密，数据上限 16 GiB / 16,384 块 / 块大小 64 KiB–4 MiB、默认 1 MiB）。每位人类 v8 KEK（v8 密钥材料域 `["PrismSeal:key-material","v8",...]`）只派生一次；每个条款独立 Shamir GF(2^8) 拆分同一 32 字节 CEK 成 threshold-of-members 的 32 字节子份额，逐成员以 AES-GCM-256 + 新 `wrapIv` + v8 条款 AAD（`["PrismSealAAD","v8","clause",fileId,policyId,policy.schema,clause.id,clause.label,clause.threshold,ordered member indices,position,...humanDescriptorFields,wrapIv]`）包装；元数据与数据块只加密一次（AES-GCM-256，nonce 由头部 IV XOR 大端计数器，`meta` 为 0、`data` 为 `1+index`；4 字节大端密文长度帧），每条记录通过 `buildV8ChunkAad`（`["PrismSealAAD","v8","chunk","file",version,fileId,policyId,policy.schema, clauses.map(c=>[c.id,c.label,c.threshold,c.members.map((m,i)=>[i+1,m.index,m.wrapIv,m.wrappedShare])]), humans.map(humanDescriptorFields), packetSalt, iv, mixedColor, lightTone, darkTone, chunkSize, kind, index, isFinal]`）认证完整公开头与记录位置/最终标志；策略/公开头/条款包装/人类描述/记录替换、截断、尾部追加、重排都会失败。v8 域 `surface "PrismSeal:v8:surface|"`、`fileId "PrismSeal:v8:file-id|" + b64(packetSalt) + "|" + b64(iv)` 前 16 位十六进制、`policyId "PrismSeal:v8:policy-id|" + 规范化策略 JSON` 前 16 位十六进制（只校验格式、不同步重算）。公开头（≤64 KiB）暴露策略结构/标签/阈值/成员、人类标签/KDF/口令模式/passkey 描述、包装份额、`policyId`、`fileId`、表面色与 `chunkSize`，**不含文件名、标题、MIME、`createdAt`**（这些只在加密元数据中）。任意满足门槛的条款解锁文件，纯卡片条款 0 PRF 可解；跨条款份额不能混用；`validateV8FileHeader` 校验版本/1–16 人类/策略规则/KDF 预算/16 位 ID/32 字节 salt/12 字节 iv/表面色/块大小，创建路径在派生密钥前校验策略、预算与按条款重复因子保护。v8 仅文件格式（无 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传），`rotate-file` 拒绝 v5/v6/v8，`--credential-file` 在 `decrypt-file` 用于 v6/v8；CLI 顶层因子旗标对 v8 被拒绝、因子只在参与者/凭证 JSON；网页 Prism Policy 卡片提供 `#policyFileInput`/`#policyFileRunBtn`/`#policyFileStatus`（固定 1 MiB 分块、策略校验先于 WebAuthn、下载 `<原文件名>.pseal`、无 JSON/HTML 导出），人类气闸解密区 `#quorumPolicyFileInput` 支持流式解密（只读公开头、按人类行、仅已填写 passkey 行取 PRF、自动下载、含 passkey 人类时普通按钮只给中性提示）；v6 阈值文件已在 v9.0.0 补齐网页 UI。没有 NOT/否决/时间/顺序/加权/隐藏策略、策略签名/见证/审计日志、活体检测/attestation/认证器信任策略、形式化证明或独立第三方审计（v1–v9，含 v8 chunk/AAD 绑定）。

## 7. 为什么采用这种设计

这个项目选择“三原色密钥”的原因有以下几点：

- 颜色更容易被视觉记忆
- 三组值组合后有明显的“仪式感”和识别感
- 适合做品牌化、可视化、可演示的密码体验
- 比单一口令更有概念辨识度
- 适合前端静态页面的交互表达

<a id="section-8"></a>
## 8. 系统组成结构

下表说明项目中的主要文件作用。

| 文件或目录 | 作用 |
| --- | --- |
| `index.html` | 页面结构（v9.1.0 极简 Atelier 设计：细顶栏、Hero/实时预览、三步说明、紧凑密钥栏/控制台、折叠技术说明、极简页脚；既有控件与 ID 不变） |
| `style.css` | 品牌化样式、布局、颜色与视觉效果（v9.1.0 Obsidian Prism / Atelier：近黑曜石、暖象牙、玫瑰/薄荷/蔚蓝/香槟强调色、细微极光与颗粒、系统字体与玻璃质感面板；遵循 `prefers-reduced-motion`） |
| `app.js` | 加密、解密、批量处理、导出逻辑 |
| `assets/` | Logo、社交预览图等静态资源 |
| `docs/` | 技术文档、部署文档、FAQ 等 |
| `dist/` | 构建后的发布产物目录 |
| `scripts/build-pages.mjs` | 生成 `dist/` 的构建脚本 |
| `scripts/validate.mjs` | 校验核心功能和发布文件完整性的脚本 |
| `shared/tri-color-core.js` | v1/v2/v3/v4/v5/v6/v7/v8 加解密、批量、文件、迁移与轮换的唯一核心实现（含 v5 passkey 描述/PRF 校验、v5 文件格式、v6 k-of-n 阈值文件格式、v7 Prism Policy 策略校验/按条款 Shamir 共享/AAD/policyId 与 v7 导出页运行时，以及 v8 策略流文件头校验/条款包装/块 AAD/流式编解码与 `encryptPolicyFileBytes`） |
| `shared/prism-card.js` | 离线 Prism Card 生成/解析与可打印二维码卡片页面 |
| `vendor/noble-hashes/` | 以 MIT 许可引入的 Argon2id 最小子集（`@noble/hashes@2.5.1`） |
| `release/` | 发布签名公钥与验证说明 |
| `scripts/release-*.mjs` / `verify-release.mjs` | 发布清单、Ed25519 签名、离线校验与打包脚本 |
| `README.md` | 仓库首页说明 |

<a id="section-9"></a>
## 9. 支持的主要使用方式

### 9.1 单条加密

适合一段说明、一条通知、一份摘要、一段备注。

### 9.2 批量处理

适合一组消息、一批条目、一组任务说明、一批可独立分享的密文页面。

### 9.3 页面导出

适合把某条密文直接做成一个可转发、可归档的 HTML 页面。

### 9.4 ZIP 打包导出

适合把批量生成的页面和批量 JSON 一起打包下载，便于统一发送或存档。

### 9.5 迁移 / 轮换（v3 新增）

适合把 v1/v2 旧内容升级到 v3，或在怀疑三色密钥/口令泄露时更换密钥与口令。网页“轮换”页签与命令行 `migrate`、`rotate`、`rotate-file` 均可完成；轮换使用全新随机数重新加密。

### 9.6 人类气闸 / Prism Card / Prism Policy（v4/v5/v6/v7/v8）

适合“在 AI 面前放一道只有持有离线卡片（以及可选 passkey 用户验证）才能打开的门”：家庭/个人无 AI 房间、AI 代理最后一步人类批准、吹哨人与记者交接、董事会/HR/法务敏感材料、创作者防抓取发布、考试/评审封存、ARG/实体卡隐藏内容、数字遗产等。每人持有自己的离线 Prism Card，可单独使用（1-of-1）或设置 k-of-n 阈值（如 2-of-3 真人共同解封）。v5 还可为每份份额可选增加 WebAuthn Passkey PRF：浏览器要求用户手势、authenticator 用户验证（PIN/生物识别）与来源/RP ID 绑定，并支持单个共享的 v5 流式 `.pseal` 文件；网页工作台支持 v4/v5 阈值密文包（v5 阈值可为每位参与者单独勾选并创建新 passkey，全部不勾选则生成 v4）及 v7 Prism Policy 编辑器与阈值/策略解密。v6 新增 k-of-n 阈值流式 `.pseal` 文件（1–16 份份额，任意 k 份有效份额可解密；v9.0.0 起有完整网页 UI：k-of-n 卡片加密 + 通用 `.pseal` 导入/解密，也支持 CLI/core；头部 JSON ≤64 KiB，无导出页/批量/迁移/轮换/断点续传）。**v7 新增 Prism Policy 密文包**：用 1–8 个阈值条款的 OR（≤64 条款-成员槽位、1–16 位人类、每位人类至少被引用一次）表达替代路径/角色组合，例如 `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]`，或把 `Alice AND (Bob OR Carol)` 写成两个条款 `[Alice,Bob]` 与 `[Alice,Carol]`；每个条款独立 Shamir 拆分同一个 CEK，每位人类只派生一次 v7 KEK，明文只加密一次，任一满足门槛的条款解锁；纯卡条款可 0 PRF 解密；策略 JSON 在网页 Prism Policy 卡片（复用阈值参与者行、策略先校验再触发 WebAuthn、不需要当前生效的 Prism Card）或 CLI `encrypt --format v7` 中给出，解密在网页阈值/策略区、v7 导出页或 CLI `decrypt --credential-file` 完成。v7 仅密文包（无 v7 文件/批量/迁移/轮换；`rotate-file` 仍只接受 v2/v3 并拒绝 v5/v6/v8）。**v8 新增 Prism Policy Stream（棱镜策略流）文件**：同一套 1–8 阈值条款 OR、1–16 位人类、≤64 成员槽位、按条款重复因子保护的策略 schema 用于 `tri-color-file/v8` 流式 `.pseal`（公开头 ≤64 KiB，含策略结构/标签/人类描述/包装份额/`policyId`/`fileId`/表面色/`chunkSize`，文件名/标题/MIME/`createdAt` 在 ≤16 KiB 加密元数据中；数据 ≤16 GiB / 16,384 块 / 块大小 64 KiB–4 MiB，默认 1 MiB）；每人类 v8 KEK 只派生一次，每条款独立 Shamir 拆分同一 CEK 并逐成员用 v8 条款 AAD 包装，元数据与数据块只加密一次，每条记录用 v8 chunk AAD 绑定完整公开头与记录位置/最终标志；任一满足门槛的条款解锁文件，纯卡条款 0 PRF 可解；v8 仅文件格式（无 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传），`rotate-file` 拒绝 v5/v6/v8，`--credential-file` 在 `decrypt-file` 用于 v6/v8；网页 Prism Policy 卡片提供 `#policyFileInput`/`#policyFileRunBtn`（“加密所选文件为 v8 策略流”）/`#policyFileStatus`（固定 1 MiB 分块、策略校验先于 WebAuthn、仅勾选行顺序创建 passkey、下载 `<原文件名>.pseal`、无需当前 Prism Card、无 JSON/HTML 导出），人类气闸“多人类阈值 / Prism Policy 解密”区新增 `#quorumPolicyFileInput`（读取 ≤64 KiB 公开头、按人类行填写、只对已填写的 passkey 行取 PRF、纯卡条款 0 PRF、流式解密自动下载、含 passkey 人类时普通按钮只给中性提示、无 passkey 文件正常解密；导入 JSON/HTML 密文包会清除 v8 状态，反之亦然；文件面板把 v6 与 v8 `.pseal` 都重定向到这里）；CLI `encrypt-file --format v8 --participant-file ... --policy-file ...` / `decrypt-file --credential-file ...`。v6 阈值文件已在 v9.0.0 补齐网页 UI，v8 策略流文件网页支持。它不是“AI 数学上永远破解不了”的承诺：卡片被拍照/复制、passkey 被同步到其他设备、authenticator/设备/浏览器被入侵、PRF 泄露、本地代理触发 WebAuthn 且用户批准、人类被胁迫时仍可能失效；k-of-n 与 v7 条款仍是份额阈值而非 k 个不同真人的证明，同一人类凑齐某条款所需卡/passkey 即可满足该条款，任何已满足条款都会解锁；v7 策略结构/标签/阈值/成员/人类描述/`policyId`/标题/时间公开且受认证，`policyId` 不是签名或密钥校验器，重复因子保护按条款且不证明不同真人，没有 NOT/否决/时间/顺序/加权策略、没有隐藏策略结构、没有策略签名/见证/审计日志。当前版本未包含活体检测、attestation/认证器信任策略，也尚未独立第三方审计或形式化证明（v1–v9）。`127.0.0.1` 会被 WebAuthn 拒绝，请用 `localhost` 或 HTTPS；导出的 v5/v7 页面需要粘贴 PRF，不能直接调用 passkey；v6 没有导出页；v6 阈值文件已支持网页 UI（k-of-n 卡片加密 + 通用 `.pseal` 导入/解密），CLI/core 亦可用。

<a id="section-10"></a>
## 10. 典型使用场景

你可以把它理解成“把文本内容藏进颜色密钥里”的工具。下面是几个典型场景：

- 给团队成员发送一段需要颜色密钥才能查看的说明
- 把多个项目提示语统一用一组三色批量加密
- 生成一批独立 HTML 页面，分别对应不同主题内容
- 做演示型项目，向别人展示“颜色即密码”的交互逻辑
- 给创意作品增加一个带有视觉记忆点的加密入口
- 为 AI 代理时代设置“人类专属房间”：离线 Prism Card + 多人类阈值，让远程代理即使拿到密文也无法解封
- 在需要用户验证的场景使用 v5 passkey PRF 份额：在 `localhost`/HTTPS 工作台点击并完成 PIN/生物识别后释放 32 字节 PRF，适合高价值单条密文或单个共享的 `.pseal` 文件
- 在需要“组织审批有多条路径”的场景使用 v7 Prism Policy（密文包）或 v8 Prism Policy Stream（流式 `.pseal` 文件）：例如“2 名董事 OR 主席+法务”“Alice 且（Bob 或 Carol）”或带纯卡后备条款的策略，用一份随机 CEK 和一次加密表达 OR 阈值条款；任一满足门槛的条款解锁，策略结构公开但受认证（v8 的公开头还含包装份额、`fileId`、`surface`、`chunkSize`，文件名/标题/MIME/`createdAt` 保持加密）
- 创作者发布 AI 不可读的“人类限定版”内容、家庭数字遗产、AI 代理流程中的人类最后批准

<a id="section-11"></a>
## 11. 对零基础用户最重要的理解

如果你完全不懂技术，只要记住下面 6 句话就能理解这个项目：

1. 这是一个网页工具，不是复杂的软件安装包。
2. 你只需要记住三组颜色代码（可再加一个可选口令），就能把它们当成密码；人类气闸还需要 Prism Card 和（v5 可选的）passkey。
3. 三组颜色的顺序不重要，但颜色内容必须完全一致。
4. 你可以加密一条内容，也可以批量加密很多条内容。
5. 你可以导出 JSON、HTML 页面（含 v7 Prism Policy 导出页）、ZIP 文件和最大 16 GiB 的分块 `.pseal` 文件（v7 是密文包，不是文件；v8 是策略流文件，网页 Prism Policy 卡片或 CLI `encrypt-file --format v8` 输出 `<原文件名>.pseal`，没有 v8 JSON/HTML 导出）。v5/v6 单条/阈值/文件与 v8 策略流都可在网页或 CLI 中使用（v9.0.0 起 v6 阈值文件也支持网页完整 UI；v8 网页支持策略流加密与人类气闸策略流解密）。
6. 你忘了原始三组颜色、口令或人类气闸/Prism Policy 的卡/passkey，就可能无法恢复内容；v7/v8 策略还要求至少有一个条款仍能被满足。

<a id="section-12"></a>
## 12. 项目安全边界

这个项目已经采用了现代浏览器可用的标准密码算法，但仍然建议理性看待它的安全边界。

### 12.1 已经具备的安全基础

- 使用 `Argon2id`（默认）或 `PBKDF2-SHA256`（显式回退）做密钥派生
- 使用 `AES-GCM` 做对称加密
- 浏览器本地完成加解密
- 无需把明文发到后端服务器处理
- v3 默认 Argon2id 19,456 KiB / 2 次迭代 / 1 并行度，32 字节盐与结构化 AAD；支持可选第四口令
- v2/v3 不再公开旧版三进制指纹；公开表面色需要完整 KDF 输出才能计算
- v3 批量封套带 `batchMac` 认证；v3 文件逐记录认证，元数据加密，且路径与长度经过严格校验
- 支持三色/口令轮换与 v1/v2→v3 迁移
- v4 人类气闸：随机内容密钥 + Shamir k-of-n 人类份额 + 离线 Prism Card（160-bit 卡码）+ 每份额独立三色/口令/Argon2id；导出页与网页端本地解封
- v5 人类气闸 2.0：在 v4 基础上增加每份额可选 WebAuthn Passkey PRF（32 字节 PRF 不写入密文，仅存 credentialId/salt/rpId 描述；浏览器要求用户手势、用户验证与来源/RP ID 绑定；`127.0.0.1` 不可用，需 `localhost`/HTTPS）；支持 v5 单条/阈值包、v5 导出页、v5 单共享流式 `.pseal` 文件（最多 16 GiB / 16,384 块，仅 threshold=1, total=1）；网页工作台支持 v4/v5 阈值密文包（v5 可逐参与者勾选 Passkey PRF，混合纯卡参与者；v5 阈值 UI 不提供 passkey JSON 下载）与 v7 Prism Policy 编辑器/策略解密（v7 仅密文包；v6 阈值文件已在 v9.0.0 补齐网页 UI）；v4 包仍可解密，v3 仍是普通内容默认格式；v4/v5/v7 包被批量/迁移/轮换拒绝，`rotate-file` 拒绝 v5、v6 和 v8
- v6 Quorum Stream：新增 `tri-color-file/v6` k-of-n 阈值流式 `.pseal` 文件（1–16 份份额，threshold 1..total；每人自己的三色/可选口令/Prism Card/可选 passkey；随机 32 字节 CEK 经 GF(2^8) Shamir 拆分并逐份 AES-GCM-256 包装；v6 独立 key-material/AAD/surface/fileId 域；头部 JSON ≤64 KiB、元数据加密 ≤16 KiB、每个记录 AAD 绑定完整 gate；任意 k 份有效份额可解密）；v9.0.0 起有完整网页 UI（k-of-n 卡片加密 + 通用 `.pseal` 导入/解密），仍无导出页、批量、迁移/轮换、重打包或断点续传
- v7 Prism Policy：新增 `tri-color-cipher/v7` 策略密文包（`prism-policy/v1`）——1–8 个阈值条款的 OR、1–16 位人类、≤64 条款-成员槽位、每位人类至少被引用一次；每条款独立 Shamir 拆分同一个随机 CEK 并逐成员用该人类 v7 KEK（三色/可选口令/Prism Card/可选 passkey PRF，每人只派生一次）包装；明文只加密一次；任一满足门槛的条款解锁（不同条款份额不可拼合）；按条款对 threshold>1 条款做重复因子保护；结构化 clause-member wrap AAD 与完整策略 payload AAD；`policyId` 绑定 AAD（只校验格式、不同步重算，不是签名/密钥校验器）；自包含 v7 导出页（条款摘要、策略统计、policyId、packetId、每人类输入区与 passkey 手动 PRF）；CLI `encrypt --format v7 --participant-file ... --policy-file ...` / `decrypt --credential-file ...`；网页 Prism Policy 编辑器（策略先校验再 WebAuthn、复用阈值参与者行、不需要当前 Prism Card、无 v7 passkey JSON 下载）与阈值/策略解密（v4/v5/v7；v7 按人类行、条款摘要、passkey 按钮、0 PRF 纯卡条款、普通按钮中性提示、替换包重渲染、普通解密面板路由 v7 含单人类 v7）；仅密文包（无 v7 文件/批量/迁移/轮换/断点续传）；无 NOT/否决/时间/顺序/加权策略、无隐藏策略结构、无策略签名/见证/审计日志、无形式化证明、无独立第三方审计（v1–v9）
- v8 Prism Policy Stream：新增 `tri-color-file/v8` 策略流式 `.pseal` 文件（魔数 `PRISMSEALFILEv8\n`，策略 schema 仍是 `prism-policy/v1`）——同一套 1–8 阈值条款 OR、1–16 位人类、≤64 成员槽位、按条款 threshold>1 重复因子保护；每人类 v8 KEK 只派生一次，每条款独立 Shamir 拆分同一随机 32 字节 CEK 并逐成员用该人类 KEK + 新 `wrapIv` + v8 条款 AAD 包装；元数据与数据块只加密一次（AES-GCM-256），每条记录用 v8 chunk AAD 绑定完整公开头（版本/`fileId`/`policyId`/完整策略与所有 `wrapIv`/`wrappedShare`/全部人类描述/`packetSalt`/`iv`/混合色/色调/`chunkSize`）与 `kind`/`index`/`isFinal`；任一满足门槛的条款解锁文件，跨条款份额不可拼合，纯卡条款 0 PRF 可解；公开头 JSON ≤64 KiB（无文件名/标题/MIME/`createdAt`）、元数据记录 ≤16 KiB 加密、数据 ≤16 GiB / 16,384 块 / 块大小 64 KiB–4 MiB（默认 1 MiB）；核心 `parseFileHeaderV8`/`createFileEncryptorV8`/`createFileDecryptorV8`/`encryptPolicyFileBytes` 与 v8 感知的 `encryptFileBytes`/`decryptFileBytes`；CLI `encrypt-file --format v8 --participant-file ... --policy-file ...`（1–16 参与者文件 + 恰好 1 个策略文件、无 `--threshold`、顶层因子旗标拒绝）与 `decrypt-file --credential-file ...`（自动识别 v8、重复凭证 JSON、顶层因子旗标拒绝）；网页 Prism Policy 卡片 `#policyFileInput`/`#policyFileRunBtn`/`#policyFileStatus`（固定 1 MiB 分块、策略校验先于 WebAuthn、下载 `<原文件名>.pseal`）与人类气闸 `#quorumPolicyFileInput`（流式解密自动下载、含 passkey 人类时普通按钮中性提示、0 PRF 纯卡条款、状态清除/重渲染）；仅文件格式（无 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传）；`rotate-file` 拒绝 v5/v6/v8；`encrypt`/`batch`/`decrypt` 拒绝 `--format v8`；`--credential-file` 在 `decrypt-file` 用于 v6/v8；v6 阈值文件已支持网页 UI；无 NOT/否决/时间/顺序/加权/隐藏策略、无策略签名/见证/审计日志、无形式化证明、无独立第三方审计（v1–v9）
- 发布产物带 SHA-256 清单与 Ed25519 签名，可离线校验

### 12.2 使用时仍需注意的风险

- 如果你的三组颜色过于简单，安全性会下降
- 如果你把原始颜色直接告诉别人，就相当于泄露了密码
- 如果你的电脑本身已被入侵，前端加密无法替代系统级安全
- 如果你把明文复制到不安全的地方，密文本身再安全也无济于事
- 三组颜色总共只有约 `2^69.42` 种可能；第四口令可以增加熵，但仍应使用强口令，高价值、长期保存的秘密应使用更强的口令/密钥管理方案
- Argon2id 是纯 JS 实现（来自 `@noble/hashes` 子集），比原生实现慢，也不对本机共存攻击者宣称恒定时间侧信道防护
- 尚未进行独立第三方安全审计；项目内部审查与测试不能替代独立审计
- v1 旧密文包和旧导出页面仍可解密，但其公开元数据会削弱密钥搜索空间；请用 `migrate` 迁移到 v3，并不要把旧页面当作安全载体
- 浏览器处理超大文件最终仍受浏览器内存限制；`.pseal` 格式上限为 16 GiB 且受 16,384 块 × 块大小限制
- Prism Card 是“持有即拥有”的离线凭证：被拍照、复制或窃取后可能被冒用；k-of-n（含 v6 阈值文件）假设 k 份卡/passkey 由不同真人分别保管；同一人持有 k 份即可满足阈值，passkey 份额若不在实际使用的 k 份中也可以被绕过。为防止误配置，threshold > 1 时 v4/v5/v6 阈值创建会拒绝重复的 Prism Card 秘密或完全相同的因子材料（threshold 1 仍允许重复），但这不构成“不同真人”的证明
- v5 passkey PRF 是 32 字节可复用因子：同步/云 passkey 可能被平台复制到其他设备；被入侵的 authenticator/系统/浏览器/扩展、本地代理触发 WebAuthn 且用户批准、PRF 泄露（日志/聊天/剪贴板/passkey JSON/粘贴到不可信页面）都可能破坏该份额；WebAuthn 用户验证只发生在 authenticator 本地，不是活体检测；没有 attestation/认证器信任策略
- 导出的 v5 HTML 页面无法直接调用 WebAuthn（passkey 绑定来源/RP ID），passkey 份额需要粘贴从原来源工作台或 CLI/其他工具取得的 32 字节 base64 PRF；PRF 输入是敏感秘密
- v5 `.pseal` 文件只支持单个共享；v6 是独立的 k-of-n 阈值 `.pseal` 文件格式（v9.0.0 起有完整网页 UI：k-of-n 卡片加密 + 通用 `.pseal` 导入/解密；单容器，不支持断点续传、导出页或 v6 `rotate-file`/`migrate`/`rotate`）；v4/v5/v7 包不支持批量/迁移/轮换（v7 仅密文包，无文件/轮换/迁移）；v8 是独立的策略流 `.pseal` 文件格式（仅文件，无 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传；网页支持策略流加密与人类气闸策略流解密）；`rotate-file` 拒绝 v5、v6 和 v8
- v6 阈值文件的公开头部可增至 64 KiB（容纳最多 16 个大型 passkey 描述），包含全部 wrappedShare、KDF 参数与 passkey 描述（无文件名/时间）；元数据在加密记录中。v6 的参与者/凭证 JSON 含卡码或 PRF，必须离线保存
- v7 Prism Policy：策略结构（条款 id/标签/阈值/成员）、人类标签、KDF 参数、口令模式、passkey 描述、`policyId`、`packetId`、标题、`createdAt`、混合色都是公开且受认证的（不隐藏策略结构，也不要把秘密写进标签）；`policyId` 是公开标识符并绑定 AAD（只校验 16 位十六进制格式、不同步重算），不是策略签名或密钥校验器。任何已满足的条款都会解锁；同一人类若凑齐某条款所需全部卡/passkey 即可满足该条款；重复因子检查仅按条款应用于 threshold>1 的条款成员（threshold=1 条款允许重复；不同卡共享三色/口令允许；不同条款可复用卡，只要不同时出现在某 threshold>1 条款中），不证明不同真人；passkey PRF 只在被满足条款实际使用该人类份额时才必需（纯卡条款可 0 PRF 解锁）；策略/条款元数据泄露审批配方与参与者，公开可见。没有 NOT/否决/时间/顺序/加权阈值、没有策略签名/见证/审计日志；v7 仅密文包：无 v7 文件/批量/迁移/轮换/断点续传；`rotate-file` 仍只接受 v2/v3 并拒绝 v5/v6/v8；v6 阈值文件已支持网页 UI；v7 导出页不能调用 WebAuthn，passkey 人类需手动粘贴来自匹配来源的 PRF；v8 策略流文件（`tri-color-file/v8`）的公开头 ≤64 KiB 暴露策略结构/标签/阈值/成员、人类描述、所有条款包装份额、`policyId`/`fileId`、表面色与 `chunkSize`（文件名/标题/MIME/`createdAt` 在加密元数据中），没有 NOT/否决/时间/顺序/加权/隐藏策略、策略签名/见证/审计日志、活体检测/attestation/信任策略；v8 仅文件：无 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传，`encrypt`/`batch`/`decrypt` 拒绝 `--format v8`；v8 网页由 Prism Policy 文件控件加密、人类气闸 `#quorumPolicyFileInput` 解密（只读公开头、按人类行、只对已填写的 passkey 行取 PRF、纯卡条款 0 PRF、流式下载、含 passkey 人类时普通按钮只给中性提示）；没有形式化证明或独立审计（含跨条款份额独立性、v8 chunk/AAD 绑定；v1–v9）；v7/v8 参与者/凭证 JSON、策略文件（若含秘密因子）中的卡码/口令/PRF 必须离线保存；CLI 不能执行 WebAuthn，只接受 PRF 文件/粘贴 PRF（敏感）

### 12.3 建议的安全实践

- 选择不那么容易猜到的颜色组合
- 为重要内容设置足够强的第四口令；不要把三色密钥或口令写在和密文同一个公开位置
- 定期使用“迁移 / 轮换”或 `rotate` / `rotate-file` 更换三色密钥和口令
- 优先使用 v3，及时迁移 v1/v2 旧内容
- 对高价值或“AI 不应读取”的内容使用 v4/v5/v6/v7/v8 人类气闸/Prism Policy：生成离线 Prism Card、离线保存卡片、为不同真人分配不同卡片，并根据需要设置 k-of-n 阈值或 OR 阈值条款；需要用户验证时使用 v5/v7/v8 passkey 份额（在 `localhost`/HTTPS 工作台操作），并分别离线保存 passkey/PRF（`passkey.json` 及 v6/v7/v8 参与者/凭证 JSON 是敏感文件），不要把卡码、口令和 PRF 放在同一在线位置；需要 k-of-n 阈值文件时使用 v6（1–16 人，任意 k 份有效份额；v9.0.0 起网页 k-of-n 卡片加密 + 通用 `.pseal` 导入解密，也支持 CLI/core）；需要 OR 阈值条款时使用 v7 Prism Policy（密文包：策略先校验再触发 WebAuthn，不需要当前生效的 Prism Card；CLI 需要参与者/策略/凭证 JSON）或 v8 Prism Policy Stream（流式 `.pseal` 文件：网页 Prism Policy 卡片选择文件后“加密所选文件为 v8 策略流”，固定 1 MiB 分块、下载 `<原文件名>.pseal`；解密在人类气闸导入 `.pseal`；CLI `encrypt-file --format v8` / `decrypt-file --credential-file`；同样先校验策略/预算/按条款重复卡保护，仅勾选行创建 passkey，无需当前 Prism Card；v8 没有 JSON/HTML 导出，公开头/策略元数据公开且受认证，v6 阈值文件已支持网页 UI）
- v5 阈值包若希望强制使用某份 passkey 份额，应把阈值设为 k=n，或使用 v7 Prism Policy 条款把该人类/该 passkey 纳入门槛；因为 v5 任意 k 份有效份额即可解密，k<n 时其他 k 份可以绕过该 passkey 份额
- 设计 v7 策略时牢记 OR 语义：包的强度取决于最容易被满足的条款；纯卡条款/低阈值条款会按设计提供更弱的解锁路径；不要将同一张卡或相同因子放入 threshold>1 条款的多个成员；仔细核对成员索引顺序与条款标签（它们公开且受认证）
- 对下载的发布包核对 SHA-256 清单与 Ed25519 签名（见 `release/README.md`）
- 真正重要的数据不要只依赖单一工具

<a id="section-13"></a>
## 13. 对初次发布者的意义

这个项目是一个适合开源首发的静态前端仓库，因为它具备以下特点：

- 无后端依赖
- 可直接部署到 GitHub Pages
- 文件结构清晰
- 易于演示
- 易于扩展
- 易于被非技术用户理解

<a id="section-14"></a>
## 14. 推荐的学习顺序

如果你是第一次接触这个项目，建议按下面顺序阅读：

1. 先看 `README.md`，了解仓库整体情况。
2. 再看本白皮书，理解项目理念、结构和边界。
3. 然后看 `USER_MANUAL.zh-CN.md`，按照步骤实际操作一次。
4. 最后再去看 `docs/` 里的技术文档和部署文档。

<a id="section-15"></a>
## 15. 常见误解澄清

### 误解一：混合色页面就是密钥

不是。混合色页面只是视觉结果。真正的密钥是最初那三组原始颜色。

### 误解二：顺序不重要等于随便填都能解密

不是。顺序不重要，只表示同一组三色可以换顺序输入。颜色内容仍然必须完全一致。

### 误解三：导出的 HTML 页面不安全

导出的 HTML 页面可以公开分享，但只要别人不知道你的三色密钥，就无法直接看到明文内容。

### 误解四：这等于企业级密码系统

不是。它是一个前端静态加密工具和演示型密码工作台，不是完整的企业安全平台。

### 误解五：v5/v6/v7/v8 的 passkey 等于活体检测或“唯一真人证明”

不是。passkey PRF 增加的是凭证/用户验证因子：浏览器要求用户手势和 authenticator 本地的 PIN/生物识别，WebAuthn 绑定来源/RP ID；但同步 passkey 可能被复制到多台设备，authenticator/设备/浏览器被入侵、本地代理触发 WebAuthn 且用户批准、PRF 被泄露时都可能失效；v6/v8 文件与 v7/v8 CLI 在核心中把 PRF 当作静态因子使用，不做来源/UV 校验；k-of-n 与 v7/v8 条款仍是份额阈值而非不同真人证明（同一人类凑齐某条款所需卡/passkey 即可满足该条款，任何已满足条款都会解锁）。v7/v8 的策略结构公开且受认证、`policyId` 不是签名或密钥校验器、没有隐藏策略结构、没有策略签名/见证/审计日志、没有 NOT/否决/时间/顺序/加权策略，也没有形式化证明（含跨条款份额独立性与 v8 chunk/AAD 绑定）；当前没有活体检测、attestation 验证或认证器信任策略，也没有独立第三方审计（v1–v9）。

<a id="section-16"></a>
## 16. 一句话总结

`Three-Color-Encryption` 是一个把“三组颜色代码”变成“可视化密码”的浏览器端加密工具，既能做概念演示，也能完成实际的轻量级文本加密、批量处理、独立页面导出（含 v7 Prism Policy 导出页），以及基于离线 Prism Card 与可选 WebAuthn Passkey PRF 的人类气闸（v5 Human Wall 2.0 的单条/阈值包与单共享文件、v6 “Quorum Stream” 的 k-of-n 阈值流式文件、v7 “Prism Policy / 棱镜条款”的 1–8 个 OR 阈值条款密文包、自包含导出页、CLI 与网页编辑器/策略解密，以及 v8 “Prism Policy Stream / 棱镜策略流”的同一策略 schema 流式 `.pseal` 文件、CLI `encrypt-file --format v8` / `decrypt-file --credential-file`、网页 Prism Policy 文件加密控件与人类气闸策略流解密区；v3 仍是普通内容默认格式，v6 阈值文件已支持网页 UI，v7 仅密文包，v8 仅文件格式、无导出页/批量/迁移/轮换；v1–v9 均无独立第三方审计或形式化证明（v9 另有独立步骤 `npm run verify:invariants`，不计入 91 项测试且不是独立审计/形式化证明））。
