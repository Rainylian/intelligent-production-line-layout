import * as T from 'three';
import {relationsOf,openRelationDialog} from './relations.js';

export function selection3D({dlg,canvas,s,context,select,apply,items,sync,invalidate,editing,markChanged}){
  const e=s.edit,q=id=>dlg.querySelector('#'+id+'3');
  let rectangle=null,layer=null,owner=null,boxes=[],links=[];
  const port=canvas.parentElement;
  const boxMode=on=>{q('box').setAttribute('aria-pressed',String(on));port.classList.toggle('boxing',on)};
  q('draw').checked=!!e.draw;
  q('draw').onchange=()=>{e.draw=q('draw').checked;markChanged();sync()};
  q('box').onclick=()=>boxMode(q('box').getAttribute('aria-pressed')!=='true');
  q('clear').onclick=()=>choose([]);
  q('manage').onclick=()=>{
    const local={selection:e.selection.slice(),index:context().pick};
    const accept=()=>choose(local.selection,local.index);
    openRelationDialog(dlg,s,items(),local,accept,next=>{accept();apply(next)});
  };
  function choose(ids,pick=ids[0]??context().pick){
    e.selection=ids;e.group=false;e.box=false;q('group').checked=false;
    markChanged();boxMode(false);select(pick);
  }
  function toggle(i){
    const ids=e.selection.includes(i)?e.selection.filter(j=>j!==i):[...e.selection,i];
    choose(ids,ids.includes(i)?i:ids.at(-1)??i);
  }
  function update(){
    const {world}=context();
    if(owner!==world){
      owner=world;layer=new T.Group();world.scene.add(layer);
      boxes=world.units.map(()=>{
        const b=new T.Box3Helper(new T.Box3(),0x008879);
        b.material.depthTest=false;b.renderOrder=17;layer.add(b);return b;
      });
      links=relationsOf(items()).map(rule=>{
        const geo=new T.BufferGeometry().setFromPoints(rule.ids.map(()=>new T.Vector3()));
        const line=new T.Line(geo,new T.LineDashedMaterial({color:0x8232bd,dashSize:.24,gapSize:.13,depthTest:false,depthWrite:false,transparent:true}));
        line.renderOrder=18;line.frustumCulled=false;layer.add(line);return {line,rule};
      });
    }
    layer.visible=editing();
    if(!editing()){boxMode(false);invalidate();return}
    const ids=e.selection;
    boxes.forEach((box,i)=>box.visible=ids.includes(i));
    links.forEach(({line})=>line.visible=!!e.draw);
    q('manage').textContent='位置约束 · '+links.length;
    q('clear').disabled=!ids.length;
    q('order').textContent=ids.length?'已选 '+ids.length+' 台 · '+ids.map(i=>i+1).join(' → '):'Ctrl 多选 · Shift 框选';
    q('order').title=q('order').textContent;
    invalidate();
  }
  function paint(){
    if(!layer?.visible||owner!==context().world)return;
    const units=owner.units;
    boxes.forEach((box,i)=>{
      if(!box.visible)return;
      const {node,info,p}=units[i],v=node.position;
      box.box.min.set(v.x-p.w/2-.065,v.y-p.h/2-.065,v.z-.04);
      box.box.max.set(v.x+p.w/2+.065,v.y+p.h/2+.065,v.z+info.height+.065);
    });
    if(e.draw)for(const {line,rule} of links){
      const pos=line.geometry.attributes.position;
      rule.ids.forEach((id,k)=>{
        const {node,info}=units[id],v=node.position;
        pos.setXYZ(k,v.x,v.y,v.z+info.height+.12);
      });
      pos.needsUpdate=true;line.computeLineDistances();
    }
  }
  function start(ev,i){
    if(rectangle)return true;
    const add=ev.ctrlKey||ev.metaKey;
    if(q('box').getAttribute('aria-pressed')==='true'||ev.shiftKey){
      const {orbit,stop}=context();stop();orbit.enabled=false;
      const el=document.createElement('div');el.className='marquee3';port.append(el);
      rectangle={id:ev.pointerId,el,x:ev.clientX,y:ev.clientY,add};
      canvas.setPointerCapture(ev.pointerId);move(ev);return true;
    }
    if(i!=null&&add){context().stop();toggle(i);return true}
    if(i!=null&&e.selection.length&&!e.selection.includes(i)){e.selection=[];markChanged()}
    return false;
  }
  function move(ev){
    const r=rectangle;if(!r||r.id!==ev.pointerId)return;
    const bounds=canvas.getBoundingClientRect();
    const x=Math.min(r.x,ev.clientX)-bounds.left,y=Math.min(r.y,ev.clientY)-bounds.top;
    const w=Math.abs(ev.clientX-r.x),h=Math.abs(ev.clientY-r.y);
    Object.assign(r.el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    const {world,cam}=context();
    return world.units.flatMap(({center},i)=>{
      const v=center.clone().project(cam),u=(1+v.x)*bounds.width/2,t=(1-v.y)*bounds.height/2;
      return Math.abs(v.z)<=1&&u>=x&&u<=x+w&&t>=y&&t<=y+h?[i]:[];
    });
  }
  function end(ev,cancel=false){
    const r=rectangle;if(!r||ev&&r.id!==ev.pointerId)return;
    const found=cancel?[]:move(ev);rectangle=null;r.el.remove();context().orbit.enabled=true;boxMode(false);
    if(canvas.hasPointerCapture(r.id))canvas.releasePointerCapture(r.id);
    if(!cancel)choose([...new Set([...(r.add?e.selection:[]),...found])]);
  }
  canvas.addEventListener('pointermove',move,true);
  canvas.addEventListener('pointerup',ev=>end(ev),true);
  for(const type of ['lostpointercapture','pointercancel'])canvas.addEventListener(type,ev=>end(ev,true),true);
  dlg.addEventListener('keydown',ev=>{
    if(!rectangle)return;
    ev.preventDefault();ev.stopImmediatePropagation();if(ev.key==='Escape')end(null,true);
  },true);
  return {start,update,paint,toggle,choose};
}
