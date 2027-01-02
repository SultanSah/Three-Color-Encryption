# PrismSeal / Three-Color-Encryption — 深度审计与 v2 改造报告

审计日期：2027-01-01（Asia/Shanghai）

审计基线：`main` @ `812b918`（Initial public release, 2026-04-12）

改造分支：`feat/v2-deep-refactor`

范围：`shared/tri-color-core.js`、`cli.js`、`app.js`、`index.html`、`scripts/`、`docs/`、工作流、测试与仓库维护。

> **v3.0.0 后续（2027-01-01）**：本报告记录的 v2 路线已在 v3 落地：可选第四口令 + Argon2id（vendored `@noble/hashes@2.5.1`，MIT）与显式 PBKDF2 回退、v3 批量（20 项 + KDF 策略锁定 + 工作量预算）、16 GiB 分块流式 `.pseal`（逐记录认证）、`rotate`/`rotate-file`/Web UI“迁移 / 轮换”、Ed25519 签名清单与离线校验工具。仍**未**进行独立第三方审计；发布签名为项目自证，不代表密码学正确性认证。实现细节见 `CHANGELOG.md` 的 3.0.0 条目、`docs/CRYPTOGRAPHY.md`、`docs/SCHEMA.md` 与 `release/README.md`。

> **v4.0.0 后续（2027-01-01）**：新增 **Human Wall / 人类气闸**（`tri-color-cipher/v4`）：随机内容密钥 + Shamir k-of-n 人类份额 + 每位人类的离线 **Prism Card**（160-bit 卡码、二维码、12 个校验色块）包装，支持单卡与 2–16 人阈值、导出 HTML 本地解封、CLI `card generate` / `encrypt --format v4` / `quorum-encrypt` 与网页“人类气闸”面板。v4 仅用于单条/阈值密文，批量/文件/迁移/轮换仍为 v3 并拒绝 v4。Prism Card 是持有型离线凭证，阈值假设卡片由不同真人分别保管；无活体检测/WebAuthn 硬件绑定，**尚无独立第三方审计**。详见 `docs/HUMAN-WALL.md`、`CHANGELOG.md` 的 4.0.0 条目。
>
> **v7.0.0 后续（2027-01-02，Prism Policy / 棱镜条款，稳定基线 v6.0.0）**：新增 `tri-color-cipher/v7` 策略密文包（`prism-policy/v1`）：把访问结构定义为 **1–8 个阈值条款的析取（OR）**，覆盖 **1–16 位人类份额**（总条款-成员槽位 ≤64，每位人类 1..N 至少被引用一次，同条款成员不重复，条款间可共享人类；`id` 1–32 字符 `[A-Za-z0-9][A-Za-z0-9_-]*` 且唯一，`label` 可省略默认 id、≤64 字符无控制字符，`threshold` 1..成员数）。每个条款独立用 GF(2^8) Shamir（AES 多项式 `0x11b`）把**同一个随机 32 字节 CEK** 拆成成员子份额（x=1..m 按成员数组顺序），逐成员用该人类 v7 KEK（三色 + 可选 NFC 口令 + Prism Card 秘密 + 可选 32 字节 passkey PRF，`["PrismSeal:key-material","v7",...]`，每位人类只派生一次并复用于其所属条款）做 AES-GCM-256 包装；**明文只加密一次**（条款只包装 CEK 子份额，不复制密文）；任一满足门槛的条款即可解锁，不同条款份额不能拼合（独立随机多项式；clause/member 位置绑定 AAD）。v7 域：AAD `["PrismSealAAD","v7",context,...fields]`、surface `PrismSeal:v7:surface|`、`packetId` 来自 `PrismSeal:v7:packet-id|`、`policyId` 为 `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify([schema, clauses.map([id,label,threshold,memberIndices])]))` 前 16 位十六进制（绑定 AAD，只校验格式、不同步重算，不是签名/密钥校验器）。clause-member wrap AAD（context `"clause"`）绑定 packetId、policyId、schema、clause id/label/threshold、完整成员索引列表、成员位置、人类描述与 wrapIv（wrappedShare 不入自身 AAD）；payload AAD（context `"packet"`）绑定版本/标题/时间/packetId/policyId/schema、全部条款（含每成员位置/index/wrapIv/wrappedShare）、全部人类描述、盐/IV/表面。解密：每位人类 KEK 派生一次（已解出跳过）、解包其全部条款成员包装；按条款顺序，取首个满足 threshold 的条款前 threshold 份按成员位置 Lagrange 还原 CEK 并尝试载荷解密，首个成功返回；passkey 人类只在被满足条款实际使用其份额时才需要 PRF（纯卡条款 0 PRF 可解）。显式错误：缺卡 `A Prism Card is required to decrypt this v7 policy packet.` / `A Prism Card is required for one or more human shares of this v7 policy packet.`、缺 passkey/缺口令同构、`Not enough valid human shares to satisfy any policy clause.`、载荷失败 `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.`。重复因子保护（同卡秘密/相同因子材料）**按条款**应用于 threshold>1 的条款成员（threshold=1 条款允许重复；不同卡共享三色/口令允许；不同条款可复用卡，只要不同时出现在某 threshold>1 条款）；策略结构/标签/阈值/成员/人类描述/`policyId`/`packetId`/标题/时间公开且受认证；没有 NOT/否决/时间/顺序/加权策略、没有隐藏策略结构、没有策略签名/见证/审计日志。核心新增 `TRI_COLOR_PACKET_VERSION_V7`、`PRISM_POLICY_SCHEMA`、`MAX_POLICY_CLAUSES`、`MAX_POLICY_MEMBERS`、`validatePrismPolicy`、`encryptPolicyPacket`；`encryptPacket`/`decryptPacket`/`decryptCollection`/`validatePacket`/`buildExportPage` 分派 v7；v7 导出页自包含（条款摘要、策略统计、`policyId`、`packetId`、按人类输入区与 passkey 手动 PRF 输入；XSS 测试）；CLI `encrypt --format v7 --participant-file ... --policy-file ...` / `decrypt --credential-file ...`（v7 必须重复凭证文件；顶层颜色/卡/passkey/口令旗标拒绝；`batch`/`migrate`/`rotate` 拒绝 v7；`rotate-file` 仍只接受 v2/v3 并拒绝 v5/v6）；网页 Human Wall 新增 Prism Policy 卡片（`#policyText`、`#policyTemplateBtn`、`#policyRunBtn`、`#policyStatus`、`#policyOutput`、`#policyDownloadJsonBtn`、`#policyDownloadHtmlBtn`；复用阈值参与者行与 KDF；策略先校验再 WebAuthn；仅勾选行注册新 passkey；不需要当前 Prism Card；无 v7 passkey JSON 下载）与阈值/策略解密区（v4/v5 阈值包 + v7 包；v7 按人类行、条款摘要、passkey 按钮、0 PRF 纯卡条款、普通按钮中性提示、替换包重渲染；普通解密面板路由 v7 含单人类 v7）。v7 **仅密文包**：无 v7 文件/批量/迁移/轮换/断点续传；v6 阈值文件当时仍仅 CLI/core（历史记录；v9.0.0 已补齐网页 UI、validateQuorumFileSetup 与 verify:invariants）。验证：`tests/v7.test.mjs` 5 个核心测试 + CLI v7 端到端测试；`npm test` 本地当时共 **85 项**（66 既有基含 v5 CLI + 7 v5 + 5 v6 核心 + 1 v6 CLI + 5 v7 核心 + 1 v7 CLI；8.0.0 现为 **91 项**）；`npm run validate` 含 v7 双条款往返与导出运行时语法检查；浏览器冒烟覆盖 v7 编辑器/解密（真实 WebAuthn PRF 虚拟验证器；默认+模板、非法策略在 WebAuthn 前拒绝、4 人类双条款加密、1 PRF passkey 条款、0 PRF 纯卡条款、份额不足、无 passkey 正常解密、解密面板路由、替换包重渲染），并保留 v3/v4/v5 回归。**v7 未经独立第三方审计或形式化证明**（含访问结构构造与跨条款份额独立性）；`policyId` 不是策略签名，策略元数据公开，重复因子保护按条款且不证明不同真人，任何满足门槛的条款都会解锁。详见 `docs/HUMAN-WALL.md`（4.11）、`docs/CRYPTOGRAPHY.md`（v7 章节）、`docs/SCHEMA.md`（Single Packet v7）、`docs/THREAT_MODEL.md` 与 `CHANGELOG.md` 的 7.0.0 条目。
>
> **v8.0.0 后续（2027-01-02，Prism Policy Stream / 棱镜策略流，当时最新稳定基线 v7.0.0）**：把 Prism Policy 从密文包扩展到**分块流式 `.pseal` 文件**（`tri-color-file/v8`，魔数 `PRISMSEALFILEv8\n`，策略 schema 仍为 `prism-policy/v1`）。策略规则与 v7 相同（1–8 个阈值条款的 OR、1–16 位人类、≤64 条款-成员槽位、每位人类至少被引用一次、唯一条款 id、可选 label、同条款成员不重复、threshold 1..成员数、按条款 threshold>1 重复因子保护）。每位人类的 v8 KEK 只派生一次（v8 密钥材料域 `["PrismSeal:key-material","v8",...]`）；每个条款独立 Shamir GF(2^8) 拆分同一随机 32 字节 CEK 成 threshold-of-members 的 32 字节子份额，逐成员用该人类 KEK + 新 `wrapIv` + v8 条款 AAD（`["PrismSealAAD","v8","clause",fileId,policyId,policy.schema,clause.id,clause.label,clause.threshold,ordered member indices,position,...humanDescriptorFields,wrapIv]`）做 AES-GCM-256 包装；元数据记录与数据块只加密一次（AES-GCM-256，nonce 由头部 IV XOR 大端计数器，`meta` 0、`data` `1+index`；4 字节大端密文长度帧），每条记录用 `buildV8ChunkAad`（`["PrismSealAAD","v8","chunk","file",version,fileId,policyId,policy.schema, clauses.map(...), humans.map(humanDescriptorFields), packetSalt, iv, mixedColor, lightTone, darkTone, chunkSize, kind, index, isFinal]`）认证完整公开头与记录字段。v8 域：AAD `["PrismSealAAD","v8",...]`、surface `PrismSeal:v8:surface|`、fileId `PrismSeal:v8:file-id|`、policyId `PrismSeal:v8:policy-id|`（后两者各取 SHA-256 前 16 位十六进制，只校验格式、不同步重算，不是签名/密钥校验器）。公开头 JSON ≤64 KiB（`MAX_V8_FILE_HEADER_BYTES`），暴露 `version`/`policyId`/`humans`/`policy`（成员含 `index`/`wrapIv`/`wrappedShare`）/`packetSalt`/`iv`/混合色/色调/`fileId`/`chunkSize`；**不含文件名、标题、MIME、`createdAt`**（加密在 ≤16 KiB 元数据记录中）；数据 ≤16 GiB、≤16,384 块、块大小 64 KiB–4 MiB（默认 1 MiB）。`validateV8FileHeader` 校验版本、1–16 人类、v7 策略规则、16 位十六进制 `policyId`/`fileId`、32 字节 `packetSalt`、12 字节 `iv`、表面色、`chunkSize` 与 KDF 预算；创建路径在派生密钥前校验策略、预算与按条款重复因子保护。任一满足门槛的条款解锁文件；跨条款份额不能混用；纯卡条款 0 PRF 可解；passkey 人类只在被满足条款实际使用其份额时才需 PRF。核心 API：`TRI_COLOR_FILE_VERSION_V8`、`FILE_MAGIC_V8_TEXT`、`MAX_V8_FILE_HEADER_BYTES`、`parseFileHeaderV8`、`createFileEncryptorV8`、`createFileDecryptorV8`、`encryptPolicyFileBytes`，以及 v8 感知的 `encryptFileBytes`（`{version:"v8", participants?, policy?}`；无 participants/policy 时默认单人类策略 `{id:"single",label:"Single",threshold:1,members:[1]}`）与 `decryptFileBytes`（自动识别 v2/v3/v5/v6/v8）；`decryptPacket`/`validatePacket` 仍仅密文包。流式加密器（v3/v5/v6/v8）现在维护已发放记录集合，同一实例对同一 `(kind,index)` 重复 `encryptRecord` 会报错（防 AES-GCM nonce 复用）。CLI：`encrypt-file --format v8 --participant-file ... --policy-file ... --input-file ... --out ...`（1–16 个参与者文件、至少 1 个、恰好 1 个策略文件，拒绝 `--threshold`；顶层颜色/卡/passkey/口令/`PRISMSEAL_PASSPHRASE` 拒绝，因子只在参与者 JSON；严格 JSON 还拒绝冲突别名 `color`+`colors`/`cardCode`+`cardFile`/`passkey`+`passkeyFile` 以及非字符串 base64 字段）；`decrypt-file --credential-file ...`（自动识别 v8、必须重复凭证 JSON、顶层因子旗标拒绝）；输出摘要含 `policyId`/`clauses`/`humans`/`chunks`/`packetId`（= `fileId`）；`rotate-file` 拒绝 v5/v6/v8（仅 v2/v3）；`encrypt`/`batch`/`decrypt` 拒绝 `--format v8`；`--credential-file` 在 `decrypt-file` 用于 v6/v8，`--policy-file` 仅 v8、`--threshold` 仅 v6。网页 Prism Policy 卡片保留 v7 密文包编辑器并新增 `#policyFileInput`/`#policyFileRunBtn`（“加密所选文件为 v8 策略流”）/`#policyFileStatus`（固定 1 MiB 分块、策略先经 `validatePrismPolicySetup` 校验再触发 WebAuthn、仅勾选行顺序创建 passkey、下载 `<原文件名>.pseal`、无需当前 Prism Card、无 v8 JSON/HTML 导出、metadata title 取所选文件名）；“多人类阈值 / Prism Policy 解密”区新增 `#quorumPolicyFileInput`（`.pseal`，读取约 65,556 字节公开头、按人类行、仅已填写 passkey 行取 PRF、纯卡条款 0 PRF、流式解密自动下载原文件且明文框留空、含 passkey 人类时普通按钮只给中性提示、无 passkey 策略正常解密、替换文件重渲染、非 v8/坏头清空、JSON/HTML 密文包与 v8 状态互斥）；文件面板当时拒绝 v6 并把 v8 重定向到该区；v6 阈值文件当时仍无网页 UI（历史记录；v9.0.0 已补齐网页 UI、validateQuorumFileSetup 与 verify:invariants），v8 策略流文件网页支持。验证：`tests/v8.test.mjs` 5 个核心测试（断言增强：65 槽位策略拒绝、非字符串 `wrapIv` 拒绝、重复 `encryptRecord` 拒绝）+ CLI v8 端到端测试（含别名冲突用例），完整 `npm test` 本地 **91 项**（v5/v6 测试也补了重复 `encryptRecord` 断言）；`scripts/validate.mjs` 含 v8 策略流探针；浏览器 smoke 由 lead 复跑 `npm run build` + `npm run smoke:browser` 通过（no page errors），覆盖 v8 无效策略/重复卡在 WebAuthn 前拒绝、2 MiB+333 B 3 块真实 WebAuthn PRF 加密、1+2（1 PRF）解密、2+3 纯卡 0 PRF、2+4 条款不满足拒绝且无下载、普通按钮中性提示、无 Passkey 策略正常解密、替换文件重绘、非 v8/坏头清空、v7 JSON 清 v8 状态、File 面板 v6 拒绝 + v8 重定向；当时历史截图 984×1967；当前 v9.1.0 截图为 1440 × 2390 px / 1,492,414 bytes。**v8 未经独立第三方审计或形式化证明**（含访问结构构造、跨条款份额独立性与 v8 chunk/AAD 绑定）；`policyId`/`fileId` 只校验格式依赖 AAD、不重算；策略结构/标签/人类描述/包装份额/公开头元数据公开且受认证，文件名/标题/MIME/`createdAt` 加密；没有 NOT/否决/时间/顺序/加权/隐藏策略、策略签名/见证/审计日志、活体检测/attestation/信任策略；CLI 不能执行 WebAuthn，接受 PRF 文件/粘贴 PRF（敏感）。详见 `docs/HUMAN-WALL.md`（4.12）、`docs/CRYPTOGRAPHY.md`（v8 章节）、`docs/SCHEMA.md`（`.pseal` File Container v8）、`docs/THREAT_MODEL.md` 与 `CHANGELOG.md` 的 8.0.0 条目。
>
> **v9.0.0 后续（2027-01-02，Quorum Gate / 阈值工作台，历史记录：当时最新稳定基线 v8.0.0）**：不新增制品格式，交付 **v6 Quorum Stream 文件的完整网页 UI**：人类气闸 k-of-n 卡片新增 `#quorumFileInput`/`#quorumFileRunBtn`（“加密所选文件为 v6 阈值流”）/`#quorumFileStatus`（至少 2 位完整参与者、threshold 1..count；先用新核心导出 `validateQuorumFileSetup(participants, options)` 校验——同步返回 `{threshold,total,chunkSize}`、不派生密钥，校验参与者三色/卡/口令/KDF、聚合 KDF 预算、threshold>1 时重复 Prism Card/相同因子保护、chunkSize 64 KiB–4 MiB 默认 1 MiB；`createFileEncryptorV6` 共用内部 `prepareQuorumFileSetupV6`，行为/错误与 CLI 不变——再触发 WebAuthn；仅勾选行按顺序创建 passkey；固定 1 MiB `File.slice` 分块；metadata title = 所选文件名；下载 `<原文件名>.pseal`；无需当前 Prism Card；无 v6 JSON/HTML 导出）；人类气闸“多人类阈值 / Prism Policy 解密”区的 `#quorumPolicyFileInput` 保留 ID、标签改为“导入 v6 阈值流 / v8 策略流 .pseal 文件”（accept `.pseal`），只读最多 65,556 字节（16 魔数+4 长度+64 KiB 头）并按魔数分派：`PRISMSEALFILEv6` → `parseFileHeaderV6` 与 gate 份额行；`PRISMSEALFILEv8` → 现有 v8 策略流程；其它文件 → 明确报错并引导 v3/v5 去文件面板；v6 行显示 `gate.shares`/“份额 x / n”/passkey 说明与来源不匹配/阈值与总数，元数据含 v6、阈值/总数、本地文件名、fileId、passkey 信息、公开头字节数与“元数据已加密”，不显示仍加密的标题；v6 解密用 `createFileDecryptorV6(header, null, {credentials})` 流式读取 meta/data 记录（与 v8 相同的帧/边界校验：meta 16..16 KiB+16、data 16..chunkSize+16、final/trailing/no-final、1..16,384 块、≤16 GiB），校验元数据后下载还原文件且 `#quorumDecryptOutput` 保持为空，精确显示核心错误；任意 k 份有效份额解锁，PRF 只为已填写的 passkey 行请求，k 份纯卡行 0 PRF 可解；含 passkey 份额时普通按钮只给中性提示，无 passkey 时正常解密；全部人类气闸加密流程（v4/v5 阈值包、v6 阈值流、v7 策略包、v8 策略流）共享忙碌/来源锁并互斥；v6/v8 文件快照跨 WebAuthn 校验，解密期间锁定输入；导入 v6/v8 文件清空文本框/旧密文包行/输出，导入/粘贴 JSON/HTML 包清除 v6/v8 文件状态，替换/非法/非 v6/v8 文件清空行/按钮，`解析密文包` 在文本框为空时保留已载入 v6/v8 文件与行；文件面板仍处理 v3/v5/v2 单份额文件，并把 v6 与 v8 `.pseal` 都重定向到人类气闸解密区；`rotate-file` 仍拒绝 v5/v6/v8；v6 仍无导出页/批量/迁移/轮换/重包装/断点续传/随机定位。**不变量校验补充**：新增 `scripts/verify-invariants.mjs`（`npm run verify:invariants`，作为 `ci.yml`/`pages.yml`/`release.yml` 的独立步骤，仅用公开 core API 与 PBKDF2 600k，约 25 秒）：v7 策略包+v8 策略流 4 人类 2 条款策略（`board` 2-of-3 [1,2,3] OR `chair-legal` 2-of-2 [1,4]）真值表 16/16 子集符合 OR-of-threshold 语义；v6 2-of-3 阈值矩阵 8/8 子集符合语义；策略结构保护（未引用人类、重复成员、重复条款 id）与 v6 setup 保护（`validateQuorumFileSetup` 有效配置、重复卡 threshold>1 拒绝、threshold=1 允许、threshold 越界拒绝、Argon2id 聚合预算拒绝；所有负向断言校验具体错误消息并拒绝 TypeError/RangeError）；跨格式头部魔数互拒（v6 解析器拒绝 v8、反之亦然）；v6/v8 多块（2 chunks、70,000 B）容器篡改探针（头部 JSON、元数据记录、非最终数据块、最终数据块、截断、尾部追加字节）；输出逐行给出 16/16、8/8、`policy structure guards, v6 setup duplicate-factor/threshold/KDF-budget guards, and v6/v8 header-magic separation OK`、`v6/v8 multi-chunk header, metadata, non-final data, final data, truncation, and trailing-byte tamper probes OK` 与 `Note: this is a repeatable invariant harness, not an independent audit or formal proof.`，并显式声明它是可重复的不变量校验脚本，不是独立审计或形式化证明。`npm test` 仍为 **91 项**（v6 测试内在既有测试中扩展 `validateQuorumFileSetup` 断言，无新增测试文件/数量），不变量脚本不计入 91；`scripts/validate.mjs` 未变；smoke 由 UI agent/lead 在最终 UI 上通过（no page errors；当时历史截图 984×3051；当前 v9.1.0 截图为 1440 × 2390 px / 1,492,414 bytes）。**诚实边界不变**：v1–v9 均无独立第三方审计或机器可检形式化证明；不变量脚本不证明密码构造；策略/头部元数据公开；去重保护不证明不同真人；v6/v8 单容器不可断点续传；v6 UI 仍按块缓冲到 Blob 下载；WebAuthn 先决条件不变。详见 `docs/HUMAN-WALL.md`（4.13）、`docs/CRYPTOGRAPHY.md`（v9 章节）、`docs/SCHEMA.md`（v9 节）、`docs/THREAT_MODEL.md` 与 `CHANGELOG.md` 的 9.0.0 条目。

> **v9.1.0 后续（2027-01-02，Prism Atelier / 极简工坊，当前版本，最新稳定基线 v9.0.0）：** 纯 UI/UX 与展示文案改版，不新增密文/文件格式、密码学/AAD/密钥材料、CLI、核心 API、测试行为或不变量脚本变更；v3–v8 功能、WebAuthn 流程、**147 个既有 ID（0 缺失）**、6 页签顺序与 smoke 契约均保留。站点改为极简 **Obsidian Prism / Atelier** 视觉（近黑曜石 `#05060a`、暖象牙文字、玫瑰/薄荷/蔚蓝/香槟强调色、系统字体、无外部字体/CDN/资源、内联 SVG 棱镜主视觉、细顶栏“使用方法 / 工作台 / 安全边界”锚点 + GitHub、Hero“三色为钥。/ 人为闸。/ 光为证。”、2 个 CTA、3 个信任标签、LIVE PREVIEW `#previewPanel`、`#how-to` 三步 01 设钥 / 02 加封 / 03 共享、紧凑密钥栏 + 控制台、极简页脚）；人类气闸卡片保留全部控件/ID，技术长文移入 **10 个默认折叠的 `<details class="spec-details">`**（折叠而非删除，文档保留完整细节）。初始加载可见文案（默认单条页签、details 全关、1320/1440 视口）：`document.body.innerText` 5,895 → **1,023**（−82.6%）、可见 CJK 2,238 → **348**（−84.4%）、完整 DOM `textContent` 35,439 → **22,874**（−35.5%）、初始页高 5,189 → **2,630 px**（−49.3%）；人类气闸页签可见文案约 2,247 字符（原约 19,516）。`app.js` 仅为展示文案/页签语义改动（`getActiveModeText()` 中文短句、单行 `globalStatus`、较短空卡提示、`activateMode()` 维护 `aria-selected` / 标记 `role="tab"`、本地化骨架标签），无逻辑变化。`npm test` 仍 **91 项**；`npm run verify:invariants` 不变；浏览器 smoke 新增设计断言（Hero motif/eyebrow、2 CTA、3 信任标签、3 步骤 01/02/03、顶栏 3 锚点 + GitHub、`svg.prism-art`、Hero 预览、10 个默认关闭 details、页脚 4 链接、可见文案预算 ≤1,100 字符 / ≤380 CJK）并保留全部 v3–v8/真实 WebAuthn 测试，无页面错误；截图 **1440 × 2390 px / 1,492,414 bytes**。**没有新增密码学/格式/API/CLI 能力；v1–v9（含 v9.1 UI 改版）仍无独立第三方审计或形式化证明。**

## 1. 结论

**原 1.0.0 版本不应继续用于新秘密。** 这不是风格问题，而是可复现的密钥空间坍塌：v1 密文包公开的 `triFingerprint` 与 `mixedColor` 组合，把原本约 `2^69.42` 个三色密钥集合压缩到数千个候选。对样本 `#FF0033 / #00C853 / #2979FF`，仅凭公开元数据即可枚举出 **12,825** 个等价候选；四个测试颜色集的候选数为 **2,187–27,128**（约 `2^11.1–2^14.7`）。离线攻击者不再需要搜索整个颜色空间。

除此之外还确认了 4 个实际缺陷：批量导出的路径逃逸（`..` → `../batch-envelope.json`）、导出页元数据注入（可注入 `<script>`/HTML）、KDF 迭代次数缺少校验（自制的 `iterations=1` 密文包可被接受）、ZIP 文件名缺少 UTF-8 标志；以及一个被旧验证脚本遗漏的网页端故障：`app.js` 未导入 `parseDecryptSource`，导致浏览器内所有解密操作报错。

本次改造交付 **v2 协议**（默认加密格式）、v1 只读兼容与迁移命令、`.pseal` 文件加密、路径/注入/长度校验、完整测试与浏览器冒烟测试；同时把以上证据和边界写入 [THREAT_MODEL.md](./THREAT_MODEL.md)。

## 2. 方法与证据等级

所有结论均来自本轮对 `812b918` 的复现，不是对旧轮次的引用：

| 级别 | 本轮证据 |
| --- | --- |
| A | `npm run validate` / `npm run build` 基线通过；`node --test` 36 项通过；`node scripts/smoke-browser.mjs` 通过；独立 Node 探针输出 |
| B | 仓库 README / PROJECT_WHITEPAPER / docs 原始声明（用于对照，不作为安全保证） |

## 3. 发现清单

| ID | 严重度 | 发现 | 复现证据 | 处理 |
| --- | --- | --- | --- | --- |
| F-01 | **Critical** | v1 公开元数据泄露密钥空间 | 对 v1 样本枚举得 12,825 个候选；四个颜色集 2,187–27,128 个；原始空间 `C(2^24,3)=787,060,939,740,791,439,360 ≈ 2^69.42` | v2 删除 `triFingerprint`；公开 `mixedColor` 改为需 PBKDF2 输出才能计算；新增 `packetId`（公开随机材料派生）；KDF 升至 600,000 次、32 字节盐；v1 降级为兼容解密并提示迁移 |
| F-02 | **High** | 导出页元数据注入 | `buildExportPage({...packet, mixedColor: "#000000;}</style><script>...", createdAt: "<img ...>"})` 成功生成注入后的 HTML | 新增严格 `validatePacket` 与转义；所有颜色字段必须 `#RRGGBB`；文本字段转义；导出 JSON 转义 `< > &` 与行分隔符 |
| F-03 | **High** | 批量导出路径逃逸 | `sanitizeFilename("..") === ".."`；`buildBatchExportEntries(prefix="..")` 生成 `../batch-envelope.json` 与 `../01-title.html` | 重写 `sanitizeFilename`（拒绝点路径段、控制字符、Windows 设备名、重复点）；ZIP 条目路径守卫；CLI `--pages-dir` 断言目标在目录内；测试覆盖 |
| F-04 | **Medium** | KDF 迭代与字段校验缺失 | 用 `deriveKey(..., iterations=1)` 自制的 v1 包可被 `decryptPacket` 成功解密；缺失 `salt` 只得到模糊的 WebCrypto 错误 | 严格校验：v1 100,000–2,000,000，v2 600,000–2,000,000；盐/IV/密文长度、base64、标题、日期、颜色、ID 全部校验；统一解密失败消息 |
| F-05 | **Medium** | ZIP 未设置 UTF-8 文件名标志 | 含中文文件名 `批次/...` 时本地头与中央目录 flags 均为 `0x0000`（bit 11 未置位） | 写入 `0x0800` 标志（本地头与中央目录）；限制条目数量/名称长度/大小；拒绝对路径与 `..` |
| F-06 | **High（功能）** | 网页端解密全部失败 | 浏览器冒烟测试首次运行报 `Decrypt failed: parseDecryptSource is not defined`；`app.js` 调用了核心函数但未导入 | 补齐导入 `parseDecryptSource`；新增 CDP 浏览器冒烟测试覆盖单条、批量、解密、文件四流程 |
| F-07 | **Medium** | 无完整自动化测试 | 原 `validate.mjs` 只覆盖少量正向路径；无浏览器测试 | 新增 `tests/`（36 项 `node:test`）；新增 `scripts/smoke-browser.mjs`（零依赖 CDP，真实 Chrome/Edge） |
| F-08 | **Roadmap 缺口** | 无 schema 迁移、无文件加密、无截图 | README Roadmap 明列四项未完成 | 新增 `migrate`、`encrypt-file`/`decrypt-file`、`.pseal` 容器、UI 文件模式、`docs/assets` 截图与测试 |
| F-09 | **Low/Medium** | 批量信封元数据未认证 | v1 `itemCount` 等不被校验；初版 v2 的 `batchTitle/createdAt/batchId` 与成员顺序/增删可被篡改 | v2 批量校验 `itemCount`、版本一致性、`batchId` 格式、包数量上限 50，并新增颜色派生 HMAC-SHA256（`batchSalt` + `batchMac`）认证标题、时间、数量、有序 packetId 与 batchId；v1 仅兼容路径 |
| F-10 | **Maintenance** | 5 个 Dependabot PR 堆积、Actions 版本落后 | PR #1–#5 打开；工作流使用 checkout@v4、setup-node@v4、configure-pages@v5、upload-pages-artifact@v3、deploy-pages@v4 | 本次直接更新为 checkout@v6、setup-node@v6、configure-pages@v6、upload-pages-artifact@v4、deploy-pages@v5，CI 增加 test/smoke；合并后关闭被取代的 Dependabot PR |
| F-11 | **Documentation** | 安全声明与实现不符 | README/白皮书宣称“混合色是公开视觉表面”，未说明 v1 元数据可逆性弱点；`CRYPTOGRAPHY.md` 只有笼统限制 | 重写 Cryptography/Schema/Architecture；新增 Threat Model 与本报告；更新 README、Usage、FAQ、Manual、Skill、Changelog |
| F-12 | **High** | `migrate --pages-dir` 忽略 `--force` 保护 | 独立只读复核：写入 `OLD-MARKER` 后不带 `--force` 运行 migrate，退出码 0 且页面被覆盖 | `writeBatchPages` 增加 force 预检与 `wx` 独占写；`writeTextFile`/`writeBinaryFile` 改用 `wx`；新增 CLI 回归用例验证无 force 不改动旧页面 |
| F-13 | **Medium** | `--force` 未传入核心，v2 强制迁移仍复用旧密文 | 独立复核：`migrate --force` 输出 salt/iv/cipherText 与原包相同且 stderr 称 reused | CLI 透传 `force`；返回值区分 `migrated` 与 `reencrypted`，强制路径重新生成随机盐/IV/密文并给出正确提示；`iterations` 在迁移入口先校验；补 CLI 实测 |
| F-14 | **Medium** | 批量 KDF 总工作量无上限（DoS） | 独立复核构造 200×2,000,000 迭代批次，Node 解密耗时 96,415 ms | 批量上限降为 50 条；新增 32,000,000 次迭代总预算（含 600,000 次批量 HMAC 派生），在解析/验证阶段先行拒绝；补结构反例 |
| F-15 | **Medium** | v2 批量封套标题/成员顺序/增删可被篡改 | 独立复核修改 `batchTitle`/`createdAt`/`batchId`、删项与重排后可解密 | v2 批次新增随机 `batchSalt` 与 `batchMac`（域分离 PBKDF2 派生 HMAC-SHA256，覆盖 title/createdAt/itemCount/batchId/有序 packetId）；解密与迁移先验 MAC；新增篡改/重排/删项测试 |
| F-16 | **Low** | CLI 缺值/未知选项静默、超限文件先整读、文件元数据危险名、ZIP 4GiB 溢出 | 独立复核：`--out` 无值退出 0；70MiB 文件读完后才报超限；文件名 `..`/`CON` 可通过核心；ZIP 累计偏移可溢出 | CLI 选项白名单/缺值报错；读文件前 `stat` 大小检查、stdin 增量限流；解密元数据文件名经 `sanitizeFilename`；ZIP 累计偏移与大小时限检查；相关测试 |
| F-17 | **High** | 裸 v2 数组绕过批次 MAC | 第二轮复核：把合法封套的 packets 重排/删项后作为 JSON 数组交给 decrypt，退出码 0，`batchMac` 未参与校验 | `resolvePacketCollection` 拒绝任何包含 v2 包的裸数组，只允许 legacy v1 数组；v2 必须使用带 `batchMac` 的封套；新增 CLI/核心反例 |
| F-18 | **Medium** | v1 旧批量兼容性回归 | 第二轮复核：初始 1.0.0 无批量条目上限，v1 51 项批次被新 50 项/32M 限制拒绝 | 为 legacy v1 保留独立的 200 项 / 50,000,000 次迭代上限；v1 51+ 项可验证/解密；迁移时按 v2 上限与迭代预算分片为多个带 MAC 的 v2 封套（`.part-N` 输出） |
| F-19 | **Medium** | CLI stdin 多字节 UTF-8 跨块损坏 | 第二轮复核：65,535 ASCII + `你END` 经 `--stdin` 后明文多出替换字符 | `readStdin` 收集 Buffer，使用 `Buffer.concat(...).toString("utf8")` 统一解码；新增跨块多字节回归测试 |
| F-20 | **Low** | `encrypt`/`batch` 忽略 `--force` 语义；v1 明文边界不一致 | 第二轮复核：batch 重复输出无提示覆盖；v1 明文 > MAX_PACKET_BYTES-16 可生成但无法通过自身校验 | `encrypt`/`batch` 输出统一遵循 `--force`（独占写）；v1 加密增加与 v2 相同的明文大小检查；测试覆盖 |
| F-21 | **Medium** | 长前缀+多分片迁移的目录名冲突 | 第三轮复核：70 字符前缀被 `sanitizeFilename` 截为 64 字符，`Part N` 后缀被截掉，多片写入同一 `batch-envelope.json` 导致覆盖 | 分片标题先对前缀做截断留出 `Part N` 后缀空间，再在 64 字符限制内构造唯一目录名；`writeBatchPages` 写入前拒绝重复 targetPath；新增长前缀+16 项 2M 迭代分片回归测试 |

## 4. v2 设计决策

### 4.1 目标

1. 修复 v1 公开元数据坍塌，同时保持旧包可解密。
2. 用严格 schema 和 AAD 把可篡改字段纳入认证。
3. 把文件加解密做成独立、可测试、默认安全的 CLI + UI 能力。
4. 保持零运行时依赖、GitHub Pages 可托管、CLI/Agent 可用。
5. 用自动化测试与浏览器测试防止回归。

### 4.2 v2 单包格式

字段：`version,title,createdAt,iterations,salt,iv,mixedColor,lightTone,darkTone,packetId,cipherText`。

- 密码材料：`PrismSeal:v2|<C1>|<C2>|<C3>|<三元骨架>`。
- KDF：PBKDF2-HMAC-SHA256，默认 600,000 次，32 字节随机盐，输出 256 位，再导入为不可导出的 AES-GCM 密钥。
- 认证：`AAD = JSON(["PrismSealAAD","v2","packet",title,createdAt,mixedColor,packetId,iterations])`。
- 公开表面：
  - `packetId` 仅由公开随机盐/IV 哈希派生；
  - `mixedColor` 由 PBKDF2 原始输出 + 盐 + IV 的 SHA-256 派生，因此测试一个颜色候选也必须支付完整 PBKDF2 成本；24 位颜色不再成为廉价预筛器。
- 删除 `triFingerprint`，避免三元骨架端部泄露。
- v1 保留只读解密；`--format v1` 仅作兼容测试并打印警告。

### 4.3 批量

- 每个条目仍是独立 v2 包（独立盐、IV、密钥派生与密文）；v2 批量上限 50 条，且全部包迭代数 + 600,000 次批量 HMAC 派生不得超过 32,000,000 次；legacy v1 保留 200 条 / 50,000,000 次上限，裸数组仅允许 v1。
- v2 信封字段：`version,batchTitle,createdAt,itemCount,batchId,batchSalt,batchMac,packets`；`batchId` 由 packetId 列表哈希派生并被纳入 HMAC。
- `batchMac` 使用域分离的 PBKDF2 密钥（`PrismSeal:v2:batch-mac|...`，600,000 次，随机 32 字节 `batchSalt`）对 `["PrismSealBatchMAC","v2",batchTitle,createdAt,itemCount,batchId,[有序 packetId]]` 做 HMAC-SHA256；篡改标题/时间/数量、删项、加项、重排或换色都会在解密前被拒绝。
- 裸 v2 数组一律拒绝（避免绕过 `batchMac`）；仅 legacy v1 数组兼容。
- 导出目录和页面名经强化 `sanitizeFilename`，ZIP 再作路径/大小/数量校验。

### 4.4 `.pseal` 文件容器

- 二进制格式：`PRISMSEALFILEv2\n` + 4 字节大端头长 + JSON 头 + AES-GCM 密文。
- 公开头只含版本、KDF 参数、盐/IV、派生表面色、`packetId`；**不含文件名、标题、MIME、内容**。
- 加密载荷 = 4 字节元数据长 + 元数据 JSON（title/filename/mimeType/createdAt）+ 原始文件字节。
- 文件上限 64 MiB；元数据/头上限 16 KiB；输出文件覆盖需要 `--force`；解密元数据中的路径分隔符被拒绝，文件名经 `sanitizeFilename` 规范化（含 `..`/`CON`/`:` 等）后再返回与写回。
- 浏览器 UI 与 CLI 均支持加密/解密。

### 4.5 兼容与迁移

- `decrypt` / UI 自动识别 v1/v2 单包与批量；v1 导出页仍可运行并显示 legacy 警告。
- `migrate` / `migrateCollection` 将 v1 单包/批量/HTML 解密后以 v2 重新加密；已为 v2 的单包/原始批量在验证（含批量 MAC）后复用；`--force` 强制用新盐/IV重新加密全部包并重建批量 MAC。批量迁移输出页/迁移 ZIP/JSON 覆盖已有文件需要 `--force`（独占写）。
- legacy v1 批量超过 50 条时，迁移按每片 ≤50 条且满足 32M 预算分片为多个 v2 封套（标题加 `Part N`，目录名在 64 字符限制内保持唯一；CLI 文件输出加 `.part-N`）。
- 新导出的独立 HTML 页面使用共享运行时（同时支持 v1/v2 解密），不改写已存在的旧导出页。

### 4.6 不做清单

- 不添加服务端、账号、云同步或密钥托管。
- 不引入运行时第三方依赖、不改用外部 JS 加密库。
- 不承诺形式化安全证明或外部审计结论。
- 不在本次实现 Argon2id/可选第四口令/流式大文件加密（列入后续 Roadmap）；当前三色熵上限 ~69.42 位明确写入文档。

## 5. 验证结果

本轮交付在提交前应重新运行并保持通过：

| 命令 | 结果 |
| --- | --- |
| `npm test` | 36/36 通过（见 `tests/`） |
| `npm run validate` | 通过（旧集成校验保留） |
| `npm run build` | 通过（`dist/` 生成） |
| `npm run smoke:browser` | 通过：单条 v2 加解密、批量 v2 加解密、文件 v2 加解密、无页面错误 |
| 安全回归探针 | v1 兼容解密；错误颜色/篡改元数据/错误版本/低迭代/坏 base64/坏长度均被拒绝；路径逃逸与导出页注入被阻止 |

> 注：提交后 CI 与 GitHub Pages 的结果另见仓库 Actions 运行记录；本报告只记录本地可复现证据。

> 独立复核（只读子代理）确认了 v2 核心/AAD/导出页无 Critical 密码学缺陷，并指出 F-12–F-16；第二轮复核指出 F-17–F-20，第三轮复核指出 F-21。上述修复均已落盘并由本地测试、validate、build 与浏览器冒烟重新验证。

## 6. 后续待办（非阻塞）

1. 可选第四秘密（passphrase）与 Argon2id：需要新版本标识和兼容迁移，建议作为 v3。
2. 流式/分块文件加密：突破 64 MiB 内存限制。
3. Web UI 的密钥轮换/批量迁移面板。
4. 发布签名与独立第三方审计。
5. 若继续保留 v1 兼容，长期评估是否提供“导出旧页面升级器”以及在界面更强提示旧页面风险。

**v3.0.0 更新：** 1、2、3 已完成并发布为 v3.0.0；4 中的发布签名（Ed25519 + SHA-256 清单 + 离线验证器 + release workflow）已完成并自测，**独立第三方审计仍未进行**，是当前最大的未完成项；5 保持开放（UI 已有 v1/v2 迁移提示与“迁移 / 轮换”导入流程）。

**v4.0.0 更新：** Human Wall（人类气闸）作为可选单条/阈值格式交付：离线 Prism Card（`prism-card/v1`，160-bit 卡码 + 二维码 + 12 个校验色块）、随机 CEK + Shamir k-of-n 份额 + 每份额三色/可选口令/Prism Card 包装、v4 导出页、CLI/UI 单卡与阈值流程；v3 仍是普通内容默认格式，v4 包被 batch/migrate/rotate 拒绝。**独立第三方审计仍未进行。**

**v5.0.0 更新（2027-01，历史记录）：** 当前人类气闸升级为 **Human Wall 2.0（v5.0.0）**。新增 `tri-color-cipher/v5` 包格式与 `prism-seal-human-gate/v2` gate：在 v4 的每份额三色 + 可选口令 + Prism Card 之上，可选增加 **WebAuthn Passkey PRF** 因子（32 字节 PRF，不写入密包/文件/导出页，仅存 `{credentialId, salt, rpId}` 描述；浏览器中要求用户手势、`userVerification: "required"`、PRF 扩展与 `rpId === location.hostname` 的来源/RP ID 绑定；`127.0.0.1` 会被 WebAuthn 拒绝，需 `localhost` 或 HTTPS）。v5 支持单条与 k-of-n 阈值包（passkey 每份额可选、可混合；任意 k 份有效份额可解，passkey 份额只在被使用的 k 份中才必需）、v5 自包含导出页（passkey 份额通过 `.share-prf` 粘贴 PRF；导出页不能直接调用 WebAuthn）以及**单共享流式 v5 `.pseal` 文件**（`tri-color-file/v5`，threshold=1,total=1，最多 16 GiB / 16,384 块，独立记录 AAD，无阈值文件/断点续传/`rotate-file`）。v4 包仍完全可解密；v3 仍是普通内容默认格式；批量、`migrate`、`rotate` 继续拒绝 v4/v5，`rotate-file` 只支持 v2/v3 并拒绝 v5。CLI 新增 `--format v5`、`--passkey-file`、participant/credential `passkey`/`passkeyFile`、`encrypt-file --format v5` 与 `decrypt-file` v5 自动识别。验证：`tests/v5.test.mjs`（7 个核心/导出页/文件/范围测试）与 CLI v5 端到端测试；passkey PRF 路径在 Chrome headless 中通过 CDP virtual authenticator（`hasPrf: true`）验证；`npm test` 本地共 73 个测试用例（65 个既有 + 7 个 v5 核心 + 1 个 v5 CLI 测试，具体以当前 `tests/` 与 CI 为准）。

**v6.0.0 更新（2027-01，Quorum Stream）：** 新增 **k-of-n 阈值流式文件** `tri-color-file/v6`（magic `PRISMSEALFILEv6\n`，gate `prism-seal-human-gate/v2`，单文件含 1–16 份份额，threshold 1..total；CLI 至少 2 个参与者文件并要求显式阈值）。每份额自带三色、可选口令、必需 Prism Card、可选 passkey 描述 `{credentialId, salt, rpId}` + 32 字节 PRF；逐份额 Argon2id/PBKDF2 参数范围与 v3/v4/v5 相同，聚合预算 Argon2id `Σ(m×t) ≤ 16,000,000` KiB-iterations、PBKDF2 `Σiterations ≤ 64,000,000`。随机 32 字节 CEK 用 GF(2^8) Shamir 拆成 `total` 份 32 字节份额，逐份用 v6 派生 KEK + AES-GCM-256（12 字节 `wrapIv`）包装。v6 域：密钥材料 `JSON.stringify(["PrismSeal:key-material","v6",...canonicalColors,triSkeleton,normalizedPassphrase,cardSecretBase64,prfBase64OrNull])`；AAD `["PrismSealAAD","v6",context,...fields]`；surface `"PrismSeal:v6:surface|"`；`fileId` 为 `SHA-256("PrismSeal:v6:file-id|" + base64(packetSalt) + "|" + base64(iv))` 前 16 位十六进制（`packetSalt` 32 字节、`iv` 12 字节）。头部 `{version:"tri-color-file/v6", gate:{schema,threshold,total,shares}, packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}`，**头部 JSON 上限 64 KiB**（`MAX_V6_FILE_HEADER_BYTES`，容纳最多 16 个大型 passkey 描述），文件名/标题/MIME/创建时间仍在加密元数据记录（明文 ≤16 KiB），公开头不含文件名/MIME/时间。记录帧（4 字节 BE 密文长度 + AES-GCM 密文+标签）、nonce（12 字节 base IV 末 4 字节 XOR BE 计数器：meta 0、data 1+index）与 v3/v5 相同；record 0 为 meta（index 0，isFinal false），records 1..N 为 data（index 0..N-1，仅最后一条 isFinal true；空文件有一条空最终数据记录）；chunk AAD 为 `["PrismSealAAD","v6","chunk","file",version,fileId,packetSalt,iv,mixedColor,lightTone,darkTone,chunkSize,...gate fields,kind,index,isFinal]`，gate fields 含 `[schema,threshold,total,[[index,label,...kdfAadFields,hasPassphrase,wrapIv,wrappedShare,passkey.credentialId|null,passkey.salt|null,passkey.rpId|null],...]]`。限额：16 GiB、16,384 块、chunkSize 64 KiB–4 MiB（默认 1 MiB）。任意 k 份有效已解包份额即可解密（按 index 取前 k 份，Shamir/Lagrange 恢复 CEK）；缺少 Prism Card/口令/passkey、credentialId 不匹配为显式错误（单份额/多份额措辞不同），错误因子/篡改统一为 `File decryption failed...`，份额不足为 `Not enough valid human shares to decrypt this v6 file (k of n required).`。核心新增 `TRI_COLOR_FILE_VERSION_V6`、`FILE_MAGIC_V6_TEXT`、`MAX_V6_FILE_HEADER_BYTES`、`parseFileHeaderV6`、`createFileEncryptorV6`、`createFileDecryptorV6`、`encryptQuorumFileBytes`、`encryptFileBytes(...,{version:"v6",...})`（无 participants 时 4th colors + options 作 1 份份额便捷入口）；`decryptFileBytes` 自动识别 v2/v3/v5/v6。CLI v6：`encrypt-file --format v6 --threshold k --participant-file p1.json --participant-file p2.json ...`（参与者 JSON 同 quorum-encrypt 形状，`cardFile`/`passkeyFile` 相对 cwd，passkey 每份额可选可混合；顶层颜色/卡/passkey/显式口令/`PRISMSEAL_PASSPHRASE` 被拒绝；摘要含 version、threshold、total、chunks、packetId=fileId）；`decrypt-file` 自动识别 v6，要求重复 `--credential-file` JSON（`colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?`），顶层颜色/卡/passkey/全局口令被拒绝；`--credential-file` 仅用于 v6 文件，`--participant-file`/`--threshold` 仅用于 v6 `encrypt-file`；`rotate-file` 拒绝 v5 和 v6。网页端并行新增 **v5 k-of-n 阈值密文包** 支持（每参与者行 `.quorum-participant-passkey` 勾选，任一勾选则逐个注册 WebAuthn passkey 并调用 `encryptQuorumPacketV5`，全不勾选仍为 v4；阈值解密区接受 v4/v5，v5 含 passkey 份额时用 `#quorumPasskeyDecryptBtn` 仅对已填写的 passkey 行取 PRF，纯卡份额达 k 份时可 0 PRF 解密；正常按钮对含 passkey 的 v5 包仅中性提示；普通解密面板把 v4/v5 多人类阈值包转到阈值解密区）；**v6 阈值文件当时仍不在网页 UI 中（v9.0.0 已补齐网页 UI，见文首 v9 后续说明）**。范围：v5 单条/阈值包与 v5 单共享文件不变、仍可解密；v4 包仍可解密；v3 仍是普通内容默认格式；v4/v5 包仍被批量/迁移/轮换拒绝；没有 v4/v5/v6 批量、v5/v6 迁移/轮换、v6 导出页或断点续传。验证：`tests/v6.test.mjs` 5 个核心测试 + v6 CLI 端到端测试；`npm test` 本地 79 个测试（66 既有（含 v5 CLI）+ 7 v5 + 5 v6 + 1 v6 CLI）；`scripts/validate.mjs` 含 v6 往返；browser smoke 新增真实 CDP 虚拟验证器 v5 阈值 2-of-3（混合份额、JSON/HTML 导出、Passkey/普通按钮、0 PRF 纯卡解密、份额不足与来源不匹配拒绝、解密面板路由），并保留既有 v3/v4/v5 回归。**v6 诚实边界：** 继承 v5 全部边界（离线卡是持有凭证、passkey PRF 可同步/泄露/被入侵、无活体/attestation/信任策略、无独立审计），另加 k-of-n 份额阈值不等于 k 个不同真人、passkey 份额仅在使用的 k 份中才必需、头部公开且可达 64 KiB、单容器不可断点续传/轮换/迁移/批量/审计（v9.0.0 已补齐网页 UI、validateQuorumFileSetup 与 verify:invariants）。

**仍未完成（v9.1.0 之后 / v9.0.0 基线之后）：** 独立第三方安全审计与形式化验证（当前最大缺口，覆盖 v5/v6/v7/v8 passkey/PRF、WebAuthn/UI、v6/v8 工作台 UI、v7/v8 Prism Policy 的访问结构构造/跨条款份额独立性、v6/v8 头部与记录绑定、v8 chunk/AAD 绑定、policyId/fileId 与 AAD 绑定、`validateQuorumFileSetup`、v5 文件、GF(2^8)、导出页运行时）；`scripts/verify-invariants.mjs` / `npm run verify:invariants` 已交付（v9.0.0），但只是可重复的公开 API 不变量测试，不是独立审计或形式化证明；v5/v6/v7/v8 的 rotation/migration/re-wrap；活体/生物识别手势；attestation/认证器信任策略；WASM/原生 Argon2id；可断点续传/随机定位的 v8（及 v5/v6/v7）文件；更多真实 authenticator/浏览器/同步 passkey/设备测试；v6 仍为无策略的 k-of-n 文件（策略流式文件由 v8 提供）；v6 UI 仍按块缓冲到 Blob 下载。**持续适用的诚实边界：** passkey PRF 是用户验证/凭证因子，不是活体检测或唯一真人证明；同步 passkey 可能跨设备复制；authenticator/系统/浏览器/扩展被入侵、本地代理触发 WebAuthn 且用户批准、PRF 泄露、Prism Card 被拍照、被胁迫或用户主动共享因子都可能破坏人类气闸；k-of-n（含 v6 阈值文件）与 v7/v8 条款仍是份额阈值而非不同真人证明；同一人类凑齐某条款所需卡/passkey 即可满足该条款，任何满足门槛的条款都会解锁；v7/v8 策略结构（v8 公开头还含包装份额、`fileId`、surface、`chunkSize`）公开且受认证、`policyId`/`fileId` 只校验 16 位十六进制格式并绑定 AAD（不同步重算），不是签名/密钥校验器、重复因子保护按条款且不证明不同真人、没有 NOT/否决/时间/顺序/加权/隐藏策略、没有策略签名/见证/审计日志；v5/v6/v7/v8 不对 attestation 做验证，也没有独立第三方审计或形式化证明（v1–v9）；CLI 不能执行 WebAuthn，只接受 PRF 文件/粘贴 PRF（敏感）。 v9.1.0 仅改 UI/展示文案（极简 Atelier 界面、折叠技术说明），不改变上述任何密码学/格式/API/CLI/测试/不变量状态，也未新增独立审计或形式化证明。
