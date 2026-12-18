# 产线智设 V18.76

面向《智能设计理论与应用》课程的生产线布局设计原型。系统支持机械加工、饮料包装、电子装配、陶瓷餐盘和自定义工艺，按说明需求、配置生产线、设置厂房、设计布局、比较与保存五步完成设计。

## 运行与复现

在仓库根目录执行 `python3 -m http.server 4173 --bind 127.0.0.1`，浏览器打开 <http://127.0.0.1:4173/>。也可使用 Node.js 18 或更高版本执行 `node preview.mjs`，访问 <http://127.0.0.1:4276/>。用支持 WebGL 2 的现代浏览器访问，直接双击 HTML 无法正常加载模块。

仓库包含必要的 Three.js 0.187.0 运行文件，无需安装依赖。项目保存在当前浏览器的本地存储，换电脑或端口前请导出 JSON 备份。点击“我的项目”中的“导入项目”，选择 [示例项目](examples/README.md) 即可比较结果。

## 设计与校核

- 第一阶段提取需求中的明确数值并允许勾选确认，工艺模板和设备库负责初始映射。支持多线配置、并联设备和缓存。
- 厂房可设置出入口、仓储、障碍物和通道。二维画布支持坐标编辑、吸附、相对位置约束和有限轮次局部搜索，三维视图支持运行预览。
- 系统分别显示静态违规、安装余量和三维动态检查记录。静态违规不参与评分，出现动态疑似干涉时暂停推荐该布局。
- 在比较页按相同时间尺度试算车队规模、设备利用率、产量及预算。示例价格、节拍和让行阈值只用于课程演示，不能替代工程校核。

## 模块协同

前端模块通过项目状态交换工序、设备、坐标、违规项和评分。优化器将候选位置交回校核模块，再复核运行分数。角色由程序模块实现，未部署独立智能体服务。原始 [接口约定](docs/interface-contract.md) 保留为早期设计草案。

## 代码入口

- index.html 和 src/main.js 负责加载应用、管理项目状态、切换设计步骤。
- src/agents/demandFields.js、requirementsAgent.js、processRules.js 解析明确参数并校对工序。
- layoutGenerationAgent.js、audit.js、inspection.js、layoutChecks.js 生成布局并检查间距、安装余量及检查状态。
- optimizer.js 和 operating.js 先按几何指标做局部搜索，再复核一小时运行得分。
- simulation.js、throughput.js、dispatch.js、ledger.js 管理事件推进、车辆调度与物料核对。
- factory.js、equipment3d.js、run3d.js、dynamicCheck.js 负责三维展示和动态干涉采样。
- daily.js 和 dailyWorker.js 处理全厂日目标与多配置试算。projects.js 处理本地保存和文件交换。

## 分发

本目录只收录所需的 Three.js 0.187.0 核心、OrbitControls 和 BufferGeometryUtils，许可证见 vendor/three/LICENSE。package.json 和 pnpm-lock.yaml 供开发时恢复完整依赖。Windows 启动器使用 .NET Framework，在仓库根目录可用 C# 编译器执行 `csc /codepage:65001 /out:启动产线智设.exe Launcher.cs` 重新生成。

## 在线发布

将项目文件放在仓库根目录，使 `index.html`、`README.md` 和 `src/` 在同一级。使用 GitHub Pages 时，可在 **Settings → Pages** 选择 **Deploy from a branch**，保存 `main` 和 `/ (root)`。发布完成后，以 Pages 显示的网址为准。

## GitHub 协作建议

- 每位组员使用自己的 GitHub 账号创建分支并提交自己实际完成的工作。
- 通过 Pull Request 合并到主分支，并在说明中记录功能、验证方式和负责人。
- 不要用他人姓名或账号伪造提交记录；Agent 角色的协作和小组成员的代码贡献应分别说明。

## 从 V17 升级

在同一浏览器、同一站点首次打开新版时，系统尝试读取 V17 最后保存的单个案例，另存为“V17 迁移草稿”。原始记录保留，已有新版项目不会被替换。若旧工序需要人工核对，原坐标保存在“继续空白设计”中。重新选择设备或改动厂房尺寸前请先导出备份。

旧版未保存厂房长宽、间距、通道及评分偏好。新版暂用 30×16 米、间距 1 米和通道宽 1.5 米，评分按新版规则重新计算。请复核厂房参数后再采用方案。站点域名、端口或浏览器改变后，原浏览器的本地记录不会自动转移。
