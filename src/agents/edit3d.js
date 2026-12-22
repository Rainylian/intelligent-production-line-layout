import {selection3D} from './selection3d.js';
import * as T from 'three';
import {snapTools,dragPoint} from './snap.js';
import {linkedMove,newOverlap,verifyRules,relationsOf,describeRel} from './relations.js';
import {evaluatePositions,scoreLayouts} from './layoutGenerationAgent.js?v=18.76-ui.20261219';

export const editBar=`<section class="layout3" hidden>
  <div class="tools3"><strong id="active3"></strong>
  <label>X <input type="number" step="any" id="x3" aria-label="中心 X（米）"></label>
  <label>Y <input type="number" step="any" id="y3" aria-label="中心 Y（米）"></label>
  <button id="apply3">应用坐标</button><button id="turn3">旋转 90°</button><button id="lock3">锁定</button>
  <button id="undo3">撤销</button><button id="redo3">重做</button>
  <label><input type="checkbox" id="group3">整线移动</label></div>
  <div class="multi3"><button id="box3" aria-pressed="false">框选</button><button id="manage3">位置约束</button><button id="clear3">清除选择</button>
    <label><input type="checkbox" id="draw3"> 显示约束</label><span id="order3"></span></div>
  <output id="message3" aria-live="polite"></output>
</section>`;
const round=v=>+v.toFixed(8);
export function editor3D({dlg,canvas,split,state:s,save,hit,select,context,rebuild,invalidate}){
  const q=id=>dlg.querySelector('#'+id+'3'),panel=dlg.querySelector('.layout3');
  const idx=s.picked,e=s.edit,h=e.history[idx],layout=()=>s.layouts[idx],items=()=>layout().placements;
  let active=false,drag=null,changed=false;
  snapTools(panel.querySelector('.tools3'));
  q('group').checked=e.group;
  const say=(msg,error=false)=>{q('message').textContent=msg;q('message').classList.toggle('bad',error)};
  const selection=selection3D({dlg,canvas,s,context,select,apply,items,sync,invalidate,editing:()=>active,markChanged:()=>{changed=true}});
  const idsFor=i=>e.selection.includes(i)?e.selection:items().flatMap((p,j)=>j===i||e.group&&p.line===items()[i].line?[j]:[]);
  function sync(){
    selection.update();
    if(!active)return;
    const i=context().pick,p=items()[i];
    q('active').textContent='工位 '+(i+1)+' · '+(p.angle||0)+'°';
    q('x').value=round(p.x);q('y').value=round(p.y);

    q('turn').disabled=!!p.locked||e.selection.length>1;
    q('lock').textContent=(p.locked?'解锁':'锁定')+(e.selection.length>1?'当前工位':'');
    for(const id of ['x','y','apply'])q(id).disabled=idsFor(i).some(j=>items()[j].locked);
    q('undo').disabled=!h.past.length;q('redo').disabled=!h.future.length;
    const rules=relationsOf(items()).filter(r=>r.ids.includes(i)).map(describeRel);
    if(!layout().feasible)say(layout().violations[0]||'请在二维布局中检查接驳。',true);
    else say(q('apply').disabled?'选中范围包含锁定设备，无法移动。':rules.join('　')||'拖动设备调整位置，拖动空白处旋转视角。按住 Alt 临时关闭吸附。');
  }
  function apply(next,record=true){
    if(record){h.past.push(items());if(h.past.length>60)h.past.shift();h.future=[]}
    const updated=evaluatePositions(s,layout().name,next);
    updated.optimization=h.reports.get(next);s.layouts[idx]=updated;scoreLayouts(s.layouts,s.flow,s);
    e.dirty=changed=true;e.index=context().pick;s.saved=false;
    const ok=save();rebuild();
    if(ok===false)say('本次修改尚未保存，请检查本机存储。',true);
    else if(updated.feasible)say('已同步二维布局，重新检查了空间和搬运路线。可撤销本次操作。');
  }
  function history(back){
    if(drag)return;
    const src=back?h.past:h.future;if(!src.length)return;
    (back?h.future:h.past).push(items());apply(src.pop(),false);
  }
  function resolve(i,target,turn=false){
    const ps=items(),p=ps[i],ids=turn?[i]:idsFor(i);
    if(ids.some(j=>ps[j].locked))return {error:'选中范围包含锁定设备。'};
    if(target.blocked)return {error:target.message};
    const raw=ps.map((a,j)=>{
      if(turn)return j===i?{...p,w:p.h,h:p.w,angle:((p.angle||0)+90)%360}:a;
      if(target.moves)return j===i?{...a,x:target.x,y:target.y}:target.moves.has(a)?{...a,...target.moves.get(a)}:a;
      return ids.includes(j)?{...a,x:round(a.x+target.x-p.x),y:round(a.y+target.y-p.y)}:a;
    });
    const next=target.moves?raw:linkedMove(ps,raw);
    if(!next||!verifyRules(next,relationsOf(ps)))return {error:'与锁定或位置约束冲突。'};
    return {next,error:newOverlap(s,ps,next)};
  }
  function commit(plan){
    if(plan.error){sync();say(plan.error+' 已保留原位。',true);return}
    if(plan.next.some((a,j)=>['x','y','angle'].some(k=>a[k]!==items()[j][k])))apply(plan.next);
    else sync();
  }
  q('mode').onclick=()=>{
    if(drag)return;
    active=!active;panel.hidden=!active;dlg.classList.toggle('editing3',active);
    q('mode').setAttribute('aria-pressed',String(active));q('mode').textContent=active?'结束编辑':'编辑布局';
    if(active){context().playback?.pause();if(e.selection.length&&!e.selection.includes(context().pick))select(e.selection[0])}sync();
  };
  q('group').onchange=()=>{e.group=q('group').checked;e.selection=[];changed=true;sync()};
  q('apply').onclick=()=>{
    const x=q('x').valueAsNumber,y=q('y').valueAsNumber;
    if(![x,y].every(Number.isFinite)||x<0||x>s.length||y<0||y>s.width)return say('请输入厂房范围内的中心坐标（米）。',true);
    commit(resolve(context().pick,{x,y}));
  };
  q('turn').onclick=()=>commit(resolve(context().pick,{},true));
  q('lock').onclick=()=>apply(items().map((p,j)=>j===context().pick?{...p,locked:!p.locked}:p));
  q('undo').onclick=()=>history(true);q('redo').onclick=()=>history(false);

  const ray=new T.Raycaster();
  function point(x,y,plane){
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height),context().cam);
    if(Math.abs(ray.ray.direction.z)<.075)return null;
    return ray.ray.intersectPlane(plane,new T.Vector3());
  }
  function guides(world){
    const group=new T.Group();world.scene.add(group);
    const lines=['x','y'].map(()=>{
      const line=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
        new T.LineDashedMaterial({color:0xb22280,dashSize:.26,gapSize:.12,depthTest:false,transparent:true,depthWrite:false}));
      line.renderOrder=20;line.frustumCulled=false;group.add(line);return line;
    });
    const outlines=new Map();
    return {
      draw(t,plan,index){
        for(const box of outlines.values())box.visible=false;
        world.units.forEach(({node,p},j)=>{
          const a=plan.next?.[j];
          if(!a||j===index||(a.x===p.x&&a.y===p.y))return;
          if(!outlines.has(j)){
            const box=new T.Box3Helper(new T.Box3());
            box.material.depthTest=false;box.renderOrder=16;group.add(box);outlines.set(j,box);
          }
          const box=outlines.get(j);box.visible=true;box.box.setFromObject(node).expandByScalar(.035);
          box.material.color.setHex(plan.error?0xd62c21:0x00956e);
        });
        lines.forEach((line,k)=>{
          const hint=t.lines[k];line.visible=!!hint;if(!hint)return;
          const pos=line.geometry.attributes.position,v=hint.value+hint.offset;
          for(let j=0;j<2;j++)pos.setXYZ(j,hint.axis==='x'?v:j*s.length,hint.axis==='y'?v:j*s.width,.06);
          pos.needsUpdate=true;line.computeLineDistances();
        });
      },
      dispose(){world.scene.remove(group);for(const child of group.children){child.geometry.dispose();child.material.dispose()}}
    };
  }
  function begin(ev){
    if(!active||ev.button!==0)return;
    if(drag){ev.stopImmediatePropagation();return}
    const i=hit(ev);
    if(selection.start(ev,i)){ev.stopImmediatePropagation();ev.preventDefault();return}
    if(i==null)return;
    ev.stopImmediatePropagation();ev.preventDefault();select(i);
    if(q('apply').disabled)return;
    const {world,orbit,stop}=context();stop();
    point(ev.clientX,ev.clientY,new T.Plane(new T.Vector3(0,0,1),0));
    const plane=new T.Plane(new T.Vector3(0,0,1),-(ray.intersectObjects(world.targets,false)[0]?.point.z??world.units[i].center.z));
    const start=point(ev.clientX,ev.clientY,plane);
    if(!start)return say('请切换至俯视或等轴测，再拖动设备。',true);
    const pixel=point(ev.clientX+1,ev.clientY,plane);
    startDrag(ev,i,canvas,start,plane,1/Math.max(.00001,pixel?.distanceTo(start)||.05));
  }
  function startDrag(ev,i,source,start,plane,px){
    const {world,orbit}=context();
    const ps=items(),ids=idsFor(i),moving=ids.map(j=>ps[j]),fixed=ps.filter((_,j)=>!ids.includes(j));
    const accept=(t,moves)=>{
      const plan=resolve(i,{...t,moves});
      return !plan.error&&evaluatePositions(s,layout().name,plan.next).feasible;
    };
    drag={guides:guides(world),id:ev.pointerId,i,start,plane,moving,fixed,accept,px,source,x:ev.clientX,y:ev.clientY};
    orbit.enabled=false;source.setPointerCapture(ev.pointerId);
  }
  function preview(ev){
    if(!drag||drag.id!==ev.pointerId)return;
    const {start,plane,i,fixed,moving,accept,px}=drag;
    if(!drag.plan&&Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)<3)return;
    const at=plane?point(ev.clientX,ev.clientY,plane):split.point(ev.clientX,ev.clientY),p=items()[i];
    if(!at){drag.plan={error:'当前角度不适合平面拖动。'};return}
    const t=dragPoint(s,p,fixed,{x:p.x+at.x-start.x,y:p.y+at.y-start.y},px,ev.altKey,p,moving,e.group?false:accept);
    const plan=drag.plan=resolve(i,t),{world}=context();
    let count=0;
    world.units.forEach(({node,label,p},j)=>{
      const a=plan.next?.[j]||p;
      if(a.x!==p.x||a.y!==p.y)count++;
      node.position.x=label.position.x=a.x;node.position.y=label.position.y=a.y;
    });
    drag.hints=t.lines;drag.guides.draw(t,plan,i);
    world.outline.box.setFromObject(world.units[i].node).expandByScalar(.035);
    world.outline.material.color.setHex(plan.error?0xd62c21:0x00956e);
    q('x').value=t.x;q('y').value=t.y;
    say(plan.error?plan.error+' 松开恢复原位。':[...t.labels,'移动 '+count+' 台','松开后复核路线'].join(' · '),!!plan.error);
    invalidate();
  }
  function end(ev,cancel=false){
    if(!drag||ev&&ev.pointerId!==drag.id)return;
    if(!cancel)preview(ev);
    const {plan,id,i,source}=drag;drag.guides.dispose();drag=null;
    if(source.hasPointerCapture(id))source.releasePointerCapture(id);
    const {world,orbit}=context();orbit.enabled=true;
    world.units.forEach(({node,label,p})=>{node.position.x=label.position.x=p.x;node.position.y=label.position.y=p.y});
    world.outline.material.color.setHex(0xe0571b);select(i);
    if(plan&&!cancel)commit(plan);
  }
  split.enableBox(ids=>selection.choose(ids));
  split.svg.addEventListener('pointerdown',ev=>{
    const el=ev.target.closest('[data-flat]');
    if(!el||ev.button!==0||drag)return;
    ev.preventDefault();const i=+el.dataset.flat;
    if(active&&(ev.ctrlKey||ev.metaKey)){selection.toggle(i);return}
    if(active&&!e.selection.includes(i)&&e.selection.length){e.selection=[];changed=true}
    select(i);
    if(!active||q('apply').disabled)return;
    context().stop();
    startDrag(ev,i,split.svg,split.point(ev.clientX,ev.clientY),null,split.svg.getScreenCTM().a*48);
  });
  canvas.addEventListener('pointerdown',begin,true);
  for(const surface of [canvas,split.svg]){
  surface.addEventListener('pointermove',preview,true);
  surface.addEventListener('pointerup',ev=>end(ev),true);
  for(const type of ['pointercancel','lostpointercapture'])surface.addEventListener(type,ev=>end(ev,true),true);
  }
  dlg.addEventListener('keydown',ev=>{
    if(!active||ev.target.closest('.specDialog,.snapSettings,.relDlg'))return;
    if(drag){ev.preventDefault();ev.stopImmediatePropagation();if(ev.key==='Escape')end(null,true);return}
    if(ev.target.matches('input,select'))return;
    if((ev.ctrlKey||ev.metaKey)&&['z','y'].includes(ev.key.toLowerCase())){
      ev.preventDefault();history(ev.key.toLowerCase()==='z'&&!ev.shiftKey);
    }
  },true);
  return {sync,get dragging(){return drag},paint:selection.paint,switchTo(i){
    if(active&&e.selection.length&&!e.selection.includes(i)){e.selection=[];changed=true}
  },get changed(){return changed}};
}


