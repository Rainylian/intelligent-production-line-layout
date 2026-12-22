import {assess,context} from './operating.js';
import {freightErrors,freightPanel,sampleZones,viaStore,segments,vehiclePose,cargoText} from './freight.js';
import {branchSVG} from './branches.js';
import {groupItem,capacityRows,deviceCount} from './capacity.js';
import {combineChecks,reviewCount,draftLabel} from './layoutChecks.js';
import {machineView} from './machineView.js';
import {splitPlan,checkBands,mixTitle,bandDrawing} from './mixed.js';
import {rating,ratingBasis,formulaNote} from './rating.js';
import {connectDoors,gateSummary} from './doors.js';
import {processBlocks} from './processRules.js';
import {inspectSpace,issuePanel} from './audit.js';
import {editorPanel} from './editor.js';
import {fitSite,siteErrors,sitePanel,facilityLayer,zoneKey,blockedSpan} from './site.js';
import {chooseLinks,connectPair,linkMarkers} from './links.js';
import { esc, sectionTitle } from './shared.js?v=18.76-ui.20261219';

// Agent 3A: define facility bounds and display the current engineering constraints.
export function renderConstraintsPage(state) {
  return `${sectionTitle('第 3 步 / 5', '设置厂房环境', '先填写厂房长宽，再按需添加立柱、出入口和通道。厂房尺寸用米，安装偏差用毫米。')}
    <div class="cols"><section class="panel"><h3>厂房尺寸与预留空间</h3><div class="inputs-grid">
      <label class="field">长度（m）<input id="length" type="number" value="${state.length}"></label><label class="field">宽度（m）<input id="width" type="number" value="${state.width}"></label>
      <label class="field">最小安全间距（m）<input id="safety" type="number" step=".1" value="${state.safety}"></label><label class="field">通道宽度（m）<input id="aisle" type="number" step=".1" value="${state.aisle}"></label></div>
      <label class="field">安装允许偏差（± mm）<input id="installMM" type="number" min="0" step="any" value="${state.installMM??0}"></label><p class="installHint">0 表示关闭。每个工位外框可独立沿 X、Y 偏移。自动排布时行内预留双倍偏差。检查设备间距、厂房边界和预留区，不模拟旋转、管线或三维运动误差。</p>
    <div class="constraint-box"><b>必须满足</b><p>设备不能越界或重叠。设备之间要留足间距，搬运路线要能通行。</p></div></section>
      <section class="panel"><h3>已确认设备与占地</h3><details class="equipmentList"><summary>查看各工位尺寸（共 ${state.lines.reduce((n,l)=>n+deviceCount(l),0)} 台）</summary>${state.lines.map((l,k)=>`<b>${k+1} · ${esc(l.title)}</b><ol>${l.machines.map((id,i)=>{const m=groupItem(l,i,state.safety);return `<li>${esc(l.steps[i])} · ${esc(m.name)}（${m.w} × ${m.h} m）</li>`}).join('')}</ol>`).join('')}</details><h3>布局时会检查什么？</h3><div class="constraint-network"><span>厂房边界</span><i>—</i><span>设备占地</span><i>—</i><span>安全间距</span><i>—</i><span>物流通道</span></div>
      <div class="method-note">以下设施会参与设备位置检查与搬运路线计算。</div></section></div>
      ${sitePanel(state)}
      <div class="nav-actions"><button class="soft" id="back">← 上一步</button><button class="primary" id="save-constraints">设计布局 →</button></div>`;
}

// Agent 3B: retrieve scenario knowledge from the request and current process/equipment state.
export function getKnowledge(state) {
  const text = `${state.product} ${state.request} ${state.steps.join(' ')}`.toLowerCase();
  const terms = [...new Set(state.steps.map(step => step.replace(/[\s\d]/g, '')).filter(Boolean))];
  const clean = state.steps.includes('定量灌装');
  const cnc = text.includes('机械') || text.includes('加工');
  return [
    { icon: '⚙', title: '设备知识', desc: state.lines.flatMap(l=>l.machines.map(id=>l.equipment.find(machine=>machine.id===id)?.name)).filter(Boolean).join('、') + '；按工序能力匹配', tag: '设备库命中' },
    { icon: '⇢', title: '工艺知识', desc: '全部工艺链：' + state.lines.map(l=>l.steps.join(' → ')).join(' ｜ '), tag: '工序匹配' },
    { icon: '▦', title: '布局案例', desc: clean ? '连续包装工序优先比较直线型与 U 型；关注灌装、封口和装箱衔接。' : cnc ? '加工工序按先后次序排列，检测工位邻近加工末端，缩短在制品搬运。' : '按 ' + (terms.slice(0, 4).join('、') || '当前工艺') + ' 的先后关系生成布局候选。', tag: '场景规则' },
    { icon: '⌖', title: '设计约束', desc: `厂房 ${state.length}×${state.width} m；设备边界、${state.safety} m 安全间距、${state.aisle} m 通道宽度作为硬约束。`, tag: '实时参数' }
  ];
}

export function renderKnowledgePage(state) {
  const items = getKnowledge(state);
  return `<details class="learn"><summary>查看设备、工艺和布局建议（可选）</summary><div class="knowledge-grid">${items.map(item => `<article class="knowledge"><div class="knowledge-icon">${item.icon}</div><b>${item.title}</b><p>${esc(item.desc)}</p><span>${item.tag}</span></article>`).join('')}</div>
      <label class="field">补充检索词<input id="query" value="${esc(state.query || `${state.product} ${state.steps.join(' ')} 设备 布局`)}"></label>
      <button class="primary" id="search">检索知识</button><div id="knowledge-result" class="knowledge-result">${esc(items[2].desc)} 可结合厂房尺寸与安全约束继续筛选。</div>
      </details>`;
}

// Agent 3C: generate three layout templates and check bounds and pairwise clearances.
export function generateLayouts(state) {
  const lines = state.lines?.length ? state.lines : [state];
  const colors = ['#087e76','#4464c5','#be612c','#9155ae','#a6355e','#627b24'];
  const expected = lines.reduce((n,l)=>n+l.machines.length,0);
  const types = ['直线型', 'U 型', '并行型'];
  if(lines.length>1)types.push(mixTitle);
  const layouts = types.map((name, template) => {
    const custom=template===3?splitPlan(state,lines):null;
    const plan=custom?.error?splitPlan(state,lines.map(l=>({...l,bandWidth:null}))):custom;
    const placements = [];
    const gap = Math.max(state.safety+2*(state.installMM||0)/1000, .6);
    lines.forEach((line,k) => {
    const band=plan?.bands[k].width??state.width/lines.length;
    const kind=plan?.bands[k].kind??template;
    const machines = line.machines.map((id,j)=>{
      const item = groupItem(line,j,state.safety);
      if(!item)return null;
      return {...item,line:k, step:line.steps[j], c:lines.length>1?colors[k%colors.length]:item.c,
        name:lines.length>1?`${k+1}线 · ${item.name}`:item.name};
    }).filter(Boolean);
    const count = machines.length;
    const base = plan?.bands[k].low??band*(lines.length-1-k);
    if (kind === 0) {
      const total = machines.reduce((sum, machine) => sum + machine.w, 0) + (count - 1) * gap;
      let x = Math.max(.3, (state.length - total) / 2);
      machines.forEach(machine => { placements.push({ ...machine, x: x + machine.w / 2, y: base + band / 2 }); x += machine.w + gap; });
    } else {
      const split = Math.ceil(count / 2);
      machines.forEach((machine, index) => {
        const row = kind === 1 ? (index < split ? 0 : 1) : Math.floor(index / Math.ceil(count / 2));
        const group = machines.filter((_, i) => kind === 1 ? (row === 0 ? i < split : i >= split) : Math.floor(i / Math.ceil(count / 2)) === row);
        const rowWidth = group.reduce((sum, item) => sum + item.w, 0) + (group.length - 1) * gap;
        const startX = Math.max(.4, (state.length - rowWidth) / 2);
        const rowIndex = kind === 1 ? (row === 0 ? index : index - split) : index % Math.ceil(count / 2);
        let x = startX;
        for (let i = 0; i < rowIndex; i++) x += group[i].w + gap;
        if (kind === 1 && row === 1) x = startX + rowWidth - (x - startX) - machine.w;
        const y = base + band * (kind === 1 ? (row === 0 ? .72 : .28) : (row === 0 ? .68 : .32));
        placements.push({ ...machine, x: x + machine.w / 2, y });
      });
    }
    });
    chooseLinks(placements);
    return evaluatePositions(state,name,placements,true);
  });
  return scoreLayouts(layouts,state.flow,state);
}

export function renderLayoutSVG(layout, state) {
  if (!layout?.placements.length) return '';
  const stations = layout.placements;
  const scale = 48; // CSS pixels per metre, identical on both axes.
  const left = (state.zones?.length || state.edit) ? 0 : Math.floor(Math.min(...stations.map(p => p.x - p.w / 2))) - 1;
  const right = (state.zones?.length || state.edit) ? state.length : Math.ceil(Math.max(...stations.map(p => p.x + p.w / 2))) + 1;
  const top = (state.zones?.length || state.edit) ? state.width : Math.ceil(Math.max(...stations.map(p => p.y + p.h / 2))) + 1;
  const bottom = (state.zones?.length || state.edit) ? 0 : Math.floor(Math.min(...stations.map(p => p.y - p.h / 2))) - 1;
  const width = (right - left) * scale;
  const height = (top - bottom) * scale;
  const x = metres => (metres - left) * scale;
  const y = metres => (top - metres) * scale;
  const styles = {
    in: {name:'原料进厂',color:'#067568',dash:'10 4'},
    out: {name:'成品出厂',color:'#a14919',dash:'4 3'},
    belt: { name: '传送带', color: '#395e70', dash: '4 4' },
    arm: { name: '机械臂取放', color: '#99501d', dash: '' },
    cart: { name: '转运车搬运', color: '#326f56', dash: '8 5' }
  };
  function symbol(kind) {
    if (kind === 'arm') return '<path d="M -7 6 H 1 M -4 5 L -6 -2 L 0 -7 L 6 -3 M 6 -3 l 3 -2 M 6 -3 l 1 4"/><circle cx="-6" cy="-2" r="2"/><circle cx="0" cy="-7" r="2"/>';
    if (['cart','in','out'].includes(kind)) return '<rect x="-8" y="-6" width="16" height="10" rx="2"/><path d="M -6 6 h 3 M 3 6 h 3"/>';
    return '<rect x="-9" y="-4" width="18" height="8" rx="4"/><circle cx="-5" cy="0" r="1"/><circle cx="5" cy="0" r="1"/>';
  }
  const kinds = [...new Set(layout.transfers.map(t => t.kind))];
  const legend = kinds.map(k => `<span><svg width="26" height="22" viewBox="-13 -11 26 22" aria-hidden="true"><g stroke="${styles[k].color}" stroke-width="2" fill="white">${symbol(k)}</g></svg>${styles[k].name}</span>`).join('');
  const belts = segments(layout).map(({from,to,kind,path:points,reach,label}) => {
    if (!points.length) return '';
    const path = points.map((p,i) => `${i ? 'L' : 'M'} ${x(p.x)} ${y(p.y)}`).join(' ');
    const segments = points.slice(1).map((end,i) => ({start:points[i],end}));
    const {start,end} = segments.findLast(s => s.start.x!==s.end.x || s.start.y!==s.end.y) ?? segments[0];
    const angle = Math.atan2(y(end.y)-y(start.y),x(end.x)-x(start.x));
    const arrowX = x(end.x)-4*Math.cos(angle), arrowY = y(end.y)-4*Math.sin(angle);
    const middle = segments[Math.floor(segments.length/2)];
    const cx = (x(middle.start.x)+x(middle.end.x))/2, cy = (y(middle.start.y)+y(middle.end.y))/2;
    const horizontal = start.y === end.y;
    const color = styles[kind].color;
    return `<g data-transfer="${kind}"><title>${label||((from+1)+" → "+(to+1))} · ${styles[kind].name}</title>${reach ? `<circle cx="${cx}" cy="${cy}" r="${reach*scale}" fill="none" stroke="${color}" stroke-dasharray="3 4"/>` : ''}<path d="${path}" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="${styles[kind].dash || 'none'}"/><g transform="translate(${cx} ${cy - (horizontal ? 12 : 0)})" stroke="${color}" stroke-width="2" fill="white">${symbol(kind)}</g><path d="M -7 -4 L 1 0 L -7 4 Z" transform="translate(${arrowX} ${arrowY}) rotate(${angle*180/Math.PI})" fill="${color}"/></g>`;
  }).join('');
  const blocks = stations.map((p, i) => `<g data-station="${i}" class="${state.edit?.index===i&&state.stage===4?"chosen":""}"><title>${esc(p.name)} · ${p.w} × ${p.h} m</title><rect x="${x(p.x-p.w/2)}" y="${y(p.y+p.h/2)}" width="${p.w*scale}" height="${p.h*scale}" rx="5" fill="white" stroke="${p.c}" stroke-width="2"/><rect x="${x(p.x-p.w/2)}" y="${y(p.y+p.h/2)}" width="${p.w*scale}" height="${p.h*scale}" rx="5" fill="${p.c}" opacity=".2"/>${machineView(p,i,x(p.x),y(p.y),scale)}${linkMarkers(p,x,y)}</g>`).join('');
  const key = stations.map((p,i) => `<li><b style="border-color:${p.c}">${String(i+1).padStart(2,'0')}</b><span>${esc(p.name)}<small>${esc(p.step)} · ${p.w} × ${p.h} m</small></span></li>`).join('');
  return `<div class="gate-report">${gateSummary(layout)}</div>${layout.summary.length>1?`<div class="line-tools">${layout.summary.map((l,i)=>`<b style="color:${l.color}">${i+1}线 · ${esc(state.lines[i].title)} · ${layout.plan?layout.plan.bands[i].label+" · "+Number(layout.plan.bands[i].width.toFixed(2))+" m · ":""}${l.count} 台 · ${l.distance==null?'路线不通':l.distance.toFixed(1)+' m'}</b>`).join('')}</div>`:''}<div class="drawing-scroll" tabindex="0" aria-label="设备区平面图，可滚动查看"><svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(layout.name)}设备布局"><defs><pattern id="metre-grid" width="${scale}" height="${scale}" patternUnits="userSpaceOnUse"><path d="M 0 ${scale} V 0 H ${scale}" fill="none" stroke="#d4dfdc"/></pattern></defs><rect width="100%" height="100%" fill="url(#metre-grid)"/><rect x="${x(0)}" y="${y(state.width)}" width="${state.length*scale}" height="${state.width*scale}" fill="none" stroke="#6a7874" stroke-width="2"/>${bandDrawing(layout.plan,state,y,scale)}${facilityLayer(state,x,y,scale)}${belts}${blocks}${branchSVG(layout.transfers,x,y)}</svg></div>
    <div class="drawing-legend">${zoneKey(state)}${legend}${stations.some(p=>p.shelf)?'<span style="color:#985600">▦ 实体缓存位</span>':""}${layout.transfers.some(t=>t.merge||t.split)?'<span style="color:#008e8a">● 分流</span><span style="color:#9652b6">● 合流</span><span>物流距离含平均支路</span>':""}<span>➜ 物料流向</span><span><i class="metre-key" style="width:${scale}px"></i> 1 m</span><span>每格 1 × 1 m · ${(state.zones?.length||state.edit)?'厂房全图':'设备区局部图'}</span></div><ol class="drawing-stations">${key}</ol><details><summary>查看各段搬运与距离</summary><ul>${layout.transfers.map(t => `<li>${t.line+1}线 · ${t.label||("工位 "+(t.from+1)+" → "+(t.to+1))} · ${styles[t.kind].name} · ${t.ports?t.ports+' · ':''}${t.distance === null ? '无可行路线' : t.distance.toFixed(4)+' m'}${t.reach ? ` · 示例可达半径 ${t.reach} m` : ''}</li>`).join('')}</ul></details>`;

}

export function renderOptimizationPage(state) {
  const layout = state.layouts[state.picked];
  return `${sectionTitle('第 4 步 / 5', '设计生产线布局', '先选偏好，再生成方案或自己摆放。多条产线可以分别设置排法和区域宽度。')}
    <section class="panel"><div class="panel-head"><h3>你更看重什么？</h3><span class="pill">直线型 · U 型 · 并行型${state.lines.length>1?" · 分线布局":""}</span></div><div>${preference(state)}</div>
      <details class="learn"><summary>布局方法与课程参考</summary><div class="method-note">智能优化采用局部搜索，每次最多 6 轮、620 个位置组合。先减少冲突，再按距离和紧凑度筛选位置，最后复核运行综合分。可行方案只有在显示分数提高后才会提请采用。${formulaNote(state)}局部搜索不保证全局最优。初始布局使用 SLP 式工艺流初始排布 + 几何硬约束校核 + 三种布局模板对比。教材第 6 章量词约束满足可用于可行域/边界判定；第 8 章混合协同优化提供多层求解思路。NSGA-II 用非支配排序与拥挤距离保留多目标折中解，适合距离/面积目标；PSO 可用于连续坐标搜索。NSGA-II/PSO 尚未在本页面运行。参考：Deb et al. (2002), NSGA-II；设施布局多目标研究提出 sequence-pair、ε-constraint 与多目标模拟退火等建模路线。</div>
      <div class="source-links"><a href="https://ieeexplore.ieee.org/document/996017" target="_blank" rel="noreferrer">NSGA-II 原始论文 (IEEE)</a><a href="https://www.sciencedirect.com/science/article/pii/S0360835215003861" target="_blank" rel="noreferrer">多目标设施布局方法研究</a></div></details><button class="primary" id="optimize">${state.ran?"重新生成":"生成"}${state.lines.length>1?"四":"三"}套布局</button></section>${renderKnowledgePage(state)}
    ${state.ran ? `<section class="panel"><div class="panel-head"><h3>正在编辑 · ${layout?.name || ''}</h3><span class="pill">${layout?.feasible ? (draftLabel(layout)) : '有问题需修正'}</span></div>
      <p id="recommend" aria-live="polite">${recommendation(state)}</p><div class="layout-tabs">${state.layouts.map((item, index) => `<button data-layout="${index}" class="${index === state.picked ? 'active' : ''}">${item.name} · ${item.feasible ? item.score + '分' : '未通过'}</button>`).join('')}</div>${state.edit?editorPanel(state):""}${issuePanel(layout)}<div class="layout-canvas ${state.edit?.full?"":"fit-map"}">${renderLayoutSVG(layout, state)}</div>
      <div class="metrics"><span>物流距离 <b>${layout.transfers.some(t => t.distance == null) ? '路线不通' : layout.distance.toFixed(1) + ' m'}</b></span><span>布局范围 <b>${layout.envelope.toFixed(1)} m²</b></span><span>设备占地 <b>${layout?.area.toFixed(1)} m²</b></span><span>设计检查 <b>${layout?.feasible ? (reviewCount(layout)?'待复核':'静态通过') : '未通过'}</b></span></div></section>` : ''}
    <div class="nav-actions"><button class="soft" id="back">← 上一步</button><button class="primary" id="next" ${state.ran ? '' : 'disabled'}>比较与保存 →</button></div>`;
}

export function scoreLayouts(layouts, flow = 60, state) {
  const valid = layouts.filter(l => l.feasible);
  const c=valid.length&&state?.lines?.length?context(state):null;
  for(const l of layouts)l.operating=c&&l.feasible?assess(l,c,flow):null;
  const fallback=valid.some(l=>!l.operating?.points);
  for(const l of layouts){
    if(fallback&&l.operating?.points)l.operating=null;
    l.score=l.operating?.score??rating(l,flow)?.score??null;
    l.recommended = false;
  }
  const high = Math.max(...valid.filter(l=>!l.lastRun?.events.length).map(l => l.score));
  for (const l of valid) l.recommended = !l.lastRun?.events.length && l.score === high;
  return layouts;
}

export function preference(state) {
  return `<div class="method-note" style="grid-column:1/-1">
    <label style="display:flex;justify-content:space-between" for="balance"><b id="flowLabel">少搬运 ${state.flow}%</b><b id="areaLabel">布局紧凑 ${100-state.flow}%</b></label>
    <input id="balance" aria-label="少搬运的权重，剩余权重用于布局紧凑" type="range" min="0" max="100" value="${state.flow}" style="width:100%;direction:rtl;accent-color:#087e76">
    滑块分配距离和紧凑度的 25 点权重。运行指标见第 5 步。</div>`;
}

export function recommendation(state) {
  const top = state.layouts.filter(l => l.recommended);
  const notice=top.some(l=>reviewCount(l))?'有待复核项 · ':'';
  return (top.length?(top[0].operating?.points?"综合评分 · ":"仅几何评分 · "):"")+notice+(top.length===1&&state.layouts.filter(l=>l.feasible).length===1?'唯一通过检查 · '+top[0].name+' （'+top[0].score+' 分）':top.length ? (top.length > 1 ? '并列推荐' : '推荐') + ' · ' + top.map(l=>l.name).join('、') + ' （' + top[0].score + ' 分）' : state.layouts.some(l=>l.feasible)?'动态疑似干涉，暂停推荐':'没有通过检查的方案，暂不评分');
}

export function evaluatePositions(state,name,placements,automatic=false){
  const lines = state.lines?.length ? state.lines : [state];
  const colors = ['#087e76','#4464c5','#be612c','#9155ae','#a6355e','#627b24'];
  const expected = lines.reduce((n,l)=>n+l.machines.length,0);
  const band=state.width/lines.length, gap=state.safety;
    const violations = siteErrors(state).concat(processBlocks(state));
    const plan=name===mixTitle?splitPlan(state,lines):null;
    if(plan?.error)violations.push('请重新设置分区。'+plan.error);
    const zones=fitSite(state,placements,band,lines,violations,automatic,plan?.error?null:plan);
    const solids=zones.filter(b=>!['出入口','公共通道'].includes(b.type));
    const issues=violations.map(text=>({text,level:'error',ids:[]})).concat(inspectSpace(state,placements));
    function report(text,ids=[],zone){issues.push({text,ids,zone,level:'error'})}
    if(plan&&!plan.error)checkBands(plan,placements,report);
    const area = placements.reduce((sum, machine) => sum + (machine.unitArea??machine.w * machine.h), 0);
    const transfers = placements.slice(1).map((to, i) => {
      const from = placements[i];
      if (from.line !== to.line) return null;
      const transfer=connectPair(state,placements,i,solids,report);
      const {kind,span}=transfer;
      const crossed=placements.find((p,j)=>j!==i&&j!==i+1&&transfer.path.slice(1).some((v,n)=>blockedSpan(transfer.path[n],v,p)));
      if(crossed){
        report(`工位 ${i+1} → ${i+2}：搬运路径穿过${crossed.name}，请移开阻挡设备。`,[i,i+1,placements.indexOf(crossed)]);
        transfer.path=[];transfer.distance=null;
      }
      const obstruction=(kind==='cart'?solids:zones).find(b=>transfer.path.slice(1).some((p,j)=>blockedSpan(transfer.path[j],p,b)));
      if(obstruction){
        report(`工位 ${i+1} → ${i+2}：搬运路径穿过${obstruction.label}，请调整两端工位。`,[i,i+1],zones.indexOf(obstruction));
        transfer.path=[];transfer.distance=null;
      }
      if(span>0 && (transfer.mainDistance??transfer.distance)>span*1.5)issues.push({level:'tip',ids:[i,i+1],text:`工位 ${i+1} → ${i+2} 搬运 ${transfer.distance.toFixed(2)} m，两端直线距离 ${span.toFixed(2)} m。可尝试缩短绕行路线。`});
      return {...transfer,line:from.line};
    }).filter(Boolean);
    for(const [i,p] of placements.entries()){
      if(p.shelf){
        if(p.shelf.pitch<.5)report('工位 '+(i+1)+' 过窄，单个缓存位至少需要 0.5 米宽。',[i]);
        if(p.inputSide%2===1||p.outputSide%2===1)report('工位 '+(i+1)+' 的缓存架占用局部上下侧，请从左右侧接驳或旋转工位。',[i]);
      }
      if(!(p.qty>1))continue;
      const input=transfers.find(t=>t.to===i)?.split,output=transfers.find(t=>t.from===i)?.merge;
      if(input&&output&&p.inputSide===p.outputSide)report('工位 '+(i+1)+' 的分流和合流支路重合，请将进出料口设在相对两侧。',[i]);
      for(const rail of [input,output]){
        if(!rail)continue;
        const a=rail.points[0],b=rail.points.at(-1);
        const left=Math.min(a.x,b.x)-.19,right=Math.max(a.x,b.x)+.19,bottom=Math.min(a.y,b.y)-.19,top=Math.max(a.y,b.y)+.19;
        if(left<0||right>state.length||bottom<0||top>state.width)report('工位 '+(i+1)+' 的输送支路越出厂房，请向内移动。',[i]);
        const hits=(x,y,w,h)=>x<right&&x+w>left&&y<top&&y+h>bottom;
        placements.forEach((m,j)=>{if(i!==j&&hits(m.x-m.w/2,m.y-m.h/2,m.w,m.h))report('工位 '+(i+1)+' 的输送支路与工位 '+(j+1)+' 重叠。',[i,j])});
        zones.forEach((z,j)=>{if(hits(z.left,z.bottom,z.w,z.h))report('工位 '+(i+1)+' 的输送支路占用'+z.label+'。',[i],j)});
      }
    }
    transfers.push(...connectDoors(state,placements,solids,report));
    transfers.sort((a,b)=>a.line-b.line||(a.kind==='in'?-1:a.kind==='out'?1:0)-(b.kind==='in'?-1:b.kind==='out'?1:0));
    const distance = transfers.some(t => t.distance == null) ? null : transfers.reduce((sum,t)=>sum+t.distance,0);
    const span = (axis,size) => Math.max(...placements.map(p=>p[axis]+p[size]/2))
      - Math.min(...placements.map(p=>p[axis]-p[size]/2));
    if (!placements.length || placements.length !== expected) report('请补全工序设备');
    issues.sort((a,b)=>['error','warn','tip'].indexOf(a.level)-['error','warn','tip'].indexOf(b.level));
    violations.splice(0,violations.length,...issues.filter(v=>v.level==='error').map(v=>v.text));
    const envelope = placements.length ? span('x','w') * span('y','h') : 0;
    const summary = lines.map((l,k)=>{
      const routes = transfers.filter(t=>t.line===k);
      return { color:colors[k%colors.length], count:deviceCount(l),
        distance: routes.some(t=>t.distance===null)?null:routes.reduce((n,t)=>n+t.distance,0) };
    });
    return combineChecks(state,{ name, plan:plan?.error?null:plan, basis:ratingBasis(state), issues, summary, placements, transfers, distance, area, envelope, feasible: violations.length === 0, violations });
}

