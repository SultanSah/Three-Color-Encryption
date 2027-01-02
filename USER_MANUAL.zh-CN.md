# PrismSeal / Three-Color-Encryption 使用说明书

<a id="toc"></a>

## 目录导航

1. [这份说明书适合谁](#section-1)
2. [先用一句话理解项目](#section-2)
3. [你可以通过哪几种方式使用它](#section-3)
4. [新手最推荐的上手顺序](#section-4)
5. [使用前必须知道的 5 条规则](#section-5)
6. [快速体验：5 分钟完成第一次加密](#section-6)
7. [如何理解页面上的主要区域](#section-7)
8. [单条加密的完整操作步骤](#section-8)
9. [如何解密单条密文](#section-9)
10. [批量处理的完整操作步骤](#section-10)
11. [什么是 ZIP 批量导出，什么时候用](#section-11)
12. [导出的 HTML 页面怎么用](#section-12)
13. [如果你要把项目放到自己电脑上使用](#section-13)
14. [如果你要发布到自己的 GitHub Pages](#section-14)
15. [使用时最容易犯的错误](#section-15)
16. [新手最稳妥的保存习惯](#section-16)
17. [建议的第一次真实使用流程](#section-17)
18. [常见问题](#section-18)
19. [一次成功使用的判断标准](#section-19)
20. [最后的提醒](#section-20)

> **2027-01 · v9.1.0 “Prism Atelier / 极简工坊” 更新必读（先看这一段）**
>
> - 当前发布为 **PrismSeal v9.1.0 “Prism Atelier / 极简工坊”**（最新稳定基线为 **v9.0.0 “Quorum Gate / 阈值工作台”**）。v9.1 **仅做 UI/UX 与展示文案改版**，不新增密文/文件格式或密码学能力，不改 AAD、密钥材料、CLI、核心 API、测试行为或不变量脚本；v3–v8 全部功能、WebAuthn 流程、**147 个既有 ID（0 缺失）**、6 个页签顺序与 smoke 契约均保留。`npm test` 仍为 **91 项**，`npm run verify:invariants` 不变。
> - **界面（Obsidian Prism / Atelier）**：近黑曜石背景（`#05060a`）、暖象牙文字、玫瑰/薄荷/蔚蓝/香槟棱镜强调色、细微极光与颗粒、仅系统字体（衬线标题 + 无衬线界面 + 等宽数据区），**不加载外部字体/CDN/资源**；内联 SVG 主视觉为三束光汇入棱镜并散出光谱扇，细微动画遵循 `prefers-reduced-motion`。页面为细顶栏（棱镜标 + `PRISMSEAL` + `v9.1.0` 标签 + 锚点导航“使用方法 / 工作台 / 安全边界” + GitHub）、Hero `#top` 标题 **“三色为钥。/ 人为闸。/ 光为证。”** 与短副标题、主按钮“开始使用 →”（至 `#workbench`）和次按钮“了解使用方法”（至 `#how-to`）、3 个信任标签（本地计算 / 零上传 / 零账户）、玻璃质感 **LIVE PREVIEW** 卡片（`#previewPanel`，保留全部所需 ID，显示综合色、规范三色、三进制骨架）；`#how-to` 为“三步，封存你的秘密。”（`01 设钥` / `02 加封` / `03 共享`）；`#workbench` 为极简标题 + 紧凑密钥栏 + 控制台；各人类气闸卡片保留全部控件/ID，技术长文移入 **10 个默认折叠的 `<details class="spec-details">`**；页脚 `#boundary` 为极简品牌/链接 + 折叠“安全边界与版本”（简短诚实边界）。**技术说明是折叠而非删除**，完整细节仍保留在页面折叠区和文档中。
> - **可见文案缩减（初始加载、默认单条页签、所有 details 关闭、1320/1440 视口）**：`document.body.innerText.length` 5,895 → **1,023**（−82.6%）；可见 CJK 字符 2,238 → **348**（−84.4%）；完整 DOM `textContent` 35,439 → **22,874**（−35.5%；技术说明仍保留在折叠区）；初始页面高度 5,189 → **2,630 px**（−49.3%）；人类气闸页签可见文案约 **2,247 字符**（原人类面板约 19,516 字符）。
> - **展示层代码**：`app.js` 仅改展示文案与页签语义——`getActiveModeText()` 的标题/徽标/摘要缩短为中文短句；`refreshPreview()` 的 `globalStatus` 缩短为单行（如 `综合色 #636B82 · Argon2id · 无口令`）；空 Prism Card 提示缩短；`activateMode()` 维护页签 `aria-selected`（标记中为 `role="tab"`）；预览三进制骨架标签本地化。无逻辑改动。
> - **验证与诚实边界**：浏览器 smoke 新增设计断言（Hero motif/eyebrow、2 个 CTA、3 个信任标签、3 个步骤 01/02/03、顶栏 3 个锚点 + GitHub、`svg.prism-art`、Hero 预览、10 个默认关闭的 `details.spec-details`、页脚 4 个链接、首屏可见文案预算 ≤1,100 字符 / ≤380 CJK），并保留全部 v3–v8 与真实 WebAuthn 流程测试，无页面错误；`docs/assets/prismseal-workbench.png` 为 **1440 × 2390 px / 1,492,414 bytes**，`assets/social-preview.svg` 已同步新品牌。未新增任何密码学/格式/API/CLI 功能；v1–v9（含 v9.1 UI 改版）仍无独立第三方审计或形式化证明；不变量脚本只是可重复测试，不是审计或证明。
>
> **2027-01 · v9.0.0 “Quorum Gate / 阈值工作台” 更新必读（历史记录：前稳定基线）**
>
> - （历史记录）**PrismSeal v9.0.0 “Quorum Gate / 阈值工作台”** 发布时的稳定基线为 v8.0.0 “Prism Policy Stream / 棱镜策略流”。v9 **不新增密文/文件格式**；核心交付是 **v6 Quorum Stream 阈值流文件的完整网页 UI**、核心导出 `validateQuorumFileSetup(participants, options)`，以及可重复的不变量校验脚本 `scripts/verify-invariants.mjs`（`npm run verify:invariants`）。
> - **v6 网页加密**：在“人类气闸”页签的 k-of-n 阈值卡片下方新增 `#quorumFileInput`（任意文件）、`#quorumFileRunBtn`（“加密所选文件为 v6 阈值流”）、`#quorumFileStatus`。复用同一组参与者行、阈值 `#quorumThreshold` 与 KDF 选择器；至少需要 2 位完整参与者，阈值 1..人数（与 CLI 一致）；先调用 `validateQuorumFileSetup` 校验参与者三色/卡片/口令/KDF 边界、聚合 KDF 预算、threshold>1 时的重复 Prism Card/相同因子保护以及 chunkSize（64 KiB–4 MiB，默认 1 MiB），**校验失败会在任何 WebAuthn 之前返回**；仅勾选 Passkey 的行按顺序创建新 passkey，未勾选行保持纯卡片；固定 1 MiB 分块通过 `File.slice` 读取；metadata 的 `title` 取所选文件名；下载 `<原文件名>.pseal`；不需要“当前生效”的 Prism Card；不提供 v6 JSON/HTML 导出。状态区显示 v6、阈值/总数、分块数、KDF、passkey 信息、元数据已加密及下载文件名。所有人类气闸加密流程（v4/v5 阈值包、v6 阈值流、v7 策略包、v8 策略流）共享忙碌/来源锁；v6/v8 文件快照跨 WebAuthn 校验；解密期间锁定输入。
> - **v6/v8 共用导入与 v6 解密**：`#quorumPolicyFileInput` 保留 ID，标签改为“导入 v6 阈值流 / v8 策略流 .pseal 文件”（`accept=".pseal"`）；只读取最多 65,556 字节（16 字节魔数 + 4 字节长度 + ≤64 KiB 公开头），按魔数分派：`PRISMSEALFILEv6` → `parseFileHeaderV6` 并渲染 gate 份额行（“份额 x / n”、passkey 说明与来源不匹配标记、阈值/总数）；`PRISMSEALFILEv8` → 现有 v8 策略流程；其它文件 → 明确报错并提示 v3/v5 `.pseal` 去“文件”面板。v6 元数据显示 v6、阈值/总数、本地文件名、`fileId`、passkey 信息、公开头字节数、元数据已加密，**不显示仍加密的标题**。填写至少 k 行后：含 passkey 份额时点“使用 Passkey PRF 验证并解密”（仅对已填写的 passkey 行请求 PRF；任意 k 份有效份额可解，k 份纯卡行可 0 次 PRF 解密）；无 passkey 时点“用人类份额解密”（含 passkey 时普通按钮只给中性提示）。解密使用 `createFileDecryptorV6(header, null, {credentials})`，按与 v8 相同的帧/边界校验流式读取元数据与数据记录（meta 16..16 KiB+16、data 16..chunkSize+16、final/trailing/no-final、1..16,384 块、≤16 GiB），校验元数据后自动下载还原文件，`#quorumDecryptOutput` 保持为空；核心错误原样显示（`Not enough valid human shares to decrypt this v6 file (k of n required).`、缺卡/passkey、通用记录失败）。导入 v6/v8 文件会清空文本框/旧密文包行/输出；导入/粘贴/解析 JSON/HTML 包会清除 v6/v8 文件状态；替换、非法或非 v6/v8 文件会清空行/按钮；`解析密文包` 在文本框为空时保留已载入的 v6/v8 文件与行。**文件面板**仍处理 v3/v5/v2 单份额文件，并把 v6 与 v8 `.pseal` 都明确重定向到人类气闸解密区。v6 仍无导出页、批量、迁移/轮换、`rotate-file`、重包装或断点续传/随机定位；`rotate-file` 拒绝 v5/v6/v8；CLI 命令不变。
> - **核心 API**：`validateQuorumFileSetup(participants, options)` 同步校验并返回 `{threshold, total, chunkSize}`，**不派生密钥**；校验 1–16 位参与者、threshold 默认 total 或整数 1..total、参与者三色/卡/口令/KDF、聚合 KDF 预算、threshold>1 时重复 Prism Card/相同因子保护（threshold=1 允许重复；不同卡可共享三色/口令）、chunkSize 64 KiB–4 MiB 默认 1 MiB。`createFileEncryptorV6` 共用内部 `prepareQuorumFileSetupV6`，行为/错误不变；CLI 仍在 `createFileEncryptorV6` 内校验。测试在既有 v6 测试中增加了 `validateQuorumFileSetup` 有效/非法 threshold 断言；完整 `npm test` 仍为 **91 项**。
> - **不变量校验脚本**：`scripts/verify-invariants.mjs`（`npm run verify:invariants`，已加入 `ci.yml`/`pages.yml`/`release.yml` 的独立步骤，不是 91 项测试的一部分）仅使用公开 core API 与 PBKDF2 600k（本地约 25 秒）：验证 v7 策略包 + v8 策略流在 4 人类 2 条款策略（`board` 2-of-3 [1,2,3] OR `chair-legal` 2-of-2 [1,4]）下的 16/16 子集真值表；v6 2-of-3 阈值矩阵 8/8 子集；策略结构保护（未引用人类/重复成员/重复条款 id）与 v6 setup 保护（`validateQuorumFileSetup` 有效配置、threshold>1 重复卡拒绝、threshold=1 允许、threshold 越界拒绝、Argon2id 聚合预算拒绝；所有负向断言校验具体错误消息并拒绝 TypeError/RangeError）；v6/v8 解析器魔数互拒；v6/v8 多块（2 chunks、70,000 B）容器篡改探针（头部 JSON、元数据记录、非最终数据块、最终数据块、截断、尾部追加字节）。输出：`v7 policy packet + v8 policy file truth table: 16/16 subsets match OR-of-threshold semantics`、`v6 quorum file threshold matrix: 8/8 subsets match 2-of-3 semantics`、`policy structure guards, v6 setup duplicate-factor/threshold/KDF-budget guards, and v6/v8 header-magic separation OK`、`v6/v8 multi-chunk header, metadata, non-final data, final data, truncation, and trailing-byte tamper probes OK` 与 `Note: this is a repeatable invariant harness, not an independent audit or formal proof.`，并明确声明它是可重复的不变量校验脚本，**不是独立审计或形式化证明**。`scripts/validate.mjs` 未变。
> - **兼容与诚实边界**：v3 仍是普通内容默认格式；v8 策略流、v7 策略包、v6 阈值流、v5 单条/阈值包/单共享文件、v4 包格式均未改变且可解密；v4/v5/v7 包仍不支持批量/迁移/轮换；`rotate-file` 只支持 v2/v3 并拒绝 v5/v6/v8。**v1–v9 均无独立第三方审计或机器可检形式化证明**；不变量脚本只是测试补充，不证明密码构造；策略/头部元数据公开；去重保护不证明不同真人；同一人凑齐足够卡/passkey 可满足 k-of-n 或某条款；v6/v8 为单容器（不可断点续传/随机定位）；v6 UI 仍按块缓冲到 Blob 下载，受浏览器内存限制；没有 NOT/否决/时间/顺序/加权/隐藏策略、审计日志、活体检测或 attestation/认证器信任策略。WebAuthn 需要 `localhost`/HTTPS、PRF-capable authenticator、用户手势与用户验证；`127.0.0.1` 会被拒绝。当前 v9.1.0 UI 已通过 `npm run build` + `npm run smoke:browser`（no page errors；截图 **1440 × 2390 px / 1,492,414 bytes**）；v9.0.0 当时截图尺寸为历史记录。
>

> **2027-01 · v8.0.0 “Prism Policy Stream / 棱镜策略流” 更新必读（历史记录）**
>
> - （历史记录）v8.0.0 发布为 **PrismSeal v8.0.0 “Prism Policy Stream / 棱镜策略流”**（当时最新稳定基线为 v7.0.0 “Prism Policy / 棱镜条款”）：新增 **v8 策略流文件**（`tri-color-file/v8`，魔数 `PRISMSEALFILEv8\n`，策略 schema 仍为 `prism-policy/v1`）——把 Prism Policy 从密文包扩展到分块流式 `.pseal` 文件。策略规则与 v7 相同：**1–8 个阈值条款的析取（OR）**，覆盖 **1–16 位人类**（总条款-成员槽位 ≤64；每位人类 1..N 至少被引用一次；条款 id 1–32 字符 `[A-Za-z0-9][A-Za-z0-9_-]*` 且唯一；可选 label ≤64 字符无控制字符、默认 id；同一条款成员不重复、数组顺序决定 Shamir 位置；threshold 1..成员数）。任一满足门槛的条款即可解锁同一个随机 32 字节 CEK；单条款 k-of-n 是其特例。每位人类的 v8 KEK 只派生一次（三色 + 可选口令 + 必须的 Prism Card + 可选 passkey PRF，v8 密钥材料域）；每个条款独立用 Shamir GF(2^8) 把同一 CEK 拆成 threshold-of-members 的 32 字节子份额，逐成员用该人类 KEK + 新 12 字节 `wrapIv` + v8 条款 AAD（绑定 `fileId`/`policyId`/策略/条款/成员位置/人类描述等）做 AES-GCM-256 包装；不同条款份额不能混用。元数据记录与数据块只加密一次（AES-GCM-256，nonce 由头部 IV + 计数器派生，4 字节大端长度帧），每条记录的 v8 chunk AAD 绑定完整公开头（版本、`fileId`、`policyId`、策略 schema、全部条款与成员 `wrapIv`/`wrappedShare`、全部人类描述、`packetSalt`、`iv`、混合色/色调、`chunkSize`）以及 `kind`/`index`/`isFinal`。公开头 JSON ≤64 KiB（`MAX_V8_FILE_HEADER_BYTES`），**不含文件名、标题、MIME、`createdAt`**（这些只在 ≤16 KiB 加密元数据记录中）；数据上限 16 GiB、最多 16,384 块、块大小 64 KiB–4 MiB（默认 1 MiB）。`validateV8FileHeader` 校验版本、1–16 人类、策略规则、16 位十六进制 `policyId`/`fileId`、32 字节 `packetSalt`、12 字节 `iv`、表面色、`chunkSize` 与 KDF 预算；创建路径在派生密钥前校验策略/重复因子保护/KDF 预算。v8 **仅文件格式**（没有 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传）；`rotate-file` 拒绝 v5/v6/v8。核心 API：`parseFileHeaderV8`、`createFileEncryptorV8`、`createFileDecryptorV8`、`encryptPolicyFileBytes`，以及支持 `{version:"v8", participants?, policy?}` 的 `encryptFileBytes`（无 participants/policy 时用默认单人类策略 `{id:"single",label:"Single",threshold:1,members:[1]}` 生成便捷文件）；`decryptFileBytes` 自动识别 v2/v3/v5/v6/v8。`decryptPacket`/`validatePacket` 仍仅处理密文包。CLI：`node cli.js encrypt-file --format v8 --participant-file p1.json ... --policy-file policy.json --input-file 文件 --out 文件.pseal`（1–16 个参与者文件、至少 1 个、恰好 1 个策略文件，**不接受 `--threshold`**；顶层颜色/卡/passkey/口令/`PRISMSEAL_PASSPHRASE` 均被拒绝，因子只在参与者 JSON；KDF/`--title`/`--mime`/`--chunk-size`/`--force` 可作默认值）；`node cli.js decrypt-file --credential-file c1.json ... --input-file 文件.pseal --out 文件`（自动识别 v8，必须重复凭证 JSON，顶层因子旗标被拒绝）。输出摘要含 `policyId`、`clauses`、`humans`、`chunks`、`packetId`（= `fileId`）。网页端：Prism Policy 卡片保留 v7 密文包编辑器，新增 `#policyFileInput`、`#policyFileRunBtn`（“加密所选文件为 v8 策略流”）、`#policyFileStatus`（固定 1 MiB 分块流式加密、下载 `<原文件名>.pseal`、仅对勾选行按顺序创建 passkey、不需要当前生效 Prism Card、不提供 v8 JSON/HTML 导出）；“多人类阈值 / Prism Policy 解密”区新增 `#quorumPolicyFileInput`（接受 `.pseal`，最多读取约 65,556 字节公开头，显示人名/条款/Passkey 信息，按填写行请求 PRF，流式解密并自动下载还原文件，明文不写入文本框；含 passkey 人类时普通按钮只给中性提示，无 passkey 策略正常解密，纯卡片条款 0 PRF 可解；导入 JSON/HTML 密文包会清除 v8 状态，反之亦然；文件面板把 v6 与 v8 `.pseal` 都转到人类气闸解密区）。**（v8 历史记录）v6 阈值文件已在 v9.0.0 补齐完整网页 UI（见顶部 v9 更新说明）；v8 策略流文件网页支持**。**v5 单条/阈值包与单共享文件、v6 阈值文件、v7 密文包与 v7 导出页格式不变、仍可解密；v4 包仍可解密；v3 仍是普通内容默认格式**。测试：新增 `tests/v8.test.mjs`（5 项）与 CLI v8 端到端测试（1 项），完整套件 **91 项**。**没有独立第三方审计或形式化证明（v1–v9）**。
>
> - 以下为 **v7.0.0 “Prism Policy / 棱镜条款”**（此前稳定基线/历史记录）保留说明：v7 新增 **Prism Policy 棱镜条款密文包**（`tri-color-cipher/v7`，策略 schema `prism-policy/v1`）——把访问结构定义为 **1–8 个阈值条款的析取（OR）**，覆盖 **1–16 位人类份额**（总条款-成员槽位 ≤64；每位人类 1..N 至少被一个条款引用；条款可共享人类、同一条款内成员不重复）。单个 2-of-3 条款就是经典阈值；两个条款如 `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]` 可表达替代路径/角色组合。**每个条款独立**用 Shamir GF(2^8)（AES 多项式 `0x11b`）把**同一个随机 32 字节 CEK** 拆成该条款成员的子份额（阈值 t，按成员数组顺序取 x=1..m）；每个子份额用该人类的 v7 KEK（三色 + 可选口令 + Prism Card 秘密 + 可选 32 字节 passkey PRF；每位人类只派生一次并复用于其所属条款）做 AES-GCM-256 包装；**明文只加密一次**。**任一满足门槛的条款即可解锁同一份明文**；不同条款的份额不能拼在一起还原 CEK（多项式相互独立，条款/成员位置绑定在 AAD 中）。v7 **仅密文包**（没有 v7 文件/批量/迁移/轮换），有自包含 v7 导出页、CLI `encrypt --format v7` / `decrypt --credential-file`、网页 Prism Policy 编辑器与阈值/策略解密。**v5 单条/阈值包与 v5 单共享文件格式不变、仍可解密；v6 阈值文件格式与 CLI/core 支持不变（已在 v9.0.0 补齐网页 UI）；v4 包仍可解密；v3 仍是普通内容默认格式**。
> - **策略定义 JSON**（CLI `--policy-file`、网页 `#policyText`）：`{"schema":"prism-policy/v1","clauses":[{"id":"board","label":"Board","threshold":2,"members":[1,2,3]},{"id":"chair-legal","label":"Chair + Legal","threshold":2,"members":[1,4]}]}`。规则：条款 1–8 个；`id` 1–32 字符且匹配 `[A-Za-z0-9][A-Za-z0-9_-]*`、唯一；`label` 可省略（默认 id）、≤64 字符、不含控制字符；`members` 为 1..人类总数内互不相同的人类索引（数组顺序决定 Shamir 位置）；`threshold` 1..成员数；总槽位 ≤64；每位人类至少被引用一次。策略定义文件**不是**密文包格式（包内保存带包装的成员对象 `{index,wrapIv,wrappedShare}`）。示例：`Alice AND (Bob OR Carol)` 要写成两个条款 `[Alice,Bob]` 与 `[Alice,Carol]`，不是单个条款；允许 threshold=1 的条款；纯卡片条款（成员都不需要 passkey）可以 0 个 PRF 解锁。
> - **v7 包结构**：`{version:"tri-color-cipher/v7", title, createdAt, humans:[{index,label,kdf,hasPassphrase,passkey:{credentialId,salt,rpId}|null}], policyId, policy:{schema:"prism-policy/v1", clauses:[{id,label,threshold,members:[{index,wrapIv,wrappedShare}]}]}, packetSalt, iv, mixedColor, lightTone, darkTone, packetId, cipherText}`。**没有 `.gate` 字段，也没有顶层 `kdf`/`passphrase`/`passkey`**。v7 域：密钥材料 `["PrismSeal:key-material","v7",...canonicalColors,triSkeleton,normalizedPassphrase,cardSecretBase64,prfBase64OrNull]`；AAD `["PrismSealAAD","v7",context,...fields]`；surface `PrismSeal:v7:surface|`；`packetId` 为 `SHA-256("PrismSeal:v7:packet-id|" + b64(packetSalt) + "|" + b64(iv))` 前 16 位十六进制；`policyId` 为 `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify(canonicalPolicyDefinition))` 前 16 位十六进制，canonical = `[schema, clauses.map([id,label,threshold,memberIndices])]`。`policyId` 是公开标识符并绑定在 AAD 中，解密时只校验 16 位十六进制格式（**不同步重算**；篡改会破坏 AAD）。每人 KDF 边界与聚合预算同 v3–v6（Argon2id Σ(m×t) ≤16,000,000 KiB-iterations；PBKDF2 Σiterations ≤64,000,000；可混合）。
> - **v7 解密语义**：凭证数组（每项 `{colors, passphrase?, cardCode|cardSecret, passkey?, shareIndex}`）或单凭证（仅当人类数=1 时 `shareIndex` 默认 1；多人类必须给 `shareIndex`）。按提供的每位人类：KEK 只派生一次（已解出的人类跳过），对该人类在每个所属条款中的成员包装逐一解包；记录缺失的卡/口令/passkey；错误因子/篡改使解包失败；一旦某条款满足，额外的畸形凭证会被忽略。按存储顺序检查条款：某条款已解出的成员份额 ≥ threshold 时，按成员位置取前 threshold 份用 Lagrange 还原候选 CEK 并尝试解密载荷，**第一个成功即返回**。显式错误：缺卡 `A Prism Card is required to decrypt this v7 policy packet.`（单人类）/`A Prism Card is required for one or more human shares of this v7 policy packet.`（多人类）；缺 passkey `Passkey verification is required to decrypt ...` / `...for one or more human shares...`；缺口令 `A passphrase is required to decrypt ...` / `...for one or more human shares...`；没有任何条款达标 `Not enough valid human shares to satisfy any policy clause.`；有足够份额但载荷解密失败 `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.` passkey 人类只在**被满足条款实际使用其份额**时才需要 PRF（例如只用纯卡成员 2+3 满足 board 条款时 0 PRF）。
> - **重复因子保护（按条款）**：v4/v5/v6 的“同一 Prism Card 秘密或完全相同因子材料”拒绝规则，在 v7 中**仅对 threshold>1 的条款**在其成员之间应用；threshold=1 的条款允许重复；不同卡共享三色/口令仍允许；不同条款间可复用同一张卡，只要没有某个 threshold>1 条款同时含这两个重复项。它只是创建期配置检查，不证明是不同真人。
> - **策略元数据是公开且受认证的**：条款 id/标签/阈值/成员、人类标签、KDF 参数、口令模式、passkey 描述 `{credentialId, salt, rpId}`、`policyId`、`packetId`、标题、`createdAt`、混合色都会出现在 v7 密文包/v7 导出页里；v8 公开头（≤64 KiB）则暴露策略结构、人类描述、所有条款成员的 `wrapIv`/`wrappedShare`、`policyId`、`fileId`、表面色、`chunkSize`，文件名/标题/MIME/`createdAt` 保存在加密元数据中。**不隐藏策略结构**；`policyId` 不是密钥校验器，也不是策略签名。没有 NOT/否决/时间/顺序/加权隐藏阈值策略，没有策略签名、见证或审计日志，也**没有形式化证明和独立第三方审计（v1–v9）**。同一人类若凑齐某条款所需的全部卡/passkey 即可满足该条款；任何已满足的条款都会解锁明文。策略流式由 v8 实现（不再只是路线图）；v6 阈值文件仍没有策略变体。
> - **范围**：批量、`migrate`、`rotate` 仍只支持 v1/v2/v3，拒绝 v4/v5/v7 密文包；`encrypt-file` 支持 v2/v3/v5/v6/v8 并拒绝 v4/v7；`decrypt-file` 自动识别 v2/v3/v5/v6/v8；`rotate-file` 只支持 v2/v3 并拒绝 v5、v6 和 v8；**v7 是密文包格式（无 v7 文件/批量/迁移/轮换）；v8 是文件格式（无 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传）**。`--credential-file` 在 `decrypt-file` 仅用于 v6/v8；`--participant-file` 在 `encrypt-file` 用于 v6/v8、`--policy-file` 仅用于 v8、`--threshold` 仅用于 v6；`--participant-file`/`--policy-file` 在 `encrypt` 仅用于 v7；`--format v8` 被 `encrypt`/`batch`/`decrypt` 拒绝。
> - **v7 CLI 用法**：`node cli.js encrypt --format v7 --participant-file p1.json ... --policy-file policy.json (--text <文本> | --text-file <文件> | --stdin) [--title <标题>] [--kdf ...] [--out packet.json] [--html-out page.html] [--force]`（1–16 个参与者文件，形状同阈值/`encrypt-file`：`{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`；策略文件是策略定义 JSON；顶层 `--color`/`--colors`、卡旗标、`--passkey-file`、口令旗标与 `PRISMSEAL_PASSPHRASE` 都会被拒绝；KDF 旗标可作默认值；缺参与者/策略文件及策略校验错误会在 KDF/WebAuthn 前明确报错）。`node cli.js decrypt --credential-file c1.json --credential-file c2.json ... --input-file packet.json|page.html`（v7 必须重复 `--credential-file`，每项 `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`；v7 输入没有凭证文件时报 `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).`；配合凭证文件时禁止顶层卡/passkey/口令旗标，顶层颜色可省略/忽略；支持 `--input-file`、导出 HTML、`--stdin`）。`batch --format v7`、`migrate` v7、`rotate` v7 都被拒绝；`rotate-file` 不变（仅 v2/v3）。
> - **v6 CLI 用法（保留）**：`encrypt-file --format v6 --threshold <k> --participant-file p1.json --participant-file p2.json ... --input-file ... --out ...`（至少 2 个参与者文件 + 显式阈值 1..n）；`decrypt-file --credential-file c1.json --credential-file c2.json ... --input-file ... --out ...`（可重复；凭证 JSON 含 `shareIndex`）。v6 的因子只能写在参与者/凭证 JSON 中；顶层颜色/卡/passkey/口令选项都会被拒绝。
> - **Passkey 使用条件**：浏览器需使用 `localhost` 或 HTTPS；**`127.0.0.1` 会被 WebAuthn 拒绝**。创建/使用需要用户手势（点击）和 authenticator 的用户验证（PIN/生物识别），且需要支持 PRF 扩展的 passkey/authenticator；不支持的 authenticator 会明确失败。平台/服务商的**同步 passkey 可能被复制到多台设备**；PRF 是 32 字节可复用因子，泄露（日志、聊天、剪贴板、截图、passkey JSON、参与者/凭证 JSON、不可信页面）会削弱该份额。
> - **导出 HTML 页面**不能直接调用 WebAuthn（passkey 绑定来源/RP ID）：v5 页面的 passkey 份额显示 `share-prf` 输入框；**v7 页面**的自包含页面顶部显示条款摘要（`label (id): threshold of members humans — member labels`）、策略统计、`policyId`、`packetId`、混合色、`createdAt`，并按人类显示输入区（`data-share-index`、`data-passkey`、`data-passkey-id`；颜色 `.share-color-one/two/three`、口令 `.share-passphrase`、Prism Card 码 `.share-card-code`、passkey 人类 `.share-prf` 手动输入框），需粘贴在原来源（PrismSeal 工作台）或通过 CLI/其他工具获取的 32 字节 base64 PRF。页面不会内嵌卡码、口令、明文或 PRF 输出；畸形/缺失因子或条款未满足会在本地提示；标签/标题/条款标签/描述符已转义并有 XSS 测试。PRF 输入、`passkey.json`、v6/v7 参与者/凭证 JSON 都相当于秘密因子，请离线、在可信页面上处理。v6 没有导出页格式。
> - **网页端范围**：“人类气闸”页签提供 Prism Card 生成/打印/导入/扫码；单条面板勾选“人类气闸（v4 Prism Card / v5 Passkey PRF）”后，不勾 Passkey 生成 v4、再勾选“v5 Passkey PRF 用户验证”则通过真实 WebAuthn 生成 v5 单条（可下载含秘密的 passkey JSON 供 CLI 互操作）；解密面板能解密 v4/v5 单条（v5 passkey 包需点击“使用 Passkey 验证并解密”），并把 v4/v5 多人类阈值包与**所有 v7 Prism Policy 包（含单人类 v7）**转到阈值/策略解密区；文件面板可勾选“v5 人类气闸”（可叠加 Passkey PRF，单共享，passkey 文件同样可下载 passkey JSON）。**网页阈值加密/解密支持 v4 与 v5 阈值密文包，并新增 v7 Prism Policy 编辑器与策略解密**：Prism Policy 卡片含 `#policyText`（预填 2 人类单条款示例）、`#policyTemplateBtn`（“按当前参与者生成模板”）、`#policyRunBtn`（“生成 v7 棱镜条款密文包”）、`#policyStatus`、`#policyOutput`（只读 JSON）、`#policyDownloadJsonBtn`、`#policyDownloadHtmlBtn`；复用阈值区的标题/正文/参与者行（标签、三色、可选口令、Prism Card 码、行内“Passkey PRF 用户验证（v5）”勾选框）与 KDF 选择器，`#quorumThreshold` 仅用于生成模板；至少 1 位完整参与者（建议 2 位以上），空行跳过、不完整行报错；策略 JSON 在**任何 WebAuthn 之前**经 `validatePrismPolicy` 校验；仅被勾选的行按顺序注册新 passkey（`createPasskeyPrf`）；调用 `encryptPolicyPacket`（`{kdf:getKdf()}`）；**不需要“当前生效”的 Prism Card**（用每行手动卡码）；忙碌时禁用模板/生成/下载/添加参与者并恢复。状态显示 v7/policyId/条款摘要/人类数/KDF/passkey 标签/rpId；JSON/HTML 下载用 `sanitizeFilename`；HTML 提示导出页不能调用 WebAuthn、passkey 份额需从匹配来源手动粘贴 PRF；**不提供 v7 passkey JSON 下载**（PRF 仅用于当次加密、留在页面内存）。v7 解密按人类渲染行（`data-share-index` = `human.index`，“Human x / N”），显示“any one clause unlocks”与条款摘要（标签/阈值/成员标签）、`.quorum-share-passkey-note`/`data-passkey-required`/`.quorum-passkey-share` 与来源不匹配标红；有 passkey 人类时显示 `#quorumPasskeyDecryptBtn`/`#quorumPasskeyDecryptNote`，只对已填写的 passkey 行取 PRF，纯卡行不需要 PRF，任一满足条款即可解密（例如 board 的纯卡成员 2+3 可 0 PRF 解密）；含 passkey 人类的 v7 包用普通 `#quorumDecryptBtn` 只显示中性提示，不解密；无 passkey 的 v7 包正常解密；核心错误原样显示；替换 v7 包时按包含 version/packetId/policyId/完整 humans/完整 policy 的指纹重新渲染。普通“解密”面板会把 v7（含单人类 v7）转到该区；v5 单卡流程不变。**v6 阈值文件已在 v9.0.0 补齐完整网页 UI（k-of-n 卡片加密 + 通用 .pseal 导入/解密）；v8 策略流文件在网页中支持**：Prism Policy 卡片新增 `#policyFileInput`、`#policyFileRunBtn`（“加密所选文件为 v8 策略流”）、`#policyFileStatus`，复用同一组参与者行/策略 JSON/KDF，先经 `validatePrismPolicySetup` 校验策略（含 KDF 预算与按条款重复卡片保护）再触发 WebAuthn，仅为勾选行按顺序创建 passkey，固定 1 MiB 分块流式加密，下载 `<原文件名>.pseal`，不需要当前生效 Prism Card，不提供 v8 JSON/HTML 导出；状态显示 policyId、条款摘要、人类数、块数、容器字节数、KDF、passkey 标签/rpId、公开头部字节数。解密区新增 `#quorumPolicyFileInput`（接受 `.pseal`）：最多读取约 65,556 字节公开头，显示本地文件名（不显示加密标题）、`policyId`、条款与人类/Passkey 信息，按人类渲染行（`data-share-index`），只对已填写的 passkey 行请求 PRF，纯卡片条款 0 PRF 可解；含 passkey 人类时普通“用人类份额解密”只给中性提示，无 passkey 策略正常解密；解密流式读取并自动下载还原文件（明文不写入文本框）；导入 JSON/HTML 密文包会清除 v8 状态，导入 v8 会清空文本框和旧行；非法/非 v8 文件会清空状态并报错；文件面板把 v6 和 v8 `.pseal` 都提示转到人类气闸解密区。命令行对应 `node cli.js card generate ...`、`encrypt --format v5 --card-file ... [--passkey-file ...]`、`encrypt --format v7 --participant-file ... --policy-file ...`、`quorum-encrypt ...`、`encrypt-file --format v5|v6 ...`，以及 v8 的 `encrypt-file --format v8 --participant-file ... --policy-file ... --input-file ... --out ...` / `decrypt-file --credential-file ...`。
> - **诚实边界**：passkey PRF 增加的是“用户验证/凭证因子”，不是“证明唯一真人”，也不是活体检测；同步 passkey、被入侵的 authenticator/系统/浏览器/扩展、本地代理触发 WebAuthn 且用户批准、PRF/卡/口令泄露、被胁迫的人、被拍照的 Prism Card 都可能绕过这道门；k-of-n（含 v6 阈值文件）与 v7 条款仍假设所需份额由不同真人分别持有（同一人持有足够卡/passkey 即可满足某条款，passkey 人类只在被满足条款实际使用时才需 PRF）。v6 是单容器，不支持断点续传、轮换/迁移、批量或审计日志。v7 仅密文包：不支持 v7 文件/批量/迁移/轮换/断点续传；策略结构公开且受认证、`policyId` 不是签名/密钥校验器、没有策略签名/见证/审计日志（不记录是哪个条款解锁）、没有 NOT/否决/时间/顺序/加权阈值策略，去重保护按条款且不证明不同真人，**没有形式化证明或独立第三方审计（v1–v9）**。v8 策略流是单容器（不支持断点续传/随机定位），公开头 ≤64 KiB 暴露策略结构、标签、人类描述、包装份额、`policyId`/`fileId`、表面色和 `chunkSize`（文件名/标题/MIME/`createdAt` 加密），不支持 v8 密文包/导出页/批量/迁移/轮换/重包装；`rotate-file` 拒绝 v5/v6/v8；v6 阈值文件已由 v9.0.0 补齐网页 UI（k-of-n 卡片加密 + 通用 .pseal 导入/解密）；CLI 不能执行 WebAuthn，只接受 PRF JSON 文件/粘贴的 PRF（敏感因子）；任何独立审计、形式化证明、活体检测、attestation/认证器信任策略都还不存在。当前没有 attestation/认证器信任策略。
> - 普通内容默认使用 **v3**：Argon2id（19,456 KiB 内存、2 次迭代、1 并行度）或显式选择的 PBKDF2-SHA256 回退（默认 600,000 次）+ AES-GCM-256，并支持可选的**第四口令（passphrase）**。
> - 网页密钥区域提供可选的“共享口令”和 KDF 选择器；口令会用于单条、批量、解密和文件模式。**口令不写进密文公开信息**，忘记口令同样无法恢复内容。
> - **v1/v2 旧密文包仍可解密，但不要再拿旧格式加密新内容**。旧 v1 的公开指纹和混色会把三色密钥的搜索空间压缩到几千个候选；重要旧内容请在网页「轮换」页签或命令行 `node cli.js migrate --color ... --input-file 旧文件 --out 新文件` 迁移到 v3。
> - 网页提供「轮换」页签：可以把旧包升级为 v3，也可以更换三色密钥和/或口令（`rotate` / `rotate-file` 命令行同样支持）；v4/v5/v7 人类气闸/Prism Policy 密文包不受迁移/轮换支持，v5/v6/v8 文件也不支持 `rotate-file`。
> - 文件加解密默认使用 **v3 分块流式 `.pseal`**：网页与命令行均可处理最大 16 GiB（受 16,384 块上限与块大小约束，默认 1 MiB/块）；网页可选 v5 单共享人类气闸文件（Prism Card + 可选口令/passkey）；网页与命令行都支持 v6 k-of-n 阈值人类气闸文件（v9.0.0 补齐网页 UI：k-of-n 卡片加密 + 通用 `.pseal` 导入/解密）与 v8 Prism Policy 策略流文件（网页 Prism Policy 卡片加密 + 人类气闸解密区导入）；v7 是密文包格式，没有文件容器；旧 v2 文件（上限 64 MiB）仍可解密。
> - 命令行与旧版仍兼容；`--format v1` / `--format v2` 只用于兼容测试（v1 会打印警告）。所有写文件命令覆盖已有文件都需要显式 `--force`。
> - 发布签名与离线校验（Ed25519 + SHA-256 清单）仍可用；**尚未进行独立第三方安全审计**，签名只证明发布产物完整性，不代表密码学正确性认证。
>
> 详细密码设计与限制见 `docs/HUMAN-WALL.md`、`docs/CRYPTOGRAPHY.md`、`docs/SCHEMA.md`、`docs/THREAT_MODEL.md`、`SECURITY.md` 与 `docs/ANALYSIS-2027-01.md`。

<a id="section-1"></a>
## 1. 这份说明书适合谁

这份说明书专门写给以下用户：

- 完全没有编程基础的人
- 第一次接触 GitHub 项目的人
- 想把这个项目真正用起来的人
- 想一步步照着做，不想猜的人

你不需要理解代码，只要按顺序操作，就可以完成使用。

<a id="section-2"></a>
## 2. 先用一句话理解项目

这个项目是一个网页工具。你输入三组颜色代码（可再设置一个可选的第四口令），系统就把它们当成密码来加密文字（当前默认 v3 协议，Argon2id + AES-GCM-256）；以后只要再输入同样的三组颜色和口令，就可以解密看到原文。它还支持批量密文包、独立 HTML 页面、ZIP 打包、最大 16 GiB 的分块 `.pseal` 文件加解密，以及旧包迁移和密钥/口令轮换。

<a id="section-3"></a>
## 3. 你可以通过哪几种方式使用它

### 方式 A：直接打开已经发布好的网页

这是最适合新手的方式。

访问地址：

```text
https://sultansah.github.io/Three-Color-Encryption/
```

优点：

- 不需要安装开发环境
- 不需要会命令行
- 打开浏览器就能用

### 方式 B：在自己的电脑本地运行

适合以下情况：

- 你想离线使用
- 你想改界面或改文案
- 你想在上传 GitHub 前先本地测试

### 方式 C：把项目部署到你自己的 GitHub 仓库

适合以下情况：

- 你想拥有自己独立的项目地址
- 你想长期公开展示这个工具
- 你想把这个项目作为开源作品发布

<a id="section-4"></a>
## 4. 新手最推荐的上手顺序

如果你完全不懂技术，请按下面顺序来：

1. 先用方式 A 打开网页，体验一次完整加密和解密。
2. 确认你已经理解“原始三色就是密码”这件事。
3. 再决定是否需要本地运行。
4. 最后再考虑是否要上传到自己的 GitHub。

<a id="section-5"></a>
## 5. 使用前必须知道的 5 条规则

1. 你必须输入三组颜色，少一个都不行。
2. 三组颜色必须互不相同。
3. 三组颜色的顺序不重要。
4. 颜色内容必须完全一致，差一个字符都不行。
5. 如果你忘了原始三组颜色，别人和你自己都无法解密。

<a id="section-6"></a>
## 6. 快速体验：5 分钟完成第一次加密

这是零基础用户最建议先做的一次演练。

### 第一步：打开网页

在浏览器地址栏输入：

```text
https://sultansah.github.io/Three-Color-Encryption/
```

打开后，你会看到极简 Atelier 风格的加密工作台：顶部是标题与三步说明，下方是三色密钥栏和控制台；长技术说明默认折叠，点击即可展开。

### 第二步：准备三组颜色

第一次练习，你可以直接使用下面这三组：

- 颜色 A：`#FF0033`
- 颜色 B：`#00C853`
- 颜色 C：`#2979FF`

这三组颜色就是你的“密码”。

### 第三步：输入颜色

在左侧或上方的共享密钥区域中，把三组颜色分别填入对应输入框。

如果页面提供颜色选择器和文本框两种输入方式，你任选一种即可。建议新手直接复制颜色代码粘贴到文本框中，避免手选颜色时发生偏差。

### 第四步：选择“单条”页签

进入单条加密模式后：

1. 在标题框中输入一个标题，例如：`第一次测试`
2. 在正文框中输入一段文字，例如：`这是我用三原色密码生成的第一条加密内容。`
3. 点击生成按钮

### 第五步：查看输出结果

生成后，你通常会看到以下结果中的一种或多种：

- 一段 JSON 密文数据
- 一条状态提示
- 一个可下载的独立 HTML 页面

这说明加密已经成功。

### 第六步：验证你是否真的会用了

把刚生成的密文复制出来，然后切换到解密区域：

1. 把密文粘贴进去
2. 再次输入同样的三组颜色
3. 点击解密

如果页面正确显示你刚才写的原文，说明你已经真正学会最基础的使用方法。

<a id="section-7"></a>
## 7. 如何理解页面上的主要区域

虽然你不需要懂代码，但认识界面区域会让你更容易上手。

v9.1.0 起，页面顶部先出现极简顶栏、Hero 主视觉与“三步”说明，下方才是工作台（左侧紧凑“三色密钥”栏 + 右侧页签控制台）；页签顺序、控件 ID 与下方操作步骤保持不变；页签标签缩短为 单条 / 批量 / 解密 / 文件 / 轮换 / 人类气闸，错误提示中的面板名也同步为短名。长技术说明默认收纳在各面板的折叠条（`<details class="spec-details">`）中，点击即可展开查看；`SECURITY.md` 与 `docs/` 仍保留完整说明。

### 7.1 共享密钥区域

作用：

- 输入三组原始颜色
- 预览混合色
- 设置可选的共享口令（第四口令）
- 选择 KDF：Argon2id（默认、推荐）或 PBKDF2-SHA256 回退
- 查看当前颜色组合产生的三进制骨架（仅本地预览；v2/v3 密文包不公开旧版 `triFingerprint`）

你可以把这里理解为整个系统的“密码区域”。

### 7.2 单条加密区域

作用：

- 加密一条内容
- 生成单个密文包
- 导出单个 HTML 页面

适合：

- 单条通知
- 一份摘要
- 一段秘密说明

### 7.3 批量处理区域

作用：

- 一次加密多条内容
- 导出批量 JSON
- 导出多份 HTML 页面
- 下载 ZIP 压缩包

适合：

- 一批消息
- 一组不同标题的内容
- 需要统一打包分发的材料

### 7.4 解密区域（页签「解密」）

作用：

- 解密单条 JSON 密文
- 解密批量 JSON 容器
- 导入 HTML 文件后解密
- 自动识别 v4/v5 单卡、v4/v5 多人类阈值包与 v7 Prism Policy 包；**v4/v5 多人类阈值包与所有 v7 包（含单人类 v7）**会转到“人类气闸”的阈值/策略解密区；v5 单卡包仍留在本面板；v6 阈值流与 v8 策略流 `.pseal` 文件均不在本面板处理，请在“人类气闸 / 多人类阈值 / Prism Policy 解密”区用“导入 v6 阈值流 / v8 策略流 .pseal 文件”解密

适合：

- 验证自己生成的内容
- 查看别人发给你的导出页面或密文包

### 7.5 文件区域（页签「文件」；v3 流式 / v5 单共享人类气闸；v6 阈值流与 v8 策略流在人类气闸区）

作用：

- 选择本地文件并加密下载为 `.pseal`（v3 上限 16 GiB，默认 1 MiB 分块；浏览器按块读取，不会一次性读入整个文件）
- 选择 `.pseal` 文件并输入三色密钥（以及口令，如需要）解密下载原文件；自动识别 v3、v5 与旧 v2 容器；v6 阈值文件与 v8 策略流 `.pseal` 都会被明确提示转到“人类气闸 / 多人类阈值 / Prism Policy 解密”区用通用 `#quorumPolicyFileInput` 导入解密
- 网页的 v5 文件流程支持单个共享的人类气闸：需要 Prism Card，可选口令和可选 passkey；文件头包含 gate v2（含 passkey 描述）但没有文件名，文件名/类型/标题/时间都在加密元数据记录中
- v5 文件只支持单个人类份额（threshold=1, total=1）；`rotate-file` 不支持 v5、v6 和 v8（需要先用 `decrypt-file` 解密，再用 `encrypt-file --format v5|v6|v8` 重新加密；v8 需保持相同参与者与策略）
- **v6 阈值文件不经过「文件」面板**：网页在“人类气闸”页签的 k-of-n 卡片用 `#quorumFileInput` / `#quorumFileRunBtn`（“加密所选文件为 v6 阈值流”）/ `#quorumFileStatus` 创建 v6 文件（至少 2 位完整参与者、阈值 1..count、固定 1 MiB 分块、metadata title 取文件名、先 `validateQuorumFileSetup` 校验再触发 WebAuthn、仅勾选行创建 passkey、无需当前 Prism Card、无 v6 JSON/HTML 导出）；解密在“人类气闸 / 多人类阈值 / Prism Policy 解密”区用通用 `#quorumPolicyFileInput`（“导入 v6 阈值流 / v8 策略流 .pseal 文件”，只读 ≤65,556 字节公开头、按魔数分派）导入，填写至少 k 份完整份额后解密并自动下载还原文件（明文不写入文本框；含 passkey 份额时普通按钮只给中性提示，纯卡 k 份 0 次 PRF）。v6 是单容器，不支持断点续传/轮换/迁移/批量/导出页；`rotate-file` 拒绝 v5/v6/v8。命令行用法见 `node cli.js help` 或 `skills/three-color-encryption-agent/references/cli-workflows.md`。
- **v7 是密文包格式，不是文件格式**：文件区域没有 v7 选项，`encrypt-file --format v7` 会被拒绝；v7 Prism Policy 在“人类气闸”页签的 Prism Policy 卡片中生成，通过阈值/策略解密区或 v7 导出页解密。
- **v8 是文件格式，不是密文包格式**：文件面板不提供 v8 加密/解密，`encrypt --format v8`/`batch --format v8`/`decrypt --format v8` 会被拒绝；v8 加密在“人类气闸 / Prism Policy”卡片的文件区（`#policyFileInput` + `#policyFileRunBtn`“加密所选文件为 v8 策略流”+ `#policyFileStatus`，固定 1 MiB 分块、最多 16 GiB / 16,384 块、下载 `<原文件名>.pseal`、不提供 JSON/HTML 导出），解密在“多人类阈值 / Prism Policy 解密”区用通用 `#quorumPolicyFileInput`（“导入 v6 阈值流 / v8 策略流 .pseal 文件”；只读公开头 ≤64 KiB；填写任一条款所需人类行后流式解密并自动下载原文件）。v8 没有生效的 Prism Card 要求（用每行手动卡码），仅对勾选的 passkey 行在加密时按顺序创建 passkey、解密时仅对已填写的 passkey 行请求 PRF；纯卡片条款 0 PRF 可解。
- 旧 v2 `.pseal` 文件上限 64 MiB，仍可解密

适合：

- 单个 PDF、图片、压缩包或资料文件
- 需要把文件名也隐藏起来的场景
- 命令行 `encrypt-file` / `decrypt-file` 的图形界面替代

### 7.6 轮换区域（页签「轮换」；v3 新增）

作用：

- 把 v1/v2/v3 单条、批量或导出 HTML 迁移/重建为 v3
- 勾选“更换三色密钥”后填写新的三色密钥，把密文从旧三色 + 旧口令轮换到新三色 + 新口令
- 不勾选“更换三色密钥”时保持三色不变，可只更换口令（新口令留空则沿用共享口令）
- 单条可下载 JSON / HTML；批量可下载 JSON（多分片时为数组）或包含全部页面与信封的 ZIP
- 多分片下载的 JSON 数组也可以直接粘贴回解密、迁移或轮换，系统会逐个封套校验 MAC；不要拆成裸的 v3 packet 数组

适合：

- 旧 v1/v2 内容升级到 v3
- 怀疑三色密钥或口令泄露时的轮换
- 在网页里完成原先只能命令行完成的迁移/轮换操作

### 7.7 人类气闸 / Prism Card / Prism Policy 区域（v4/v5/v6/v7/v8）

作用：

- **生成 Prism Card**：填写标签后生成一张 160-bit 随机卡码（`PSPC1-…`）的离线卡，可下载可打印 HTML（带二维码、卡码、12 个色块/符号校验）和卡片 JSON。
- **导入 Prism Card**：粘贴/输入卡码、导入卡片 JSON/HTML/文本文件，或使用本地摄像头扫描二维码。摄像头画面只在本地处理，不上传；没有摄像头时手动输入卡码即可。
- **单卡人类气闸（v4）**：在「单条」页签勾选“人类气闸（Prism Card · 可选 Passkey）”，使用当前三色 + 共享口令 + 当前卡生成 v4 密文；解密时需要同一张卡。
- **单卡人类气闸（v5，UI 中需勾选 passkey）**：在「单条」页签同时勾选“人类气闸”和“v5 Passkey PRF 用户验证”时生成 v5 单条；不勾 passkey 时生成的是 v4 单条。浏览器用 `navigator.credentials.create`/`get` 和 PRF 扩展创建/使用 passkey，要求用户手势与用户验证（PIN/生物识别），并把 32 字节 PRF 交给共享核心；密文只保存描述 `{credentialId, salt, rpId}`。解密 v5 passkey 包时，在“解密”面板加载对应 Prism Card、输入三色和口令（如需），再点击“使用 Passkey 验证并解密”；页面会用保存的 credentialId/salt/rpId 重新调用 WebAuthn，并要求 `rpId` 等于当前主机名。请在 `localhost` 或 HTTPS 下使用（`127.0.0.1` 会被 WebAuthn 拒绝）；不支持 PRF 的 authenticator 会明确失败。v5 非 passkey（仅卡）单条可在 CLI/core 创建，UI 解密面板也能用卡+口令解密；其导出页面按一般 v5 页面处理。可以把 passkey JSON（`{credentialId, salt, rpId, prf}`）下载给 CLI 使用；该文件是敏感秘密。
- **多人类阈值（k-of-n，网页支持 v4 与 v5 密文包）**：网页添加 2–16 位完整参与者，每人填写自己的标签、三色、可选口令、Prism Card 码，并可勾选行内“Passkey PRF 用户验证（v5）”（`.quorum-participant-passkey`，默认不勾）；设置至少需要 k 人（例如 2/3），任何 k 份有效份额可解。**任一参与者勾选 Passkey 时**，点击“生成 v4/v5 阈值密文包”（`#quorumRunBtn`）会按勾选顺序为每人注册一枚新的 WebAuthn passkey（create+get，PRF 扩展，用户手势，`userVerification: "required"`，`localhost`/HTTPS），生成 **v5 阈值密文包**（`encryptQuorumPacketV5`）；未勾选者可作纯卡片份额，因此可混合有/无 passkey 参与者。**全部不勾选**时仍生成 **v4 阈值密文包**（`encryptQuorumPacket`）。v4 与 v5 都支持 JSON 和独立 HTML 下载（v5 HTML 仍按 v5 导出页规则要求手动粘贴 PRF）。**v5 阈值 UI 不提供 passkey JSON 下载**：PRF 只用于本次加密并留在页面内存。只勾 Passkey 却缺三色/卡码的行会被判为不完整并报错。v5 某份 passkey 份额只有在它属于实际使用的 k 份时才需要 PRF（若另外 k 份有效份额足够，可以不带 PRF）；若希望强制使用某份 passkey，请把阈值设为 k=n，或改用下方 **Prism Policy** 卡片定义需要该成员/该 passkey 的条款（OR 阈值条款）。
- **多人类阈值解密（v4 或 v5）**：粘贴/导入 v4 或 v5 多人类阈值包及导出 HTML，点击“解析密文包”，按份额填写至少 k 行（三色必填，口令/卡码按该份额要求填写）后解密。v4 和不含 passkey 份额的 v5 包使用“用人类份额解密”（`#quorumDecryptBtn`）。若加载的是含 passkey 份额的 v5 包，界面显示“使用 Passkey PRF 验证并解密”（`#quorumPasskeyDecryptBtn`）和提示（`#quorumPasskeyDecryptNote`）；该按钮只对已填写且份额带 passkey 描述符的行逐个调用 `acquirePasskeyPrf()`（校验 `rpId` 等于当前主机名，来源不匹配会明确报错并在行内标红），已填写的纯卡行不取 passkey；任意 k 份有效份额即可解密——**只填 k 份纯卡份额也可在不取任何 PRF 的情况下解密**。passkey 份额行带 `data-passkey-required="true"`/`.quorum-passkey-share`，行头显示“需要 Passkey PRF”，`.quorum-share-passkey-note` 显示 credentialId/rpId。对含 passkey 份额的 v5 包，普通“用人类份额解密”按钮只显示中性提示、不会实际解密。普通“解密”面板会把 v4/v5 多人类阈值包转到该阈值解密区；v5 单卡包仍留在解密面板。- **v6 阈值流文件（Quorum Stream，v9.0.0 网页支持）**：**加密**：在 k-of-n 阈值卡片中保持同一组参与者行与阈值 `k`（至少 2 位完整参与者，threshold 1..人数），在 `#quorumFileInput` 选择任意文件，点击 `#quorumFileRunBtn`（“加密所选文件为 v6 阈值流”）。网页先调用 `validateQuorumFileSetup`（参与者三色/卡片/口令/KDF、聚合 KDF 预算、threshold>1 重复 Prism Card/相同因子保护、chunkSize 64 KiB–4 MiB 默认 1 MiB），校验失败先于任何 WebAuthn 返回；勾选 Passkey 的行按顺序创建新 passkey，未勾选行为纯卡；固定 1 MiB 分块读取（工作台固定 1 MiB；CLI/core 与核心 API 支持 64 KiB–4 MiB，默认 1 MiB）；metadata 的 `title` 取所选文件名；下载经 `sanitizeFilename` 的 `<原文件名>.pseal`；不需要当前生效的 Prism Card；**无 v6 JSON/HTML 导出**。`#quorumFileStatus` 显示 v6、阈值/总数、分块数、KDF、passkey 信息、元数据已加密与下载文件名。**解密**：在“多人类阈值 / Prism Policy 解密”区用通用 `#quorumPolicyFileInput`（“导入 v6 阈值流 / v8 策略流 .pseal 文件”）选择 `.pseal`；网页只读最多 65,556 字节（16 魔数+4 长度+≤64 KiB 公开头），按魔数分派 `PRISMSEALFILEv6` → `parseFileHeaderV6` + gate 份额行，`PRISMSEALFILEv8` → v8 流程，其它文件明确报错并提示 v3/v5 去“文件”面板。v6 元数据显示 v6、阈值/总数、本地文件名、`fileId`、份额标签、passkey 信息、公开头字节数与“元数据已加密”，**不显示仍加密的标题**；份额行显示“份额 x / n”、口令/Passkey 需求与 credentialId/rpId 说明（来源不匹配标红）。填写至少 k 行后：含 passkey 份额时点“使用 Passkey PRF 验证并解密”（只对已填写的 passkey 行请求 PRF；任意 k 份有效份额可解，k 份纯卡行 0 次 PRF），无 passkey 时点“用人类份额解密”（含 passkey 时普通按钮只给中性提示）。解密用 `createFileDecryptorV6(header, null, {credentials})` 流式读取元数据与数据记录（meta 16..16 KiB+16、data 16..chunkSize+16、final/trailing/no-final、1..16,384 块、≤16 GiB），校验元数据后自动下载还原文件，`#quorumDecryptOutput` 保持为空，核心错误原样显示。输入在解密期间锁定；快照在 WebAuthn 后重新校验；替换文件重绘行/元数据；非法/非 v6/v8 文件清空行/按钮；导入 v6/v8 文件清空文本框/旧密文包行/输出；导入/粘贴/解析 JSON/HTML 包清除 v6/v8 状态；`解析密文包` 在文本框为空时保留已载入的 v6/v8 文件与行。全部人类气闸加密流程共享忙碌/来源锁并互斥。**v6 限制**：单容器、不可断点续传/随机定位、无导出页/批量/迁移/轮换/重包装/`rotate-file`；`rotate-file` 拒绝 v5/v6/v8；网页会缓冲分块用于 Blob 下载，大文件受浏览器内存限制。
- **Prism Policy 棱镜条款（v7，仅密文包）**：在“人类气闸”页签的 **Prism Policy** 卡片中编辑 `#policyText`（预填 2 人类单条款示例；示例策略见下表/说明），可点“按当前参与者生成模板”（`#policyTemplateBtn`，仅按当前完整参与者数与当前 k 生成单条款模板，不加密、不改变输出），再点“生成 v7 棱镜条款密文包”（`#policyRunBtn`）生成到 `#policyOutput`（只读 JSON），并可用“下载 v7 JSON”（`#policyDownloadJsonBtn`）/“下载 v7 独立 HTML 页面”（`#policyDownloadHtmlBtn`）保存。它复用阈值区的页面标题、待加密内容、参与者行（标签、三色、可选口令、Prism Card 码、行内 Passkey 勾选框）和 KDF 选择器；`#quorumThreshold` 只用于生成模板。至少 1 位完整参与者（建议 2 位以上），空行跳过、不完整行报错；策略 JSON 在**任何 WebAuthn 之前**经 `validatePrismPolicy` 校验；只有被勾选 Passkey 的参与者才按顺序注册新 passkey（`createPasskeyPrf`）；**不需要当前生效的 Prism Card**（每行使用自己手动的卡码）；忙碌时禁用模板/生成/下载/添加参与者并恢复；状态显示 v7/policyId/条款摘要/人类数/KDF/passkey 标签/rpId；**不提供 v7 passkey JSON 下载**（PRF 只用于当次加密、留在页面内存）。策略规则：条款 1–8 个；`id` 1–32 字符 `[A-Za-z0-9][A-Za-z0-9_-]*` 且唯一；`label` 可省略（默认 id）、≤64 字符、无控制字符；`members` 为 1..人类总数内互不相同的人类索引（数组顺序决定 Shamir 位置）；`threshold` 1..成员数；总条款-成员槽位 ≤64；每位人类 1..N 至少被引用一次。`board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]` 表示任一满足门槛的条款即可解锁；`Alice AND (Bob OR Carol)` 要写成两个条款 `[Alice,Bob]` 与 `[Alice,Carol]`。重复因子检查**按条款**应用于 threshold>1 的条款成员（同一卡秘密/相同因子材料在 threshold>1 条款内被拒绝；threshold=1 条款允许重复；不同卡共享三色/口令允许；不同条款可复用卡，只要不同时出现在某个 threshold>1 条款中）。任何满足门槛的条款解锁同一份明文；不同条款份额不能混用；passkey 人类只在被满足条款实际使用其份额时才需要 PRF（例如 board 的纯卡成员 2+3 可 0 PRF 解密）。
- **Prism Policy 解密（v7）**：在“多人类阈值 / Prism Policy 解密”区粘贴/导入 v7 包 JSON 或 v7 导出 HTML，点击“解析密文包”后按人类逐行填写（`data-share-index` = 人类索引，行头“Human x / N”），显示“any one clause unlocks”与条款摘要（标签/阈值/成员标签）、passkey 人类描述提示（`.quorum-share-passkey-note`/`data-passkey-required`/`.quorum-passkey-share`，来源不匹配标红）；有 passkey 人类时显示 `#quorumPasskeyDecryptBtn`/`#quorumPasskeyDecryptNote`，按钮只对已填写的 passkey 行取 PRF，纯卡行不需要 PRF，任一满足条款即可解密；含 passkey 人类的 v7 包用普通“用人类份额解密”按钮只显示中性提示、不会解密；无 passkey 的 v7 包可正常解密；核心错误（缺卡/缺口令/缺 passkey/条款未满足/载荷失败）原样显示。替换 v7 包时按 version/packetId/policyId/完整 humans/完整 policy 的指纹重新渲染，避免旧行混入。普通“解密”面板会把所有 v7 包（含单人类 v7）转到该区；v5 单卡流程不变。**v7 导出页**顶部显示条款摘要、策略统计、`policyId`、`packetId`、混合色、`createdAt`，按人类显示颜色/口令/Prism Card 码/passkey 人类的 `.share-prf` 输入框，页面自包含、不加载外部资源、不能调用 WebAuthn（passkey 人类需粘贴从匹配来源/CLI 取得的 PRF），不内嵌卡码/口令/明文/PRF，标签与描述符已转义并有 XSS 测试。**策略结构（条款 id/标签/阈值/成员）、人类标签、KDF 参数、口令模式、passkey 描述、`policyId`、`packetId`、标题、`createdAt` 都是公开且受认证的**；`policyId` 是公开标识符并绑定在 AAD 中（只校验 16 位十六进制格式、不同步重算），不是策略签名/密钥校验器。没有 NOT/否决/时间/顺序/加权策略，没有隐藏策略结构，没有策略签名/见证/审计日志，没有形式化证明或独立第三方审计（v1–v9）。
- **v5 单共享文件**：文件区域勾选“v5 人类气闸（使用当前 Prism Card）”可创建 v5 单共享文件（Prism Card 必选，可选口令）；再勾选“Passkey PRF 用户验证”会创建新 passkey 并绑定到文件，同时可下载含秘密的 passkey JSON（仅 CLI 互操作）。解密时自动识别 v5 并需要匹配的卡、口令（如需）和 passkey 验证（如需）。
- **Prism Policy 卡片（v7）**：位于“人类气闸”页签，含 `#policyText`（策略 JSON）、`#policyTemplateBtn`（按当前参与者生成模板）、`#policyRunBtn`（生成 v7 棱镜条款密文包）、`#policyStatus`、`#policyOutput`（只读 JSON）、`#policyDownloadJsonBtn`、`#policyDownloadHtmlBtn`。它复用阈值区的标题/正文/参与者行与 KDF 选择器，`#quorumThreshold` 仅用于模板；需要至少 1 位完整参与者（建议 2 位以上）；策略先校验再触发 WebAuthn；只有勾选 Passkey 的行才注册新 passkey；**不需要“当前生效”的 Prism Card**（每行使用自己的卡码）；不提供 v7 passkey JSON 下载。策略规则、v7 包结构、`policyId`、解密语义与诚实边界见本节上方的“Prism Policy 棱镜条款（v7）”与“Prism Policy 解密（v7）”两条，以及 `docs/HUMAN-WALL.md`、`docs/SCHEMA.md`。
- **v8 Prism Policy Stream 文件加密（Prism Policy 卡片）**：`#policyFileInput` 选择任意要保护的文件（1 MiB 分块，上限 16 GiB / 16,384 块）；点击 `#policyFileRunBtn`（“加密所选文件为 v8 策略流”）使用上方同一组参与者行、策略 JSON 和 KDF 选择器。至少 1 位完整参与者（建议 2 位以上），空行跳过、不完整行报错。策略先用 `validatePrismPolicySetup` 校验（含 KDF 预算与按条款重复 Prism Card 保护）**再触发任何 WebAuthn**；只有勾选 Passkey 的行按顺序创建新 passkey（`createPasskeyPrf`）；固定 1 MiB 分块读取并流式加密，下载经 `sanitizeFilename` 处理的 `<原文件名>.pseal`；不读取“当前生效”的 Prism Card（每行使用自己的卡码）；**不提供 v8 JSON/HTML 导出，也不提供 v8 passkey JSON 下载**（PRF 只留在页面内存）。`#policyFileStatus` 显示成功/失败、policyId、条款摘要、人类数、块数、原文件大小、容器字节数、KDF、passkey 标签/rpId 与公开头 JSON 字节数（≤64 KiB，不含文件名/标题/MIME）。v8 元数据（filename/title/MIME/createdAt，其中 title 取所选文件名）加密在第一条记录中（≤16 KiB）。
- **v8 Prism Policy Stream 文件解密（多人类阈值 / Prism Policy 解密区）**：用 `#quorumPolicyFileInput` 选择 `.pseal` 文件（`accept=".pseal"`，也可从文件面板被提示转来）。网页只读取最多约 65,556 字节（16 字节魔数 + 4 字节长度 + ≤64 KiB 公开头 JSON）并调用 `parseFileHeaderV8`；成功后清空文本框/旧行，按人类渲染行（`data-share-index` = `human.index`，行头“Human x / N”，显示口令/Passkey 需求与 credentialId/rpId 说明），元数据区显示“any one clause unlocks”与条款摘要/详情（标签、门槛、成员标签）、人类标签、passkey 信息、公开头字节数，以及**本地所选文件名**（不显示仍加密的标题）；policyId/条款/人类信息可与 v7 一样用于核对，但 v8 的 metadata title 不显示。填写任意一个条款所需的完整人类行后：含 passkey 人类时点击“使用 Passkey PRF 验证并解密”（只对已填写的 passkey 行请求 PRF；纯卡片行满足条款时 0 次 PRF），无 passkey 人类时点击“用人类份额解密”；含 passkey 人类时普通按钮只给中性提示、不会解密。解密用 `createFileDecryptorV8` 验证份额并恢复 CEK，再流式读取元数据与数据块、自动下载还原文件（`metadata.filename`；明文文本框保持为空）。缺少卡/口令/Passkey 或没有任何条款满足时显示核心原始错误；成功状态显示 policyId、条款数、人类数、块数/字节数、提交行数、PRF 验证数（0 或 1+）与下载文件名。头部非法/非 v8 文件会清空旧状态并明确报错；导入 v4/v5/v7 密文包/HTML 或编辑文本框会清除已加载 v8 状态，导入 v8 会清空文本框与旧行；替换 v8 文件（指纹含版本/`fileId`/`policyId`/完整 humans/policy/salt/iv/chunkSize 与本地文件名/大小/mtime）会重新渲染新行与元数据。v6 阈值文件由同一通用 `#quorumPolicyFileInput` 导入并支持网页解密（见 v6 阈值流文件条目）。
- **边界**：当 threshold > 1 时，v4/v5/v6 阈值创建会拒绝重复的 Prism Card 秘密或完全相同的因子材料（避免重复参与者文件/卡把 k-of-n 静默降为单人因子；threshold 1 仍允许重复，不同卡可共享三色/口令）；**v7/v8** 将同一检查**按条款**应用于 threshold>1 的条款成员（threshold=1 条款可重复；不同卡共享三色/口令允许；不同条款可复用卡，只要不同时出现在 threshold>1 条款中），该检查不证明不同真人。v4 没有文件容器；v5 只增加单共享文件；v6 是独立的 k-of-n 阈值文件格式（v9.0.0 已补齐完整网页 UI：k-of-n 卡片加密 + 通用 `.pseal` 导入/解密；文件面板不处理，重定向到人类气闸区；网页按块缓冲到 Blob 下载）；v7 仅密文包（有自包含 v7 导出页与网页编辑器/解密，但没有 v7 文件/批量/迁移/轮换/断点续传）；v8 仅文件（Prism Policy 流式 `.pseal`，公开头 ≤64 KiB、元数据 ≤16 KiB 加密、数据 ≤16 GiB / 16,384 块 / 块 64 KiB–4 MiB，支持网页策略流加密与人类气闸策略流解密，没有 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传/随机定位）。批量、`migrate`、`rotate` 仍使用 v3 并拒绝 v4/v5/v7 密文包；`rotate-file` 拒绝 v5、v6 和 v8。Prism Card 是离线持有因子，passkey 增加用户验证/凭证因子，但两者都不是“绝对无法被 AI 破解”的数学证明；k-of-n 与 v7/v8 条款仍是份额阈值而非不同真人的证明；任何已满足的条款都会解锁；同一人类凑齐某条款所需卡/passkey 即可满足该条款；策略结构/标签/人类描述/包装份额与 `policyId`（v7 还有标题/createdAt）公开且受认证、`policyId` 不是签名/密钥校验器、没有策略签名/见证/审计日志、没有 NOT/否决/时间/顺序/加权/隐藏策略结构、没有形式化证明或独立第三方审计（v1–v9）；不要把它们和三色/口令/PRF 放在一起。v6 阈值文件已在网页 UI 中支持（见上）。

<a id="section-8"></a>
## 8. 单条加密的完整操作步骤

下面是最详细的操作说明。

### 第 1 步：输入三组颜色

输入你的三色密码，例如：

- `#FF0033`
- `#00C853`
- `#2979FF`

如需要更强的保护，可在共享密钥区域填写可选的“共享口令”，并在 KDF 中选择 Argon2id（默认、推荐）或 PBKDF2-SHA256 回退。口令不是必填项；留空表示不使用第四口令。

### 第 2 步：填写标题

标题不是密码，只是方便你识别内容。你可以写：

- 合同摘要
- 团队通知
- 私密备注
- 版本说明

### 第 3 步：填写正文

在正文框中输入你要保护的内容。

示例：

```text
明天下午 3 点在会议室 A 进行内部评审，请携带最新版本资料。
```

### 第 4 步：点击加密

系统会自动：

- 规范化三组颜色
- 去除顺序影响
- 生成三进制骨架
- 用 Argon2id（或你选择的 PBKDF2 回退）派生加密密钥
- 生成密文包

### 第 5 步：保存结果

你可以根据需要选择以下任意一种保存方式：

- 复制 JSON 密文包
- 下载独立 HTML 页面
- 复制三进制骨架作为内部标识

### 第 6 步：确认是否成功

成功后，一般会看到状态提示和输出内容区域发生变化。如果没有任何输出，请重新检查三组颜色是否都填写完整；如果设置了口令，请确认加密和解密时使用的是同一个口令。

<a id="section-9"></a>
## 9. 如何解密单条密文

### 方法一：粘贴 JSON 解密

1. 打开工具网页
2. 输入原始三组颜色
3. 如果密文使用了口令，在共享密钥区域填写同一个口令
4. 进入解密区域
5. 把 JSON 密文粘贴进去
6. 点击解密按钮
7. 查看输出结果

### 方法二：导入 HTML 文件解密

1. 打开工具网页
2. 输入原始三组颜色
3. 如果密文使用了口令，在共享密钥区域填写同一个口令
4. 在解密区域点击文件导入
5. 选择别人发给你的 `.html` 文件
6. 点击解密按钮

如果颜色和口令（如需要）正确，页面就会显示原文内容。v4 密文需要 Prism Card；v5 单条 passkey 密文还需要在解密面板点击“使用 Passkey 验证并解密”（启用 passkey 的份额）；v5 无 passkey 单条包只需卡+口令；v4/v5 多人类阈值包会转到“人类气闸”的阈值/策略解密区（v5 含 passkey 份额时用“使用 Passkey PRF 验证并解密”，纯卡份额满足 k 份时可不取 PRF）；**v7 Prism Policy 包（含单人类 v7）也会转到该区**（按人类行填写，任一满足门槛的条款即可解锁；含 passkey 人类时用“使用 Passkey PRF 验证并解密”，纯卡条款可 0 PRF 解密；具体见 7.7）；v7 导出 HTML 页面和 JSON 包都可粘贴/导入。v6 阈值文件与 v8 策略流都由人类气闸解密区的通用 `#quorumPolicyFileInput` 导入处理（文件面板会提示转交）。旧 v1/v2 内容会显示迁移提示，建议用“迁移 / 轮换”升级为 v3。

<a id="section-10"></a>
## 10. 批量处理的完整操作步骤

批量模式适合一次性处理很多条内容。

### 第 1 步：输入三组颜色

仍然先输入同一组三色密码；如果希望批量内容使用第四口令，也在此处填写同一个共享口令并选择 KDF。

### 第 2 步：填写标题前缀

标题前缀会在系统自动生成标题时使用。

例如你可以填写：

- 项目通知
- 培训资料
- 内部备忘

### 第 3 步：按行输入内容

批量模式通常支持以下格式：

- `标题 | 内容`
- `标题 :: 内容`
- `只有内容`

示例：

```text
会议通知 | 明天上午 10 点在 2 号会议室集合
发版提醒 | 本周五晚上 8 点执行发布
这是一条没有单独标题的内容
```

### 第 4 步：点击批量生成

系统会把每一行都当成一条独立内容，并分别加密。

### 第 5 步：查看批量结果

你通常会看到：

- 批量项目数量
- 批量容器版本
- 公开包 ID / 批次 ID 摘要
- 批量 JSON 输出

> 批量 v3 最多 20 条，并受 KDF 工作量预算限制；如果旧 v1/v2 大批次超过 v3 限制，迁移/轮换会自动拆成多个 v3 信封（标题带 `Part N`）。

### 第 6 步：选择导出方式

批量模式常见导出方式如下：

- 下载批量 JSON
- 导出多个 HTML 页面
- 下载 ZIP 压缩包
- 复制批量输出结果

<a id="section-11"></a>
## 11. 什么是 ZIP 批量导出，什么时候用

如果你一次性生成了很多条密文，最方便的保存方式通常就是 ZIP。

ZIP 包里通常会包含：

- 批量 JSON 文件
- 每一条内容对应的 HTML 页面

适合以下场景：

- 一次性发给别人一整组材料
- 给自己做归档备份
- 用于项目交接
- 上传到其他文件系统保存

<a id="section-12"></a>
## 12. 导出的 HTML 页面怎么用

导出的 HTML 页面是“自带解密界面”的单文件页面。

它的特点是：

- 不依赖额外资源就能打开
- 可直接发给别人
- 适合单独存档
- 适合离线查看

使用方法：

1. 双击打开 HTML 文件，或把它拖进浏览器
2. 输入原始三组颜色
3. 如果页面提示该 v3 密文需要口令，在口令框中输入口令
4. 点击页面里的解密按钮
5. 查看原文

> **注意**：如果你打开的是 1.x 时期生成的旧页面，页面会显示 legacy v1 提示。旧页面的公开元数据可能泄露三色密钥的搜索线索，重要内容请用命令行 `node cli.js migrate --color ... --input-file 旧页面.html --out 新文件.json --html-out 新页面.html` 重新加密为 v3，并把旧页面当作已暴露处理。2.x 页面会显示迁移到 v3 的提示。v3 页面内嵌了 Argon2id 运行时，因此文件体积更大（约 130 KB 运行时），但仍是单文件、无外部依赖。
>
> **v4/v5 导出页面**：v4 页面按份额显示三色、可选口令和 Prism Card 码；v5 页面在 passkey 份额上还会显示 `share-prf` 输入框，并要求粘贴 32 字节 base64 PRF。由于 passkey 绑定来源域名，导出的 HTML 页面无法直接调用 WebAuthn：请先在创建该 passkey 的来源（通常是 PrismSeal 工作台）解锁并获取 PRF，或通过 CLI/其他工具取得 PRF 后再粘贴。PRF 输入是敏感秘密，请只在可信页面上离线处理；页面不会内嵌 Prism Card 码、口令、明文或 PRF 输出。
>
> **v7 Prism Policy 导出页面**：自包含页面，顶部显示条款摘要（`label (id): threshold of members humans — member labels`）、策略统计、`policyId`、`packetId`、混合色和 `createdAt`；按人类显示输入区（三色、需要时的口令、Prism Card 码、passkey 人类的 `.share-prf` 手动 PRF 输入框），处理逻辑在本地调用 `decryptPacketV7`。导出页不能直接调用 WebAuthn（passkey 绑定来源/RP ID），passkey 人类需要粘贴从匹配来源工作台或 CLI/其他工具取得的 32 字节 base64 PRF；页面不会内嵌 Prism Card 码、口令、明文或 PRF 输出；标题、人类/条款标签与描述符均已转义（有 XSS 测试）；缺失/错误因子或没有条款满足时会在页面本地提示。**v6 没有导出页格式**（v6 只提供 `.pseal` 阈值文件，网页人类气闸解密区/CLI/core 均可处理）。

<a id="section-13"></a>
## 13. 如果你要把项目放到自己电脑上使用

下面是本地运行的详细步骤。即使你没有开发经验，也可以照着来。

### 第一步：安装 Node.js

1. 打开浏览器
2. 访问 [https://nodejs.org/](https://nodejs.org/)
3. 下载 LTS 版本
4. 安装时一路点击“下一步”

安装完成后，你的电脑就具备运行本项目本地服务的基础条件。

### 第二步：获取项目文件

如果你已经有完整项目文件夹，请确认它位于：

```text
D:\GitHub\Three-Color-Encryption
```

如果没有，你可以从 GitHub 下载 ZIP 压缩包并解压到任意位置。

### 第三步：打开终端

在 Windows 中你可以这样做：

1. 打开项目文件夹
2. 在空白处按住 `Shift`
3. 点击鼠标右键
4. 选择“在此处打开 PowerShell 窗口”或“在终端中打开”

### 第四步：进入项目目录

输入：

```powershell
cd D:\GitHub\Three-Color-Encryption
```

然后按回车。

### 第五步：运行校验

输入：

```powershell
npm run validate
```

如果看到 `Validation passed.`，说明项目核心文件完整且基本可用。

### 第六步：启动本地预览

输入：

```powershell
npm run dev
```

终端里一般会显示一个本地地址，例如：

```text
http://localhost:4173
```

把这个地址复制到浏览器中打开，就能在本地使用项目。

<a id="section-14"></a>
## 14. 如果你要发布到自己的 GitHub Pages

这是给完全新手准备的超简步骤。

### 第一步：注册 GitHub 账号

如果你还没有 GitHub 账号，先去 [https://github.com/](https://github.com/) 注册一个。

### 第二步：创建仓库

1. 登录 GitHub
2. 点击右上角 `+`
3. 选择 `New repository`
4. 仓库名称填入你想使用的名称
5. 点击创建

### 第三步：上传项目文件

如果你不会用 Git 命令行，也可以直接用网页上传：

1. 进入你刚创建的仓库
2. 点击 `uploading an existing file`
3. 把 `D:\GitHub\Three-Color-Encryption` 里的全部文件拖进去
4. 提交上传

### 第四步：启用 GitHub Pages

仓库上传完成后：

1. 打开仓库页面
2. 点击 `Settings`
3. 找到 `Pages`
4. 选择使用 GitHub Actions 部署
5. 等待工作流自动运行完成

部署成功后，你会得到一个公开网址，通常格式类似：

```text
https://你的用户名.github.io/你的仓库名/
```

<a id="section-15"></a>
## 15. 使用时最容易犯的错误

### 错误一：三组颜色里有两个相同

解决方法：

确保三组颜色互不重复。

### 错误二：解密时颜色输错了一个字符

解决方法：

不要凭感觉输入，尽量复制保存好的原始颜色值。

### 错误三：把混合色当成原始密钥

解决方法：

记住真正的密码是最初那三组颜色，不是页面显示出来的混合颜色。

### 错误四：只保存了密文，没有保存三色密码

解决方法：

密文、原始三色以及（如果设置过）口令要分开但都要保存，否则将无法恢复内容。口令不是三色的一部分，丢失口令同样无法解密。

### 错误五：加密时设置了口令，解密时忘记填写

解决方法：

单条 v3 密文和 v3 文件会明确提示需要口令；批量信封会显示通用解密失败。请先确认共享密钥区域填写的是同一个口令。

### 错误六：把 v1/v2 旧格式当成新加密格式

解决方法：

网页和命令行默认已使用 v3；如果你显式指定了 `--format v1` 或 `--format v2`，那只是兼容测试。请改用默认 v3，或对旧内容使用“迁移 / 轮换”/`migrate`。

### 错误七：把批量输入格式写乱

解决方法：

每一行只写一条内容，优先使用：

```text
标题 | 内容
```

这种最容易理解、最不容易出错。

### 错误八：使用 passkey 时在 127.0.0.1 打开，或直接拿导出 HTML 页面调用 passkey

解决方法：

WebAuthn 不接受 `127.0.0.1` 作为 RP ID，请使用 `localhost` 或 HTTPS。导出的 v5/v7 HTML 页面无法直接调用创建 passkey 的来源域名下的凭据；请回到创建 passkey 的来源工作台获取 32 字节 PRF，或通过 CLI/其他 WebAuthn PRF 工具获取后，把 base64 PRF 粘贴到 passkey 份额/人类的 `share-prf` 输入框。v6 阈值文件在网页中通过 k-of-n 卡片加密、人类气闸通用 `.pseal` 导入解密（仅勾选/填写行按需请求 PRF），CLI/core 仍使用参与者/凭证 JSON（其中可内联 `passkey` 或引用 `passkeyFile`）；v7 的 CLI 同样在参与者/凭证 JSON 中提供 passkey/PRF，网页 Prism Policy 编辑器只对勾选 Passkey 的行注册新 passkey，导出页需手动粘贴 PRF。不要把 PRF、`passkey.json` 或 v6/v7 参与者/凭证 JSON 发到不可信页面或聊天里。

<a id="section-16"></a>
## 16. 新手最稳妥的保存习惯

建议你在每次加密后同时保存以下内容：

1. 原始三组颜色
2. 如果设置过口令，单独保存口令（推荐使用密码管理器）
3. 如果使用人类气闸/Prism Policy：离线保存 Prism Card；如果使用 v5/v7 passkey，另行离线保存 passkey/PRF（`passkey.json`、参与者/凭证 JSON 为敏感因子，不要与密文、卡码、口令放在同一在线位置）；保存 v7 策略定义（策略结构本身在密文包中也是公开的，但请留存以便复现/重建），并清楚记录每个条款对应哪些人类索引
4. 一段普通文字备注，说明这份密文大致是什么用途
5. 导出的 JSON、HTML 或 `.pseal` 文件

如果使用了第四口令，请把口令作为单独的机密保存（不要和密文放在同一个文件夹）。丢失口令将无法恢复。

这样未来回头使用时最不容易混乱。

<a id="section-17"></a>
## 17. 建议的第一次真实使用流程

如果你准备第一次真的拿它做事，请按下面流程：

1. 先用测试内容练习一次。
2. 确认自己能正确解密回来。
3. 再开始处理真正的重要内容。
4. 先做单条，再做批量。
5. 批量处理完成后，再额外保存一份 ZIP。

<a id="section-18"></a>
## 18. 常见问题

### 问：v4/v5/v7/v8 人类气闸/Prism Policy 和 Prism Card 是什么？

答：v4 把随机内容密钥拆成 k-of-n 份，每一份都由该参与者的三色 + 可选口令 + 离线 Prism Card 卡码包装。没有对应 Prism Card（或卡码）的人无法还原密钥；这就是为 AI 时代增加的一道“真人持有物理卡”的门槛。v5（Human Wall 2.0）在 v4 基础上，允许每份份额再可选地绑定一个 WebAuthn Passkey PRF：浏览器在用户验证（PIN/生物识别）后释放 32 字节 PRF，PRF 不写进密文；v5 支持单条/阈值包、导出页和单个共享的流式 `.pseal` 文件，网页工作台也支持 v4+v5 阈值密文包。v6 “Quorum Stream”新增 k-of-n 阈值流式 `.pseal` 文件（`tri-color-file/v6`，1–16 份份额，头部 JSON ≤64 KiB，任意 k 份有效份额可解密，v9.0.0 起网页与 CLI/core 均支持，网页经 k-of-n 卡片加密 + 通用 `.pseal` 导入解密）；v6 包格式未变（仍是 `tri-color-cipher/v5`）。**v7.0.0 “Prism Policy / 棱镜条款”**新增策略密文包（`tri-color-cipher/v7`，`prism-policy/v1`）：**1–8 个阈值条款的 OR**、1–16 位人类（≤64 个条款-成员槽位、每位人类至少被引用一次），每个条款独立 Shamir 拆分同一个随机 CEK 并逐成员用该人类 v7 KEK（三色 + 可选口令 + Prism Card + 可选 PRF，每人只派生一次）包装，明文只加密一次；任一满足门槛的条款即可解锁；v7 有自包含导出页、CLI `encrypt --format v7` / `decrypt --credential-file`、网页 Prism Policy 编辑器与策略解密；v7 仅密文包（无 v7 文件/批量/迁移/轮换）。v4 包仍可解密；v3 仍是普通内容默认格式。所有 v1–v9 均无独立第三方审计或形式化证明。

### 问：v7 Prism Policy（棱镜条款）是什么？怎么用？

答：v7 用策略定义 JSON 描述“OR of 阈值条款”：如 `{"schema":"prism-policy/v1","clauses":[{"id":"board","label":"Board","threshold":2,"members":[1,2,3]},{"id":"chair-legal","label":"Chair + Legal","threshold":2,"members":[1,4]}]}` 表示“董事会 2-of-3 OR 主席+法务 2-of-2”；任一满足门槛的条款即可解锁同一份明文。`Alice AND (Bob OR Carol)` 要写成两个条款 `[Alice,Bob]` 和 `[Alice,Carol]`，不是单个条款。策略规则：条款 1–8 个；`id` 1–32 字符 `[A-Za-z0-9][A-Za-z0-9_-]*` 且唯一；`label` 可省略（默认 id）、≤64 字符、无控制字符；`members` 为 1..人类数内互不相同的人类索引（数组顺序即 Shamir 位置）；`threshold` 1..成员数；总槽位 ≤64；每位人类 1..N 至少被引用一次。加密：CLI `node cli.js encrypt --format v7 --participant-file p1.json ... --policy-file policy.json --text "..." --out packet.json --html-out page.html`（1–16 个参与者文件，形状同阈值参与者 JSON；顶层颜色/卡/passkey/口令旗标被拒绝，KDF 旗标可作默认值；缺文件或策略错误会在 KDF/WebAuthn 前报错）；网页使用“人类气闸”的 Prism Policy 卡片（`#policyText` + “生成 v7 棱镜条款密文包”），复用阈值参与者行，先校验策略再按勾选顺序注册新 passkey，不需要当前生效的 Prism Card。解密：CLI `node cli.js decrypt --credential-file c1.json --credential-file c2.json ... --input-file packet.json`（每项 `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`；`shareIndex` 多人类必填）；网页在“多人类阈值 / Prism Policy 解密”区按人类填写（或打开 v7 导出页填写）。**重复卡/因子检查按条款应用**（仅 threshold>1 的条款成员之间拒绝同一 Prism Card 秘密或相同因子材料；threshold=1 条款可重复；不同条款可复用卡，只要不同时出现在某 threshold>1 条款）；策略结构/标签/阈值/成员/人类描述/`policyId`/标题/`createdAt` 都是公开且受认证的；`policyId` 是公开标识符并绑定 AAD（只校验 16 位十六进制、不同步重算），不是签名或密钥校验器；没有 NOT/否决/时间/顺序/加权策略、没有隐藏策略结构、没有策略签名/见证/审计日志；没有形式化证明或独立审计（v1–v9）；v7 仅密文包（`batch`/`migrate`/`rotate` 拒绝 v7，`rotate-file` 不变为 v2/v3）。passkey 人类只在被满足条款使用其份额时才需要 PRF（纯卡条款可 0 PRF 解锁）。

### 问：v8 Prism Policy Stream（棱镜策略流）是什么？怎么用？

答：v8 把 v7 的 Prism Policy 从“密文包”扩展到**分块流式 `.pseal` 文件**（`tri-color-file/v8`，魔数 `PRISMSEALFILEv8\n`，策略 schema 仍是 `prism-policy/v1`）。策略规则与 v7 完全一致（1–8 个阈值条款的 OR，覆盖 1–16 位人类，≤64 个条款-成员槽位，每位人类至少被引用一次；唯一条款 id 1–32 字符；可选 label ≤64 字符；同条款成员不重复、数组顺序决定 Shamir 位置；threshold 1..成员数；per-clause threshold>1 重复因子保护）。每位人类只用一次 v8 KEK（三色 + 可选口令 + Prism Card + 可选 passkey PRF）；每个条款独立把同一个随机 32 字节 CEK 用 Shamir GF(2^8) 拆成阈值份 32 字节子份额，并用该人类 KEK + `wrapIv` + v8 条款 AAD 做 AES-GCM-256 包装；元数据与每个数据块只加密一次（AES-GCM-256，nonce 由头部 IV + 计数器派生），每条记录带 v8 chunk AAD 绑定完整公开头（版本、`fileId`、`policyId`、完整策略与所有 `wrapIv`/`wrappedShare`、全部人类描述、`packetSalt`、`iv`、混合色/色调、`chunkSize`）、`kind`、`index`、`isFinal`。**任一满足门槛的条款解锁整个文件；跨条款份额不能混用；passkey 人类只在被满足条款实际使用时才需 PRF，纯卡片条款 0 PRF 可解**。网页用法：人类气闸 → Prism Policy 卡片 → 填参与者行/策略 JSON → 用 `#policyFileInput` 选文件 → 点“加密所选文件为 v8 策略流”（固定 1 MiB 分块，下载 `<原文件名>.pseal`，先校验策略/重复卡/预算再触发 WebAuthn，仅勾选行创建 passkey，无需当前 Prism Card，无 JSON/HTML 导出）；解密：人类气闸 → “多人类阈值 / Prism Policy 解密” → `#quorumPolicyFileInput` 选 `.pseal` → 按人类行填写任一条款所需份额 → 含 passkey 人类时点“使用 Passkey PRF 验证并解密”（只对已填写的 passkey 行取 PRF），否则点“用人类份额解密”，成功后自动流式下载还原文件（明文不写入文本框）。CLI：`node cli.js encrypt-file --format v8 --participant-file p1.json ... --policy-file policy.json --input-file 文件 --out 文件.pseal`（1–16 个参与者文件、恰好一个策略文件、没有 `--threshold`；因子只在参与者 JSON，顶层颜色/卡/passkey/口令/`PRISMSEAL_PASSPHRASE` 被拒绝）；`node cli.js decrypt-file --credential-file c1.json ... --input-file 文件.pseal --out 文件`（自动识别 v8，必须重复凭证 JSON，顶层因子旗标被拒绝）。公开头 ≤64 KiB，暴露策略结构/标签/人类描述/包装份额/`policyId`/`fileId`/表面色/`chunkSize`，**不包含文件名、标题、MIME 或创建时间**（这些在 ≤16 KiB 加密元数据记录中）；元数据/数据上限 16 GiB、16,384 块、块大小 64 KiB–4 MiB。v8 **仅文件格式**：没有 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传/随机定位；`rotate-file` 拒绝 v5/v6/v8；`encrypt`/`batch`/`decrypt` 拒绝 `--format v8`；`--credential-file` 在 `decrypt-file` 用于 v6/v8。策略结构公开且受认证，去重保护按条款且不证明不同真人；没有 NOT/否决/时间/顺序/加权/隐藏策略、策略签名/见证/审计日志、活体检测/attestation/认证器信任策略、形式化证明或独立第三方审计（v1–v9）。v6 阈值文件已在 v9.0.0 补齐网页 UI；v8 策略流文件网页支持。补充：CLI 严格参与者/凭证 JSON 现在还会拒绝冲突别名字段（同时提供 `color`+`colors`、`cardCode`+`cardFile` 或 `passkey`+`passkeyFile` 会报 `<label> must use either <X> or <Y>, not both: <path>`），非字符串 base64 字段会报 `<field> must be valid base64.`；v3/v5/v6/v8 流式加密器对同一实例同一 `(kind,index)` 重复调用 `encryptRecord` 会报错（`File record <kind> <index> has already been encrypted by this encryptor; each record must be encrypted once with a fresh nonce.`，防 nonce 复用）；v9.1.0 最终 UI 已通过 `npm run build` + `npm run smoke:browser`（no page errors），截图 1440 × 2390 px / 1,492,414 bytes；v8.0.0 当时截图尺寸为历史记录。

### 问：v5 的 passkey 怎么用？为什么导出页面不直接弹 passkey？

答：网页在工作台（`localhost` 或 HTTPS）中创建/使用 passkey，需要点击（用户手势）并完成 authenticator 的 PIN/生物识别。密文只保存 `{credentialId, salt, rpId}` 描述，PRF 输出不保存；解密时重新调用 WebAuthn 并校验 `rpId` 等于当前主机名。`127.0.0.1` 会被 WebAuthn 拒绝。网页阈值加密中，任一参与者行勾选“Passkey PRF 用户验证（v5）”就会为该参与者注册新 passkey 并生成 v5 阈值包；全部不勾选生成 v4。v5 阈值包解密时，若包含 passkey 份额，使用“使用 Passkey PRF 验证并解密”按钮，只对已填写的 passkey 行取 PRF；只填 k 份纯卡份额时可不取 PRF。v5 阈值 UI 不提供 passkey JSON 下载。网页 **Prism Policy** 卡片复用同一批参与者行与勾选框：策略校验通过后才为勾选行顺序注册新 passkey，生成 v7 包；v7 不提供 passkey JSON 下载，PRF 只留在页面内存用于当次加密。v6 阈值文件在网页 k-of-n 卡片加密时仅为勾选行创建 passkey，解密时仅对已填写的 passkey 行请求 PRF；CLI/core 仍由参与者/凭证 JSON 提供 passkey/PRF。导出的 v5/v7 HTML 页面因为来源/RP ID 绑定无法直接调用原 passkey，passkey 份额/人类会显示 `share-prf` 输入框，需要粘贴从原来源工作台或 CLI/其他工具取得的 32 字节 base64 PRF。PRF 输入、`passkey.json` 与参与者/凭证 JSON 都是敏感秘密，请离线处理。

### 问：这能保证 AI 绝对无法解密吗？

答：不能作绝对保证。它依赖“远程 AI 代理没有你的离线卡片、三色、口令，以及（passkey 份额/人类的）PRF，也无法凑够 v5 阈值包、v6 阈值文件、v7 密文包或 v8 策略流文件所需的有效份额”；如果你的设备/authenticator 被入侵、卡片被拍照/复制、PRF 被泄露、同步 passkey 被复制到别处、本地代理触发 WebAuthn 且你批准，或你本人被胁迫，这道门就不再保证有效。k-of-n 与 v7/v8 条款仍是份额阈值而非 k 个不同真人的证明，passkey 份额/人类只在属于实际使用的份额/条款时才必需；同一人类凑齐某条款所需卡/passkey 即可满足该条款，任何已满足的条款都会解锁。当前版本不含活体检测、attestation/认证器信任策略，也尚未独立审计（v1–v9），v7/v8 的策略构造、跨条款份额独立性与 v8 chunk/AAD 绑定没有形式化证明。

### 问：Prism Card 丢了或泄密了怎么办？

答：丢失卡片后该人类气闸密文/文件可能无法恢复（除非你有另一份备份，或 k-of-n 阈值包/v6 阈值文件仍有其他 k 份有效份额，或 v7 密文包/v8 策略流文件还有另一个满足门槛的条款可用）；卡片泄露后应立即用新的三色、口令、重新生成的 Prism Card（以及新的 passkey/salt，如使用）创建新的密文/文件，并销毁旧副本。passkey 的 PRF 泄露同样应更换 passkey/份额并重新加密。不要截图或上传卡片。

### 问：为什么我换了顺序还能解密？

答：因为这个项目设计上就是“顺序无关”，只要三组颜色本身一致即可。

### 问：为什么我看到混合色页面却打不开内容？

答：因为混合色页面只是外层表现，真正解密需要你输入原始三组颜色。

### 问：我能不能只记混合色，不记三组原色？

答：不建议。混合色不是原始密钥，不能替代真正的三色密码。

### 问：我能不能把它当作银行级保密工具？

答：不建议。它适合轻量级、静态前端、概念验证和创意型加密场景，不应代替完整的企业级安全方案。

### 问：第四口令是什么？必须填吗？

答：可选。它是在三色密钥之外的额外秘密；填写后会参与 v3 密钥派生，并记录在密文中为“需要口令”。忘记口令无法解密。Argon2id 会增加离线猜测成本，但口令本身仍应足够强。

### 问：Argon2id 和 PBKDF2 有什么区别？我该选哪个？

答：Argon2id 是 v3 默认，也是更推荐的选项（内存硬，19,456 KiB 内存、2 次迭代、1 并行度）。PBKDF2-SHA256 回退用于兼容或性能受限的环境（默认 600,000 次迭代，可设 600,000–2,000,000）。两者都会把 KDF 参数写进密文并参与认证。

### 问：怎样更换三色密钥或口令？

答：网页使用「轮换」页签，命令行使用 `rotate`（单条/批量/页面）或 `rotate-file`（`.pseal` 文件）。轮换会用旧密钥解密，并用新密钥重新加密（全新随机数）。

### 问：大文件能加密吗？

答：v3、v5、v6 和 v8 `.pseal` 支持分块流式加密，格式上限 16 GiB（最多 16,384 块，默认 1 MiB/块，块大小 64 KiB–4 MiB）；v5 文件只支持单个共享（需要 Prism Card + 可选口令 + 可选 passkey）；v6 是 k-of-n 阈值文件（1–16 份份额，任意 k 份有效份额可解密，v9.0.0 起网页 k-of-n 卡片加密 + 通用 `.pseal` 导入解密，也支持 CLI/core；头部 JSON ≤64 KiB，无导出页、断点续传或 `rotate-file`；网页缓冲分块到 Blob）；v8 是 Prism Policy 策略流文件（1–8 个 OR 阈值条款，1–16 位人类，任意满足门槛的条款解锁；头部 JSON ≤64 KiB、元数据 ≤16 KiB 加密、默认 1 MiB 分块、没有 v8 密文包/导出页/批量/迁移/轮换/重包装/断点续传，`rotate-file` 拒绝 v8；网页支持策略流加密与人类气闸策略流解密）；v7 Prism Policy 是密文包格式，没有文件容器（不是 `.pseal`），明文上限 64 MiB − 16 字节。浏览器/命令行流式读写按块处理；网页 v8 加密会组装下载 Blob，仍受浏览器内存限制。旧 v2 `.pseal` 上限 64 MiB。

### 问：这个项目做过独立第三方安全审计吗？

答：没有。v1–v9 均未进行独立第三方安全审计，也没有形式化证明（包括 v7/v8 Prism Policy 的访问结构构造、跨条款份额独立性与 v8 chunk/AAD 绑定）。当前结论来自项目内部审查、自动化测试（91 项）与浏览器冒烟测试；另有独立的 `npm run verify:invariants` 不变量校验脚本（不计入 91 项，也不是独立审计或形式化证明），不是独立第三方审计，也不构成安全认证。发布签名只证明发布产物与密钥持有者签署的清单一致，不能证明没有漏洞。

<a id="section-19"></a>
## 19. 一次成功使用的判断标准

如果你完成了下面 4 件事，就说明你已经真正会用了：

1. 你能设置三组颜色并成功生成密文。
2. 你能再次输入同样三色（以及口令，如设置过）并解密回原文。
3. 你能导出一个独立 HTML 页面。
4. 你知道“忘记三色或口令就无法恢复内容”，并知道旧 v1/v2 需要迁移到 v3。

<a id="section-20"></a>
## 20. 最后的提醒

请把这句话记住：

原始三组颜色（以及你可选的第四口令）就是你的密码本体。

页面只是界面，密文只是结果，ZIP 只是打包，HTML 只是载体。真正决定能不能打开内容的，始终是你最初输入的那三组颜色和口令（以及人类气闸/Prism Policy 所需的 Prism Card/passkey PRF）。请优先使用 v3 处理普通内容，旧 v1/v2 仅作兼容与迁移用途；需要人类气闸时使用 v5（单条/阈值包、单共享文件）、v6（k-of-n 阈值流式文件，网页 k-of-n 卡片加密 + 通用 `.pseal` 解密，亦支持 CLI/core）、v7（Prism Policy 棱镜条款密文包，任一满足门槛的条款解锁；仅密文包，有导出页、CLI 与网页编辑器/解密）或 v8（Prism Policy Stream 策略流文件，任一满足门槛的条款解锁；仅文件，网页策略流加密 + 人类气闸策略流解密 + CLI）；v4 包仍可解密。v1–v9 均无独立第三方审计或形式化证明。
