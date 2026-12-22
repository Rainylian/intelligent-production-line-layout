import {model} from './operating.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
import {transportSettings} from './throughput.js';

const pct=t=>(t/36).toFixed(1)+'%';
const signed=n=>(n>0?'+':'')+n;
const reasons=['等车','让行','空车不可达'];
const total=(m,key)=>m.delays.reduce((sum,t)=>sum+t[key],0);
const minutes=t=>(t/60).toFixed(1);
function lineView({stations,bottlenecks,limit},k){
  const worst=key=>stations.reduce((a,b)=>a[key]>=b[key]?a:b);
  const wait=worst('wait'),block=worst('blocked');
  const hints=[];
  if(wait.wait>=1)hints.push(esc(wait.name)+' 等料最多（'+pct(wait.wait)+'），检查上游供料和到货间隔。');
  if(block.blocked>=1)hints.push(esc(block.name)+' 完工后堵塞最多（'+pct(block.blocked)+'），检查下游接收、缓存和转运。');
  return `<h4>${k+1} 线 · 理论节拍瓶颈　${esc(bottlenecks.join('、'))}<small>${+limit.toFixed(2)} 秒/件</small></h4>
    <p>${hints.join(' ')||'各工位等料与堵塞时间均不足 1 秒。'}${bottlenecks.length>1?'存在并列瓶颈，加快单个环节可能无效。':''}</p>
    <details class="learn"><summary>查看各工位时间分配（并联设备取平均）</summary><div class="opsScroll"><table><thead><tr><th>工位</th><th>加工</th><th>等料</th><th>完工后堵塞</th></tr></thead>
    <tbody>${stations.map(r=>`<tr><td>${esc(r.name)}</td><td>${pct(r.busy)}</td><td>${pct(r.wait)}</td><td>${pct(r.blocked)}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function traffic(m){
  if(!m.delays?.length)return '';
  const key=reasons.reduce((a,b)=>total(m,a)>=total(m,b)?a:b);
  const task=m.delays.reduce((a,b)=>a[key]>=b[key]?a:b);
  const hint={等车:'检查增车能否提高出厂量。',让行:'优先检查交叉或共用路段。',空车不可达:'检查空车返回取货点的通道是否连通。'};
  return `<h4>共享车队 · 运输任务等待</h4>
    <p>${reasons.map(k=>k+' '+minutes(total(m,k))+' 分钟').join('　·　')}。各任务分别累计，合计可能超过 60 分钟。</p>
    ${task[key]>0?`<p>累计时间最长的原因是${key}，其中 ${task.line+1} 线「${esc(task.name)}」占 ${minutes(task[key])} 分钟。${hint[key]}</p>`:''}`;
}
export function diagnose(host,s,valid){
  const layout=s.layouts[s.picked],base=layout.operating;
  if(!base?.analysis)return;
  const metric=s.freight?'出厂':'完工';
  const box=document.createElement('section');
  box.className='opsCompare diagnosis';host.append(box);
  box.innerHTML=`<div class="panel-head"><h4>瓶颈诊断 · ${esc(layout.name)}</h4><button id="testChanges" class="primary">试算改进效果</button></div>
    <p>从空线运行 1 小时，当前${metric} ${base.output} 件。理论节拍按单个环节估算，实际产量还受供料、排队与堵塞影响。${base.example?'含示例节拍。':''}</p>
    <div class="changeResults" aria-live="polite"></div>
    ${traffic(base)}${base.analysis.map(lineView).join('')}`;
  const button=box.querySelector('button'),results=box.querySelector('.changeResults');
  button.onclick=async()=>{
    button.disabled=true;
    const tests=[];
    for(const l of valid)if(l!==layout&&l.operating?.analysis)tests.push(['改用'+l.name,()=>l.operating]);
    if(base.delays){
      for(let n=1;n<=12;n++)if(n!==s.trucks)tests.push(['共享车队 '+n+' 辆',()=>model({...s,trucks:n},layout),n]);
    }
    base.analysis.forEach(({stations},k)=>{
      const j=stations.reduce((best,r,i)=>r.cycle>stations[best].cycle?i:best,0);
      tests.push([(k+1)+' 线 '+stations[j].name+' 加工时间减半',()=>model(s,layout,{k,j})]);
    });
    const cfg=transportSettings(s.transportConfig);
    if((s.freight||layout.transfers.some(t=>t.kind==='cart'))&&(cfg.load||cfg.unload)){
      tests.push(['装卸用时减少 20%',()=>model({...s,transportConfig:{...cfg,load:cfg.load*.8,unload:cfg.unload*.8}},layout)]);
    }
    const rows=[];
    for(const [name,run,n] of tests){
      button.textContent='试算中 '+(rows.length+1)+' / '+tests.length;
      await new Promise(resolve=>setTimeout(resolve,12));
      if(!box.isConnected)return;
      try{const m=run();rows.push({name,n,m,gain:m.output-base.output})}
      catch(e){rows.push({name,n,error:e.message})}
    }
    button.hidden=true;
    rows.sort((a,b)=>(b.gain??-Infinity)-(a.gain??-Infinity));
    const best=rows[0],up=rows.find(r=>r.n===s.trucks+1&&r.m);
    const note=best.gain>0?`按总产量优先验证「${esc(best.name)}」。预计一小时可${metric} ${best.m.output} 件，比当前多 ${best.gain} 件。`:
      best.m?'已完成的试算均未提高产量。建议先核对实际节拍与供料条件，再考虑扩容。':'试算未完成，暂无可比较的结果。';
    results.innerHTML=`<div class="decisionNote">${note}</div>
    ${up?`<p>从 ${s.trucks} 辆增至 ${up.n} 辆，出厂量变化 ${signed(up.gain)} 件。${reasons.map(key=>key+' '+minutes(total(base,key))+' → '+minutes(total(up.m,key))+' 分钟').join('，')}。${up.gain<=0?'增车未提高产量。等待时间变化仅作排查线索。':''}</p>`:''}
    <p>每次仅改变一项，按总${metric}量排序。${base.delays?"这里追求最高产量，下方车队建议默认选达到峰值 95% 的最少车辆。":""}每条线单独测试理论单件用时最长的加工工位。加工时间减半用于估算扩容潜力，未验证新增设备的占地、接驳与成本。试算不修改项目。</p>
    <div class="opsScroll"><table><thead><tr><th>调整项</th><th>${metric}量</th><th>比当前</th><th>各线${metric}量</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${esc(r.name)}</td>${r.m?`<td>${r.m.output} 件</td><td>${signed(r.gain)} 件</td><td>${r.m.perLine.join(' / ')}</td>`:`<td colspan="3">未完成 · ${esc(r.error)}</td>`}</tr>`).join('')}</tbody></table></div>`;
  };
}

