import {groupItem,capacityRows,deviceCount} from './capacity.js';
import {snapView,snapTools} from './snap.js';
import {coordinateEntry} from './coordinates.js';
import {machineView} from './machineView.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
import {facilityLayer,zoneKey} from './site.js';
import {inspectSpace} from './audit.js';
import {chooseLinks} from './links.js';
import {generateLayouts,evaluatePositions,scoreLayouts} from './layoutGenerationAgent.js?v=18.76-ui.20261219';

export const freeTitle='自由布局';
export function freeSignature(s){
  return JSON.stringify([s.length,s.width,...s.lines.map(l=>[l.steps,l.machines,...(capacityRows(l).some(r=>r.rack)?[capacityRows(l).map(r=>r.rack)]:[]),...(deviceCount(l)>l.steps.length?[capacityRows(l).map(r=>r.qty),s.safety]:[])])]);
}
export function freeTools(app,s,render,save){
  const button=document.createElement('button');
  button.id='freeStart';button.className='soft';
  const signature=freeSignature(s);
  let pending=s.free?.signature===signature?s.free.points:null;
  button.textContent=pending?.some(Boolean)?'继续空白设计':'从空白厂房设计';
  app.querySelector('#optimize').before(button);
  const dlg=document.createElement('dialog');dlg.className='floorDlg';app.append(dlg);
  button.onclick=()=>{
    const slots=s.lines.flatMap((l,line)=>l.machines.map((id,j)=>({...groupItem(l,j,s.safety),step:l.steps[j],line})));
    let points=pending?.slice()||slots.map(()=>null);
    let index=Math.max(0,points.findIndex(v=>!v));
    const mode={},undo=[],k=900/s.length;
    const q=sel=>dlg.querySelector(sel);
    function sync(){
      pending=points.slice();s.free={signature,points:pending};save();
      button.textContent=points.some(Boolean)?'继续空白设计':'从空白厂房设计';
      draw();
    }
    function place(i,x,y,plan){
      if(plan?.blocked){draw();q('#floorNotice').textContent=plan.message+'。可切换让位方向或按住 Alt 自行调整。';return}
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>s.length||y>s.width){
        q('#floorNotice').textContent='请填写厂房范围内的设备中心坐标。';return;
      }
      undo.push({points:points.slice(),index:i});if(plan?.moves)for(const [p,to] of plan.moves)points[p.slot]=to;
      points[i]={x,y};index=points.findIndex(p=>!p);if(index<0)index=i;sync();
    }
    function draw(){
      const set=slots.flatMap((m,i)=>points[i]?[{...m,...points[i],slot:i}]:[]);
      const checks=inspectSpace(s,set).filter(t=>t.level==='error');
      const bad=new Set(checks.flatMap(t=>t.ids.map(i=>set[i].slot)));
      const m=slots[index],v=points[index];
      const scroll=q('.pickSlots')?.scrollTop||0;
      dlg.innerHTML=`<div class="panel-head"><h3>空白厂房 · 已放置 ${set.length} / ${slots.length} 台</h3><button class="soft" id="floorClose">暂存并退出</button></div>
        <p>拖入左侧工位，或先选工位再点击画布。每个工位放置一次，放置顺序不会改变工艺顺序。拖动已放置的设备可重新定位。图形为示意，边框表示占地。</p>
        <div class="freeGrid"><div class="pickSlots">${slots.map((item,i)=>`<button data-slot="${i}" draggable="true" aria-pressed="${index===i}">${points[i]?'✓':'○'} ${i+1} · ${esc(item.name)}<small>第 ${item.line+1} 条线 · ${esc(item.step)} · ${item.w} × ${item.h} m</small></button>`).join('')}</div>
        <div><div class="freeGridMap"><svg id="freeMap" viewBox="0 0 900 ${s.width*k}"><defs><pattern id="freeGridLines" width="${k}" height="${k}" patternUnits="userSpaceOnUse"><path d="M0 ${k}V0H${k}" stroke="#c3d4d4" fill="none"/></pattern></defs>
        <rect width="100%" height="100%" fill="url(#freeGridLines)" stroke="#254b4a" stroke-width="3"/>${facilityLayer(s,x=>x*k,y=>(s.width-y)*k,k)}
        ${set.map(p=>`<g data-placed="${p.slot}"><title>${esc(p.name)}</title><rect x="${(p.x-p.w/2)*k}" y="${(s.width-p.y-p.h/2)*k}" width="${p.w*k}" height="${p.h*k}" fill="${bad.has(p.slot)?'#fadad3':p.c}" fill-opacity=".28" stroke="${bad.has(p.slot)?'#bf2414':'#205750'}" stroke-width="${p.slot===index?4:1.5}"/>${machineView(p,p.slot,p.x*k,(s.width-p.y)*k,k)}</g>`).join('')}</svg></div>
        <small>左下角为原点 · ${s.length} × ${s.width} m · 按住 Alt 临时关闭吸附　${zoneKey(s)}</small>
        <div class="edbar"><b>${index+1} · ${esc(m.name)}</b><label>X <input type="number" step="any" id="freeX" value="${v?.x??''}"></label><label>Y <input type="number" step="any" id="freeY" value="${v?.y??''}"></label><button id="freeSet">放置</button><button id="unplace" ${v?'':'disabled'}>取回</button><button id="undoFree" ${undo.length?'':'disabled'}>撤销</button></div>
        <div id="floorNotice" role="status">${checks.length?'发现 '+checks.length+' 项空间冲突，红色设备需要调整。':'已放置设备未发现空间冲突。'} 完成后可旋转、设置接驳口并检查路线。</div></div></div>
        <div class="nav-actions"><button id="clearFree" class="soft">清空画布</button><button id="finishFree" class="primary" ${set.length===slots.length?'':'disabled'}>进入布局工作台 →</button></div>`;
      q('.pickSlots').scrollTop=scroll;
      q('#floorClose').onclick=()=>dlg.close();
      dlg.querySelectorAll('[data-slot]').forEach(b=>{
        b.onclick=()=>{index=+b.dataset.slot;draw()};
        b.ondragstart=e=>{e.dataTransfer.setData('text/plain',b.dataset.slot)};
      });
      snapTools(q('.panel-head'));
      const map=q('#freeMap');
      const snap=(i,raw,alt)=>snapView(map,k,s,slots[i],set.filter(v=>v.slot!==i),raw,alt,points[i]);
      let dragged=-1;
      dlg.querySelectorAll('[data-slot]').forEach(b=>{
        b.addEventListener('dragstart',()=>{dragged=+b.dataset.slot});
        b.ondragend=()=>{dragged=-1;map.querySelector('.snapLayer')?.remove()};
      });
      function at(e,i){
        const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM().inverse());
        const r=snap(i,{x:pt.x/k,y:s.width-pt.y/k},e.altKey);
        if(e.type==='click'&&r.moves&&!confirm('插入将移动同线 '+r.moves.size+' 台设备。确认让位？取消后可改用拖动查看预览。')){draw();return}
        if(e.type!=='dragover')place(i,r.x,r.y,r);
      }
      map.ondragover=e=>{e.preventDefault();if(dragged>=0)at(e,dragged)};
      map.ondragleave=e=>{if(!map.contains(e.relatedTarget))map.querySelector('.snapLayer')?.remove()};
      map.ondrop=e=>{e.preventDefault();if(dragged>=0)at(e,dragged)};
      map.style.touchAction='none';
      map.onpointerdown=e=>{
        const g=e.target.closest('[data-placed]');
        if(!g||e.button!==0)return;
        const i=+g.dataset.placed,inv=map.getScreenCTM().inverse();
        const point=v=>new DOMPoint(v.clientX,v.clientY).matrixTransform(inv);
        const origin=point(e);
        g.setPointerCapture(e.pointerId);
        const locate=v=>{
          const p=point(v);
          return snap(i,{x:points[i].x+(p.x-origin.x)/k,y:points[i].y-(p.y-origin.y)/k},v.altKey);
        };
        g.onpointermove=v=>{
          const r=locate(v);
          q('#floorNotice').textContent=r.blocked?r.message:r.moves?'绿色虚框为让位预览，松开后应用。撤销可整组恢复。':'正在移动工位 '+(i+1)+' · '+slots[i].name+'，松开后检查位置。';
          g.setAttribute('transform','translate('+((r.x-points[i].x)*k)+' '+((points[i].y-r.y)*k)+')');
        };
        g.onpointercancel=draw;
        g.onpointerup=v=>{
          const p=point(v),dx=p.x-origin.x,dy=p.y-origin.y;
          g.removeAttribute('transform');
          g.onpointermove=null;
          map.querySelector('.snapLayer')?.remove();
          if(Math.hypot(dx,dy)<2)return;
          const r=locate(v);place(i,r.x,r.y,r);
        };
      };
      map.onclick=e=>{const g=e.target.closest('[data-placed]');if(g){index=+g.dataset.placed;draw()}else at(e,index)};
      const targetXY=coordinateEntry({inputs:[q('#freeX'),q('#freeY')],button:q('#freeSet'),items:slots,index,points,mode,site:s});
      q('#freeSet').onclick=()=>place(index,...targetXY());
      q('#unplace').onclick=()=>{undo.push({points:points.slice(),index});points[index]=null;sync()};
      q('#undoFree').onclick=()=>{({points,index}=undo.pop());sync()};
      q('#clearFree').onclick=()=>{undo.push({points:points.slice(),index});points.fill(null);index=0;sync()};
      q('#finishFree').onclick=()=>{
        if(points.some(p=>!p))return;
        const old=s.layouts.findIndex(l=>l.name===freeTitle);
        if(old>=0&&!confirm('将替换已有自由布局，其他方案保持不变。继续吗？'))return;
        if(!s.ran){s.layouts=generateLayouts(s);s.edit={index:0,group:false,full:false,history:[]};s.ran=true}
        const ps=s.layouts[0].placements.map((p,i)=>({...p,relations:[],...points[i],w:slots[i].w,h:slots[i].h,angle:0,locked:false,inputSide:null,outputSide:null}));
        chooseLinks(ps);
        s.picked=old>=0?old:s.layouts.length;
        s.layouts[s.picked]=evaluatePositions(s,freeTitle,ps);
        s.edit.history[s.picked]=undefined;s.edit.index=0;s.edit.dirty=true;s.saved=false;s.free=null;
        scoreLayouts(s.layouts,s.flow,s);dlg.close();render();
      };
    }
    draw();dlg.showModal();
  };
}






