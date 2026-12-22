import {model} from './operating.js';
import {clearProjectRuns} from './records.js';
import {esc} from './shared.js?v=18.76-ui.20261219';

export function fleetAdvice(host,s,render){
  const layout=s.layouts[s.picked];
  const box=document.createElement('section');
  box.className='opsCompare fleetAdvice';
  host.append(box);
  box.innerHTML=`<div class="panel-head"><h4>共享车队规模建议 <small>${esc(layout.name)}</small></h4>
    ${s.freight?'<button class="primary" id="scanFleet">试算 1–12 辆</button>':''}</div>
    <p>${s.freight?'固定当前布局，每种车数从空线运行 1 小时。试算保留现有设置和手动仿真记录。':'请在「设置厂房」开启完整物流后，再试算共享车队。'}</p>
    <div class="fleetResult"></div>`;
  if(!s.freight)return;
  const button=box.querySelector('button'),result=box.querySelector('.fleetResult');
  const rows=[];
  button.onclick=async()=>{
    button.disabled=true;
    rows.length=0;
    try{
      for(let n=1;n<=12;n++){
        button.textContent='正在试算 '+n+' / 12';
        await new Promise(resolve=>setTimeout(resolve,12));
        if(!box.isConnected)return;
        const m=model({...s,trucks:n},layout);
        rows.push({...m,n,gain:n===1?null:m.output-rows[n-2].output});
      }
    }catch(e){
      result.textContent='试算未完成，暂不推荐。'+e.message;
      button.disabled=false;button.textContent='重新试算';return;
    }
    button.hidden=true;
    result.innerHTML=`<label>推荐目标 <select id="fleetGoal"><option value="95">达到最高出厂量的 95%</option><option value="90">达到最高出厂量的 90%</option><option value="100">达到最高出厂量</option></select></label>
    <div class="fleetDetails"></div>`;
    const goal=result.querySelector('select'),details=result.querySelector('.fleetDetails');
    goal.onchange=()=>{
      const peak=Math.max(...rows.map(r=>r.output)),target=Math.ceil(peak*Number(goal.value)/100);
      const pick=peak?rows.find(r=>r.output>=target):null;
      const current=rows.find(r=>r.n===s.trucks);
      let note='所有配置均无出厂件，请检查物流连通性、工序节拍和仿真时长。';
      if(pick){
        const gap=current?pick.output-current.output:0;
        const change=!current?'当前使用各段专车，表中仅比较共享车队。':
          current.n===pick.n?'当前配置已是达标的最小车队。':
          current.output<target?'当前未达标，'+(pick.n>current.n?'运力可能不足':'增加车辆未能提高产量')+'。改用建议配置可多出厂 '+gap+' 件。':
          '当前可少用 '+(current.n-pick.n)+' 辆车，出厂量'+(gap===0?'不变':(gap>0?'增加 ':'减少 ')+Math.abs(gap)+' 件')+'。';
        note=`建议 ${pick.n} 辆 · 预计出厂 ${pick.output} 件。试算最高 ${peak} 件，目标至少 ${target} 件。${change}`;
      }
      details.innerHTML=`<div class="decisionNote" aria-live="polite">${note}</div>
      <div class="opsScroll"><table><thead><tr><th>共享车辆</th><th>出厂量</th><th>增车后产量变化</th><th>平均利用率</th>${s.lines.length>1?'<th>各线出厂量</th>':''}</tr></thead><tbody>
      ${rows.map(r=>`<tr class="${r===pick?'fleetPick':''}"><td>${r.n} 辆${r===current?' · 当前':''}${r===pick?' · 建议':''}</td><td><meter min="0" max="${peak||1}" value="${r.output}"></meter> ${r.output} 件</td><td>${r.gain===null?'—':(r.gain>0?'+':'')+r.gain+' 件'}</td><td>${(100*r.vehicleUse).toFixed(1)}%</td>${s.lines.length>1?'<td>'+r.perLine.join(' / ')+'</td>':''}</tr>`).join('')}
      </tbody></table></div>
      <p>选取达到目标的最少车数。利用率按车辆执行任务的时间占比计算，含空驶。${rows[0].example?'含示例节拍。':''}未计车辆成本或三维动态干涉。${peak&&rows[11].output===peak?'12 辆达到最高值，未测试更多车辆。':''}</p>
      ${pick&&pick!==current?`<button class="primary" id="applyFleet">应用共享车队 · ${pick.n} 辆</button>`:''}`;
      const apply=details.querySelector('button');
      if(apply)apply.onclick=()=>{
        if(!confirm('全项目改用 '+pick.n+' 辆共享车，重新评分并清除所有布局的二维、三维手动仿真记录。确定应用？'))return;
        s.trucks=pick.n;clearProjectRuns(s);render();
        document.querySelector('.opsCompare')?.scrollIntoView({block:'start'});
      };
    };
    goal.onchange();
  };
}

