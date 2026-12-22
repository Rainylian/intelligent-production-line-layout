import {transferRoute} from './materialRouting.js?v=18.76-ui.20261219';

// Axis-aligned centreline segments. Reserve the entire trip, including empty repositioning.
export function spans(path){
  return path.slice(1).map((q,i)=>{
    const p=path[i];
    return [Math.min(p.x,q.x),Math.min(p.y,q.y),Math.max(p.x,q.x),Math.max(p.y,q.y)];
  });
}
export function conflict(a,b){
  return a.some(p=>b.some(q=>Math.max(p[0]-q[2],q[0]-p[2],p[1]-q[3],q[1]-p[3])<.8-1e-8));
}
export function emptyPose(job,time){
  let left=(time-job.start)*job.speed;
  for(let k=1;k<job.path.length;k++){
    const p=job.path[k-1],q=job.path[k],d=Math.hypot(p.x-q.x,p.y-q.y);
    if(d>0&&left<=d+1e-8)return {x:p.x+(q.x-p.x)*left/d,y:p.y+(q.y-p.y)*left/d,angle:Math.atan2(q.y-p.y,q.x-p.x)};
    left-=d;
  }
  return job.path.at(-1);
}
export function coordinate(lines,s,layout){
  if(!s.freight||!s.trucks)return;
  const vehicles=Array.from({length:s.trucks},(_,i)=>({id:i+1,done:0,busy:0,empty:0,meters:0}));
  const tasks=lines.flatMap((l,k)=>l.legs.map((leg,j)=>({leg,j,k,raw:l.run.raw,i:leg.idx,wait:0,holds:0,delays:{等车:0,让行:0,空车不可达:0}})));
  const solids=layout.placements.concat(s.zones.filter(z=>!['出入口','公共通道'].includes(z.type)).map(z=>({...z,x:z.left+z.w/2,y:z.bottom+z.h/2})));
  const routes=new Map();
  const speed=s.transportConfig?.cart??.6;
  let time=0;
  function approach(v,t){
    if(!v.last)return {distance:0,path:[t.leg.path[0]]};
    const key=v.last.key+'>'+t.leg.key;
    if(!routes.has(key))routes.set(key,transferRoute(v.last.path.at(-1),t.leg.path[0],solids,s.length,s.width,s.aisle/2));
    return routes.get(key);
  }
  function eligible({raw:r,i,j,leg}){
    if(leg.job)return false;
    if(leg.cap&&r.queues[i].items.length>=leg.cap)return false;
    if(j===1&&!r.slots[i+1].includes(null))return false;
    return !i||!!r.queues[i-1].items.length||r.slots[i-1].some(d=>d!=null&&d<=time);
  }
  function pickup(t){
    t.raw.advance(time,t.i);
    if(t.raw.end[t.i]==null)throw Error('车辆到达但未完成取货');
    t.leg.job.loaded=true;
  }
  function dispatch(){
    for(const t of tasks){
      const job=t.leg.job;
      if(!job)continue;
      if(!job.loaded&&job.pick<=time)pickup(t);
      if(job.loaded&&t.raw.end[t.i]===null){
        const v=job.vehicle;
        v.last=t.leg;v.done++;v.busy+=time-job.start;v.empty+=job.pick-job.start;
        v.meters+=job.distance;v.job=null;t.leg.job=null;
      }
    }
    const pending=tasks.filter(eligible);
    for(const t of pending)t.since??=time;
    for(const t of pending){
      const travel=Math.min(...vehicles.filter(v=>!v.job).map(v=>(approach(v,t)?.distance??Infinity)/speed));
      t.rank=t.since+3*travel;
    }
    pending.sort((a,b)=>a.rank-b.rank||b.j-a.j||a.k-b.k);
    for(const t of pending){
      const idle=vehicles.filter(v=>!v.job);
      const choices=idle.map(v=>({v,r:approach(v,t)})).filter(c=>c.r).sort((a,b)=>a.r.distance-b.r.distance||a.v.done-b.v.done);
      let found=false;
      for(const {v,r} of choices){
        const area=spans(r.path.concat(t.leg.path));
        if(vehicles.some(u=>u.job&&conflict(u.job.area,area)))continue;
        const job={area,start:time,pick:time+r.distance/speed,vehicle:v,path:r.path,speed,distance:r.distance,label:(t.k+1)+' 线 · '+t.leg.label};
        t.leg.job=v.job=job;
        t.wait+=time-t.since;t.since=null;t.reason='';
        if(job.pick<=time)pickup(t);
        found=true;break;
      }
      if(!found){
        const reason=!idle.length?'等车':choices.length?'让行':'空车不可达';
        if(reason==='让行'&&t.reason!==reason)t.holds++;
        t.reason=reason;
      }
    }
  }
  function advance(target){
    while(time<target){
      let event=Infinity;
      for(const {run:{raw}} of lines){
        for(const row of raw.slots)for(const d of row)if(d>time)event=Math.min(event,d);
        for(const d of raw.ready)if(d>time)event=Math.min(event,d);
      }
      for(const v of vehicles)if(v.job&&v.job.pick>time)event=Math.min(event,v.job.pick);
      const next=Math.min(event,target);
      for(const t of tasks)if(t.reason)t.delays[t.reason]+=next-time;
      time=next;
      for(const l of lines)l.run.raw.advance(time);
      if(event<=target)dispatch();
    }
  }
  for(const l of lines){
    const update=l.run.advance;
    l.run.advance=target=>{advance(target);update(target)};
    l.run.pool={vehicles,tasks};
  }
  dispatch();
}
export function fleetReport(lines){
  const {time,pool}=lines[0].run;
  if(!pool)return '';
  const {vehicles,tasks}=pool;
  const seconds=n=>n.toFixed(1);
  return `<section class="effLine fleetReport"><h4>共享车队 · ${vehicles.length} 辆 · 让行 ${tasks.reduce((s,t)=>s+t.holds,0)} 次</h4>
  <p>优先处理候车时间长、取货距离短的任务。每多空驶 1 秒，需多等待 3 秒才获得相同优先级，同分优先出厂。选空驶路程最短且路线可用的车。从出发到卸货全程预留路线，交叉、重叠或间距不足 0.8 米的任务等待。该间距为教学示例。首次派车从取货点出发，待命车辆视为停在通道外。</p>
  <div class="effTable"><table><thead><tr><th>车号</th><th>当前任务</th><th>已送达</th><th>空驶秒数</th><th>利用率</th></tr></thead><tbody>
  ${vehicles.map(v=>{
    const j=v.job,busy=v.busy+(j?time-j.start:0),empty=v.empty+(j?Math.min(time,j.pick)-j.start:0);
    return `<tr><td>${v.id} 号车</td><td>${j?(j.loaded?'配送 · ':'空驶 · ')+j.label:'待命'}</td><td>${v.done} 件</td><td>${seconds(empty)}</td><td>${seconds(time?busy*100/time:0)}%</td></tr>`;
  }).join('')}</tbody></table></div>
  <div class="effTable"><table><thead><tr><th>运输任务</th><th>当前状态</th><th>累计候车秒数（含让行）</th><th>让行次数</th></tr></thead><tbody>
  ${tasks.map(t=>`<tr><td>${t.k+1} 线 · ${t.leg.label}</td><td>${t.leg.job?t.leg.job.vehicle.id+' 号车':t.reason||'等待供料或空位'}</td><td>${seconds(t.wait+(t.since==null?0:time-t.since))}</td><td>${t.holds}</td></tr>`).join('')}</tbody></table></div>
  <p>空车不可达时请检查跨区通道。理论上限未扣除候车和空驶时间，实际出厂量以仿真为准。</p></section>`;
}


