import { equipmentFor, esc, sectionTitle } from './shared.js?v=18.76-ui.20261219';


// Agent 1: turn the user's natural-language production request into a draft workflow.
export function analyzeDemand(product, request) {
  const text = `${product} ${request}`.toLowerCase();
  const equipment = equipmentFor(product, request);
  const steps = equipment.map(machine => machine.step);
  const stations = equipment.map((machine,index) => ({
    order: index + 1, process: machine.step, machine: machine.name
  }));
  const relationships = stations.slice(1).map((station, index) => ({
    from: stations[index].machine,
    to: station.machine,
    relation: '顺序衔接',
    flow: `${steps[index]}完成后，工件/产品转入${steps[index + 1]}`
  }));
  const needs = [
    { level: '必备', text: `完成${steps[0]}至${steps.at(-1)}的完整工艺流程`, reason: '由产线类型推测', weight: 100 },
    { level: '必备', text: '设备按工艺顺序衔接，物料可连续流转', reason: '由工序链推测', weight: 100 },
    { level: '必备', text: '设备不越出厂房边界且相互不碰撞', reason: '通用工程约束', weight: 100 },
    { level: '必备', text: '保留人员安全通道与设备操作空间', reason: '通用安全需求', weight: 100 },
    { level: '期望', text: '缩短工序间物料输送距离', reason: '由连续生产目标推测', weight: 85 },
    { level: '期望', text: '提高厂房空间利用率', reason: '由布局设计目标推测', weight: 75 },
    { level: '可选', text: '支持设备扩展或后续产能提升', reason: '通用扩展需求', weight: 60 }
  ];
  const inferred = [
    [/低成本|成本低|预算|节约成本/, '降低设备与建设成本', '成本目标关键词'],
    [/高速|高产|产能|每小时|效率/, '满足目标产能并减少工序等待', '产能/效率关键词'],
    [/质量|精度|合格率|检测|质检/, '设置关键质量检测工位并保证检测覆盖', '质量关键词'],
    [/自动化|无人|自动/, '提高自动化程度并减少人工搬运', '自动化关键词'],
    [/节能|能耗|环保|低碳/, '降低能源消耗并考虑环保要求', '能耗/环保关键词'],
    [/柔性|多品种|换型|定制/, '支持多品种生产与工艺切换', '柔性生产关键词'],
    [/缩短|距离|物流|输送/, '优先缩短物料输送距离', '用户明确提出'],
    [/安全|通道|防护/, '强化人员通道与设备安全防护', '用户明确提出']
  ];
  for (const [pattern, need, reason] of inferred) {
    if (pattern.test(text) && !needs.some(item => item.text === need)) {
      needs.push({ level: '期望', text: need, reason, weight: 85 });
    }
  }
  return { product, request, steps, equipment, machines: equipment.map(machine => machine.id), stations, relationships, needs };
}

export function suggestedRequest(product) {
  const drafts = {
    '饮料包装生产线': '我需要一条饮料包装生产线，包含空瓶供料、瓶身清洗、定量灌装、旋盖封口、贴标喷码、装箱和成品缓存。请让工位按工艺顺序连续衔接，减少人工搬运和输送距离，并考虑卫生清洁、质量检测、安全通道及后续扩产。',
    '电子产品装配线': '我需要一条电子产品装配线，包含电子元件供料、PCB 上板、插件/贴装、焊接、螺钉紧固、功能检测和成品包装工位。请按装配顺序衔接工位，焊接后安排检测，不良品便于分流返修，同时考虑防静电、人员操作空间、减少搬运和柔性换型。',
    '陶瓷餐盘生产线': '我需要一条陶瓷餐盘生产线，包含陶土供料、原料成型、干燥、窑炉烧制、表面处理、质量检测和包装入库工位。请按工艺顺序布局，干燥与烧制环节考虑热工安全，检测工位靠近后段，并预留暂存空间、人员通道和成品搬运路线。',
    '机械零件加工线': '我需要一条机械零件加工线，包含毛坯上料、粗加工、精加工、去毛刺/清洗、尺寸检测和成品分拣工位。请按加工先后顺序衔接设备，检测安排在关键加工之后，并考虑切屑清理、安全操作空间、减少在制品搬运和设备维护通道。',
    '自定义生产线': '我需要一条自定义生产线，请根据我补充的产品、工序和产能要求推测需要的工位，并整理工序先后关系、质量要求、安全通道和物料输送需求。'
  };
  return drafts[product] || drafts['自定义生产线'];
}

export function renderRequirementsPage(state) {
  return `${sectionTitle('第 1 步 / 5', '你想生产什么？', '先选第一条产线，再分析需求。可以直接使用示例，也可以改写生产要求。')}
    <div class="cols"><section class="panel"><h3>生产场景</h3>
      <label class="field">产品/生产线类型<select id="product">
        <option ${state.product === '饮料包装生产线' ? 'selected' : ''}>饮料包装生产线</option>
        <option ${state.product === '机械零件加工线' ? 'selected' : ''}>机械零件加工线</option>
        <option ${state.product === '电子产品装配线' ? 'selected' : ''}>电子产品装配线</option>
        <option ${state.product === '陶瓷餐盘生产线' ? 'selected' : ''}>陶瓷餐盘生产线</option>
        <option ${state.product === '自定义生产线' ? 'selected' : ''}>自定义生产线</option>
      </select></label>
      <label class="field">描述产品和生产要求<textarea id="request" placeholder="例如：我需要一条饮料包装生产线，厂房约 30×16 米，重点是缩短输送距离并保留安全通道。">${esc(state.request)}</textarea></label>
      <button class="primary" id="analyze">✳ 分析需求</button></section>
      <section class="panel"><div class="panel-head"><h3>建议的生产流程</h3><span class="pill">${state.analyzed ? '已分析' : '待分析'}</span></div>
      ${state.analyzed ? `<p class="agent-note">已识别设计对象：<b>${esc(state.product)}</b>。下列工位和需求是基于当前描述的初步推测，请核对后进入下一阶段。</p>
        <h4>建议工位与设备</h4><div class="station-list">${(state.stations || []).map(station => `<article class="station-item"><b>${station.order}. ${esc(station.machine)}</b><span>${esc(station.process)}</span></article>`).join('')}</div>
        <details class="learn"><summary>查看工位之间如何衔接</summary><div class="relationship-list">${(state.relationships || []).map((link, index) => `<div class="relationship-item"><b>${esc(link.from)}</b><span>→ ${esc(link.relation)} →</span><b>${esc(link.to)}</b><small>${esc(link.flow)}</small></div>`).join('')}</div>
        </details><details class="learn"><summary>核对设计要求（可选）</summary><p>这里的勾选与重要程度用于记录需求，不会关闭必要检查或调整评分。</p><div class="need-list">${(state.needs || []).map((need, index) =>
          `<label class="need" title="推测依据：${esc(need.reason)}"><input type="checkbox" data-need="${index}" ${need.selected === false ? '' : 'checked'}><span class="badge ${need.level === '必备' ? 'must' : ''}">${need.level}</span>${esc(need.text)}<select data-need-weight="${index}" aria-label="需求权重">${[100,85,75,60,50,25].map(w => `<option ${w === need.weight ? 'selected' : ''}>${w}</option>`).join('')}</select><small>${esc(need.reason)}</small></label>`).join('')}</div>
        <div class="method-note">按所选场景和关键词整理工艺。第 2 步核对设备与预算，第 3 步检查厂房，第 5 步试算日产量。</div></details>`
        : '<div class="placeholder">点击左侧的“分析需求”，这里会列出建议工位和设计要求。</div>'}</section></div>
      <div class="nav-actions"><span>厂房尺寸可在第 3 步复核。</span><button class="primary" id="next" ${state.analyzed ? '' : 'disabled'}>配置生产线 →</button></div>`;
}

