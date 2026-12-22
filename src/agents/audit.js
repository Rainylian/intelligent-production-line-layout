import {checkLabel} from './inspection.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
import {boxOf,hits} from './site.js';
const metres=v=>Number(v.toFixed(5))+' m';
export function inspectSpace(s,ps){
  const list=[], eps=1e-8;
  const add=(level,ids,text,zone)=>list.push({level,ids,text,zone});
  const label=i=>'工位 '+(i+1)+' '+ps[i].name;
  ps.forEach((a,i)=>{
    const walls=[a.x-a.w/2,s.length-a.x-a.w/2,a.y-a.h/2,s.width-a.y-a.h/2];
    const d=Math.min(...walls);
    const side=['左','右','下','上'][walls.indexOf(d)];
    if(d < -eps)add('error',[i],label(i)+' 超出厂房'+side+'边界 '+metres(-d)+'，请向内移动。');
    else if(d<s.safety-eps)add('warn',[i],label(i)+' 距'+side+'墙 '+metres(Math.max(0,d))+'，小于设备间距参考值 '+metres(s.safety)+'。请核对墙侧操作空间。');
    (s.zones||[]).forEach((z,k)=>{
      if(hits(a,boxOf(z)))add('error',[i],label(i)+' 占用'+z.type+(k+1)+'，请移出该区域。',k);
    });
    for(let j=i+1;j<ps.length;j++){
      const b=ps[j],gx=Math.abs(a.x-b.x)-(a.w+b.w)/2,gy=Math.abs(a.y-b.y)-(a.h+b.h)/2;
      const gap=Math.max(gx,gy);
      if(gap>=s.safety-eps)continue;
      const pair=(a.line!==b.line?'跨线冲突 · ':'')+label(i)+' 与 '+label(j);
      const axis=gx>=gy?'水平':'竖直';
      const detail=gap < -eps?'设备重叠':'间距不足，当前轴向净距 '+metres(Math.max(0,gap));
      add('error',[i,j],pair+' '+detail+'，要求 '+metres(s.safety)+'。沿'+axis+'方向将两台设备分开至少 '+metres(Math.ceil((s.safety-gap-eps)*10000)/10000)+'。');
    }
  });
  return list;
}
export function paintIssues(app,list){
  const red=new Set(),amber=new Set(),zones=new Set();
  for(const issue of list){
    for(const id of issue.ids)(issue.level==='error'?red:amber).add(id);
    if(issue.zone!=null)zones.add(issue.zone);
  }
  app.querySelectorAll('[data-station]').forEach(g=>{
    const id=+g.dataset.station;
    g.classList.toggle('issue-red',red.has(id));
    g.classList.toggle('issue-amber',!red.has(id)&&amber.has(id));
  });
  app.querySelectorAll('.layout-canvas [data-facility]').forEach(g=>g.classList.toggle('zone-hit',zones.has(+g.dataset.facility)));
}
export function issuePanel(layout){
  const issues=layout.issues||[],errors=issues.filter(v=>v.level==='error').length;
  const rows=issues.map(v=>`<div class="audit-row ${v.level}"><div><b>${{error:'需修正',warn:'请复核',tip:'优化建议'}[v.level]}</b>　${esc(v.text)}</div><div>${v.ids.map(i=>`<button type="button" data-locate="${i}">定位 ${i+1}</button>`).join(' ')}</div></div>`).join('');
  return `<div id="live-space" hidden></div><details class="audit" ${errors?'open':''}><summary>设计检查　${esc(checkLabel(layout))} · 复核 ${issues.filter(v=>v.level==='warn').length} 项 · 建议 ${issues.filter(v=>v.level==='tip').length} 项</summary>
  <p>${esc(layout.installationLabel)}</p><div class="audit-list">${rows}</div><small>仅红色问题阻止确认。设备间距按水平、竖直两轴边缘净距的较大值检查。墙距仅供复核，绕行建议以直线距离的 1.5 倍为演示阈值。移动后请再次检查。</small></details>`;
}

