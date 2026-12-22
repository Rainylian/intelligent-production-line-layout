import {attachBranches} from './branches.js';
import {transferRoute} from './materialRouting.js?v=18.76-ui.20261219';

const sideNames=['右','下','左','上'];
const modes={belt:'传送带',arm:'机械臂',cart:'转运车'};
const offsets=[[1,0],[0,-1],[-1,0],[0,1]];
const faceIndex=(p,key)=>p[key]==null?null:(p[key]+(p.angle||0)/90)%4;
const portPoint=(p,k,c=0)=>({x:p.x+offsets[k][0]*(p.w/2+c),y:p.y+offsets[k][1]*(p.h/2+c)});
export function availableSides(p,key){
  const idx=faceIndex(p,key);
  return idx==null?offsets:[offsets[idx]];
}
export function chooseLinks(ps){
  ps.slice(1).forEach((q,i)=>{
    const p=ps[i]; if(q.line!==p.line)return;
    const across=Math.abs(q.y-p.y)>1e-7;
    const side=across?(q.y>p.y?3:1):(q.x>p.x?0:2);
    p.outputSide=side;q.inputSide=(side+2)%4;
    const special=/窑炉|干燥箱|数控|测量机|滚压成型机/.test(p.name+q.name);
    const gap=Math.abs(q.x-p.x)-(p.w+q.w)/2;
    p.transport=across||special&&gap>2?'cart':special?'arm':'belt';
    p.tolerance=.15;
  });
}
export function connectPair(s,ps,i,solids,report){
  const p=ps[i],q=ps[i+1],kind=p.transport;
  const a=faceIndex(p,'outputSide'),b=faceIndex(q,'inputSide');
  const start=portPoint(p,a),end=portPoint(q,b);
  const dx=end.x-start.x,dy=end.y-start.y,span=Math.hypot(dx,dy);
  const t={from:i,to:i+1,kind,path:[start,end],distance:span,span,ports:sideNames[a]+' → '+sideNames[b]};
  const fail=reason=>{
    report('工位 '+(i+1)+' → '+(i+2)+' · '+modes[kind]+'：'+reason,[i,i+1]);
    t.path=[];t.distance=null;
  };
  if(kind==='cart'){
    const c=s.aisle/2;
    const route=transferRoute(portPoint(p,a,c),portPoint(q,b,c),ps.concat(solids),s.length,s.width,c);
    if(!route)fail('所选接驳口之间没有满足 '+s.aisle+' m 宽度的路线，请更换接驳边或留出通道。');
    else {t.distance=route.distance+2*c;t.path=[start,...route.path,end]}
  }else{
    const dot=k=>dx*offsets[k][0]+dy*offsets[k][1];
    const drift=Math.abs(a%2===0?dy:dx);
    if(kind==='arm')t.reach=1;
    if(dot(a)<=1e-8||dot(b)>=-1e-8||kind==='belt'&&(a+2)%4!==b)fail('接驳口方向不合适，请让出料口和进料口相向，或改用转运车。');
    else if(kind==='belt'&&drift>p.tolerance+1e-8)fail('横向偏差 '+Number(drift.toFixed(4))+' m，超过设定的 '+p.tolerance+' m。请对齐设备、核对允许偏差或改用转运车。');
    else if(kind==='arm'&&span>2+1e-8)fail('接驳跨度 '+span.toFixed(2)+' m，超过示例上限 2 m，请靠近设备或改用转运车。');
  }
  attachBranches(t,p,q,a,b,fail);
  return t;
}
export function linkControls(p,i,layout){
  const t=layout.transfers.find(v=>v.from===i);
  const select=(key,title,values,current)=>`<label>${title} <select data-link="${key}" ${p.locked?'disabled':''}>${Object.entries(values).map(([id,name])=>`<option value="${id}" ${String(current)===id?'selected':''}>${name}</option>`).join('')}</select></label>`;
  const sides=(key,door)=>select(key,key==='inputSide'?'从哪边进料':'从哪边出料',door?{...sideNames,any:'自动选边'}:sideNames,faceIndex(p,key)??'any');
  const first=!layout.transfers.some(v=>v.to===i);
  return `<div class="linkbox"><div class="edbar">${sides('inputSide',first)}${sides('outputSide',!t)}
   ${t?select('transport','到工位 '+(i+2),modes,p.transport):''}
   ${t?.kind==='belt'?`<label>允许偏离中心线（米） <input data-link="tolerance" type="number" value="${p.tolerance}" step="0.01" min="0" ${p.locked?'disabled':''}></label>`:''}
   <b id="legDistance">${t?(t.distance==null?'无法连接':t.distance.toFixed(4)+' m'+(t.split||t.merge?'（含平均支路）':'')):'本线末工位'}</b></div>
   <small>蓝点进料，橙点出料。进出料位置随设备旋转。连接厂门时可自动选边。想改搬运方式，请选中送出物料的设备。</small>
   <details><summary>设备之间怎样搬运？</summary>模板初选搬运方式，移动后保持不变。传送带用两端中心的直线距离，横向偏差默认 0.15 m。机械臂按中心安装、半径 1 m 估算。转运车按通道宽度避障。以上为课程示例参数。</details></div>`;
}
export function linkMarkers(p,x,y){
  return ['inputSide','outputSide'].map((key,j)=>{
    const k=faceIndex(p,key);if(k==null)return '';
    const v=portPoint(p,k);
    return `<circle cx="${x(v.x)}" cy="${y(v.y)}" r="${j?5:7}" fill="${j?'#c55110':'#1667bc'}" stroke="white" stroke-width="1.4"><title>${j?'出料':'进料'} · ${sideNames[k]}</title></circle>`;
  }).join('');
}
export function linkText(layout){
  return layout.transfers.filter(t=>t.from!=null).map(t=>'工位 '+(t.from+1)+' → '+(t.to+1)+' · '+modes[t.kind]+' · '+t.ports+' · '+(t.distance==null?'未接通':t.distance.toFixed(4)+' m')+(t.kind==='belt'?' · 允许偏差 '+layout.placements[t.from].tolerance+' m':'')).join('\n');
}


