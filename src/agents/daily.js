import {esc} from './shared.js?v=18.76-ui.20261219';
import {capacityRows,exampleSeconds} from './capacity.js';
import {priceList,investmentStatus,subtotal} from './investment.js';
import {clearProjectRuns} from './records.js';

function equipment(s,base,floors){
  const {target,hours}=s.daily;
  const left=target-floors.reduce((a,b)=>a+b,0);
  const weights=base.output?base.perLine:base.perLine.map(()=>1);
  const total=base.output||weights.length;
  let cumulative=0,assigned=0,extra=0,room=0,unknown=false;
  const prices=priceList(s),buy=[];
  const rows=s.lines.map((line,k)=>{
    cumulative+=weights[k];
    const next=k===weights.length-1?left:Math.round(left*(cumulative/total));
    const goal=floors[k]+next-assigned;
    assigned=next;
    return capacityRows(line).map((r,j)=>{
      const seconds=r.seconds??exampleSeconds(j);
      const limit=Math.floor(+(hours*3600/seconds).toPrecision(15));
      const need=goal?(limit?Math.ceil(goal/limit):Infinity):0;
      const add=need-r.qty;
      if(need>16)unknown=true;
      if(add>0&&Number.isFinite(add)){
        extra+=add;
        buy.push({...prices[k].items.find(v=>v.id===line.machines[j]),qty:add});
      }else if(add<0)room-=add;
      return `<tr><td>${k+1} 线 · ${esc(r.step)}</td><td>${goal} 件</td><td>${r.qty}</td><td>${Number.isFinite(need)?need:'单件超时'}</td><td>${need>16?'需调整节拍或工时':add>0?'至少补 '+add+' 台':add<0?'理论余量 '+(-add)+' 台':'无余量'}</td></tr>`;
    }).join('');
  }).join('');
  const estimate=unknown?'部分工位在单组 16 台上限内无法完成分配量。':extra?
    '按此分配至少增配 '+extra+' 台。增配后 '+investmentStatus([...prices,{name:'增配',items:buy}],s.budget).title+'。':'按此分配，单看加工能力无需新增设备。';
  return `<details class="learn"><summary>设备需求 · ${esc(estimate)}</summary>
    <p>先满足启用的分线目标，再将余量按本次各线产量比例分配，全部零产时均分。每台可加工件数按净工时除以单件用时向下取整。理论余量共 ${room} 台，未扣除转运、启动和等料时间，不能直接据此撤机。增配需重新验证布局和物流。</p>
    <div class="opsScroll"><table><thead><tr><th>工位</th><th>分配目标</th><th>现有台数</th><th>理论最低台数</th><th>建议</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
}
function summary(s,base,floors){
  const gap=base.output-s.daily.target;
  const prices=priceList(s),status=investmentStatus(prices,s.budget);
  const cost=status.over?'设备超预算':status.invalid||s.budget==null||subtotal(prices.flatMap(l=>l.items)).missing?'预算待核实':'设备预算内';
  return `<div class="decisionNote ${base.ok&&!status.over?"" :"dayWarn"}"><b>${base.ok?'产量达标':'产量未达标'} · ${cost}</b>　预计${s.freight?'出厂':'完工'} ${base.output} 件，${gap<0?'总量还差 '+(-gap):'总量富余 '+gap} 件，完成率 ${(100*base.output/s.daily.target).toFixed(1)}%。</div>
    <p>${base.perLine.map((v,k)=>(k+1)+' 线 '+v+' 件'+(floors[k]?'（目标 '+floors[k]+(v<floors[k]?'，还差 '+(floors[k]-v)+' 件':'，已达标')+'）':'')).join('　')}。${base.example?'含示例节拍。':''}</p>
    <p>${esc(status.title)}。只计设备购置，未含运输车、安装和运行费用。</p>${equipment(s,base,floors)}`;
}
function comparisons(s,rows){
  const fleets=rows.filter(r=>r.n).sort((a,b)=>a.n-b.n);
  const pick=fleets.find(r=>r.ok);
  const complete=fleets.every(r=>!r.error);
  const feasible=rows.filter(r=>r.ok);
  const best=rows.filter(r=>!r.error).sort((a,b)=>b.output-a.output)[0];
  const message=pick?(complete?'当前布局最少需要 ':'已完成试算中最少使用 ')+pick.n+' 辆共享车，预计 '+pick.output+' 件。'+
    (s.trucks>pick.n?'可少用 '+(s.trucks-pick.n)+' 辆。':''):fleets.length?(complete?'当前布局使用 1–12 辆共享车均未达标。':'已完成的车队试算均未达标。'):'';
  return `<h4>达产方案对比</h4><p>${message}${rows[0].ok?'当前产量已满足要求。':feasible.length?'可达产的调整共 '+feasible.length+' 项。':'已完成的调整均未达标，最高总量 '+best.output+' 件（'+esc(best.name)+'），请复核工时和瓶颈。'}</p>
    ${pick&&pick.n!==s.trucks?`<button type="button" class="soft" id="dailyApply" data-n="${pick.n}">应用达标车队 · ${pick.n} 辆</button>`:''}
    <div class="opsScroll dayTable"><table><thead><tr><th>试算配置</th><th>总量</th><th>各线产量</th><th>产量判断</th></tr></thead><tbody>
    ${[...rows].sort((a,b)=>Number(b.ok)-Number(a.ok)||(b.output??-1)-(a.output??-1)).map(r=>`<tr class="${r.ok?'fleetPick':''}"><td>${esc(r.name)}</td>${r.error?`<td colspan="3">未完成 · ${esc(r.error)}</td>`:`<td>${r.output} 件</td><td>${r.perLine.join(' / ')}</td><td>${r.ok?'达标':r.output<s.daily.target?'差 '+(s.daily.target-r.output)+' 件':'分线不足'}</td>`}</tr>`).join('')}</tbody></table></div>
    <p>仅按产量判断。带布局名和车数的行同时调整两项，其余仅改一项。加工时间减半仅估算扩容潜力，未检查新增设备、三维干涉及投资可行性。</p>`;
}
export function dailyPanel(host,s,valid,save,render){
  const active=s.layouts[s.picked],box=document.createElement('section');
  box.className='opsCompare daily';host.append(box);
  const targets=s.lines.map(l=>l.capacity?.target||0),sum=targets.reduce((a,b)=>a+b,0);
  const hours=s.daily?.hours??s.dayHours??(sum?Math.max(.01,s.lines.find(l=>l.capacity?.target).capacity.minutes/60):8);
  box.innerHTML=`<div class="panel-head"><h4>全厂日目标 · ${esc(active.name)}</h4>
    ${document.querySelector('#investment')?'<button class="soft" id="dailyMoney">设备与预算</button>':''}</div>
    <form><label>每日目标（件）<input id="dayTarget" type="number" min="1" max="9007199254740991" required value="${s.daily?.target??(sum||'')}" placeholder="例如 2000"></label>
    <label>净生产时间（小时/天）<input id="dayHours" type="number" min="0.01" max="24" step="any" required value="${hours}"></label>
    <button class="primary" type="submit" id="dayRun">保存目标并试算</button>
    <button type="button" class="soft" id="dayStop" hidden>停止</button>
    ${sum?`<label class="daySplit"><input type="checkbox" id="daySplit" ${s.daily?.split?'checked':''}> 同时满足各线每班目标（${targets.map((v,i)=>(i+1)+' 线 '+(v?v+' 件 / '+s.lines[i].capacity.minutes+' 分钟':'未设置')).join('，')}）</label>`:''}</form>
    <p>各线同时从空线连续运行，按${s.freight?'出厂量':'末站完工量'}判断。分线目标在第 2 步设置，仅适用于一天一班且净工时一致的产线。试算不会覆盖手动仿真。</p>
    <div role="status"></div><div id="dayBase"></div><div id="dayResults"></div>`;
  const q=id=>box.querySelector(id),form=q('form'),status=q('[role=status]');
  if(q('#dailyMoney'))q('#dailyMoney').onclick=()=>document.querySelector('#investment').click();
  let worker;
  const observer=new MutationObserver(()=>{if(!box.isConnected)stop()});
  function stop(){
    observer.disconnect();worker?.terminate();worker=null;q('#dayRun').disabled=false;q('#dayStop').hidden=true;
  }
  form.oninput=()=>{stop();status.textContent='参数已修改，请重新试算。';q('#dayBase').replaceChildren();q('#dayResults').replaceChildren()};
  q('#dayStop').onclick=()=>{stop();status.textContent='已停止，未生成完整建议。'};
  form.onsubmit=e=>{
    e.preventDefault();stop();
    const target=q('#dayTarget').valueAsNumber,hours=q('#dayHours').valueAsNumber,split=!!q('#daySplit')?.checked;
    if(split&&(sum>target||s.lines.some((l,k)=>targets[k]&&Math.abs(l.capacity.minutes-hours*60)>1e-7))){
      status.textContent=sum>target?'全厂目标不能低于各线目标之和 '+sum+' 件。':'分线目标的班次时长与日工时不一致，请调整工时或取消分线要求。';return;
    }
    s.dayHours=hours;s.daily={target,hours,split};s.saved=false;document.querySelector('#savedNote')?.remove();save();
    const floors=targets.map(v=>split?v:0),rows=[];
    q('#dayBase').replaceChildren();q('#dayResults').replaceChildren();
    q('#dayRun').disabled=true;q('#dayStop').hidden=false;
    status.textContent='正在模拟当前配置…';
    const fail=msg=>{stop();status.textContent='试算未完成 · '+msg};
    try{
      worker=new Worker(new URL('./dailyWorker.js',import.meta.url),{type:'module'});
      observer.observe(document.querySelector('#app'),{childList:true,subtree:true});
      worker.onerror=e=>fail(e.message||'请刷新后重试');
      worker.onmessage=({data:r})=>{
        if(!rows.length&&r.error)return fail(r.error);
        r.ok=!r.error&&r.output>=target&&floors.every((v,k)=>r.perLine[k]>=v);
        rows.push(r);
        if(rows.length===1)q('#dayBase').innerHTML=summary(s,r,floors);
        status.textContent='试算进度 '+rows.length+' / '+r.total;
        if(rows.length!==r.total)return;
        stop();status.textContent='已完成 '+rows.filter(x=>!x.error).length+' / '+r.total+' 项试算。';
        q('#dayResults').innerHTML=comparisons(s,rows);
        const apply=q('#dailyApply');
        if(apply)apply.onclick=()=>{
          if(!confirm('全项目改用 '+apply.dataset.n+' 辆共享车，清除所有布局的二维和三维手动仿真记录并重新评分。确定应用？'))return;
          s.trucks=Number(apply.dataset.n);clearProjectRuns(s);render();
          document.querySelector('.daily')?.scrollIntoView({block:'start'});
        };
      };
      const {lines,trucks,freight,zones,transportConfig,length,width,safety,aisle}=s;
      const layouts=[active,...valid.filter(l=>l!==active)].map(({name,placements,transfers})=>({name,placements,transfers}));
      worker.postMessage({s:{lines,trucks,freight,zones,transportConfig,length,width,safety,aisle},layouts,hours});
    }catch(err){fail(err.message)}
  };
}


