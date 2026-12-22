import {esc} from './shared.js?v=18.76-ui.20261219';
import {savedLedger} from './ledger.js';

export function clearRuns(layout){
  delete layout.lastRun;
  delete layout.lastRun2d;
}
export function clearProjectRuns(s){
  for(const l of s.layouts||[])clearRuns(l);
  s.saved=false;
}
export function truckOptions(s){
  return '<option value="0">各段专车 · 排队通行</option>'+Array.from({length:12},(_,i)=>
    '<option value="'+(i+1)+'" '+(s.trucks===i+1?'selected':'')+'>共享车队 · '+(i+1)+' 辆</option>').join('');
}
export function recordRun(layout,mode,seconds,production,events=[]){
  const key=mode==='3d'?'lastRun':'lastRun2d';
  if(seconds>0)layout[key]={seconds,production,events,recorded:Date.now()};
  else delete layout[key];
}
function showRun(run,spatial){
  const status=spatial?(run.events.length?'疑似干涉 '+run.events.length+' 项':'已运行时段未检出干涉'):'仅统计物料流转，未做三维动态干涉检查';
  const stamp=run.recorded?new Date(run.recorded).toLocaleString('zh-CN',{hour12:false}):'';
  return `<article class="runEntry" data-run="${spatial?'3d':'2d'}">
    <header><b>最近一次${spatial?'三维':'二维'}仿真 ${run.seconds.toFixed(2)} 秒</b><small>${stamp}</small></header>
    <p>${status}</p>
    ${(run.production||[]).map((r,i)=>'<p>'+(i+1)+' 线 · 仿真完工 '+r.made+' 件'+(Number.isSafeInteger(r.shipped)?' · 已出厂 '+r.shipped+' 件':'')+' · 平均 '+ +(r.made*3600/run.seconds).toFixed(2)+' 件/时 · 瓶颈 '+esc(r.bottlenecks.join('、'))+(r.example?'（含示例节拍）':'')+'</p>'+savedLedger(r)).join('')}
  </article>`;
}
export function showRecords(l){
  const entries=[[l.lastRun,true],[l.lastRun2d,false]].filter(([r])=>r);
  if(!entries.length)return '<p>本方案暂无手动仿真记录</p>';
  const advice=entries.length===2&&Math.abs(entries[0][0].seconds-entries[1][0].seconds)>.001?'<p>两次运行时长不同，请按相同时长比较完工件数。</p>':'';
  return advice+entries.sort(([a],[b])=>(b.recorded||0)-(a.recorded||0)).map(pair=>showRun(...pair)).join('');
}

