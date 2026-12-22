import {spans,conflict} from './dispatch.js';
import {esc} from './shared.js?v=18.76-ui.20261219';

// Only contested routes need admission control. A gate is a single resource
// even when two lines approach different sides of the same corner opening.
export function planDedicated(lines,layout){
  const routes=[];
  lines.forEach((l,k)=>{
    const add=(route,label,stage,gate)=>{
      const area=spans(route.path);
      for(const rail of [route.merge,route.split])if(rail)area.push(...spans(rail.points));
      routes.push({l,k,route,label,stage,gate,area,peers:[],since:null,wait:0,stops:0,starts:0});
    };
    l.legs.forEach((leg,j)=>{
      const kind=j===0?'in':j===3?'out':null;
      const gate=kind?layout.transfers.find(t=>t.line===k&&t.kind===kind)?.gate:undefined;
      add(leg,leg.label,null,gate);
    });
    l.rows.forEach((r,j)=>{
      if(r.route?.kind==='cart')add(r.route,'工位 '+(r.id+1)+' → '+(r.route.to+1),2*j+1);
    });
  });
  for(let i=0;i<routes.length;i++)for(let j=0;j<i;j++){
    const a=routes[i],b=routes[j];
    if((a.gate!=null&&a.gate===b.gate)||conflict(a.area,b.area)){
      a.peers.push(b);b.peers.push(a);
    }
  }
  return routes.filter(t=>t.peers.length);
}
export function reserveDedicated(lines,tasks){
  if(!tasks.length)return;
  let time=0,serial=0;
  const active=t=>t.raw.end[t.i]!=null||t.raw.ready[t.i]>time;
  function requested(t){
    const {raw:r,i}=t;
    if(active(t))return false;
    // Do not enter a single-lane route without a place to unload.
    const q=r.queues[i];
    if(q.cap?q.items.length>=q.cap:i+1<r.slots.length&&!r.slots[i+1].includes(null))return false;
    return !i||r.queues[i-1].items.length>0||r.slots[i-1].some(d=>d!=null&&d<=time);
  }
  function dispatch(){
    // Picking up a unit can free a storage slot for another route immediately.
    let changed;
    do{
      changed=false;
      const pending=tasks.filter(requested);
      for(const t of pending)if(t.since===null){t.since=time;t.ticket=serial++}
      pending.sort((a,b)=>a.ticket-b.ticket);
      for(const t of pending){
        const blocker=t.peers.find(active)||t.peers.find(p=>p.since!==null&&p.ticket<t.ticket);
        if(blocker){
          // Ignore sub-microsecond differences between simultaneous events.
          t.blocker=blocker;continue;
        }
        t.raw.advance(time,t.i);
        if(!active(t))throw Error('专车取货失败，请检查交接状态。');
        if(time-t.since>1e-6){t.stops++;t.wait+=time-t.since}t.since=null;t.blocker=null;t.starts++;changed=true;
      }
    }while(changed);
  }
  function advance(target){
    while(time<target){
      let event=Infinity;
      for(const {run:{raw}} of lines){
        for(const row of raw.slots)for(const due of row)if(due>time)event=Math.min(event,due);
        for(const ready of raw.ready)if(ready>time)event=Math.min(event,ready);
      }
      time=Math.min(target,event);
      for(const l of lines)l.run.raw.advance(time);
      if(event<=target)dispatch();
    }
  }
  for(const t of tasks)t.raw=t.l.run.raw;
  for(const l of lines){
    const sync=l.run.advance;
    l.run.advance=t=>{advance(t);sync(t)};
    l.run.reservations=tasks.filter(t=>t.l===l);
  }
  dispatch();
}
export function waitLabel(l){
  const queued=l.run.reservations?.filter(t=>t.since!==null);
  return queued?.length?' · 等待放行 '+queued.length+' 辆':'';
}
export function dedicatedReport(lines){
  const tasks=lines.flatMap(l=>l.run.reservations||[]);
  if(!tasks.length)return '';
  const time=lines[0].run.time;
  const elapsed=t=>t.wait+(t.since===null?0:time-t.since);
  function status(t){
    if(t.blocker)return '排队 · 让 '+(t.blocker.k+1)+' 线先行';
    if(t.raw.ready[t.i]>time)return '空车返程';
    if(t.raw.end[t.i]!=null)return '载货作业';
    return '等待供料或空位';
  }
  const stops=t=>t.stops+Number(t.since!==null&&time-t.since>1e-6);
  return `<section class="effLine dedicatedReport"><h4>专车通行 · ${tasks.filter(t=>t.blocker).length} 辆排队 · 累计让行 ${tasks.reduce((n,t)=>n+stops(t),0)} 次</h4>
    <p>共用同一扇门或路线相交、重叠、间距不足 0.8 米的专车按请求顺序通行。前车返程结束后释放路线。等待车辆停在通道外，未计停车占地。表中仅列需协调的路线，等待时间不含缺料和满仓。</p>
    <div class="effTable"><table><thead><tr><th>产线与路线</th><th>当前状态</th><th>发车次数</th><th>让行次数</th><th>累计等待（秒）</th></tr></thead><tbody>
    ${tasks.map(t=>`<tr class="${t.blocker?'effSlow':''}"><td>${t.k+1} 线 · ${esc(t.label)}</td><td>${status(t)}</td><td>${t.starts}</td><td>${stops(t)}</td><td>${elapsed(t).toFixed(2)}</td></tr>`).join('')}
    </tbody></table></div><p>0.8 米为教学示例。理论周期不含排队时间，实际产量请查看仿真结果。</p></section>`;
}

