# 产线智设：智能生产线布局设计系统（V18.76）

面向《智能设计理论与应用》课程的模块化生产线布局设计系统。项目以需求分析、工艺设备匹配、布局生成、评价优化四个 Agent 职责模块为基础，支持从生产需求输入到多产线布局设计、三维校核、达产仿真和方案保存的完整设计流程。

**在线体验：** [产线智设 V18.76](https://rainylian.github.io/intelligent-production-line-layout/)

## 一、系统功能

系统支持机械零件加工、饮料包装、电子产品装配、陶瓷餐盘及自定义生产线。

| 功能 | 主要内容 |
|---|---|
| 需求分析 | 提取生产需求中的明确参数，允许用户核对并确认，依据工艺模板生成初始工序链。 |
| 工艺与设备匹配 | 将工序功能映射到设备能力，支持调整设备、增删工序、并联设备、缓存配置及工艺合理性检查。 |
| 多产线配置 | 在同一厂房内新增、复制和切换生产线，独立配置各线工艺及设备，支持共享物流车队。 |
| 厂房与布局设计 | 设置厂房尺寸、出入口、仓储、障碍物及通道，生成直线型、U 型、并行型和多线分区布局候选。支持二维坐标编辑、吸附、相对位置约束及局部搜索。 |
| 三维展示与校核 | 支持三维厂房及设备展示、视角调整、尺寸测量、二维分屏、空间编辑、静态空间检查和动态干涉采样。 |
| 达产仿真 | 按相同运行时间比较候选方案，试算共享车队规模、设备利用率、物料流转、产量、日目标及瓶颈，结合设备费用和布局指标辅助选型。 |
| 方案评价与项目管理 | 调整评价权重，比较候选方案，确认布局，支持本地自动保存、历史版本、JSON 项目导入与导出、设计摘要及报告。 |

## 二、设计流程

V18.76 将原型中的需求梳理、工艺设备映射、约束定义、知识检索、布局生成、方案评价及方案确认七项设计任务整合为五步操作流程。

1. **说明需求**：选择生产线类型，输入生产需求，核对系统提取的参数并分析需求。
2. **配置生产线**：调整工序和设备映射，添加多条生产线，设置设备数量、缓存与产能参数。
3. **设置厂房**：定义厂房尺寸、设备间距、通道、仓储及其他设施约束。
4. **设计布局**：生成并编辑候选布局，检查几何约束和物料传送关系，进入三维预览进行空间校核与运行仿真。
5. **比较与保存**：比较通过静态检查的候选方案，分析产量、设备利用率、物流与预算，进行达产试算并保存选定方案。

## 三、团队成员与多 Agent 协作

项目采用“组长基础框架与集成 + 四个 Agent 职责模块”的分工方式。

| 角色 | 负责人 | 核心代码 | 主要职责 |
|---|---|---|---|
| Agent 1 · 需求分析 | Dong Shang Jie（组员一） | `src/agents/requirementsAgent.js` | 解析生产需求，识别场景及参数，生成初始工序并支持需求确认。 |
| Agent 2 · 工艺设备匹配 | Wang Qi Fan（组员二） | `src/agents/processEquipmentAgent.js` | 建立工序与设备的匹配关系，支持工艺调整、多产线设备配置和工艺核对。 |
| Agent 3 · 布局生成 | Lu Zi Lin（组员三） | `src/agents/layoutGenerationAgent.js` | 汇总布局约束，生成布局候选、设备位置及搬运路径，检查几何可行性。 |
| Agent 4 · 评价优化 | Lian Xin Yu（组长） | `src/agents/evaluationOptimizationAgent.js` | 比较布局方案、组织评价指标、支持方案确认及结果输出。 |
| 基础框架与系统集成 | Lian Xin Yu（组长） | `index.html`、`src/main.js`、`src/agents/shared.js` | 维护统一入口、设计流程、共享项目状态、Agent 调用、交互集成及系统发布。 |

四个 Agent 模块通过共享项目状态交换需求、工序、设备、坐标、违规项和评价结果。布局优化器将候选位置交回校核模块，再复核运行得分，形成设计、检查、评价与调整的迭代过程。

以上为团队角色分工与主要模块边界。当前系统的 Agent 由前端程序模块实现，属于角色化协同原型；成员的具体代码贡献以 GitHub 提交历史为准。早期接口设计参见 [接口约定](docs/interface-contract.md)。

## 四、主要代码模块

| 模块位置 | 功能 |
|---|---|
| `index.html`、`src/main.js` | 应用入口、项目状态及五步设计流程集成。 |
| `src/agents/demandFields.js`、`requirementsAgent.js`、`processRules.js` | 需求参数解析、工艺模板与工序核对。 |
| `src/agents/processEquipmentAgent.js`、`capacity.js`、`deviceLibrary.js` | 工艺设备匹配、产能与设备库。 |
| `src/agents/layoutGenerationAgent.js`、`audit.js`、`inspection.js`、`layoutChecks.js` | 布局生成、间距及安装余量检查。 |
| `src/agents/optimizer.js`、`operating.js` | 几何指标局部搜索与一小时运行评分复核。 |
| `src/agents/simulation.js`、`throughput.js`、`dispatch.js`、`ledger.js` | 事件推进、车辆调度、产量与物料核对。 |
| `src/agents/factory.js`、`equipment3d.js`、`run3d.js`、`dynamicCheck.js` | 三维展示、运行仿真与动态干涉采样。 |
| `src/agents/evaluationOptimizationAgent.js`、`daily.js`、`dailyWorker.js` | 方案评价、日目标计算及多配置试算。 |
| `src/agents/projects.js` | 本地项目保存、版本管理、文件导入与导出。 |

## 五、本地运行

本项目采用原生 JavaScript ES 模块、Three.js 0.187.0 及模块 Web Worker，实现纯前端运行，无需后端服务或前端编译。

### 方法一：Python（推荐）

安装 Python 3 后，在 GitHub 仓库根目录执行：

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

打开 <http://127.0.0.1:4173/>，在终端按 `Ctrl+C` 停止服务。

### 方法二：Node.js

安装 Node.js 18 或更高版本，在仓库根目录执行：

```bash
node preview.mjs
```

打开 <http://127.0.0.1:4276/>。

GitHub 仓库已包含 Three.js 必需文件（`vendor/three/`），运行无需另行安装依赖。建议使用支持 WebGL 2 的现代浏览器，并通过本地 HTTP 服务访问。

## 六、示例项目与数据保存

通过“我的项目 → 导入项目”载入 [示例项目](examples/README.md)：

- [机械零件加工与安装偏差](examples/01%20机械零件加工与安装偏差.lineflow.json)
- [双线包装与共享车队](examples/02%20双线包装与共享车队.lineflow.json)
- [双线案例 51 项试算结果](examples/双线案例_51项试算.csv)

项目保存在当前浏览器的本地存储中。更换设备、浏览器或访问端口前，请先导出 JSON 项目文件进行备份。

同一浏览器和站点首次打开 V18.76 时，系统会尝试读取 V17 保存的单个案例，作为“V17 迁移草稿”保存。旧版案例中的厂房参数不完整时，新版暂用 30 × 16 米厂房、1 米设备间距和 1.5 米通道宽度，请复核后再采用方案。

## 七、项目结构

```text
index.html              页面入口
src/
  main.js               应用框架和流程集成
  style.css             主界面样式
  factory.css           三维厂房界面样式
  studio.css            布局工作区相关样式
  agents/               Agent 职责模块、校核、仿真及项目管理
vendor/three/           Three.js 0.187.0 必要运行文件
docs/                   接口约定与设计说明
examples/               示例项目与试算结果
preview.mjs             本地 Node.js 预览服务
Launcher.cs             Windows 便携启动器源码
package.json            项目配置及开发依赖
pnpm-lock.yaml          依赖锁定文件
```

## 八、在线发布与团队协作

项目采用 GitHub Pages 发布，仓库根目录包含 `index.html`、`README.md` 和 `src/`。

- 在 GitHub 仓库的 **Settings → Pages** 中选择 **Deploy from a branch**，部署来源为 `main` 分支及 `/ (root)`。
- 小组成员使用各自的 GitHub 账号在分支上提交负责内容，通过 Pull Request 进行审查和集成。
- Pull Request 中记录修改功能、验证方法及负责人，保留项目历史与成员贡献记录。

## 九、实现范围与技术说明

系统为课程设计原型，通过已实现的规则和仿真模型辅助布局设计。静态检查、安装余量及动态干涉记录分别呈现；静态违规方案不参与评分，发现动态疑似干涉时暂停推荐相关方案。设备三维模型、价格、节拍及让行阈值采用教学示例数据，实际工程应用仍需结合设备参数及现场条件进一步校核。

Three.js 运行文件的许可证见 [vendor/three/LICENSE](vendor/three/LICENSE)，`package.json` 与 `pnpm-lock.yaml` 用于开发环境依赖恢复。Windows 便携启动器使用 .NET Framework，可在仓库根目录使用 C# 编译器执行 `csc /codepage:65001 /out:启动产线智设.exe Launcher.cs` 重新生成。
