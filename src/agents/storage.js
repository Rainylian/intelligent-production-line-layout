export const storage={
  '缓存架':{w:2.4,h:1.2,height:1.8,color:'#ad621b',size:.6,short:'架',unit:'箱位'},
  '原料暂存区':{w:3,h:2,height:1.2,color:'#087f83',size:1,short:'原',unit:'托位'},
  '成品存储区':{w:4,h:2,height:1.5,color:'#7651a6',size:1,short:'成',unit:'托位'}
};
export const isStore=z=>Object.hasOwn(storage,z.type);
const fit=(n,d)=>Math.floor((n+1e-8)/d);
function slots(z){
  const rule=storage[z.type];
  return fit(z.w,rule.size)*fit(z.h,rule.size)*(z.type==='缓存架'?fit(z.height,.6):1);
}
export function inventory(z){
  return z.w>0&&z.h>0&&z.height>0?+(z.w*z.h).toFixed(2)+' m² · '+slots(z)+' '+storage[z.type].unit:'请补齐尺寸';
}
export function library(){
  return `<div class="storeLibrary"><h4>独立物流设施</h4>
    <div>${Object.entries(storage).map(([t,v])=>`<button type="button" class="soft" data-zone-add="${t}" style="border-left:4px solid ${v.color}">＋ ${t}<small>长 ${v.w} × 宽 ${v.h} × 高 ${v.height} m</small></button>`).join('')}</div>
    <p>添加后可在图中拖动，或在下方调整坐标、尺寸和高度。缓存架按 0.6 米见方、每层高 0.6 米估算箱位。两类存储区按 1 米见方的单层托位估算。开启完整物流后，原料区和成品区参与库存仿真，独立缓存架仅用于占地与避让。</p></div>`;
}
export function location(s,type){
  const {w,h,height}=storage[type],zones=s.zones;
  // Prefer the hall perimeter and use edges of existing reservations as candidates.
  const X=[.5,s.length-w-.5,0,s.length-w],Y=[.5,s.width-h-.5,0,s.width-h];
  for(const z of zones)for(const pad of [.5,0]){
    X.push(z.left+z.w+pad,z.left-w-pad);
    Y.push(z.bottom+z.h+pad,z.bottom-h-pad);
  }
  for(const y of Y)for(const x of X){
    if(x<0||y<0||x+w>s.length+1e-8||y+h>s.width+1e-8)continue;
    if(zones.every(z=>x+w<=z.left+1e-8||x>=z.left+z.w-1e-8||y+h<=z.bottom+1e-8||y>=z.bottom+z.h-1e-8))
      return {type,left:+x.toFixed(5),bottom:+y.toFixed(5),w,h,height};
  }
  return {type,left:0,bottom:0,w,h,height};
}
export function drawStore(z,scene,box,tag,i){
  const x=z.left+z.w/2,y=z.bottom+z.h/2,H=z.height;
  const spec=storage[z.type],tint=parseInt(spec.color.slice(1),16);
  const goods=[];
  const block=(u,v,a,w,d,h,c)=>box(scene,x+u,y+v,a,w,d,h,c);
  block(0,0,0,z.w,z.h,.045,tint);
  if(z.type==='缓存架'){
    const n=Math.min(10,fit(H,.6));
    for(const a of [-1,1])for(const b of [-1,1])block(a*(z.w/2-.045),b*(z.h/2-.045),0,.08,.08,H,0x38576b);
    for(let j=0;j<n;j++){
      const level=j*H/n;
      block(0,0,level,z.w,z.h,.07,0xe89a36);
      const m=Math.min(8,fit(z.w,.6));
      for(let k=0;k<m;k++)block((k+.5-m/2)*z.w/m,0,level+.07,.8*z.w/m,z.h*.8,H/n*.65,(k+j)%2?0xc28f57:0xe8c99e);
    }
  }else{
    const a=Math.min(6,fit(z.w,1)),b=Math.min(5,fit(z.h,1));
    for(let j=0;j<a;j++)for(let k=0;k<b;k++){
      const u=(j+.5-a/2)*z.w/a,v=(k+.5-b/2)*z.h/b;
      block(u,v,.045,.9,.9,.1,0x9b7751);
      goods.push([block(u,v,.145,.82,.82,H-.145,z.type==='原料暂存区'?0x62acaa:0xb09bd4),
      block(u,v,.145,.105,.83,H-.145,0xe9e4cd)]);
    }
  }
  tag(spec.short+(i+1),x,y,H+.3,spec.color);
  return goods;
}
