# 产线智设 V18.76

在本目录执行 `node preview.mjs`，打开 http://127.0.0.1:4276/ 。也可运行上级目录的 Windows 便携启动器。请保留 node_modules 下随包提供的 Three.js 模块。网页采用原生 ES 模块，后台日目标计算使用模块 Worker，无编译步骤。

## 代码入口

- index.html 和 src/main.js 负责加载应用、管理项目状态、切换设计步骤。
- src/agents/demandFields.js、requirementsAgent.js、processRules.js 解析明确参数并校对工序。
- layoutGenerationAgent.js、audit.js、inspection.js、layoutChecks.js 生成布局并检查间距、安装余量及检查状态。
- optimizer.js 和 operating.js 先按几何指标做局部搜索，再复核一小时运行得分。
- simulation.js、throughput.js、dispatch.js、ledger.js 管理事件推进、车辆调度与物料核对。
- factory.js、equipment3d.js、run3d.js、dynamicCheck.js 负责三维展示和动态干涉采样。
- daily.js 和 dailyWorker.js 处理全厂日目标与多配置试算。projects.js 处理本地保存和文件交换。

## 分发

本目录只收录所需的 Three.js 0.187.0 核心、OrbitControls 和 BufferGeometryUtils，许可证见 node_modules/three/LICENSE。package.json 和 pnpm-lock.yaml 供开发时恢复完整依赖。Windows 启动器使用 .NET Framework，在上级目录可用 C# 编译器执行 `csc /codepage:65001 /out:启动产线智设.exe Launcher.cs` 重新生成。
