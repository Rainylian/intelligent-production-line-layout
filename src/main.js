import {bindFields,applyFields} from './agents/demandFields.js';
import {inspectionLines} from './agents/inspection.js';
import {groupItem,capacityRows,deviceCount} from './agents/capacity.js';
import {workflowUI} from './agents/workflowUI.js';
import {spatialTools} from './agents/spatial.js';
import {openReport} from './agents/report.js?v=18.76-lineforge';
import {relationsOf,describeRel} from './agents/relations.js';
import {showDecision,decisionText} from './agents/decision.js';
import {guideSteps} from './agents/guide.js';
import {investmentTools,investmentText} from './agents/investment.js';
import {capacityTools,capacityText} from './agents/capacity.js';
import {deviceTools} from './agents/deviceLibrary.js';
import {freeTools} from './agents/freeLayout.js';
import {mixedControls} from './agents/mixed.js';
import {arrangeStudio} from './agents/studio.js';
import {createLibrary,projectBar} from './agents/projects.js';
import {formulaNote} from './agents/rating.js';
import {linkText} from './agents/links.js';
import {doorName,gateSummary} from './agents/doors.js';
import {checkLine,processPanel,processBlocks,applyCorrection} from './agents/processRules.js';
import {optimizationSummary} from './agents/optimizer.js';
import {bindEditor} from './agents/editor.js';
import {bindSite,siteErrors} from './agents/site.js';
import { esc, stages } from './agents/shared.js?v=18.76-ui.20261219';
import { analyzeDemand, renderRequirementsPage, suggestedRequest } from './agents/requirementsAgent.js?v=18.76-ui.20261219';
import { renderEquipmentPage } from './agents/processEquipmentAgent.js?v=18.76-ui.20261219';
import {
  scoreLayouts, recommendation, generateLayouts, getKnowledge, renderConstraintsPage, renderKnowledgePage, renderOptimizationPage
} from './agents/layoutGenerationAgent.js?v=18.76-ui.20261219';
import { canConfirm, renderClosurePage, renderEvaluationPage } from './agents/evaluationOptimizationAgent.js?v=18.76-ui.20261219';

// Part 1 of 5: team lead's application shell, shared state, and Agent orchestration.
const app = document.querySelector('#app');
let state = {
  zones: [], lines: [], active: 0, stage: 0, request: suggestedRequest('饮料包装生产线'), drafts: {}, analyzed: false,
  product: '饮料包装生产线', steps: [], unlocked: 0, equipment: [], needs: [], stations: [], relationships: [],
  machines: [], confirmed: false, layouts: [], picked: 0,
  saved: false, length: 30, width: 16, safety: 1, aisle: 1.5,
  flow: 60,
  ran: false, query: '', memo: ''
};

function linePanel() {
  const l = state.lines[state.active];
  return `<section class="panel"><div class="panel-head"><h3>生产线管理 · ${state.lines.length} 条</h3><span class="pill">共用一个厂房</span></div>
    <div class="layout-tabs">${state.lines.map((p,i)=>`<button data-line="${i}" class="${i===state.active?'active':''}">${i+1} · ${esc(p.title)}（${deviceCount(p)} 台）</button>`).join('')}</div>
    <div class="line-tools"><label class="field">当前产线名称<input id="lineName" maxlength="24" value="${esc(l.title)}"></label>
    <button class="soft" id="cloneLine">复制当前线</button><button class="soft" id="removeLine" ${state.lines.length===1?'disabled':''}>删除当前线</button></div>
    <div class="line-tools"><label class="field">选择新产线类型<select id="newType">${['机械零件加工线','电子产品装配线','饮料包装生产线','陶瓷餐盘生产线','自定义生产线'].map(x=>`<option>${x}</option>`).join('')}</select></label><button class="primary" id="addLine">＋ 新增产线</button></div>
    <p>切换产线名称，分别设置每条线的工序和设备。</p></section>`;
}

function renderShell(content) {
  const order=[0,1,2,4,5], step=order.indexOf(state.stage);
  const tips=['先选生产线类型，再点击“分析需求”。可以直接使用预填示例。','在这里添加第二条生产线。切换标签可单独更换设备或拖动工序。请先处理工艺检查中列出的所有问题。','填写厂房尺寸，按需添加设施。没有固定障碍物时可直接继续。','生成方案后点击方案名称切换布局。拖动设备可修改位置，红色问题需要先解决。','点击方案卡片查看平面图。调整偏好会更新推荐，请手动选择要保存的方案。'];
  app.innerHTML = `<header class="top"><div class="logo">⬡</div><div><b>LineForge 智造经纬</b><small>生产线布局设计</small></div><span class="top-status">第 ${step+1} 步 / 共 5 步</span><button class="outline" id="help" aria-expanded="false">操作帮助</button></header>
    <main>${projectBar()}<div class="workspace-grid"><nav class="stages"><div class="rail-label">设计流程 <small>${step+1} / 5</small></div>${stages.map((name,i)=>
      `<button data-stage="${order[i]}" ${order[i]>state.unlocked?'disabled':''} class="stage ${i===step?'current':i<step?'passed':''}" ${i===step?'aria-current="step"':''}><i>${i<step?'✓':i+1}</i><span>${name}</span><em>${i===step?'当前':order[i]>state.unlocked?'待开始':'可查看'}</em></button>`).join('')}</nav>
    <div class="stage-content"><aside id="tips" hidden>${tips[step]}</aside>${content}
    <details class="learn"><summary>课程原理与计算说明</summary><p>需求分析、设备匹配、布局生成和评价四个模块通过共享数据配合。系统按场景和关键词选取工序模板，将工艺功能（FR）对应到设备（DP），再检查边界、间距和路线。</p><p>系统生成直线型、U 型和并行型布局，多线项目还可独立分区排布，通过静态检查的方案统一模拟运行 1 小时，结合产出、设备利用、搬运效率、距离、紧凑程度、周边留空和设备预算评分。布局偏好滑块调整距离与紧凑程度的相对权重。需求清单中的重要程度仅供记录。</p></details>
    <footer>课程演示 · 检查结果仅适用于当前输入和已实现的规则</footer></div></div></main>`;
  app.querySelectorAll('[data-stage]').forEach(button => button.onclick = () => { state.stage = +button.dataset.stage; render(); });
  app.querySelector('#help').onclick = e=>{
    const box=app.querySelector('#tips');box.hidden=!box.hidden;
    e.currentTarget.setAttribute('aria-expanded',String(!box.hidden));if(!box.hidden)box.scrollIntoView({block:'nearest'});
  };
}

let lastPage=-1;
function render() {
  if(state.stage>1 && processBlocks(state).length){state.unlocked=state.stage=1;state.ran=false;state.layouts=[]}
  if (state.stage === 6 && !canConfirm(state)) state.stage = state.ran ? 5 : 4;
  state.unlocked = Math.max(state.unlocked, state.stage);
  if(state.ran&&state.layouts.length&&state.stage>=4)scoreLayouts(state.layouts,state.flow,state);
  const pages = [renderRequirementsPage, renderEquipmentPage, renderConstraintsPage,
    renderKnowledgePage, renderOptimizationPage, renderEvaluationPage, renderClosurePage];
  if (state.stage === 1) renderShell(renderEquipmentPage(state.lines[state.active],linePanel()+processPanel(state.lines,state.active),processBlocks(state).length>0));
  else renderShell(pages[state.stage](state));
  app.classList.toggle('studio',state.stage===4);
  if(state.stage===4)arrangeStudio(app,state,()=>library.save(),render);
  if(state.stage===4)mixedControls(app,state,render,generateLayouts,scoreLayouts);
  if(state.stage===1)deviceTools(app,state,only=>{if(!only){state.layouts=[];state.unlocked=1;state.ran=state.saved=false;state.picked=0}render()});
  if(state.stage===4)freeTools(app,state,render,()=>library.save());
  bindInteractions();
  if(state.stage===0)bindFields(app,state);
  if(state.stage===1 || (state.stage===5 && canConfirm(state))){
    const refreshCapacity=capacityTools(app,state,()=>library.save(),render);
    app.querySelector('#lineName')?.addEventListener('input',refreshCapacity);
    investmentTools(app,state,()=>library.save(),render);
  }
  showDecision(app,state,render,()=>library.save());
  guideSteps(app,state);
  spatialTools(app,state,()=>library.save(),render);
  library.bind();
  workflowUI(app,state);
  if(lastPage!==state.stage){lastPage=state.stage;window.scrollTo(0,0)}
}

function bindInteractions() {
  if(state.stage===4 && state.ran && state.edit)bindEditor(app,state,render);
  if(state.stage===2)bindSite(app,state,render);
  const line = state.lines[state.active] || state;
  function changed() {
    state.layouts = []; state.unlocked = 1; state.ran = state.saved = false;
    state.picked = 0; state.query = ''; render();
  }
  app.querySelectorAll('[data-switch-line]').forEach(b=>b.onclick=()=>{state.active=+b.dataset.switchLine;render()});
  app.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>{
    const issue=checkLine(line).rows[+b.dataset.fix];
    applyCorrection(line,issue);changed();
  });
  app.querySelector('#processDraft')?.addEventListener('click',()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({status:'工序草稿，未通过核对',lines:state.lines.map(l=>({title:l.title,product:l.product,steps:l.steps.map((step,i)=>({step,machine:l.equipment.find(m=>m.id===l.machines[i])?.name})),issues:checkLine(l).rows.map(r=>r.msg)}))},null,2)],{type:'application/json'}));
    a.download='工序配置草稿.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  });
  app.querySelectorAll('[data-line]').forEach(b=>b.onclick=()=>{state.active=+b.dataset.line;render()});
  const nameInput = app.querySelector('#lineName');
  nameInput?.addEventListener('input',()=>{
    line.title = nameInput.value.trim() || line.product;
    const tab = app.querySelector(`[data-line="${state.active}"]`);
    tab.textContent = `${state.active+1} · ${line.title}（${deviceCount(line)} 台）`;
    state.saved = false;
  });
  app.querySelector('#addLine')?.addEventListener('click',()=>{
    const product = app.querySelector('#newType').value;
    state.active = state.lines.push({...analyzeDemand(product,suggestedRequest(product)),title:product})-1;
    changed();
  });
  app.querySelector('#cloneLine')?.addEventListener('click',()=>{
    state.active = state.lines.push({...structuredClone(line),bandWidth:null,reviews:{},title:line.title.slice(0,20)+' 副本'})-1;
    changed();
  });
  app.querySelector('#removeLine')?.addEventListener('click',()=>{
    if(state.lines.length<2 || !confirm('删除当前产线及其工序？')) return;
    state.lines.splice(state.active,1);
    state.active = Math.min(state.active,state.lines.length-1);
    Object.assign(state,state.lines[0]); changed();
  });
  app.querySelectorAll('[data-remove-step]').forEach(b=>b.onclick=()=>{
    if(line.steps.length<2)return;
    line.reviews={}; line.steps.splice(+b.dataset.removeStep,1);line.machines.splice(+b.dataset.removeStep,1);changed();
  });
  for (const control of app.querySelectorAll('[data-need], [data-need-weight]')) {
    control.onchange = () => {
      if (control.type === 'checkbox') state.needs[control.dataset.need].selected = control.checked;
      else state.needs[control.dataset.needWeight].weight = Number(control.value);
      state.saved=false;
      library.save();
    };
  }
  app.querySelectorAll('#back').forEach(button => button.onclick = () => { state.stage = state.stage===4?2:Math.max(0,state.stage-1); render(); });
  app.querySelectorAll('#next').forEach(button => button.onclick = () => { state.stage = Math.min(5, state.stage + 1); render(); });

  app.querySelector('#product')?.addEventListener('change', event => {
    state.drafts[state.product] = app.querySelector('#request').value;
    state.product = event.target.value;
    state.request = state.drafts[state.product] ?? suggestedRequest(state.product);
    state.layouts = [];
    state.ran = false; state.saved = false; state.unlocked = state.stage;
    state.confirmed = false;
    state.saved = false;
    state.needs = [];
    state.stations = [];
    state.relationships = [];
    state.unlocked = 0;
    state.analyzed = false;
    render();
  });
  app.querySelector('#request')?.addEventListener('input', event => {
    state.request = event.target.value;
    app.querySelector('#next').disabled = true;
    app.querySelectorAll('[data-stage]').forEach(button => { button.disabled = +button.dataset.stage > 0; });
    state.unlocked = 0;
    state.analyzed = false;state.saved=false;state.ran=false;state.layouts=[];
  });
  app.querySelector('#analyze')?.addEventListener('click', () => {
    if(state.lines.length && !confirm('重新分析会重置第 1 条线的工序、设备、节拍和报价，并清除已生成的布局。其他产线和项目备注保留。继续吗？')) return;
    state.product = app.querySelector('#product').value;
    state.request = app.querySelector('#request').value;
    applyFields(app,state);
    const draft = analyzeDemand(state.product, state.request);
    state.lines[0] = {...draft,title:draft.product};
    state.active = 0;
    state.equipment = draft.equipment;
    state.steps = draft.steps;
    state.machines = draft.machines;
    state.needs = draft.needs;
    state.stations = draft.stations;
    state.relationships = draft.relationships;
    state.unlocked = 0;
    state.query = '';
    state.saved = false;
    state.confirmed = false;
    state.analyzed = true;
    state.layouts = [];
    state.ran = false; state.saved = false; state.unlocked = state.stage;
    render();
  });

  app.querySelector('#add-process')?.addEventListener('click', () => {
    const host = app.querySelector('.mapping-bottom');
    const pending=app.querySelector('.inline-step input');
    if(pending){pending.focus();return}
    const form = document.createElement('div');
    form.className = 'inline-step';
    form.innerHTML = `<input aria-label="工序名称" placeholder="输入工序名称"><select aria-label="匹配设备">${line.equipment.map(machine => `<option value="${machine.id}">${esc(machine.name)}</option>`).join('')}</select><button type="button">加入工艺链</button>`;
    host.before(form);
    form.querySelector('button').onclick = () => {
      const name = form.querySelector('input').value.trim();
      if (!name) { form.querySelector('input').focus(); return; }
      line.reviews={}; line.steps.push(name);
      line.machines.push(form.querySelector('select').value);
      state.layouts = [];
      state.ran = false; state.saved = false; state.unlocked = state.stage;
      render();
    };
  });
  app.querySelector('#confirm-equip')?.addEventListener('click', () => { if(processBlocks(state).length)return;state.confirmed = true; state.stage = 2; render(); });

  app.querySelector('#save-constraints')?.addEventListener('click', () => {
    if(siteErrors(state).length)return;
    state.stage = 4;
    render();
  });

  app.querySelector('#search')?.addEventListener('click', () => {
    state.query = app.querySelector('#query').value.trim();
    const query = state.query || state.product;
    const hits = getKnowledge(state).filter(item =>
      (item.title + item.desc + item.tag).toLowerCase().includes(query.toLowerCase()) ||
      query.split(/[\s、，,]+/).some(word => word.length > 1 && (item.title + item.desc + item.tag).toLowerCase().includes(word)));
    const result = app.querySelector('#knowledge-result');
    result.textContent = hits.length ? hits.map(item => `${item.title}：${item.desc}`).join(' ｜ ') : `未找到完全匹配项。当前工艺链为：${state.steps.join(' → ')}`;
    result.classList.add('highlight');
  });

  app.querySelector('#optimize')?.addEventListener('click', () => {
    if(state.ran && state.edit?.dirty && !confirm('重新生成将替换全部方案，包括自由布局、手动编辑和锁定状态，继续吗？'))return;
    state.edit={index:0,group:false,full:false,history:[]};
    state.layouts = generateLayouts(state);
    state.unlocked = 4; state.saved = false;
    state.ran = true;
    state.picked = Math.max(0,state.layouts.findIndex(l=>l.recommended));
    render();
  });
  app.querySelectorAll('[data-layout]').forEach(button => button.onclick = () => { state.picked = +button.dataset.layout; state.saved = false; render(); });
  app.querySelectorAll('[data-map]').forEach(select => select.onchange = () => {
    const index = +select.dataset.map;
    line.reviews={}; line.machines[index] = select.value;
    const description = select.closest('.mapping-row')?.querySelector('small');
    if (description) description.textContent = line.equipment.find(machine => machine.id === select.value)?.func || '';
    state.layouts = [];
    state.ran = false; state.saved = false; state.unlocked = state.stage;
    render();
  });
  app.querySelectorAll('[data-process-row]').forEach(row => {
    row.addEventListener('dragstart', event => {
      event.dataTransfer.setData('text/plain', row.dataset.processRow);
      event.dataTransfer.effectAllowed = 'move';
      row.classList.add('dragging');
    });
    row.addEventListener('dragend', () => row.classList.remove('dragging'));
    row.addEventListener('dragover', event => { event.preventDefault(); row.classList.add('drag-over'); });
    row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
    row.addEventListener('drop', event => {
      event.preventDefault();
      row.classList.remove('drag-over');
      const from = Number(event.dataTransfer.getData('text/plain'));
      const to = Number(row.dataset.processRow);
      if (!event.dataTransfer.getData('text/plain') || !Number.isInteger(from) || from<0 || from>=line.steps.length || from === to) return;
      line.reviews={}; const [step] = line.steps.splice(from, 1);
      const [machine] = line.machines.splice(from, 1);
      line.steps.splice(to, 0, step);
      line.machines.splice(to, 0, machine);
      state.layouts = [];
      state.ran = false; state.saved = false; state.unlocked = state.stage;
      render();
    });
  });
  app.querySelector('#balance')?.addEventListener('input', event => {
    state.flow = Number(event.target.value);
    app.querySelector('#savedNote')?.remove();
    const note=app.querySelector('#selectedScore');
    state.saved = false;
    scoreLayouts(state.layouts, state.flow,state);
    if(note)note.textContent=state.layouts[state.picked].score+" 分";
    app.querySelector('#flowLabel').textContent = '少搬运 ' + state.flow + '%';
    app.querySelector('#areaLabel').textContent = '布局紧凑 ' + (100-state.flow) + '%';
    const summary = app.querySelector('#recommend');
    if (summary) summary.textContent = recommendation(state);
    if(state.stage===5)return showDecision(app,state,render,()=>library.save());
    app.querySelectorAll('[data-layout]').forEach(btn => {
      const l = state.layouts[btn.dataset.layout];
      if (!l.feasible) return;
      const value = btn.querySelector('strong');
      if (value) value.innerHTML = l.score + '<small>分</small>';
      else btn.textContent = l.name + ' · ' + l.score + '分';
    });
  });

  app.querySelector('#memo')?.addEventListener('input',ev=>{state.memo=ev.target.value;state.saved=false;app.querySelector('#savedNote')?.remove()});
  app.querySelector('#save')?.addEventListener('click', () => {
    if (!canConfirm(state)) return render();
    state.memo = app.querySelector('#memo').value;
    state.saved = library.save(true);
    render();
  });
  app.querySelector('#report')?.addEventListener('click',()=>{if(canConfirm(state))openReport(app,state)});
  app.querySelector('#download')?.addEventListener('click', () => {
    if (!canConfirm(state)) return render();
    const text = `智能生产线设计摘要\n${inspectionLines(state.layouts[state.picked]).join("\n")}\n厂房：${state.length} × ${state.width} m，间距 ${state.safety} m，通道宽度 ${state.aisle} m\n设施：${state.zones.map((z,i)=>doorName(z)+(i+1)+" 左下角 ("+z.left+", "+z.bottom+") 尺寸 "+z.w+" × "+z.h+" m").join("；")||"无"}\n需求：${state.request}\n工序：${state.lines.map((p,i)=>`\n${i+1} · ${p.title}：${p.steps.map((step,j)=>step+'（'+p.equipment.find(m=>m.id===p.machines[j]).name+'）').join(' → ')}`).join('')}\n设备投资\n${investmentText(state)}\n理论产能\n${capacityText(state)}\n工艺核对：${state.lines.map((l,i)=>(i+1)+"线 "+(checkLine(l).rows.map(r=>r.msg).join("；")||"符合示例模板")).join("\n")}\n布局：${state.layouts[state.picked]?.name || '未生成'}${state.layouts[state.picked].plan?"\n初始分区（从上到下）："+state.layouts[state.picked].plan.bands.map((b,i)=>(i+1)+"线 "+b.label+" 宽 "+b.width.toFixed(2)+" m").join("；"):""}\n自建设备：${state.lines.flatMap((l,k)=>l.equipment.filter(m=>m.custom&&l.machines.includes(m.id)).map(m=>(k+1)+"线 "+m.name+" · "+m.step+" · "+m.w+" × "+m.h+" m · 节拍 "+(m.cycle??"未填")+" 秒/件 · 设备库原价 "+(m.cost??"未填")+" 元")).join("；")||"无"}\n设备中心坐标（米）与旋转角度：\n${state.layouts[state.picked].placements.map((p,i)=>(i+1)+" "+p.name+" ("+p.x.toFixed(3)+", "+p.y.toFixed(3)+") "+(p.angle||0)+"°"+(p.locked?" 已锁定":"")).join("\n")}\n${decisionText(state)}\n持续位置约束\n${relationsOf(state.layouts[state.picked].placements).map(describeRel).join("\n")||"无"}\n评分依据：${formulaNote(state)}\n评分：${state.layouts[state.picked].score} 分（少搬运 ${state.flow}%，布局紧凑 ${100-state.flow}%）\n布局范围：${state.layouts[state.picked].envelope.toFixed(1)} m²\n工位接驳（出料边 → 进料边）：\n${linkText(state.layouts[state.picked])}\n进出厂检查：${gateSummary(state.layouts[state.picked])}\n指标：物流距离 ${state.layouts[state.picked]?.distance.toFixed(1) || '-'} m；设备占地 ${state.layouts[state.picked]?.area.toFixed(1) || '-'} m²${state.layouts[state.picked].optimization?"\n智能优化记录\n"+optimizationSummary(state.layouts[state.picked].optimization).join("\n"):""}\n备注：${state.memo || ''}`;
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    anchor.download = '生产线设计摘要.txt';
    anchor.click();setTimeout(()=>URL.revokeObjectURL(anchor.href),1500);
  });
  app.querySelector('#restart')?.addEventListener('click',library.create);
}
const library=createLibrary(app,structuredClone(state),()=>state,next=>{
  state=next;lastPage=-1;render();
});
library.start();









