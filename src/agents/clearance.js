import {isStore,storage} from './storage.js';
import {machineSpec,hallDefaults} from './machineSpec.js';
const eps=1e-7,axes=['x','y','z'];
const fmt=v=>Number(v.toFixed(4))|| (v>0?'不足 0.0001':0);
const volume=(x,y,z,w,d,h)=>({min:{x:x-w/2,y:y-d/2,z},max:{x:x+w/2,y:y+d/2,z:z+h}});
function overlap(a,b){
  const min={},max={};
  for(const axis of axes){
    min[axis]=Math.max(a.min[axis],b.min[axis]);
    max[axis]=Math.min(a.max[axis],b.max[axis]);
    if(max[axis]-min[axis]<=eps)return null;
  }
  return {min,max};
}
// Clip the open segment to the interior. Tangency alone is not penetration.
function crossing(a,b,box){
  let lo=0,hi=1;
  for(const k of axes){
    const d=b[k]-a[k],left=box.min[k]+eps,right=box.max[k]-eps;
    if(Math.abs(d)<eps){if(a[k]<=left||a[k]>=right)return null;continue}
    const u=(left-a[k])/d,v=(right-a[k])/d;
    lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
    if(hi<=lo)return null;
  }
  const at=t=>axes.map(k=>a[k]+(b[k]-a[k])*t);
  return [at(lo),at(hi)];
}
export function checkSpace(s,layout){
  const hall=s.hall||hallDefaults,issues=[],solids=[];
  const add=(level,title,ids,detail,mark)=>issues.push({level,title,ids,detail,mark});
  const units=layout.placements.map((p,i)=>{
    const info=machineSpec((s.lines?.[p.line]||s).equipment.find(m=>m.id===p.id));
    const box=volume(p.x,p.y,p.shelf?0:info.z,p.w,p.h,p.shelf?Math.max(.48,info.z+info.height):info.height);
    const name='工位 '+(i+1);
    const top=box.max.z;
    if(top>hall.clear+eps){
      add('error',name+' 超出净高',[i],
        `顶部 ${fmt(top)} m，厂房净高 ${fmt(hall.clear)} m，超出 ${fmt(top-hall.clear)} m。核对设备高度和底面离地。`,
        {min:{...box.min,z:Math.max(hall.clear,info.z)},max:box.max});
    }
    solids.push({box,name,id:i});
    return info;
  });
  (s.zones||[]).forEach((z,i)=>{
    if(!isStore(z)&&!['立柱','固定障碍物'].includes(z.type))return;
    const h=isStore(z)?z.height:z.type==='立柱'?hall.column:Math.min(1.5,hall.clear);
    if(isStore(z)&&h>hall.clear+eps)add('error',z.type+(i+1)+' 超出净高',[], '设施高 '+h+' 米，厂房净高 '+hall.clear+' 米。请返回第 3 步调整。',volume(z.left+z.w/2,z.bottom+z.h/2,hall.clear,z.w,z.h,h-hall.clear));
    solids.push({box:volume(z.left+z.w/2,z.bottom+z.h/2,0,z.w,z.h,h),name:z.type+' '+(i+1)});
  });
  units.forEach((_,i)=>{
    const a=solids[i];
    for(let j=i+1;j<solids.length;j++){
      const b=solids[j],hit=overlap(a.box,b.box);
      if(hit)add('error',a.name+' 与 '+b.name+' 重叠',b.id==null?[i]:[i,j],
        '重叠范围（长 × 宽 × 高）为 '+axes.map(k=>fmt(hit.max[k]-hit.min[k])).join(' × ')+' m。请在二维布局调整位置。',hit);
    }
  });
  for(const t of layout.transfers){
    if(!['arm','belt','cart'].includes(t.kind)||!units[t.from]||!units[t.to]||!t.path?.length)continue;
    const ids=[t.from,t.to],from=units[t.from],to=units[t.to];
    const start=from.z+from.outlet,end=to.z+to.inlet,dz=end-start;
    const a={...t.path[0],z:start},b={...t.path.at(-1),z:end};
    const span=Math.hypot(b.x-a.x,b.y-a.y);
    const label='工位 '+(t.from+1)+' → '+(t.to+1);
    const path=t.path.map((p,i)=>[p.x,p.y,start+dz*i/(t.path.length-1)]);
    const text=`出料 ${fmt(start)} m，进料 ${fmt(end)} m，高差 ${fmt(Math.abs(dz))} m。`;
    if(t.kind==='arm'&&t.reach>0&&Math.hypot(span,dz)>2*t.reach+eps){
      add('review',label+' 机械臂跨度',ids,text+`空间跨度 ${fmt(Math.hypot(span,dz))} m，超过示例直径 ${fmt(2*t.reach)} m。请核对可达范围。`,path);
    }else if(Math.abs(dz)>eps){
      const hint=t.kind==='belt'?`坡角约 ${(Math.atan2(Math.abs(dz),span)*180/Math.PI).toFixed(1)}°，请核对输送能力。`:
        t.kind==='cart'?'请确认转运车能在两端装卸。':'请确认机械臂能到达两端。';
      add('review',label+' 接驳高差',ids,text+hint,path);
    }
    if(t.kind!=='belt')continue;
    for(const obj of solids){
      if(ids.includes(obj.id))continue;
      const hit=crossing(a,b,obj.box);
      if(hit)add('error',label+' 输送路径受阻',obj.id==null?ids:[...ids,obj.id],
        '传送带中心线穿过'+obj.name+'的外包框。请调整路线或接驳高度。',hit);
    }
  }
  return issues.sort((a,b)=>Number(a.level==='review')-Number(b.level==='review'));
}
