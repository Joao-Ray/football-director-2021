# 足球总监 2021 — 技术架构 v1.0

设计基线：GDD v1.0（十轮决策）。本文是实施规范草案，不是已运行的代码。手机优先，私人单人娱乐，未来好友联机。

## 1. 技术与边界
React + TypeScript + Vite + Tailwind；Zustand 仅管理界面状态；Dexie/IndexedDB 存档；Web Worker 单写者模拟；Zod 校验；Vitest/Playwright 测试；PWA 缓存应用；GitHub/Vercel 部署。未来服务端复用纯 TypeScript 引擎，Supabase 可选。离线单人无需账户。手机浏览器可能清理存储，必须支持导出备份。

## 2. 代码目录
```text
football-director-2021/
  apps/web/src/{pages,features,components,stores,workers,styles}/
  packages/domain/src/{entities,commands,events,schemas}/
  packages/engine/src/{clock,random,transfers,ai,coaches,matches,training,growth,injuries,academy,scouting,relationships,finance,rules,governance,career,world,awards}/
  packages/storage/src/{repositories,migrations,export,archive}/
  packages/rules/data/{2021,2022,2023}/
  data/{sources,normalized,fixtures,future,history}/
  scripts/{import,validate,calibrate}/
  tests/{unit,integration,simulation,e2e}/
  docs/{GDD,architecture,decisions}/
  .github/workflows/ci.yml
  package.json
  pnpm-workspace.yaml
```
依赖方向 web → domain/worker adapter → engine → domain；storage 实现 domain repository 接口；engine 不依赖 React、DOM、系统时钟或网络。规则数据版本化，不直接写死在 UI。

## 3. 数据模型与索引
所有动态记录按 saveId 隔离；静态历史数据按 datasetVersion 共享。永久 ID 不依赖姓名。金额整数欧元；日期 ISO 游戏日及小时；属性 1–99，内部成长保留小数。以下是逻辑表，物理表可合并。PK 默认 id，动态索引前缀 saveId。

| 表组 | 表及关键字段/关系 |
|---|---|
| 球员 | players(id, nameZh, originalName, dob, nationality, height, weight, foot, clubId, status, CA, reputation, value); player_attributes(playerId, attributeKey, value); player_positions(playerId, position, familiarity, rating); player_personality(playerId, hiddenTraits, truePA, wageGoal, reputationGoal, minutesGoal); player_development(playerId, date, delta, reason); player_injuries(playerId, type, onset, recovery, recurrence); player_relationships(playerA, playerB, affinity, influence) |
| 俱乐部 | clubs(id, leagueId, nameZh, traditionId); club_culture(clubId, stability, authority, professionalism, fanSatisfaction, mediaPressure); club_strategies(clubId, horizon, needs, objectives); club_owners(clubId, ownerId, effectiveDate, wealth, ambition, patience, interference); club_finances(clubId, cash, debt, transferBudget, wageBudget) |
| 教练 | coaches(id, dob, reputation, skills, clubId); coach_tactics(coachId, formations, style, rotation, youthTrust, roleNeeds); staff_history(staffId, clubId, start, end) |
| 合同与交易 | contracts(personId, clubId, start, end, weeklyWage, clauses, squadStatus, promises); registrations(playerId, clubId, competitionId, seasonId, status); negotiations(id, parties, state, nextActionAt, expiry, cooldown); transfer_offers(negotiationId, version, cash, installments, bonuses, sellOn, exchangePlayerIds); transfers(id, effectiveAt, parties, terms); loans(playerId, parentClubId, hostClubId, start, end, wageShare, fee, options); financial_transactions(clubId, amount, date, transactionKey); financial_obligations(clubId, dueDate, amount, status, sourceId) |
| 球探青训 | scouting_reports(playerId, clubId, observedAt, paLow, paHigh, feeLow, feeHigh, traits, injuryRisk); scouting_tasks(target, dueAt, departmentLevel); shortlists(playerId, priority, alternatives, alerts); academies(clubId, level, budget, recruitmentRegions); youth_members(playerId, academyId, eligibleForFirstTeam) |
| 赛事 | competitions(id, type, country); competition_rules(competitionId, effectiveFrom, effectiveTo, ruleVersion); seasons(id, year); fixtures(competitionId, seasonId, date, homeId, awayId, score, status); match_statistics(fixtureId, teamId, shots, xG, possession, cards); player_match_stats(fixtureId, playerId, minutes, goals, assists, rating); player_season_stats(playerId, seasonId, competitionId, totals); standings(seasonId, competitionId, clubId, points, GF, GA); referees(id, strictness, style); awards(seasonId, type, recipientId); records(type, holderId, value) |
| 世界与职业 | events(id, date, type, payload, status); messages(eventId, priority, read, requiresDecision); investigations(clubId, incidentId, status, outcome); director_profiles(id, reputation); director_contracts(directorId, clubId, start, end, wage); director_careers(directorId, clubId, achievements); job_vacancies(clubId, requirements); historical_events(triggerDate, prerequisites, effects); future_players(identity, eligibilityDate, source); saves(id, schemaVersion, datasetVersion, engineVersion, rulesVersion, seed, rngState, clock, revision, edited) |

索引：players(clubId,status), players(CA), players(dob), players(normalizedName); contracts(clubId,end), negotiations(state,nextActionAt), fixtures(date,status), player_match_stats(playerId,fixtureId), events(date,status), obligations(dueDate,status), standings(seasonId,competitionId). 组合索引按 saveId 隔离；复杂属性筛选用 Worker 内存索引，避免为每项属性建索引。历史按赛季分块，比分与个人统计永久保留，详细事件归档。

## 4. 指令、事件与事务
UI 发送 Command(id, expectedRevision, actorId, type, payload)，Worker 验证权限、日期、规则、预算后提交，返回 Result(revision, events, viewPatch, pauseReason)。拒绝不合法指令，不直接修改 UI 数据。随机数采用固定种子和可序列化状态，禁止 Math.random 进入引擎；稳定排序确保复现。每个游戏日/小时为原子推进边界，取消在安全边界生效。存档保存状态、随机数、待办队列、规则版本与修订号；事务失败不推进修订号。转会提交同时写注册、合同、付款义务、流水、历史及事件；幂等键防重复扣款。多人未来由服务端验证命令及权限，客户端不能持有真实 PA 等私密字段；本地单人仅做界面隐藏，不保证防作弊。

## 5. 引擎模块
- clock：日期、夏冬窗、截止日小时、暂停、调度、跨赛季。每日先到期义务与资格变化，再处理事件/谈判、训练恢复、比赛、结算；每周成长；每赛季总结与升降级。相同时间事件固定排序，重要事件暂停后可恢复。
- transfers：询价→报价→1–3天等待→还价/拒绝/接受→球员合同→财政/注册→签约→生效；冷却后重启；压哨小时；交换球员须逐个同意，原子成交；租借、买断、回租、分期、奖金、分成、预签、自由球员、承诺及普通续约授权。最长10年由年份、地区、年龄规则约束。无体检失败。
- ai：动态3–5年策略，阵容角色缺口、合同风险、预算与替代名单；每次交易触发受影响球队重新规划，队列去重及每时段上限避免循环；AI简化谈判但共用财政/注册验证。球员拒绝与卖方拒售均有效；竞争报价只展示估计区间。
- coaches/training：聘解约、合同、战术风格、首发偏好、引援建议；玩家可建议用人，AI最终决定；训练、恢复、轮换、多线负荷及位置转型。
- matches：攻防分离，战术互动、教练、关系、状态、主场、裁判、体能、伤停；先采样比分，再生成受比分约束的射门、射正、出场、换人、进球、助攻、牌、伤病、1–10评分；仅换人与攻守倾向临场调整，不逐分钟模拟；事件时序一致，不能给未出场球员记进球。非可玩联赛生成半季快照和赛季结果；跨联赛欧战及玩家降级球队完整结算。规则驱动积分、加时、点球、资格。
- growth/injuries：每周多因素成长，年龄、训练、比赛、职业精神、潜力与伤病；属性独立衰老，PA通常小幅变化，重大事件例外；伤病恢复与复发、永久损失、动态退役和员工转型。
- academy/scouting：统一预算等级，全球合规招募，青年赛事简化；仅一线队年龄球员由玩家管理；已知年份优先真实新秀，之后虚构生成；租借按球队等级成长；球探任务、估计区间及误判。
- relationships/events：队内关系、工资、承诺、教练权威、文化；普通赛季事件 AI 处理，重大纪律玩家决策；新闻基于事件，球迷/媒体简化；保留俱乐部传统。
- finance/rules：现金流水、工资、债务、预算、分期、商业收入 AI；后台必要监管会计（账面价值、摊销）与前台现金制分离；年份规则、注册、本土培养、劳工证、财政限制；抽象违规事件、调查、处罚、重组；不把现实指控当作事实。监管未实现的版本不得宣称严格合规。
- governance/career：老板性格、收购注资、重大交易否决、强售及特殊签约；董事会综合考核与权限；玩家合同、工资、续约、申请、辞职、解雇、失业推进、无强制退休。
- world/awards：五大联赛、次级联赛、国内杯赛、欧战、世俱杯、国家队简化赛事；历史规则和条件式现实事件；动态联赛实力、经济、人才；奖项、纪录、历史与赛季报告。

## 6. 手机 UI 与存档
五个底部导航：首页（消息、推进）、球队（阵容规划、教练、关系、青训）、转会（搜索、对比、球探、谈判、名单）、管理（财政、老板、董事会、职业）、世界（赛事、历史、新闻）。简体中文、统一译名、深浅主题、可跳过教程。列表虚拟化、分页、按需载入历史；推进时显示进度与取消。多存档、手动/自动保存、导入导出、开局前/游戏中编辑器及 edited 标记。导入验证 schema、版本、引用完整性与大小；迁移先备份。PWA 更新不覆盖存档；本地存储不可保证永久保留。

## 7. 数据导入与测试
数据管道 raw source → normalized → validate → versioned pack；每字段保留来源、日期、许可与置信度，缺失标为估计或未知。2021-06-01 快照，未来签约区分签约/生效；FM/FIFA 仅合法可用参考，不能直接混合不同量表。约一万真实球员为目标，先小型测试数据验证闭环。真实未来球员截止年份、重大历史事件清单及逐年规则待确认。
CI：类型检查、单元测试、集成测试、构建、移动端 E2E；固定种子复现。验收：无重复注册/扣款、交易原子性、比赛统计一致、截止日/暂停正确、存档往返一致、编辑标记、规则版本切换、AI财政约束；10/30/50年经济人才平衡。性能暂定目标：普通操作 p95 < 200ms、推进进度可见、目标设备实测半赛季 < 10秒（非保证）；内存、存档体积和长期运行另测。

## 8. 实施顺序
M0：项目骨架、领域模型、固定随机数、存档与测试。M1：小型虚构数据、球队选择、转会/合同/财政、比赛及双窗闭环。M2：五大联赛及真实数据、AI交易、教练、手机搜索与阵容。M3：成长、伤病、青训、球探、关系、职业。M4：逐年监管、所有权、历史、奖项、编辑器、长期测试。M5：好友多人权威服务器、权限、并发和云存档。M1 不是完整 GDD；未实现功能明确标记。尚未创建 GitHub 仓库或运行代码；本文技术选型、性能目标、物理表结构均为建议，需验证。