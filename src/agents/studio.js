import {reviewCount} from './layoutChecks.js';
import {bindSimulation} from './simulation.js';
import {mapNavigation} from './machineView.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
import {facilityLayer} from './site.js';

export function arrangeStudio(app,s,save,render){
  const q=selector=>app.querySelector(selector);
  const content=q('.stage-content'), panels=content.querySelectorAll(':scope > .panel');
  const prefs=panels[0], page=panels[1], help=q('#tips');
  q('.top').insertBefore(q('main > .projectBar'),q('.top-status'));
  q('.stages').append(q('.nav-actions'));
  if(!s.ran){
    const preview=document.createElement('section');
    preview.className='beforeMap';
    const k=600/s.length;
    preview.innerHTML=`<div><b>厂房预览</b>　${s.length} × ${s.width} m · ${s.lines.length} 条线 · ${s.lines.reduce((n,l)=>n+l.steps.length,0)} 台设备</div>
      <svg viewBox="0 0 600 ${s.width*k}" aria-label="厂房设施预览"><defs><pattern id="pregrid" width="${k}" height="${k}" patternUnits="userSpaceOnUse"><path d="M0 ${k} V0 H${k}" fill="none" stroke="#c5d5d4"/></pattern></defs><rect width="100%" height="100%" fill="url(#pregrid)" stroke="#53776c" stroke-width="3"/>${facilityLayer(s,x=>x*k,y=>(s.width-y)*k,k)}</svg>
      <small>选择偏好并生成布局后，即可在画布上调整设备。</small>`;
    const start=document.createElement('div');start.className='beforeGrid';
    prefs.before(start);start.append(prefs,preview);return;
  }
  const l=s.layouts[s.picked],e=s.edit;
  const old=q('.layout-canvas'),legend=q('.drawing-legend'),tools=q('.ed'),audit=q('.audit');
  const area=document.createElement('section');area.className='bench';
  area.innerHTML=`<div class="barPlan"><b>布局设计</b><div id="switcher"></div><div id="actions"></div></div>
  <aside class="railParts"><div class="benchHead">产线与设备 <small>${l.placements.reduce((n,p)=>n+(p.qty||1),0)} 台</small></div><div class="partList">
  ${s.lines.map((line,k)=>`<div class="lineCaption">${k+1} · ${esc(line.title)}<small style="display:block;padding-top:4px;color:#536873">${l.plan?l.plan.bands[k].label+" · "+Number(l.plan.bands[k].width.toFixed(2))+" m · ":""}${l.summary[k].count} 台 · ${l.summary[k].distance==null?"路线不通":"搬运 "+l.summary[k].distance.toFixed(1)+" m"}</small></div>${l.placements.map((p,i)=>p.line!==k?'':`<button data-part="${i}" aria-pressed="${i===e.index}" title="${esc(p.step)}"><b style="border-color:${p.c}">${String(i+1).padStart(2,'0')}</b><span>${esc(p.name.replace(/^\d+线 · /,''))}</span>${p.locked?'◆':''}</button>`).join('')}`).join('')}</div>
  <div class="prefDock"><b>评分偏好</b></div></aside>
  <div class="planCenter"><div class="mapTools"><b>${s.length} × ${s.width} m</b><span>每格 1 m</span></div>
  <div class="mapFrame layout-canvas ${e.full?'':'fit-map'}"></div>
  <div class="mapKey"></div><div id="mapNumbers"></div></div>
  <aside class="railEdit"><div class="benchHead">设备属性 <small>工位 ${e.index+1}</small></div><div class="editFields"></div></aside>
  <div class="benchFoot"><button id="showChecks" class="${l.feasible?'good':'bad'}">${l.feasible?(reviewCount(l)?'待复核 '+reviewCount(l)+' 项':'静态检查通过'):'需修正 '+l.violations.length+' 项'} · 查看检查</button><div id="recSlot"></div><button class="soft" id="simulate">▶ 生产仿真</button><div id="solveSlot"></div></div>`;
  const into=(slot,...els)=>area.querySelector(slot).append(...els.filter(Boolean));
  const tabs=page.querySelector('.layout-tabs'),optim=q('.optimizer'),report=q('#runReport');
  into('#switcher',tabs);
  into('#actions',q('#undo'),q('#redo'),q('#restore'));
  into('.prefDock',q('#balance').parentElement,q('#optimize'));
  into('.mapTools',q('#groupMove').parentElement,q('#turn'),q('#pin'),q('#zoom'));
  into('.mapFrame',q('.drawing-scroll'));
  into('.mapKey',legend);
  into('#mapNumbers',q('.metrics'));
  into('#recSlot',q('#recommend'));
  into('#solveSlot',q('#improve'));
  const details=old.querySelector('details');
  const extra=document.createElement('details');
  extra.className='routesBox';extra.innerHTML='<summary>进出厂与搬运明细</summary>';
  extra.append(q('.gate-report'));if(old.querySelector('.line-tools'))extra.append(old.querySelector('.line-tools'));
  if(details)extra.append(details.querySelector('ul'));
  const dialogs=[...optim.querySelectorAll('dialog')];
  optim.replaceChildren(...dialogs);
  into('.editFields',tools,audit,extra,report);
  const reference=prefs.querySelector('details');
  content.replaceChildren(help,area,q('#live-space'),optim,reference,...content.querySelectorAll(':scope > details,:scope > footer'));
  const map=area.querySelector('.drawing-scroll > svg');
  mapNavigation(map,e);bindSimulation(app,s,save,render);
  const pane=area.querySelector('.editFields'),parts=area.querySelector('.partList');
  if(report)pane.prepend(report);
  if(l.violations.length)pane.prepend(audit);
  if(e.index!=null&&window.innerWidth>900){
    const btn=parts.querySelector('[aria-pressed="true"]');
    if(btn)parts.scrollTop=btn.offsetTop-parts.offsetTop-parts.clientHeight/2;
  }
  const reveal=i=>{
    const st=q('#station');st.value=i;st.dispatchEvent(new Event('change'));
    const shape=q('[data-station="'+i+'"]');
    if(e.full||window.innerWidth<=900)shape.scrollIntoView({block:'nearest',inline:'nearest'});
  };
  area.querySelectorAll('[data-part]').forEach(btn=>btn.onclick=()=>reveal(btn.dataset.part));
  area.querySelector('#showChecks').onclick=()=>{audit.open=true;audit.scrollIntoView({block:'nearest'})};
  area.querySelectorAll('.mapTools button,#actions button').forEach(b=>b.classList.add('soft'));
}




