import {checkLabel} from './inspection.js';
import {dailyPanel} from './daily.js';
import {diagnose} from './diagnose.js';
import {fleetAdvice} from './fleetAdvice.js';
import {operatingPanel,explanation} from './operating.js';
import {reviewCount} from './layoutChecks.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
import {rating} from './rating.js';

const measures=[['distance','搬运距离','m'],['envelope','布局范围','m²']];
function metricChange(value,base){
  if(Math.abs(value-base)<1e-8)return '相同';
  if(!base)return '基准为零';
  const pct=Math.abs(value-base)/base*100;
  return (value<base?'减少 ':'增加 ')+(pct<.05?'不足 0.1':pct.toFixed(1))+'%';
}
export function decisionData(s){
  const valid=s.layouts.filter(l=>l.feasible&&Number.isFinite(l.score)).sort((a,b)=>b.score-a.score);
  const best=valid[0],second=valid[1];
  const base=valid.find(l=>l.name===s.compareBase)||second||best;
  const winners=valid.filter(l=>l.recommended);
  const ranges=measures.map(([key])=>{
    const values=valid.map(l=>l[key]);
    return {min:Math.min(...values),max:Math.max(...values)};
  });
  const rows=s.layouts.map(l=>{
    if(!valid.includes(l))return {l,summary:l.violations?.[0]||'请返回布局页查看检查结果。'};
    const cells=measures.map(([key,label,unit],i)=>{
      const value=l[key],{min,max}=ranges[i];
      const change=l===base?'基准':metricChange(value,base[key]);
      const rank=Math.abs(max-min)<1e-8?'相同':Math.abs(value-min)<1e-8?'最优':Math.abs(value-max)<1e-8?'最高':'居中';
      return {label,unit,amount:Number(value.toFixed(3)),change,ratio:max?100*value/max:0,rank};
    });
    const summary=!second?'唯一通过检查的方案':cells.map((c,i)=>{
      const words=i===0?{'最优':'搬运最短','最高':'搬运最远','相同':'搬运距离相同','居中':'搬运距离居中'}:{'最优':'布局最紧凑','最高':'布局范围最大','相同':'布局范围相同','居中':'布局范围居中'};
      return words[c.rank];
    }).join('，');
    return {l,cells,summary};
  });
  let reason='没有方案通过检查，请先解决布局问题。';
  if(best&&!second)reason='只有'+best.name+'通过检查，暂时没有其他可行方案可供比较。';
  if(second){
    if(winners.length>1)reason=winners.map(l=>l.name).join('、')+'均为 '+best.score+' 分，按一位小数并列。可优先查看更关心的那一列。';
    else{
      const a=rating(best,s.flow),b=rating(second,s.flow);
      const diff=(v,w)=>Math.abs(v-w)<1e-8?'相同':(v>w?'高 ':'低 ')+(Math.abs(v-w)<.005?'不足 0.01':Math.abs(v-w).toFixed(2))+' 分';
      const benefit=best.distance<second.distance&&best.envelope<second.envelope?'搬运更短，布局也更紧凑':best.distance<second.distance?'搬运距离更短':'布局更紧凑';
      reason='推荐「'+best.name+'」。与第二名「'+second.name+'」相比，'+benefit+'。搬运分'+diff(a.transport,b.transport)+'，紧凑分'+diff(a.compact,b.compact)+'。按当前偏好，综合评分领先 '+(best.score-second.score).toFixed(1)+' 分。';
    }
  }
  if(best)reason=explanation(best,second,s)||reason;
  if(valid.some(l=>l.lastRun?.events.length))reason=(winners.length?'排除动态疑似干涉后，建议比较 '+winners.map(l=>l.name).join('、')+'。':'所有可行方案均有动态疑似干涉，暂停推荐。')+'请先复核干涉记录。';
  return {rows,base,valid,reason};
}
export function decisionText(s){
  const {rows,base,reason}=decisionData(s);
  return ['推荐依据',reason,'比较基准 '+(base?.name||'无')+'。百分比按实际指标值计算，越小越好。',...rows.map(({l,cells,summary})=>[l.name,checkLabel(l),cells?l.score+' 分':'未通过',summary,...(cells||[]).map(c=>c.label+' '+c.amount+' '+c.unit+'（'+c.change+'）')].join(' · '))].join('\n');
}
export function showDecision(app,s,render,save){
  const host=app.querySelector('#decision');
  if(!host)return;
  const {rows,base,valid,reason}=decisionData(s);
  if(base)s.compareBase=base.name;
  const active=host.querySelector('#compareBase')===document.activeElement;
  host.innerHTML=`<div class="panel-head"><h3>方案对比</h3>${valid.length>1?`<label>百分比比较基准 <select id="compareBase">${valid.map(l=>`<option value="${s.layouts.indexOf(l)}" ${l===base?'selected':''}>${esc(l.name)}</option>`).join('')}</select></label>`:''}</div>
    <div class="decisionNote" aria-live="polite">${esc(reason)}</div>
    ${valid.length>1?'<p class="chartHelp">同一列的横条越短越好。增减百分比相对于所选基准，按原始数据计算。点击一行查看该方案。</p>':''}
    <div class="chartRow chartHead"><span>布局方案</span><span>搬运距离 ↓</span><span>布局范围 ↓</span><span>综合评分 ↑</span></div>
    ${rows.map(({l,cells,summary},i)=>`<button class="chartRow compare-card ${s.picked===i?'active':''}" data-layout="${i}" aria-pressed="${s.picked===i}">
    <span class="planName"><b>${esc(l.name)}</b>${reviewCount(l)?'<small class="reviewFlag">待复核 '+reviewCount(l)+' 项</small>':''}${l.recommended?'<em>推荐</em>':''}${s.picked===i?'<em>已选</em>':''}
    ${cells?`<small>${esc(summary)}</small><small>${esc(checkLabel(l))}</small>`:''}</span>
    ${cells?cells.map(c=>`<span class="measure"><span><small>${c.label} </small>${c.amount} ${c.unit}<em class="${c.change.startsWith('减少')?'less':c.change.startsWith('增加')?'more':''}">${c.change}</em></span><i><i style="width:${c.ratio}%"></i></i></span>`).join('')+'<strong>'+l.score+'<small> 分</small></strong>':`<span class="notRated">${esc(summary)}</span><b>未通过</b>`}
    </button>`).join('')}`;
  host.insertAdjacentHTML('beforeend',operatingPanel(valid,s));
  if(valid.includes(s.layouts[s.picked])){
    dailyPanel(host,s,valid,save,render);
    diagnose(host,s,valid);
    fleetAdvice(host,s,render);
  }
  const shortcuts=document.createElement('nav');
  shortcuts.className='reviewNav';shortcuts.setAttribute('aria-label','比较页快速定位');
  for(const [selector,name] of [['#reviewPlan','安全复核'],['.daily','日目标'],['.diagnosis','查瓶颈'],['.fleetAdvice','选车数']]){
    const section=app.querySelector(selector);if(!section)continue;
    const b=document.createElement('button');b.className='soft';b.textContent=name;
    b.onclick=()=>{section.scrollIntoView({block:'start'});section.tabIndex=-1;section.focus({preventScroll:true})};
    shortcuts.append(b);
  }
  host.prepend(shortcuts);
  const selected=s.layouts[s.picked];
  if(selected?.lastRun?.events?.length||selected?.issues.some(i=>i.installation)){
    const warning=document.createElement('p');warning.className='riskBanner';
    warning.textContent=(selected.lastRun?.events?.length?'当前方案有动态疑似干涉，已暂停推荐。':'当前方案的安装余量不足。')+'以下产量与评分仅用于比较。请查看安全复核，修正后重新验证。';
    shortcuts.after(warning);
  }
  const select=host.querySelector('#compareBase');
  if(select){
    select.onchange=()=>{s.compareBase=s.layouts[+select.value].name;s.saved=false;app.querySelector("#savedNote")?.remove();showDecision(app,s,render,save)};
    if(active)select.focus({preventScroll:true});
  }
  host.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>{
    const i=+b.dataset.layout;if(i===s.picked)return;
    s.picked=i;s.saved=false;render();
    app.querySelector('[data-layout="'+i+'"]').focus({preventScroll:true});
  });
}





