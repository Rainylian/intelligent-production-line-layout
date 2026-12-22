import {simulationLines} from './simulation.js';
import {resetRuns,lineStats} from './throughput.js';
import {priceList,subtotal} from './investment.js';
import {ledger} from './ledger.js';
import {esc} from './shared.js?v=18.76-ui.20261219';

const cache=new WeakMap(),hour=3600;
const pct=x=>(x*100).toFixed(1)+'%';
const clamp=x=>Math.max(0,Math.min(1,x));

// Inputs used by the event engine. Layout edits replace the layout object.
export function context(s){
  const prices=priceList(s).flatMap(v=>v.items);
  const {missing,sum,text}=subtotal(prices);
  const priced=!missing&&Number.isSafeInteger(sum)&&s.budget!=null;
  return {s,priced,cost:priced?(sum?clamp(s.budget/sum):1):null,
    note:text+' · '+(s.budget==null?'未设预算':'预算 ¥'+(s.budget/100).toLocaleString('zh-CN'))+(priced?'':'，费用项不计分'),
    key:JSON.stringify([s.trucks,s.freight,s.transportConfig,s.safety,s.aisle,s.zones,s.lines.map(l=>[l.capacity,l.equipment.map(m=>m.cycle)])])};
}
function clearance(s,l){
  if(!s.safety)return 1;
  return l.placements.reduce((sum,p)=>{
    let gap=Math.min(p.x-p.w/2,p.y-p.h/2,s.length-p.x-p.w/2,s.width-p.y-p.h/2);
    for(const z of s.zones)gap=Math.min(gap,Math.max(Math.abs(p.x-z.left-z.w/2)-(p.w+z.w)/2,Math.abs(p.y-z.bottom-z.h/2)-(p.h+z.h)/2));
    return sum+clamp(gap/s.safety);
  },0)/l.placements.length;
}
export function model(s,l,boost,hour=3600){

  const lines=simulationLines(s,l);
  if(boost){
    const line=lines[boost.k];
    line.durations[2*boost.j]/=2;
    line.rows[boost.j].seconds/=2;
  }
  resetRuns(lines,s,l);
  // Stop pathological sub-millisecond models without ranking a partial run.
  const budget={left:90000*Math.max(1,Math.ceil(hour/3600))};
  for(const line of lines)line.run.raw.ratingBudget=budget;
  let units=0,busy=0,productive=0,loss=0,output=0,made=0,ratio=0,example=false;
  const perLine=[];
  for(const line of lines){
    const r=line.run;
    r.advance(hour);
    if(!ledger(line).valid)throw Error('物料数量核对失败');
    const capacity=hour/Math.max(...line.rows.map(v=>v.seconds/v.qty));
    const count=s.freight?r.raw.made:r.made;
    ratio+=clamp(count/capacity);
    output+=count;made+=r.made;
    perLine.push(count);
    for(const [j,v] of line.rows.entries()){
      example||=v.example;
      units+=v.qty;busy+=r.totals[2*j].busy*v.qty;
      if(v.route){
        const t=r.totals[2*j+1],n=line.cells[2*j+1];
        productive+=t.busy*n;loss+=(t.blocked+t.back)*n;
      }
    }
    for(const leg of line.legs){
      const t=r.raw.totals[leg.idx];productive+=t.busy;loss+=t.blocked+t.back;
    }
    for(const t of r.reservations||[])loss+=t.wait+(t.since==null?0:hour-t.since);
  }
  const pool=lines[0].run.pool;
  if(pool){
    for(const v of pool.vehicles)loss+=v.empty+(v.job?Math.max(0,Math.min(hour,v.job.pick)-v.job.start):0);
    for(const t of pool.tasks)loss+=t.wait+(t.since==null?0:hour-t.since);
  }
  const vehicleUse=pool?pool.vehicles.reduce((sum,v)=>sum+v.busy+(v.job?hour-v.job.start:0),0)/(hour*pool.vehicles.length):null;
  const analysis=lines.map(line=>{
    const {rows,bottlenecks,limit}=lineStats(line);
    return {stations:rows.filter(r=>!r.link),bottlenecks,limit};
  });
  const delays=pool?pool.tasks.map(t=>({line:t.k,name:t.leg.label,...t.delays})):null;
  return {analysis,delays,output,made,perLine,example,vehicleUse,production:ratio/lines.length,use:clamp(busy/(hour*units)),
    shipping:productive+loss?productive/(productive+loss):1,margin:clearance(s,l)};
}
export function assess(l,c,flow){
  let v=cache.get(l);
  if(!v||v.key!==c.key){
    try{v={key:c.key,...model(c.s,l)}}
    catch(e){
      if(!['仿真事件过多','物料数量核对失败'].includes(e.message))throw e;
      v={key:c.key,error:e.message};
    }
    cache.set(l,v);
  }
  if(v.error)return v;
  const distance=1/(1+l.distance/l.basis.travel),compact=1/(1+l.envelope/l.basis.space);
  const parts=[
    ['有效产出',v.production,30],['设备利用',v.use,15],['搬运效率',v.shipping,10],
    ['搬运距离',distance,flow*.25],['布局紧凑',compact,(100-flow)*.25],
    ['周边留空',v.margin,10],['设备预算',c.cost,c.priced?10:0]
  ];
  const max=c.priced?100:90;
  const points=parts.map(([name,x,w])=>({name,value:x,weight:w*100/max,earned:x*w*100/max}));
  return {...v,points,score:+points.reduce((n,p)=>n+p.earned,0).toFixed(1),note:c.note};
}
export function explanation(best,second,s){
  const a=best.operating,b=second?.operating;
  if(!a?.points)return '';
  const measure=s.freight?'出厂':'完工';
  if(!b)return best.name+' 是唯一通过静态检查的方案。模拟 1 小时'+measure+' '+a.output+' 件。';
  if(best.score===second.score)return '';
  const gains=a.points.map((p,i)=>({name:p.name,d:p.earned-b.points[i].earned})).sort((x,y)=>y.d-x.d);
  return '推荐「'+best.name+'」，比「'+second.name+'」高 '+(best.score-second.score).toFixed(1)+' 分。最大优势是'+gains[0].name+'（+'+gains[0].d.toFixed(2)+' 分）。两者模拟 1 小时分别'+measure+' '+a.output+' 件和 '+b.output+' 件。';
}
export function operatingPanel(valid,s){
  if(!valid.length)return '';
  const active=valid.find(l=>l===s.layouts[s.picked])||valid[0],a=active.operating;
  if(!a?.points)return '<p class="warning">本轮无法完成统一仿真，所有通过检查的方案仅按距离、面积评分。'+esc(valid.find(l=>l.operating?.error)?.operating.error||'')+'</p>';
  const mode=s.freight?(s.trucks?'共享 '+s.trucks+' 辆':'各段专车'):'仅工位间搬运';
  return `<section class="opsCompare"><h4>自动仿真 · 1 小时 <small>${mode}${a.example?' · 含示例节拍':''}</small></h4>
  <div class="opsScroll"><table><thead><tr><th>布局</th><th>完工量</th>${s.freight?'<th>出厂量</th>':''}<th>设备利用率</th><th>搬运效率</th><th>综合评分</th></tr></thead><tbody>
  ${valid.map(l=>{const m=l.operating;return `<tr class="${l===active?'opsActive':''}"><td>${esc(l.name)}${l.recommended?' · 推荐':''}</td><td>${m.made} 件</td>${s.freight?'<td>'+m.output+' 件</td>':''}<td>${pct(m.use)}</td><td>${pct(m.shipping)}</td><td>${l.score} 分</td></tr>`}).join('')}
  </tbody></table></div>
  <h4>${esc(active.name)} · 得分明细</h4>
  <div class="opsPoints">${a.points.map(p=>`<div><span>${p.name}</span><b>${p.value==null?'未计入':p.earned.toFixed(2)+' 分'}</b><small>满分 ${+p.weight.toFixed(2)}</small></div>`).join('')}</div>
  <p>${esc(a.note)}。各布局共用设备清单。${a.perLine.length>1?'各线'+(s.freight?'出厂':'完工')+'量依次为 '+a.perLine.join('、')+' 件。':''}</p>
  <details class="learn"><summary>综合评分怎么算？</summary><p>每条线的实际产出除以该线瓶颈工序的理论小时产量，再对各线取平均。设备利用率按所有设备的加工时间占比计算。搬运效率看载货时间占比，空驶、返程、等待和阻塞都会拉低效率。</p><p>偏好滑块分配搬运距离和布局紧凑两项的分值。周边留空衡量设备与墙壁、设施的距离达到设定间距的程度。</p><p>报价和预算齐全时，设备总价在预算内得满分，超出时按预算除以总价折算。费用不含运输车辆。缺少报价或预算时，其余各项按比例折算到 100 分。总分按未取整的分项计算。</p></details><p>从空线开始计算，未运行三维动态干涉检查。这里的模拟结果不会覆盖手动仿真记录。</p></section>`;
}




