import {clearProjectRuns,truckOptions} from './records.js';
import {planDedicated,reserveDedicated,dedicatedReport,waitLabel} from './dedicated.js';
import {ledger,balancePanel} from './ledger.js';
import {coordinate,fleetReport} from './dispatch.js';
import {freightErrors,freightPanel,sampleZones,viaStore,segments,vehiclePose,cargoText} from './freight.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
const fields=[
  ['belt','传送带速度','米/秒',1],['arm','机械臂平均速度','米/秒',.8],['cart','转运车速度','米/秒',.6],
  ['load','装车时间','秒/件',1],['unload','卸车时间','秒/件',1],
  ['buffer','默认仿真缓存','0–50 件',0],['loads','每段带载量上限','1–12 件',1]
];
const names={belt:'传送带',arm:'机械臂',cart:'转运车'};
export function transportSettings(data){
  return Object.fromEntries(fields.map(([key,,,value],i)=>{
    const n=data?.[key]??value;
    if(i>=5&&(!Number.isInteger(n)||n<(i===5?0:1)||n>(i===5?50:12)))throw Error('请检查缓存和带载量。');
    if(!Number.isFinite(n)||n<(i<3?.01:0)||n>1000)throw Error('请检查搬运速度和装卸时间。');
    return [key,n];
  }));
}
export function routeTiming(route,cfg){
  const {kind}=route,distance=route.mainDistance??route.distance,cart=kind==='cart';
  const travel=Math.max(.00000001,distance/cfg[kind]);
  const load=cart?cfg.load:0,unload=cart?cfg.unload:0;
  const main=travel+load+unload;
  const extra=((route.merge?.mean||0)+(route.split?.mean||0))/cfg.belt;
  return {travel,load,unload,main,forward:main+extra,back:kind==='belt'?0:travel};
}
const clamp=n=>Math.max(0,Math.min(1,n));
export function transportPose(line,j){
  const i=2*j+1,run=line.run,arrival=run.end[i],r=line.rows[j].timing;
  const back=run.ready[i]-run.time;
  if(arrival===null)return {loaded:false,returning:back>0,f:back>0?clamp(back/r.back):0};
  const trip=run.trips?.[i];
  const elapsed=trip?run.time-trip.start:run.time-arrival+r.main;
  const at=elapsed-(trip?.before||0);
  const f=clamp((at-r.load)/r.travel);
  let branch=null;
  if(trip&&(at<0||at>=r.main&&trip.after>0)){
    const out=at<0,rail=out?trip.route.merge:trip.route.split;
    const point=rail.points[out?trip.source:trip.dest],hub=rail.hub;
    const u=clamp(out?-at/trip.before:(at-r.main)/trip.after);
    branch={x:hub.x+(point.x-hub.x)*u,y:hub.y+(point.y-hub.y)*u,out};
  }
  return {loaded:true,returning:false,f,branch};
}

// The final processing stage releases immediately. A transport resource only
// starts its return once its cargo has actually been accepted downstream.
export function flowRun(durations,returns=[],counts=[],branches=[],buffers=[],managed=new Set()){
  const queues=durations.map((_,i)=>({items:[],peak:0,full:0,area:0,cap:buffers[i]||0}));
  const completed=durations.map(()=>0),firstComplete=durations.map(()=>null);
  const released=durations.map(()=>0),firstRelease=durations.map(()=>null);
  const trips=[],cursor=durations.map(()=>0);
  const assigned=durations.map((_,i)=>Array(counts[i]||1).fill(0));
  const slots=durations.map((_,i)=>Array(counts[i]||1).fill(null));
  const end=durations.map(()=>null),ready=durations.map(()=>0);
  const totals=durations.map(()=>({busy:0,wait:0,blocked:0,back:0}));
  let made=0,time=0,first=null;
  if(!managed.has(0)){slots[0].fill(durations[0]);end[0]=durations[0]}
  return {completed,firstComplete,released,firstRelease,queues,trips,assigned,slots,end,ready,totals,get made(){return made},get first(){return first},get time(){return time},
    advance(target,grant=-1){
      // A grant is an instantaneous pickup at the current simulation time.
      let settle=grant>=0;
      const locked=i=>managed.has(i)&&i!==grant;
      while(time<target||settle){
        if(this.ratingBudget&&--this.ratingBudget.left<0)throw Error('仿真事件过多');
        let event=Infinity;
        for(let i=0;i<slots.length;i++){
          if(ready[i]>time)event=Math.min(event,ready[i]);
          for(const t of slots[i])if(t>time)event=Math.min(event,t);
        }
        const next=Math.min(event,target);
        for(let i=0;i<slots.length;i++)for(const t of slots[i]){
          // Record completion on crossing the due time, even if the lane stays blocked.
          // Immediate pickup grants and repeated reads at the same instant count nothing.
          if(t!==null&&time<t&&t<=next){completed[i]++;firstComplete[i]??=t}
          const mode=t===null?(ready[i]>time?'back':'wait'):(t>time?'busy':'blocked');
          totals[i][mode]+=(next-time)/slots[i].length;
        }
        for(const q of queues)if(q.cap){
          q.area+=q.items.length*(next-time);
          if(q.items.length===q.cap)q.full+=next-time;
        }
        time=next;
        if(event>target&&!settle)break;settle=false;
        // Release downstream first. Earlier completions have priority on a shared link.
        for(let i=slots.length-1;i>=0;i--){
          const row=slots[i],q=queues[i];
          // Drain the FIFO before admitting a new arrival at this timestamp.
          while(q.items.length&&!locked(i+1)){
            const d=q.items[0]??slots[i+1].indexOf(null);
            if(d<0||slots[i+1][d]!==null||ready[i+1]>time)break;
            q.items.shift();slots[i+1][d]=time+durations[i+1];assigned[i+1][d]++;
          }
          while(true){
            let k=-1;
            for(let j=0;j<row.length;j++)if(row[j]!=null&&row[j]<=time&&(k<0||row[j]<row[k]))k=j;
            if(k<0)break;
            if(i===slots.length-1){made++;first??=time}
            else{
              const dest=trips[i]?.dest??slots[i+1].indexOf(null);
              if(locked(i+1)||q.items.length||dest<0||slots[i+1][dest]!==null||ready[i+1]>time){
                if(q.items.length>=q.cap)break;
                released[i]++;firstRelease[i]??=time;
                q.items.push(trips[i]?.dest??null);
                q.peak=Math.max(q.peak,q.items.length);
                trips[i]=null;row[k]=null;ready[i]=time+(returns[i]||0);
                continue;
              }
              let duration=durations[i+1];
              const spec=branches[i+1];
              if(spec){
                // One shared carrier reserves a destination until handover.
                const {route,timing,speed}=spec,lanes=slots[i+2];
                let choice=cursor[i+1];
                for(let j=0;j<lanes.length;j++){
                  const n=(cursor[i+1]+j)%lanes.length;
                  if(lanes[n]===null){choice=n;break}
                  if(lanes[n]<lanes[choice])choice=n;
                }
                cursor[i+1]=(choice+1)%lanes.length;
                const before=(route.merge?.points[k].len||0)/speed;
                const after=(route.split?.points[choice].len||0)/speed;
                trips[i+1]={route,start:time,source:k,dest:choice,before,after};
                duration=before+timing.main+after;
              }
              if(trips[i]){assigned[i+1][dest]++;trips[i]=null}
              slots[i+1][dest]=time+duration;
            }
            released[i]++;firstRelease[i]??=time;
            row[k]=null;ready[i]=time+(returns[i]||0);
          }
        }
        if(!locked(0)&&ready[0]<=time)for(let k=0;k<slots[0].length;k++)slots[0][k]??=time+durations[0];
        for(let i=0;i<slots.length;i++)end[i]=slots[i].find(t=>t>time)??slots[i].find(t=>t!==null)??null;
      }
    }
  };
}
// Expand a straight accumulating conveyor into equal travel zones.
// Each zone holds one part and stops when its successor is occupied.
export function resetRuns(lines,s,layout){
  const tasks=s.freight&&s.trucks?[]:planDedicated(lines,layout);
  for(const l of lines){
    l.shared=!!(s.freight&&s.trucks);
    for(const t of l.legs)t.job=null;
    l.run=startLine(l,tasks.filter(t=>t.l===l));
  }
  if(tasks.length)reserveDedicated(lines,tasks);
  else coordinate(lines,s,layout);
}
export function startLine(line,tasks=[]){
  const d=[],returns=[],counts=[],branches=[],buffers=[],groups=[];
  const legs=line.legs||[];
  function append(leg){
    leg.idx=d.length;
    d.push(leg.timing.forward);returns.push(line.shared?0:leg.timing.back);
    counts.push(1);branches.push(null);buffers.push(leg.cap);
  }
  legs.slice(0,2).forEach(append);
  line.durations.forEach((duration,i)=>{
    const n=line.cells[i],first=d.length;
    for(let k=0;k<n;k++){
      d.push(duration/n);returns.push(line.returns[i]);counts.push(line.counts[i]);
      branches.push(line.branches[i]);buffers.push(i%2&&k===n-1?(line.buffers?.[(i+1)/2]??line.buffer):0);
    }
    groups.push({first,last:d.length-1,n});
  });
  const lastStation=d.length-1;
  legs.slice(2).forEach(append);
  const managed=new Set(line.shared?legs.map(t=>t.idx):[]);
  for(const t of tasks){
    t.i=t.stage===null?t.route.idx:groups[t.stage].first;
    managed.add(t.i);
  }
  const raw=flowRun(d,returns,counts,branches,buffers,managed);
  const pick=key=>groups.map(g=>raw[key][g.last]);
  const totals=pick('totals'),positions=groups.map(()=>[]);
  const run={raw,lastStation,slots:pick('slots'),assigned:pick('assigned'),queues:pick('queues'),positions,totals,
    get time(){return raw.time},get first(){return raw.firstComplete[lastStation]},get made(){return raw.completed[lastStation]},
    advance(t){
      raw.advance(t);
      for(const key of ['end','ready','trips'])run[key]=pick(key);
      groups.forEach(({first,last,n},i)=>{
        if(n===1)return;
        const pos=positions[i];pos.length=0;
        const sum={busy:0,wait:0,blocked:0,back:0};
        for(let k=last;k>=first;k--){
          const due=raw.end[k];
          if(due!==null)pos.push((k-first+clamp(1-(due-t)/d[k]))/n);
          for(const key in sum)sum[key]+=raw.totals[k][key]/n;
        }
        totals[i]=sum;
      });
    }
  };
  run.advance(0);return run;
}
export function loadsAt(l,j){
  const i=j*2+1;
  if(l.cells[i]>1)return l.run.positions[i];
  const pose=transportPose(l,j);
  return pose.loaded?[pose.f]:[];
}
export function queueLabel(l){
  let count=0,full=0,on=0;
  l.rows.forEach((r,j)=>{
    if(!r.route)return;
    const q=l.run.queues[j*2+1];count+=q.items.length;
    if(q.cap&&q.items.length===q.cap)full++;
    on+=loadsAt(l,j).length;
  });
  for(const leg of l.legs||[])if(vehiclePose(l.run,leg).loaded)on++;
  return (l.legs?.length?cargoText(l)+' · ':'')+'在途 '+on+' 件 · 待加工 '+count+' 件'+(full?' · '+full+' 处满仓':'')+waitLabel(l);
}
const num=n=>+n.toFixed(2);
export function lineStats(l){
  const {run,durations,returns}=l;
  const cycles=durations.map((t,i)=>t/(l.counts?.[i]||1)/(l.cells?.[i]||1)+(returns[i]||0)),limit=Math.max(...cycles,...(l.legs||[]).map(v=>v.timing.forward+(l.shared?0:v.timing.back)));
  const rows=cycles.map((cycle,i)=>{
    const r=l.rows[Math.floor(i/2)],link=i%2;
    const name=link?(r.id+1)+' → '+(r.route.to+1)+' '+names[r.route.kind]+(r.route.merge?' · 合流':'')+(r.route.split?' · 分流':''):(r.id+1)+' · '+r.step+(r.qty>1?' × '+r.qty+' 台':'');
    const stat=run.totals[i];
    return {...stat,name,cycle,bottleneck:Math.abs(cycle-limit)<1e-8,link,util:run.time?100*(stat.busy+stat.back)/run.time:0};
  });
  for(const leg of l.legs||[]){
    const cycle=leg.timing.forward+(l.shared?0:leg.timing.back),stat=run.raw.totals[leg.idx];
    rows.push({...stat,name:leg.label,cycle,bottleneck:Math.abs(cycle-limit)<1e-8,link:true,util:run.time?100*(stat.busy+stat.back)/run.time:0});
  }
  return {rows,made:run.made,first:run.first,time:run.time,rate:run.time?run.made*3600/run.time:0,limit,
    capacity:3600/limit,bottlenecks:rows.filter(v=>v.bottleneck).map(v=>v.name)};
}
export function snapshot(lines){
  return lines.map(line=>{
    const v=lineStats(line);
    return {made:v.made,stages:ledger(line).stages,shipped:line.legs?.length?line.run.raw.made:undefined,limit:v.limit,bottlenecks:v.bottlenecks,example:line.rows.some(r=>r.example)};
  });
}
export function speedLabel(s){
  const c=transportSettings(s.transportConfig);
  return `${s.freight&&s.trucks?"共享 "+s.trucks+" 辆 · ":""}带速 ${c.belt} · 臂速 ${c.arm} · 车速 ${c.cart} 米/秒 · 默认缓存 ${c.buffer} 件 · 带载上限 ${c.loads} 件`;
}
function result(line){
  const v=lineStats(line),busy=v.rows.filter(r=>!r.link);
  const worst=k=>busy.reduce((a,b)=>a[k]>=b[k]?a:b);
  const hint=(k,label)=>v.time&&worst(k)[k]>.005?label+'最多为 '+esc(worst(k).name)+'（'+num(worst(k)[k])+' 秒）':'';
  const suggestions=[hint('wait','等料'),hint('blocked','堵塞')].filter(Boolean);
  return `<section class="effLine"><h4>${esc(line.name)} ${line.rows.some(r=>r.example)?'<small>含示例节拍</small>':''}</h4>
    <div class="effValues"><span>仿真完工<b>${v.made} 件</b></span><span>仿真平均产出<b>${v.time?num(v.rate)+' 件/时':'—'}</b></span>
      <span>理论稳态上限<b>${num(v.capacity)} 件/时</b></span><span>首件完工<b>${v.first==null?'尚未完工':v.first<.005?'不足 0.01 秒':num(v.first)+' 秒'}</b></span></div>
    ${balancePanel(line)}
    ${line.legs?.length?'<p><b>各段交付</b>　'+line.legs.map(t=>t.label+'　'+num(t.distance)+' 米 · 已交付 '+line.run.raw.released[t.idx]+' 件').join('　｜　')+'</p><p>'+(line.shared?'共享车辆按需取货。':'每段一辆专用车，空车原路返回。')+'库存满时暂停交接。每托位计一件，库内转移不计时，车辆相遇需复核。</p>':''}
    <p class="effLimit"><b>节拍瓶颈</b>　${v.bottlenecks.map(esc).join('、')} · ${num(v.limit)} 秒/件。${v.bottlenecks.length>1?'有并列瓶颈，单独缩短其中一项仍受其他项限制。':v.rows.some(r=>r.link&&r.bottleneck)?'优先检查搬运路线、速度及装卸用时。':'优先核对该工位的加工节拍。'}</p>
    ${suggestions.length?`<p>${suggestions.join('，')}。等料包括空线启动时的等待。</p>`:''}
    ${line.branches?.some(Boolean)?'<p>优先轮流分给空闲设备，全忙时选最早完成加工的一台。按完工先后合流，交接前占用本段。支路按带速计时，理论周期按各支路等权平均估算。</p>'+line.rows.map((r,j)=>r.qty>1&&j?'<p><b>'+esc(r.step)+' · 已接收</b>　'+line.run.assigned[2*j].map((n,k)=>(k+1)+' 号机 '+n+' 件').join('　')+'</p>':'').join(''):''}
    ${line.rows.length>1?'<h4>物料流转 · '+queueLabel(line)+'</h4><div class="effTable"><table><thead><tr><th>搬运段</th><th>在途 / 上限</th><th>缓存 / 容量</th><th>峰值</th><th>平均排队件数</th><th>满仓秒数</th></tr></thead><tbody>'+line.rows.slice(0,-1).map((r,j)=>{
      const i=j*2+1,q=line.run.queues[i];
      return '<tr class="'+(q.cap&&q.items.length===q.cap?'effSlow':'')+'"><td>'+(r.id+1)+' → '+(r.route.to+1)+' '+names[r.route.kind]+(line.rows[j+1].rack?' · 实体':'')+'</td><td>'+loadsAt(line,j).length+' / '+line.cells[i]+'</td><td>'+(q.cap?q.items.length+' / '+q.cap:'关闭')+'</td><td>'+q.peak+'</td><td>'+num(q.area/(v.time||1))+'</td><td>'+num(q.full)+'</td></tr>';
    }).join('')+'</tbody></table></div>':''}
    <div class="effTable"><table><thead><tr><th>工位 / 搬运段</th><th>周期</th><th>利用率</th><th>加工 / 去程</th><th>返程</th><th>等料</th><th>堵塞</th></tr></thead>
    <tbody>${v.rows.map(r=>`<tr class="${r.link?'effRoute ':''}${r.bottleneck?'effSlow':''}"><td>${esc(r.name)}</td><td>${num(r.cycle)}</td><td><i style="--used:${r.util}%"></i>${v.time?r.util.toFixed(1)+'%':'—'}</td><td>${num(r.busy)}</td><td>${r.link?num(r.back):'—'}</td><td>${num(r.wait)}</td><td>${num(r.blocked)}</td></tr>`).join('')}</tbody></table></div>
    </section>`;
}
export function openEfficiency(host,s,lines,apply){
  const dlg=document.createElement('dialog'),cfg=transportSettings(s.transportConfig);
  dlg.className='effDialog';host.append(dlg);
  dlg.innerHTML=`<header><b>效率分析 · 已运行 ${num(lines[0].run.time)} 秒</b><button type="button">返回仿真</button></header>
  <details><summary>搬运与缓存设置　${speedLabel(s)}</summary>
    <form>${s.freight?'<label>厂内运输方式<select name="trucks">'+truckOptions(s)+'</select></label>':""}${fields.map(([key,label,unit],i)=>`<label>${label}（${unit}）<input type="number" required step="${i>=5?1:'any'}" min="${i<3?.01:i===6?1:0}" max="${i===5?50:i===6?12:1000}" name="${key}" value="${cfg[key]}"></label>`).join('')}
    <p>第 2 步按工位设置的容量优先，留空的工位沿用默认仿真缓存，不占地。按到达顺序取件。普通直带按每件至少 0.4 米分段，短带至少可运一件。分流、合流、机械臂和转运车每段一次一件。全项目共用。修改将保留布局，重置当前仿真，并清除所有方案的二维、三维仿真记录。默认值为教学示例。</p><button>应用并重置</button></form></details>
  <p>各项时长单位为秒。并联组显示平均出件间隔、单台平均时长和平均利用率。利用率按加工时间或搬运占用时间（含装卸、返程）占运行时间的比例计算，堵塞单列。多件传送带按各段平均占用时间统计，周期为满负荷出件间隔。机械臂和专车交付后原路返回。未计故障及换班。</p>
  <p>平均产出按本次完工量折算，包含启动时间。稳态上限按最慢周期估算，比第 2 步的设备产能估算多考虑搬运限制。</p>
  ${fleetReport(lines)}${dedicatedReport(lines)}${lines.map(result).join('')}`;
  dlg.querySelector('header button').onclick=()=>dlg.close();
  dlg.querySelector('form').onsubmit=ev=>{
    ev.preventDefault();const data=transportSettings(Object.fromEntries([...new FormData(ev.target)].map(([k,v])=>[k,+v])));
    dlg.close();
    const trucks=+(ev.target.elements.trucks?.value??s.trucks??0);
    if(trucks===(s.trucks||0)&&fields.every(([key])=>data[key]===cfg[key]))return;
    s.trucks=trucks;
    s.transportConfig=data;s.saved=false;
    clearProjectRuns(s);
    apply();
  };
  dlg.onclose=()=>dlg.remove();dlg.showModal();
}
