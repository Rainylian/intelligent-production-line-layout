import {esc} from './shared.js?v=18.76-ui.20261219';

export function installation(s,layout){
  const mm=s.installMM||0;
  if(!mm)return {label:'未启用安装误差检查',issues:[]};
  const e=mm/1000,ps=layout.placements,issues=[];
  let minimum=Infinity;
  const gap=(a,b)=>Math.max(Math.abs(a.x-b.x)-(a.w+b.w)/2,Math.abs(a.y-b.y)-(a.h+b.h)/2);
  const check=(margin,ids,where,zone)=>{
    minimum=Math.min(minimum,margin);
    if(margin>=-1e-8)return;
    issues.push({level:'warn',installation:true,ids,zone,text:'安装偏差风险 · '+where+'，最不利情况下还差 '+Math.ceil(-margin*1000-1e-6)+' mm，请增大净距。'});
  };
  ps.forEach((a,i)=>{
    const name='工位 '+(i+1);
    check(Math.min(a.x-a.w/2,a.y-a.h/2,s.length-a.x-a.w/2,s.width-a.y-a.h/2)-e,[i],name+' 与厂房边界');
    (s.zones||[]).forEach((z,k)=>check(gap(a,{...z,x:z.left+z.w/2,y:z.bottom+z.h/2})-e,[i],name+' 与'+z.type+(k+1),k));
    for(let j=0;j<i;j++)check(gap(a,ps[j])-s.safety-2*e,[j,i],'工位 '+(j+1)+' 与 '+(i+1)+' 的安全间距');
  });
  const margin=Number.isFinite(minimum)?' · 最小余量 '+ +(minimum*1000).toFixed(3)+' mm':'';
  return {label:'安装偏差 ±'+mm+' mm · '+(issues.length?issues.length+' 项风险':'平面余量满足要求')+margin,issues};
}
export function checkLabel(l){
  if(!l)return '未生成布局';
  if(!l.feasible)return '草稿 · 需修正 '+l.violations.length+' 项';
  const run=l.lastRun,w=l.issues.filter(v=>v.level==='warn').length;
  const dynamic=run?.events?.length?'动态疑似干涉 '+run.events.length+' 项 · 待复核':run?'已检查 '+run.seconds.toFixed(2)+' 秒，未检出干涉':'未做三维动态检查';
  return (w?'静态待复核 '+w+' 项':'静态检查通过')+' · '+dynamic;
}
export function inspectionLines(l){
  const run=l.lastRun;
  return [checkLabel(l),l.installationLabel||'未启用安装误差检查',
    ...(run?['三维采样范围为 0 至 '+run.seconds.toFixed(2)+' 秒，仅说明该时段的外包框采样结果。']:[]),
    ...(run?.events||[]).map(ev=>'第 '+ev.time.toFixed(2)+' 秒 · '+ev.pair+' 疑似干涉 · X/Y/Z '+ev.xyz.map(n=>+n.toFixed(3)).join(' / ')+' m'),
    ...l.issues.filter(i=>i.level!=='tip').map(i=>i.text)];
}
export function inspectionHTML(l){
  const [title,...details]=inspectionLines(l);
  return '<h2>校核状态</h2><div class="box"><strong>'+esc(title)+'</strong>'+details.map(v=>'<p>'+esc(v)+'</p>').join('')+'</div>';
}
