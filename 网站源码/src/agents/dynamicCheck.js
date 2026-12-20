import {isStore,storage} from './storage.js';
import * as T from 'three';
import {hallDefaults} from './machineSpec.js';

const V=T.Vector3,eps=1e-6;
const actions={feed:'上料组',probe:'探针',lift:'升降头',press:'封装头',roll:'贴标卷筒',spindle:'主轴',swing:'机械臂'};
export function penetrates(a,b){
  return Math.min(a.max.x,b.max.x)-Math.max(a.min.x,b.min.x)>eps&&
    Math.min(a.max.y,b.max.y)-Math.max(a.min.y,b.min.y)>eps&&
    Math.min(a.max.z,b.max.z)-Math.max(a.min.z,b.min.z)>eps;
}
function staticBoxes(s,world,clear){
  const solids=world.units.map(({p,info},id)=>({
    id,name:'工位 '+(id+1),box:new T.Box3(new V(p.x-p.w/2,p.y-p.h/2,p.shelf?0:info.z),new V(p.x+p.w/2,p.y+p.h/2,p.shelf?Math.max(.48,info.z+info.height):info.z+info.height))
  }));
  s.zones.forEach((z,i)=>{
    if(!isStore(z)&&!['立柱','固定障碍物'].includes(z.type))return;
    const h=isStore(z)?z.height:z.type==='立柱'?(s.hall||hallDefaults).column:Math.min(clear,1.5);
    solids.push({name:z.type+' '+(i+1),box:new T.Box3(new V(z.left,z.bottom,0),new V(z.left+z.w,z.bottom+z.h,h))});
  });
  return solids;
}

export function dynamicCheck(dlg,s,world,locate,invalidate){
  const panel=dlg.querySelector('#dynamic3'),title=panel.querySelector('summary');
  const list=panel.querySelector('.dynamicList'),stop=panel.querySelector('input');
  const clear=(s.hall||hallDefaults).clear,solids=staticBoxes(s,world,clear);
  const events=[],parts=[],seen=new Set(),live=[],scratch=new T.Box3();
  const marker=new T.Group();world.scene.add(marker);
  const cube=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color:0xef3621,transparent:true,opacity:.52,depthTest:false,depthWrite:false}));
  const ring=new T.Mesh(new T.SphereGeometry(.23,12,8),new T.MeshBasicMaterial({color:0xea3920,wireframe:true,transparent:true,opacity:.65,depthTest:false,depthWrite:false}));
  cube.renderOrder=26;ring.renderOrder=27;marker.add(cube,ring);marker.visible=false;
  function add(object,ids,name,owner){
    parts.push({object,ids,name,owner,box:new T.Box3()});
  }
  world.units.forEach(({node,info},i)=>{
    if(info.motion==='静止')return;
    node.traverse(mesh=>{
      const type=mesh.userData.action?.split(':')[0];
      if(actions[type])add(mesh,[i],'工位 '+(i+1)+' '+actions[type],'station'+i);
    });
  });
  function transport(route,parcel,arm,vehicle){
    const ids=route.freight?[route.station]:[route.from,route.to],prefix=route.freight?route.label+' ':(ids[0]+1)+' → '+(ids[1]+1)+' ',owner=route.freight?route.key:'route'+ids[0];
    add(parcel,ids,prefix+(route.kind==='cart'?'转运车及物料':'物料'),owner);
    if(vehicle)add(vehicle,ids,prefix+'转运车及物料',owner);
    for(const mesh of arm)add(mesh,ids,prefix+'接驳机械臂',owner);
  }
  const fmt=n=>Number(n.toFixed(3));
  function mark(box){
    box.getCenter(marker.position);box.getSize(cube.scale);cube.scale.max(new V(.04,.04,.04));
    marker.visible=true;invalidate();
  }
  function record(a,name,box,time){
    const key=a.name+'|'+name;if(seen.has(key))return;
    seen.add(key);
    const hit=box.clone(),center=hit.getCenter(new V());
    const item=document.createElement('article'),header=document.createElement('strong'),p=document.createElement('p'),b=document.createElement('button');
    events.push({time,pair:a.name+' 与 '+name,xyz:center.toArray()});
    header.textContent=a.name+' 与 '+name;
    p.textContent='首次检出 '+time.toFixed(2)+' 秒 · 位置 X / Y / Z 为 '+center.toArray().map(fmt).join(' / ')+' m';
    b.textContent='定位记录点';
    b.onclick=()=>{mark(hit);locate(a.ids[0],center)};
    item.append(header,p,b);list.append(item);
    if(seen.size===1||stop.checked){panel.open=true;mark(hit)}
    title.textContent='动态检查 · '+seen.size+' 项疑似干涉';
    panel.classList.add('hasHits');
  }
  function sample(time){
    const count=seen.size;live.length=0;
    for(const a of parts){
      if(!a.object.visible)continue;
      a.object.updateWorldMatrix(true,false);
      const box=a.box.setFromObject(a.object);
      if(box.isEmpty())continue;
      if(box.max.z>clear+eps){
        scratch.copy(box);scratch.min.z=Math.max(scratch.min.z,clear);record(a,'厂房净高',scratch,time);
      }
      for(const [k,max,label] of [['x',s.length,'左右墙界'],['y',s.width,'前后墙界'],['z',Infinity,'地面']]){
        if(box.min[k]<-eps||box.max[k]>max+eps){
          scratch.copy(box);
          if(box.min[k]<-eps)scratch.max[k]=Math.min(0,box.max[k]);else scratch.min[k]=Math.max(max,box.min[k]);
          record(a,label,scratch,time);
        }
      }
      for(const b of solids){
        if(a.ids.includes(b.id)||!penetrates(box,b.box))continue;
        record(a,b.name,scratch.copy(box).intersect(b.box),time);
      }
      for(const b of live){
        if(a.owner===b.owner||!penetrates(box,b.box))continue;
        record(a,b.name,scratch.copy(box).intersect(b.box),time);
      }
      live.push(a);
    }
    if(!seen.size&&time>0&&count===0&&!panel.classList.contains('running')){
      panel.classList.add('running');title.textContent='动态检查 · 已运行时段未检出';
    }
    return stop.checked&&seen.size>count;
  }
  panel.querySelector('button').onclick=()=>{marker.visible=false;invalidate()};
  function reset(){
    marker.visible=false;events.length=0;seen.clear();list.replaceChildren();
    panel.classList.remove('hasHits','running');title.textContent='动态检查 · 等待仿真';
  }
  return {transport,sample,reset,events};
}
