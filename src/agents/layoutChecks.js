import {installation,checkLabel} from './inspection.js';
import {showRecords} from './records.js';
import {validStages} from './ledger.js';
import {checkSpace} from './clearance.js';
import {esc} from './shared.js?v=18.76-ui.20261219';

// Rebuild the derived checks from the original plan issues, never from a saved score.
export function combineChecks(state,layout){
  const flat=layout.issues.filter(i=>!i.spatial&&!i.installation);
  const test=installation(state,layout);layout.installationLabel=test.label;flat.push(...test.issues);
  const spatial=checkSpace(state,layout);
  for(const issue of spatial){
    flat.push({level:issue.level==='error'?'error':'warn',spatial:true,ids:issue.ids,
      text:'三维 · '+issue.title+'。'+issue.detail});
  }
  const rank={error:0,warn:1,tip:2};
  layout.issues=flat.sort((a,b)=>rank[a.level]-rank[b.level]);
  layout.violations=flat.filter(i=>i.level==='error').map(i=>i.text);
  layout.feasible=!layout.violations.length;
  return layout;
}
export const reviewCount=l=>l.issues.filter(i=>i.level==='warn').length+(l.lastRun?.events.length||0);
export const draftLabel=checkLabel;
export function readRun(value){
  if(!value||!Number.isFinite(value.seconds)||value.seconds<=0||!Array.isArray(value.events))return;
  const events=[];
  for(const ev of value.events){
    if(!ev||!Number.isFinite(ev.time)||ev.time<0||ev.time>value.seconds||typeof ev.pair!=='string'||
       !Array.isArray(ev.xyz)||ev.xyz.length!==3||!ev.xyz.every(Number.isFinite))return;
    events.push({time:ev.time,pair:ev.pair,xyz:ev.xyz});
  }
  const production=Array.isArray(value.production)&&value.production.every(r=>r&&Number.isSafeInteger(r.made)&&r.made>=0&&Number.isFinite(r.limit)&&r.limit>0&&Array.isArray(r.bottlenecks)&&r.bottlenecks.every(n=>typeof n==='string'))?value.production.map(r=>({...r,stages:validStages(r.stages,r.made,r.shipped,value.seconds)?r.stages:undefined})):undefined;
  return {seconds:value.seconds,events,production,recorded:Number.isSafeInteger(value.recorded)&&value.recorded>0&&value.recorded<8640000000000000?value.recorded:undefined};
}
export function reviewPanel(l){
  if(!l)return '';
  const run=l.lastRun,notes=l.issues.filter(i=>i.level==='warn').map(i=>i.text);
  const items=run?.events.map(ev=>`仿真 ${ev.time.toFixed(2)} 秒 · ${ev.pair} 疑似干涉，位置 X / Y / Z 为 ${ev.xyz.map(n=>+n.toFixed(3)).join(' / ')} m`)||[];
  return `<section class="panel reviewPanel ${run?.events?.length||!l.feasible?'needsFix':notes.length?'needsReview':''}" id="reviewPlan">
    <h3>${esc(l.name)} · ${draftLabel(l)}</h3>
    <p>${esc(l.installationLabel)}</p>${showRecords(l)}
    ${notes.length+items.length?`<details open><summary>需人工复核 · ${notes.length+items.length} 项</summary>
      <ul>${[...items,...notes].map(text=>'<li>'+esc(text)+'</li>').join('')}</ul>
      <small>${items.length?"疑似干涉来自运动外包框采样。":""}复核项不扣分，请核对实际设备条件。</small></details>`:''}
    ${!l.feasible?'<p>当前方案仅保留为草稿，不参与评分和推荐。可返回布局修改，或导出项目继续编辑。</p>':''}
    </section>`;
}

