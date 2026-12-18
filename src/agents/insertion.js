import {inspectSpace} from './audit.js';
import {boxOf} from './site.js';

const insertRound=v=>Number(v.toFixed(8));
// A side can use free gaps before pushing the next station. Nothing may jump
// over a locked station, another row, an obstacle or the factory boundary.
export function insertPlan(s,m,others,raw,pixels,policy='auto',accept=null){
  const eps=1e-8,gap=s.safety,near=10/pixels;
  const pairs=[];
  for(const a of ['x','y']){
    const b=a==='x'?'y':'x',w=a==='x'?'w':'h',h=w==='w'?'h':'w';
    const seen=new Set();
    for(const p of others){
      if(p.line!==m.line||Math.abs(raw[b]-p[b])>near||seen.has(p[b]))continue;
      seen.add(p[b]);
      const row=others.filter(v=>v.line===m.line&&Math.abs(v[b]-p[b])<eps).sort((u,v)=>u[a]-v[a]);
      const i=row.findIndex(v=>v[a]>raw[a]);
      if(i<1)continue;
      const l=row[i-1],r=row[i],lo=l[a]+l[w]/2,hi=r[a]-r[w]/2;
      const missing=m[w]+2*gap-(hi-lo);
      if(missing<=eps||hi<lo-eps||Math.abs(raw[a]-(lo+hi)/2)>Math.max(near,(hi-lo)*.45))continue;
      pairs.push({a,b,w,h,row,i,lo,missing,dist:Math.hypot(raw[a]-(lo+hi)/2,raw[b]-p[b])});
    }
  }
  if(!pairs.length)return null;
  const {a,b,w,h,row,i,lo,missing}=pairs.sort((u,v)=>u.dist-v.dist)[0];
  const fixed=others.filter(p=>!row.includes(p));
  const bounds=[...fixed.map(v=>[v,gap]),...(s.zones||[]).map(z=>[boxOf(z),0])];
  const sides=[row.slice(0,i).reverse(),row.slice(i)];
  const limits=sides.map((side,j)=>{
    const dir=j?1:-1;
    let limit=Infinity,slack=0;
    return {chain:side.map((p,k)=>{
      const prev=side[k-1];
      if(prev)slack+=Math.max(0,dir*(p[a]-prev[a])-(p[w]+prev[w])/2-gap);
      let room=p.locked?0:(j?(a==='x'?s.length:s.width)-p[a]:p[a])-p[w]/2;
      for(const [q,pad] of bounds){
        if(Math.abs(p[b]-q[b])>=(p[h]+q[h])/2+pad-eps)continue;
        const ahead=dir*(q[a]-p[a]);
        if(ahead>0)room=Math.min(room,ahead-(p[w]+q[w])/2-pad);
      }
      limit=Math.min(limit,slack+Math.max(0,room));
      return {p,dir,slack};
    }),limit};
  });
  const min=Math.max(0,missing-limits[1].limit),max=Math.min(missing,limits[0].limit);
  const blocked=msg=>({blocked:true,message:msg,labels:[msg],lines:[],...raw});
  if(min>max+eps)return blocked('可让空间不足，已保留原位');
  const clamp=v=>Math.max(min,Math.min(max,v));
  const shares=policy==='low'?[0]:policy==='high'?[missing]:[clamp(missing/2),min,max,(min+max)/2];
  let issue='空间不足，无法让位';
  for(const amount of new Set(shares)){
    if(amount<min-eps||amount>max+eps)return blocked('指定方向空间不足，请换方向');
    const moves=new Map(),target={[a]:insertRound(lo-amount+gap+m[w]/2),[b]:row[0][b]};
    limits.forEach(({chain},j)=>chain.forEach(({p,dir,slack})=>{
      const shift=(j?missing-amount:amount)-slack;
      if(shift>eps)moves.set(p,{x:p.x,y:p.y,[a]:insertRound(p[a]+dir*shift)});
    }));
    const trial=[{...m,...target},...others.map(p=>({...p,...moves.get(p)}))];
    if(inspectSpace(s,trial).some(t=>t.level==='error'&&t.ids.some(n=>!n||moves.has(others[n-1]))))continue;
    if(accept&&!accept(target,moves)){issue='布局检查未通过，取消让位';continue}
    return {...target,moves,lines:[],labels:['让位 '+moves.size+' 台 · 净距 '+gap+' m']};
  }
  return blocked(issue);
}

export function insertPreview(plan,k,s,m){
  if(!plan.moves)return '';
  const rect=(p,pos,color)=>`<rect x="${(pos.x-p.w/2)*k}" y="${(s.width-pos.y-p.h/2)*k}" width="${p.w*k}" height="${p.h*k}" rx="4" fill="${color}" fill-opacity=".24" stroke="${color}" stroke-width="2" stroke-dasharray="6 3" vector-effect="non-scaling-stroke"/>`;
  let content=rect(m,plan,'#863496');
  for(const [p,to] of plan.moves){
    const x=to.x*k,y=(s.width-to.y)*k;
    const angle=Math.atan2(p.y-to.y,to.x-p.x)*180/Math.PI;
    content+=rect(p,to,'#007b69')+`<path d="M${p.x*k} ${(s.width-p.y)*k}L${x} ${y}" stroke="#005c4a" stroke-width="4"/><path transform="translate(${x} ${y}) rotate(${angle})" d="M-12 -8L3 0L-12 8Z" fill="#005c4a"/>`;
  }
  return content;
}
