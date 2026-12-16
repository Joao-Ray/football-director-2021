# 足球总监 2021 · M0.2
手机优先的 React / TypeScript 初始化原型。新存档使用6支真实英格兰俱乐部和140名真实球员的历史阵容预览。年龄、位置为初步整理，CA、潜力、身价、工资、合同与俱乐部财政均为模拟值。旧存档不迁移。Node 22 推荐。

```sh
npm install
npm run dev
npm test
npm run build
```

同一局域网手机打开 Vite 显示的 Network 地址。IndexedDB 多存档、自动/手动保存、JSON导入导出。Worker 执行固定种子模拟。测试联赛仅演示比分和积分，不是正式赛制；报价、卖方回复和简化签约仅验证交易闭环。未实现AI转会、出售、租借、工资结算、真实规则、完整球员统计、合同到期、PWA、多人等。导入校验仅基础结构，不适合不可信文件。文档中的完整设计仍为后续目标。

设计文档见 docs/。当前公开仓库请勿提交个人资料、密钥、未经许可的第三方数据。

## 网页部署
GitHub Pages 使用 GitHub Actions 作为 Source。CI 工作流先运行测试、构建 Vite 静态网页，再部署 main 分支的构建产物。预期地址为 https://joao-ray.github.io/football-director-2021/ ，须以实际部署成功为准。长时间推进遇到转会窗开启或报价回复会暂停；窗口关闭后未完成的报价失效。
