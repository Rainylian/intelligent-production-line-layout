// Lane indices follow the local Y axis of the rotated machine group.
export function attachBranches(t,p,q,a,b,fail){
  if(!t.path.length||!(p.qty>1||q.qty>1))return;
  function rail(m,side,hub){
    if(!(m.qty>1))return null;
    const rot=(m.angle||0)/90;
    if((side-rot)%2!==0){
      fail('并联组需从设备排的长边接入，沿本组局部左右两侧设置接口，或旋转整组。');
      return null;
    }
    const d=[[0,1],[1,0],[0,-1],[-1,0]][(rot+4)%4];
    const pitch=((m.shelf?.depth??(rot%2?m.w:m.h))-m.unitH)/(m.qty-1);
    const points=Array.from({length:m.qty},(_,k)=>{
      const v=(k-(m.qty-1)/2)*pitch;
      return {x:hub.x+d[0]*v,y:hub.y+d[1]*v,len:Math.abs(v)};
    });
    return {hub,points,mean:points.reduce((n,v)=>n+v.len,0)/points.length};
  }
  const merge=rail(p,a,t.path[0]);
  if(!t.path.length)return;
  const split=rail(q,b,t.path.at(-1));
  if(!t.path.length)return;
  Object.assign(t,{merge,split,mainDistance:t.distance});
  t.distance+=(merge?.mean||0)+(split?.mean||0);
}
export function rails(ts){
  return ts.flatMap(t=>!t.path.length?[]:['merge','split'].flatMap(key=>t[key]?[{...t[key],out:key==='merge',color:key==='merge'?'#9652b6':'#008e8a'}]:[]));
}
export function branchSVG(ts,x,y){
  return rails(ts).map(({points,hub,out,color})=>{
    const at=p=>x(p.x)+','+y(p.y);
    return `<g pointer-events="none" data-branch="${out?'merge':'split'}"><title>${out?'合流':'分流'} · ${points.length} 台</title>
    <polyline points="${points.map(at).join(' ')}" stroke="white" stroke-width="12" fill="none"/>
    <polyline points="${points.map(at).join(' ')}" stroke="${color}" stroke-width="7" fill="none"/>
    ${points.map(p=>`<circle cx="${x(p.x)}" cy="${y(p.y)}" r="6" stroke="${color}" stroke-width="3" fill="white"/>`).join('')}
    ${[points[0],points.at(-1)].map(p=>`<path d="M-6 -7L5 0L-6 7" fill="none" stroke="${color}" stroke-width="4" transform="translate(${(x(p.x)+x(hub.x))/2} ${(y(p.y)+y(hub.y))/2}) rotate(${Math.atan2(y(p.y)-y(hub.y),x(p.x)-x(hub.x))*180/Math.PI+(out?180:0)})"/>`).join('')}
    </g>`;
  }).join('');
}
