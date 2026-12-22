import {selectionPanel,linkedMove,relationsOf,newOverlap,solveLinks,verifyRules} from './relations.js';
import {snapView,snapTools} from './snap.js';
import {coordinateEntry} from './coordinates.js';
import {comparisonMarkup} from './rating.js';
import {linkControls} from './links.js';
import {improve,optimizerPanel} from './optimizer.js';
import {inspectSpace,paintIssues} from './audit.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
import {evaluatePositions,scoreLayouts} from './layoutGenerationAgent.js?v=18.76-ui.20261219';

export function editorPanel(s) {
  const layout=s.layouts[s.picked], ps=layout.placements, e=s.edit;
  const p=ps[e.index]||ps[0], h=e.history[s.picked];
  const locked=p.locked || (e.group && ps.some(q=>q.line===p.line&&q.locked));
  return `${optimizerPanel(layout)}<section class="ed">
  <div class="edbar"><b>编辑布局</b><select id="station" aria-label="选择设备">${ps.map((q,i)=>`<option value="${i}" ${p===q?'selected':''}>${i+1} · ${esc(q.name)}${q.locked?' · 已锁定':''}</option>`).join('')}</select>
  <label><input id="groupMove" type="checkbox" ${e.group?'checked':''}> 整线移动</label>
  <button id="turn" ${p.locked?'disabled':''}>旋转 90°</button><button id="pin">${p.locked?'解锁':'锁定'}设备</button>
  <button id="undo" ${h?.past.length?'':'disabled'}>撤销</button><button id="redo" ${h?.future.length?'':'disabled'}>重做</button>
  <button id="restore" ${h?'':'disabled'}>恢复初始布局</button></div>
  <div class="edbar">${['x','y'].map(f=>`<label>${f.toUpperCase()} <input type="number" id="pos${f}" step="0.1" value="${+p[f].toFixed(4)}"></label>`).join('')}
  <button id="moveTo" ${locked?'disabled':''}>应用坐标</button><span>${p.w} × ${p.h} m · ${p.angle||0}°</span>
  <button id="zoom">${e.full?'适应画布':'放大查看'}</button></div>
  ${linkControls(p,ps.indexOf(p),layout)}
  <small role="status">${locked?'已锁定设备不可移动或旋转，含锁定设备的整线不可移动。':'在图中拖动设备，按住 Alt 可临时关闭吸附，松开鼠标后复核路线。左下角为原点。'} 修改只影响当前方案。</small></section>`;
}

export function bindEditor(app,s,render){
  const e=s.edit, idx=s.picked, layout=s.layouts[idx], ps=layout.placements;
  const find=sel=>app.querySelector(sel);
  const on=(id,cb)=>{const el=find('#'+id);if(el)el.onclick=cb};
  const refresh=()=>{
    const pane=find('.drawing-scroll'),x=pane.scrollLeft,y=pane.scrollTop;
    render();
    const next=find('.drawing-scroll');next.scrollLeft=x;next.scrollTop=y;
  };
  const h=e.history[idx]??={original:ps,past:[],future:[]};
  h.reports??=new WeakMap();
  function apply(next) {
    s.layouts[idx]=evaluatePositions(s,layout.name,next);
    s.layouts[idx].optimization=h.reports.get(next);
    scoreLayouts(s.layouts,s.flow,s);
    s.saved=false;e.dirty=true;refresh();
  }
  function commit(next){
    h.past.push(ps);if(h.past.length>60)h.past.shift();
    h.future=[];apply(next);
  }
  const selected=ps[e.index];
  const {tell,toggle}=selectionPanel(app,s,ps,e,refresh,commit);
  const group=i=>e.selection.includes(i)?e.selection:ps.map((p,j)=>j===i||e.group&&p.line===ps[i].line?j:-1).filter(j=>j>=0);
  function move(i,x,y){
    const ids=group(i);
    if(ids.some(j=>ps[j].locked)){refresh();tell('选择中有锁定设备，无法移动。');return}
    const dx=x-ps[i].x,dy=y-ps[i].y;
    if(!dx&&!dy)return refresh();
    const next=linkedMove(ps,ps.map((p,j)=>ids.includes(j)?{...p,x:+(p.x+dx).toFixed(8),y:+(p.y+dy).toFixed(8)}:p));
    const error=!next?'移动与位置约束或锁定状态冲突。':(relationsOf(ps).length||ids.length>1)&&newOverlap(s,ps,next);
    if(error){refresh();tell(error);return}
    commit(next);
  }
  const picker=find('#station');
  if(!picker)return;
  snapTools(find('.mapTools'));
  paintIssues(app,layout.issues);
  app.querySelectorAll('[data-locate]').forEach(b=>b.onclick=()=>{
    e.propertyPane='position';e.selection=[];e.index=+b.dataset.locate;
    refresh();
    const target=find('[data-station="'+e.index+'"]');
    target.scrollIntoView({block:'nearest',inline:'nearest'});
    target.animate([{opacity:1},{opacity:.3},{opacity:1}],{duration:550,iterations:2});
  });
  app.querySelectorAll('[data-link]').forEach(el=>el.onchange=()=>{
    if(selected.locked)return;
    const key=el.dataset.link;
    let value=el.value;
    if(key==='tolerance'){
      value=el.valueAsNumber;
      if(!Number.isFinite(value)||value<0){el.value=selected.tolerance;alert('允许偏差须为非负数。');return}
    }else if(key!=='transport')value=value==='any'?null:(Number(value)+4-(selected.angle||0)/90)%4;
    commit(ps.map(p=>p===selected?{...p,[key]:value}:p));
  });
  picker.onchange=()=>{e.selection=[];e.index=+picker.value;refresh()};
  find('#groupMove').onchange=ev=>{e.selection=[];e.group=ev.target.checked;refresh()};
  on('improve',async()=>{
    const dlg=find('#searchDialog');
    dlg.showModal();
    find('#stopSearch').onclick=()=>dlg.close();
    try{
      const run=await improve(s,layout,(r,n)=>{
        if(!dlg.open||!dlg.isConnected)return false;
        find('#searchProgress').textContent='第 '+r+' 轮 · 已检查 '+n+' 个位置组合';
        return true;
      });
      if(!run)return;
      dlg.close();
      if(run.report.proposed){
        const preview=find('#planPreview');
        preview.innerHTML=comparisonMarkup(run.report);
        const accept=await new Promise(resolve=>{
          preview.onclose=()=>resolve(preview.returnValue==='accept');
          find('#keepOriginal').onclick=()=>preview.close('keep');
          find('#acceptPlan').onclick=()=>preview.close('accept');
          preview.returnValue='keep';
          preview.showModal();
        });
        if(!accept||s.layouts[idx]!==layout||s.flow!==run.report.flow)return;
        run.report.applied=true;
      }
      h.reports.set(run.result.placements,run.report);
      if(run.report.applied)commit(run.result.placements);
      else {layout.optimization=run.report;s.saved=false;refresh()}
    }catch(error){console.error(error);alert('本轮搜索失败，请检查当前布局。')}
    finally{if(dlg.open)dlg.close()}
  });
  on('pin',()=>commit(ps.map(p=>p===selected?{...p,locked:!p.locked}:p)));
  on('turn',()=>{
    if(selected.locked)return;
    const next=linkedMove(ps,ps.map(p=>p===selected?{...p,w:p.h,h:p.w,angle:((p.angle||0)+90)%360}:p));
    if(!next)return tell('旋转与锁定或位置约束冲突。');
    const err=relationsOf(ps).length&&newOverlap(s,ps,next);if(err)return tell(err);
    commit(next);
  });
  on('undo',()=>{if(h.past.length){h.future.push(ps);apply(h.past.pop())}});
  on('redo',()=>{if(h.future.length){h.past.push(ps);apply(h.future.pop())}});
  on('restore',()=>{if(!relationsOf(ps).length||confirm('恢复初始布局将恢复初始位置关系，继续吗？'))commit(h.original)});

  const targetXY=coordinateEntry({inputs:[find('#posx'),find('#posy')],button:find('#moveTo'),items:ps,index:e.index,points:ps,mode:e,site:s,group:e.group});
  const keep=document.createElement('div');
  keep.className='saveOffset';
  keep.innerHTML='<label><input type="checkbox" id="saveOffset"> 保持与上一台的相对位置</label>';
  find('#moveTo').before(keep);
  const syncMode=()=>{keep.hidden=find('#coordMode').value!=='relative'||selected.locked||e.selection.length>1};
  find('#coordMode').addEventListener('change',syncMode);syncMode();
  on('moveTo',()=>{
    const [x,y]=targetXY();
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>s.length||y<0||y>s.width)return alert('请输入厂房范围内的中心坐标。');
    if(!keep.hidden&&find('#saveOffset').checked){
      const ref=ps[e.index-1],rule={kind:'offset',ids:[e.index-1,e.index],values:[x-ref.x,y-ref.y].map(v=>+v.toFixed(8))};
      const rules=[...relationsOf(ps).filter(r=>!(r.kind==='offset'&&r.ids[0]===e.index-1&&r.ids[1]===e.index)),rule];
      const next=solveLinks(ps,rules,[e.index-1]);
      if(!next)return tell('与锁定或现有约束冲突，请在“多选与约束”中检查。');
      const err=newOverlap(s,ps,next);if(err)return tell(err);
      next[0].relations=rules;commit(next);return;
    }
    move(e.index,x,y);
  });
  app.querySelectorAll('[data-station]').forEach(g=>{
    g.onpointerdown=ev=>{
      if(ev.button!==0)return;
      ev.preventDefault();
      const i=+g.dataset.station;
      if(ev.ctrlKey||ev.metaKey){toggle(i);return}
      if(!e.selection.includes(i))e.selection=[];
      const ids=group(i),svg=g.ownerSVGElement,inv=svg.getScreenCTM().inverse();
      const point=v=>new DOMPoint(v.clientX,v.clientY).matrixTransform(inv);
      const start=point(ev),canMove=!ids.some(j=>ps[j].locked);
      e.index=i;g.setPointerCapture(ev.pointerId);
      const fixed=ps.filter((_,j)=>!ids.includes(j)),moving=ids.map(j=>ps[j]);
      let x=ps[i].x,y=ps[i].y,dragging=false,plan=null;
      const shifted=(target,moves)=>ps.map((p,j)=>j===i?{...p,x:target.x,y:target.y}:moves.has(p)?{...p,...moves.get(p)}:p);
      const cache=new Map();
      const accept=(target,moves)=>{
        const key=target.x+','+target.y+','+[...moves.keys()].map(p=>ps.indexOf(p)).join(',');
        if(!cache.has(key)){
          const positions=shifted(target,moves);
          cache.set(key,verifyRules(positions,relationsOf(ps))&&evaluatePositions(s,layout.name,positions).feasible);
        }
        return cache.get(key);
      };
      g.onpointermove=v=>{
        if(!canMove||v.pointerId!==ev.pointerId)return;
        const pt=point(v);
        if(!dragging&&Math.hypot(v.clientX-ev.clientX,v.clientY-ev.clientY)<3)return;
        dragging=true;
        const r=snapView(svg,48,s,ps[i],fixed,{x:ps[i].x+(pt.x-start.x)/48,y:ps[i].y-(pt.y-start.y)/48},v.altKey,ps[i],moving,e.group?false:accept);
        plan=r;
        x=r.x;y=r.y;
        const raw=r.moves?shifted(r,r.moves):ps.map((p,j)=>ids.includes(j)?{...p,x:p.x+x-ps[i].x,y:p.y+y-ps[i].y}:p);
        const resolved=linkedMove(ps,raw),trial=resolved||ps;
        const checks=inspectSpace(s,trial);
        if(!resolved){r.blocked=true;r.message='位置约束与锁定冲突'}
        if(relationsOf(ps).length||ids.length>1){
          const err=checks.find(t=>t.level==='error'&&t.ids.some(j=>trial[j].x!==ps[j].x||trial[j].y!==ps[j].y));
          if(err){r.blocked=true;r.message=err.text}
        }
        paintIssues(app,checks);
        const here=checks.filter(t=>t.ids.some(n=>ids.includes(n)));
        const first=here.find(t=>t.level==='error')||here[0];
        const live=find('#live-space');
        live.hidden=false;live.className=first?.level||'ok';
        live.textContent=r.blocked?r.message+' · 松开后恢复原位':r.moves?'绿色虚框为让位预览 · 松开应用，撤销可整组恢复':'拖动中 · '+(first?first.text:'移动设备无空间冲突')+'　松开后复核路线';
        live.style.top=v.clientY>innerHeight/2?'14px':'auto';
        live.style.bottom=v.clientY>innerHeight/2?'auto':'14px';
        trial.forEach((p,j)=>find('[data-station="'+j+'"]').setAttribute('transform','translate('+(p.x-ps[j].x)*48+' '+(ps[j].y-p.y)*48+')'));
      };
      g.onpointerup=v=>{if(dragging)g.onpointermove(v);if(plan?.blocked){refresh();tell(plan.message);return}if(plan?.moves)return commit(shifted(plan,plan.moves));move(i,x,y)};
      g.onpointercancel=refresh;
    };
  });
}




