import {truckOptions} from './records.js';
import {emptyPose} from './dispatch.js';

export const rawType='原料暂存区',goodsType='成品存储区';
const stores=(s,type)=>s.zones.filter(z=>z.type===type);
export function freightErrors(s){
  if(!s.freight)return [];
  const errors=[];
  if(!stores(s,'出入口').length)errors.push('完整物流需要共用门或一对进出门。');
  for(const type of [rawType,goodsType])if(stores(s,type).length<s.lines.length)errors.push('每条线需独立配置一处'+type+'，还缺 '+(s.lines.length-stores(s,type).length)+' 处。');
  return errors;
}
export function freightPanel(s){
  const pair=(t,i)=>{const z=stores(s,t)[i];return t+(z?s.zones.indexOf(z)+1:'（待添加）')};
  return `<div class="storeLibrary"><label><input id="freight" type="checkbox" ${s.freight?'checked':''}> <b>完整物流仿真</b></label>
    ${!s.zones.length&&s.lines.length===1&&s.length>=24&&s.width>=14&&s.aisle<=2?'<button class="soft" type="button" id="freightDemo" style="margin-left:16px">添加双门和仓储示例</button>':''}
    ${!s.zones.length&&s.lines.length===2&&s.length>=28&&s.aisle<=2?'<button class="soft" type="button" id="pairDemo">双线共用门示例 · 3 辆车'+(s.width<24?'（厂房宽度调至 24 米）':'')+'</button>':''}
    <p>开启后按同类设施的添加顺序分配，每线各用一处。每个托位按一件计，默认四段各配一辆车，共用门和冲突路线排队通行。多余区域仅预留空间。关闭时只仿真工位之间的搬运。</p>
    <div class="line-tools" ${s.freight?'':'style="display:none"'}><label class="field">厂内运输方式<select id="truckCount">${truckOptions(s)}</select></label>
    <span>共享模式下，所有产线的进出厂与仓储运输共用车辆，路线冲突时等待。工位间搬运单独运行。仅切换车队或车辆数量时，保留现有布局，清除各方案的二维、三维仿真记录。</span></div>
    ${s.freight?s.lines.map((l,i)=>'<p><b>'+(i+1)+' 线</b>　入口 → '+pair(rawType,i)+' → 生产线 → '+pair(goodsType,i)+' → 出口</p>').join(''):''}</div>`;
}
export function sampleZones(s){
  return [{type:'出入口',role:'in',left:0,bottom:2,w:2,h:2},
    {type:rawType,left:4,bottom:2,w:3,h:2,height:1.2},
    {type:goodsType,left:s.length-8,bottom:2,w:4,h:2,height:1.5},
    {type:'出入口',role:'out',left:s.length-2,bottom:2,w:2,h:2}];
}
// Use separate docks. Cart centres stay half an aisle away from the wall and rack.
export function viaStore(s,line,inbound,candidates,ports,shortest,station,report,used){
  const type=inbound?rawType:goodsType,z=stores(s,type)[line],kind=inbound?'in':'out';
  const index=s.zones.indexOf(z),label=type+(index+1),c=s.aisle/2;
  let best=null;
  if(z){
    const docks=[[1,0],[-1,0],[0,1],[0,-1]].map(([u,v])=>({x:z.left+z.w/2+u*(z.w/2+c),y:z.bottom+z.h/2+v*(z.h/2+c)}));
    const outer=docks.map(d=>shortest(candidates,[[d,d]]));
    const inner=docks.map(d=>shortest([{start:d}],ports));
    outer.forEach((a,i)=>inner.forEach((b,j)=>{
      if(i===j||!a||!b||a.route.distance<1e-6||b.route.distance<1e-6)return;
      const distance=a.route.distance+b.route.distance;
      if(!best||distance<best.distance)best={a,b,distance};
    }));
  }
  if(!best){
    report('第 '+(line+1)+' 条线 · '+type+' 无法接通。请给仓储区两侧、门口和工位留出 '+s.aisle+' 米通道。',[station],index);
    return {kind,line,station,label:type+' 未接通',path:[],distance:null};
  }
  const {a,b,distance}=best;used.add(a.g);
  const names=[(inbound?'入口':'出口')+(a.g.k+1),label,'工位 '+(station+1)];
  const paths=[a.route,b.route].map(r=>({path:r.path.slice(),distance:r.distance}));
  if(!inbound){names.reverse();paths.reverse();paths.forEach(p=>p.path.reverse())}
  const legs=paths.map((v,i)=>({...v,kind:'cart',station,freight:true,zone:index,label:names[i]+' → '+names[i+1],key:line+kind+i,
    cap:i?0:Math.floor(z.w+1e-8)*Math.floor(z.h+1e-8)}));
  return {kind,line,station,gate:a.g.k,label:names.join(' → '),legs,path:legs.flatMap(t=>t.path),distance};
}
export const segments=layout=>layout.transfers.flatMap(t=>t.legs?t.legs.map(v=>({...v,kind:t.kind})):t);
export function vehiclePose(run,leg){
  if(run.pool&&leg.job&&!leg.job.loaded)return {loaded:false,returning:true,f:0,empty:emptyPose(leg.job,run.time)};
  const i=leg.idx,t=leg.timing,due=run.raw.end[i],back=run.raw.ready[i]-run.time;
  const loaded=due!==null,returning=!loaded&&back>0;
  const f=loaded?(run.time-due+t.forward-t.load)/t.travel:back/t.back;
  return {loaded,returning,f:Math.min(1,Math.max(0,f))};
}
export function cargoText(l){
  if(!l.legs?.length)return '';
  const r=l.run;
  return '原料库存 '+r.raw.queues[l.legs[0].idx].items.length+'/'+l.legs[0].cap+' · 成品库存 '+r.raw.queues[l.legs[2].idx].items.length+'/'+l.legs[2].cap+' · 已出厂 '+r.raw.made+' 件';
}

