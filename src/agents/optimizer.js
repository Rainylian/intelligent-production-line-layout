import {assess,context} from './operating.js';
import {linkedMove} from './relations.js';
import {rating} from './rating.js';
import {evaluatePositions} from './layoutGenerationAgent.js?v=18.76-ui.20261219';
import {esc} from './shared.js?v=18.76-ui.20261219';

// Keep the reference fixed for an entire run. Re-ranking the three cards happens after acceptance.
export async function improve(s,initial,progress=()=>true){
  const better=(a,b)=>a.violations.length!==b.violations.length?a.violations.length<b.violations.length:
    a.feasible&&rating(a,s.flow).raw>rating(b,s.flow).raw+1e-8;
  let best=initial, trials=0,round=0;
  const log=[],seen=new Set(),limit=620;
  const locked=initial.placements.filter(p=>p.locked).length;
  const snapshot=l=>({errors:l.violations.length,d:l.distance,a:l.envelope,score:null,...rating(l,s.flow)});
  const report={before:snapshot(initial),flow:s.flow,locked,log};
  for(let r=0;r<6 && trials<limit;r++){
    round++;
    const current=best, ps=current.placements;
    const focus=new Set(current.issues.filter(v=>v.level==='error').flatMap(v=>v.ids));
    const order=ps.map((_,i)=>i).sort((i,j)=>Number(focus.has(j))-Number(focus.has(i)));
    let action='';
    function* candidates(){
      const move=(ids,dx,dy)=>ps.map((p,j)=>ids.includes(j)?{...p,x:+(p.x+dx).toFixed(7),y:+(p.y+dy).toFixed(7)}:p);
      const shifts=[-1,1,-.5,.5,-.2,.2,-.1,.1];
      for(const line of new Set(ps.map(p=>p.line))){
        const group=order.filter(i=>ps[i].line===line);
        if(group.some(i=>ps[i].locked))continue;
        for(const delta of shifts)for(const axis of ['x','y'])
          yield [move(group,axis==='x'?delta:0,axis==='y'?delta:0),'平移第 '+(line+1)+' 条线'];
      }
      for(const i of order){
        const p=ps[i];if(p.locked)continue;
        const title='工位 '+(i+1);
        const coords=[[Math.min(s.length-p.w/2,Math.max(p.w/2,p.x)),Math.min(s.width-p.h/2,Math.max(p.h/2,p.y))]];
        for(const q of [ps[i-1],ps[i+1]]){
          if(!q||q.line!==p.line)continue;
          for(const sign of [-1,1]){
            coords.push([q.x+sign*((p.w+q.w)/2+s.safety),q.y]);
            coords.push([q.x,q.y+sign*((p.h+q.h)/2+Math.max(s.safety,s.aisle))]);
          }
        }
        for(const z of s.zones||[]){
          coords.push([z.left-p.w/2,p.y],[z.left+z.w+p.w/2,p.y],[p.x,z.bottom-p.h/2],[p.x,z.bottom+z.h+p.h/2]);
        }
        for(const d of shifts)coords.push([p.x+d,p.y],[p.x,p.y+d]);
        for(const [x,y] of coords){
          if(x<p.w/2-1e-8||x>s.length-p.w/2+1e-8||y<p.h/2-1e-8||y>s.width-p.h/2+1e-8)continue;
          yield [move([i],x-p.x,y-p.y),'移动'+title];
        }
        if(p.w!==p.h)yield [ps.map((q,j)=>j===i?{...q,w:q.h,h:q.w,angle:((q.angle||0)+90)%360}:q),'旋转'+title];
      }
    }
    for(const [proposal,label] of candidates()){
      const next=linkedMove(ps,proposal);if(!next)continue;
      const key=next.map(p=>[p.x,p.y,p.w,p.h].join(',')).join('|');
      if(seen.has(key))continue;
      seen.add(key);
      if(trials%16===0){
        await new Promise(resolve=>setTimeout(resolve,0));
        if(!progress(round,trials))return null;
      }
      const candidate=evaluatePositions(s,initial.name,next);
      trials++;
      if(current.feasible&&candidate.issues.filter(v=>v.installation).length>current.issues.filter(v=>v.installation).length)continue;
      if(better(candidate,best)){best=candidate;action=label}
      if(trials>=limit)break;
    }
    if(best===current)break;
    log.push({action,...snapshot(best)});
  }
  if(!progress(round,trials))return null;
  const c=context(s);
  const candidates=[initial,...(best===initial?[]:[best])].filter(l=>l.feasible);
  const scores=new Map(candidates.map(l=>[l,assess(l,c,s.flow).score]));
  const ok=candidates.every(l=>Number.isFinite(scores.get(l)))&&!s.layouts.some(l=>l.operating?.error);
  const overall=l=>ok?scores.get(l)??null:rating(l,s.flow)?.score??null;
  const proposed=best.feasible&&best!==initial&&(!initial.feasible||overall(best)>overall(initial));
  report.before.score=overall(initial);
  const result=proposed?best:initial;
  const moved=result.placements.map((p,i)=>{const q=initial.placements[i];
    return p.x!==q.x||p.y!==q.y||p.angle!==q.angle?i+1:null}).filter(Boolean);
  return {result,report:{...report,proposed,applied:false,round,trials,moved,after:{...snapshot(result),score:overall(result)}}};
}

export function optimizationSummary(r){
  const metric=(v,u)=>v==null?'路线不通':Number(v.toFixed(2))+' '+u;
  const a=r.before,b=r.after;
  const title=r.proposed&&!r.applied?'待确认的建议方案':r.applied?(a.errors?'冲突已修复':'已优化当前布局'):!r.trials?'没有可移动设备':a.errors?'未找到通过检查的布局，已保留原方案':'本轮未找到更优布局，已保留原方案';
  return [title,'搜索 '+r.round+' 轮 · 检查 '+r.trials+' 个位置组合 · 锁定 '+r.locked+' 台 · 搬运权重 '+r.flow+'%',
    '优化时评分 '+(a.score??'未通过')+' → '+(b.score??'未通过')+' · 冲突 '+a.errors+' → '+b.errors+' 项','搬运 '+metric(a.d,'m')+' → '+metric(b.d,'m'),'布局范围 '+metric(a.a,'m²')+' → '+metric(b.a,'m²'),
    r.proposed?'调整工位 '+r.moved.join('、'):'可尝试手动调整位置或检查锁定状态。'];
}
export function optimizerPanel(l){
  const r=l.optimization;
  const parts=r?optimizationSummary(r):[];
  return `<section class="optimizer"><div><button class="primary" id="improve">${l.feasible?'智能优化当前布局':'尝试修复冲突'}</button>
  <span>只调整未锁定的设备。先预览再决定是否采用，采用后可撤销。</span></div>
  ${r?`<div id="runReport" role="status"><b>${parts[0]}</b><p>${parts[1]}</p><div class="deltas">${parts.slice(2,5).map(t=>`<span>${t}</span>`).join('')}</div>
  <small>${parts[5]}</small>${r.log.length?`<details><summary>查看搜索过程</summary><ol>${r.log.map(v=>`<li>${esc(v.action)} · 剩余 ${v.errors} 项冲突 · ${v.d==null?'路线不通':v.d.toFixed(2)+' m'} · ${v.a.toFixed(2)} m²</li>`).join('')}</ol></details>`:''}</div>`:''}
  <dialog id="planPreview" aria-label="比较优化结果"></dialog><dialog id="searchDialog"><h3>正在检查布局</h3><p id="searchProgress"></p><button class="soft" id="stopSearch">停止并保留原方案</button></dialog></section>`;
}


