import {insertPlan,insertPreview} from './insertion.js';
import {inspectSpace} from './audit.js';
const snapNames={center:'中心线对齐',ortho:'沿水平或竖直方向移动',edge:'同侧边缘对齐',equal:'两侧净距相等',mid:'两台设备中心的中点',clearance:'最小设备间距',grid:'网格对齐'};
const snapPrefs={enabled:true,yieldSpace:true,policy:"auto",unit:.1,...Object.fromEntries(Object.keys(snapNames).map(k=>[k,true]))};
export function snapTools(host){
  const box=document.createElement('div');box.className='snapTools';
  box.innerHTML='<label><input type="checkbox">吸附</label><label title="空间不足时，允许同线相邻设备让位"><input class="yieldSpace" type="checkbox">让位</label><button type="button" class="soft" aria-label="吸附设置" title="吸附设置">▾</button>';
  host.append(box);
  const check=box.querySelector('input');
  const sync=()=>document.querySelectorAll('.snapTools input').forEach(b=>{
    const extra=b.classList.contains('yieldSpace');
    b.checked=extra?snapPrefs.yieldSpace:snapPrefs.enabled;b.disabled=extra&&!snapPrefs.enabled;
  });
  box.querySelector('.yieldSpace').onchange=e=>{snapPrefs.yieldSpace=e.target.checked;sync()};
  sync();check.onchange=()=>{snapPrefs.enabled=check.checked;sync()};
  box.querySelector('button').onclick=()=>{
    const dlg=document.createElement('dialog');dlg.className='snapSettings';
    dlg.innerHTML=`<h3>智能吸附</h3><p>在目标附近约 8 像素内自动对齐。按住 Alt 可临时自由移动。输入坐标不受吸附影响。</p>
      ${Object.entries(snapNames).map(([k,name])=>`<label><input type="checkbox" data-snap="${k}" ${snapPrefs[k]?'checked':''}>${name}</label>`).join('')}
      <label>网格步长 <select aria-label="网格步长">${[.05,.1,.25,.5,1].map(v=>`<option value="${v}" ${snapPrefs.unit===v?'selected':''}>${v} 米</option>`).join('')}</select></label>
      <label>让位方向 <select data-policy><option value="auto">双侧优先，受限时自动分配</option><option value="low">固定左侧或下侧</option><option value="high">固定右侧或上侧</option></select></label>
      <p>两侧净距按设备外框计算，优先于中心中点。开启让位后，拖到同线两台设备的间隙中间，绿色虚框预览邻机新位置。锁定设备不会移动。设置只在当前页面有效。</p><button class="primary">完成</button>`;
    (host.closest('dialog')||document.body).append(dlg);
    dlg.querySelector('[data-policy]').value=snapPrefs.policy;dlg.onchange=e=>{if(e.target.hasAttribute('data-policy')){snapPrefs.policy=e.target.value;return}const key=e.target.dataset.snap;if(key)snapPrefs[key]=e.target.checked;else snapPrefs.unit=+e.target.value};
    dlg.querySelector('button').onclick=()=>dlg.close();dlg.onclose=()=>dlg.remove();dlg.showModal();
  };
}
const precise=n=>Number(n.toFixed(8));
export function snapPoint(s,m,others,raw,pixels,alt=false,origin=null,opts=snapPrefs,group=[m]){
  const result={lines:[],labels:[]},radius=8/pixels;
  const bound=(a,n)=>precise(Math.max(0,Math.min(a==='x'?s.length:s.width,n)));
  const active=opts.enabled&&!alt, candidates={};
  for(const axis of ['x','y']){
    const across=axis==='x'?'y':'x',width=axis==='x'?'w':'h',half=m[width]/2;
    const pos=raw[axis],cross=raw[across],choices=[];
    const add=(value,kind,rank,offset=0,peers=[])=>{
      const d=Math.abs(value-pos);
      if(d<=radius&&value>=0&&value<=(axis==='x'?s.length:s.width))
        choices.push({value,kind,score:d+rank*radius,axis,offset,peers});
    };
    if(active){
      const row=others.filter(p=>Math.abs(p[across]-cross)<=radius).sort((a,b)=>a[axis]-b[axis]);
      const left=row.filter(p=>p[axis]<pos).at(-1),right=row.find(p=>p[axis]>pos);
      if(left&&right){
        const lo=left[axis]+left[width]/2,hi=right[axis]-right[width]/2;
        const gap=(hi-lo-m[width])/2;
        if(gap>=s.safety-1e-8){
          if(opts.equal)add((lo+hi)/2,'等净距 '+precise(gap)+' m',-1.1,0,[left,right]);
          if(opts.mid)add((left[axis]+right[axis])/2,'中心中点',-.1,0,[left,right]);
        }
      }
      if(opts.ortho&&origin&&Math.abs(cross-origin[across])*pixels>3)add(origin[axis],axis==='x'?'竖直移动':'水平移动',.25);
      for(const p of others){
        if(opts.center)add(p[axis],axis==='x'?'竖向对齐':'水平对齐',0,0,[p]);
        for(const sign of [-1,1]){
          if(opts.edge)add(p[axis]+sign*(p[width]/2-half),'边缘对齐',.65,sign*half,[p]);
          if(opts.clearance&&Math.abs(cross-p[across])<(m[axis==='x'?'h':'w']+p[axis==='x'?'h':'w'])/2)
            add(p[axis]+sign*(p[width]/2+half+s.safety),'净距 '+s.safety+' m',0,0,[p]);
        }
      }
    }
    candidates[axis]=choices;
    const chosen=choices.sort((a,b)=>a.score-b.score)[0];
    const base=active&&opts.grid?Math.round(pos/opts.unit)*opts.unit:pos;
    result[axis]=bound(axis,chosen?.value??base);
    if(chosen)result.lines.push(chosen);
  }
  const pair=result.lines.find(l=>l.peers.length===2);
  if(pair&&opts.center){
    const other=pair.axis==='x'?'y':'x';
    const [a,b]=pair.peers;
    if(Math.abs(a[other]-b[other])<1e-8&&!result.lines.some(l=>l.axis===other&&l.peers.length===2)){
      const guide=candidates[other].find(l=>l.peers[0]===a&&(l.kind==='水平对齐'||l.kind==='竖向对齐'));
      if(guide){result[other]=precise(guide.value);result.lines=[pair,guide]}
    }
  }
  if(result.lines.length){
    const moved=group.map(p=>({...p,x:result.x+(p.x??0)-(m.x??0),y:result.y+(p.y??0)-(m.y??0)}));
    if(inspectSpace(s,[...moved,...others]).some(t=>t.level==='error'&&t.ids.some(i=>i<group.length))){
      result.lines=[];result.labels=['空间冲突，未吸附'];
      for(const a of ['x','y'])result[a]=bound(a,raw[a]);
    }else result.labels=[...new Set(result.lines.map(v=>v.kind))];
  }
  return result;
}
export function snapView(svg,k,s,m,others,raw,alt,origin,group,accept=null){
  svg.querySelector('.snapLayer')?.remove();
  const scale=svg.getScreenCTM().a;
  const r=dragPoint(s,m,others,raw,scale*k,alt,origin,group,accept);
  if(!r.labels.length)return r;
  const layer=document.createElementNS(svg.namespaceURI,'g');
  layer.setAttribute('class','snapLayer');layer.setAttribute('pointer-events','none');
  const X=v=>v*k,Y=v=>(s.width-v)*k;
  let content=insertPreview(r,k,s,m);
  for(const line of r.lines){
    const hor=line.axis==='y',v=line.value+line.offset;
    content+=`<path d="${hor?'M0 '+Y(v)+'H'+X(s.length):'M'+X(v)+' 0V'+Y(0)}" stroke="#b22280" fill="none" vector-effect="non-scaling-stroke" stroke-width="1.6" stroke-dasharray="6 4"/>`;
    for(const p of line.peers)content+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${4/scale}" fill="#fff" stroke="#b22280" stroke-width="${2/scale}"/>`;
  }
  const label=r.labels.join(' · '),w=label.length*12+14;
  const rect=svg.parentElement.getBoundingClientRect(),ctm=svg.getScreenCTM();
  const x=Math.max(rect.left+6,Math.min(rect.right-w-6,ctm.e+X(r.x)*scale-w/2));
  let y=ctm.f+Y(r.y+m.h/2)*scale-34;
  if(y<rect.top)y=ctm.f+Y(r.y-m.h/2)*scale+8;
  layer.innerHTML=content+`<g transform="translate(${(x-ctm.e)/scale} ${(y-ctm.f)/scale}) scale(${1/scale})"><rect width="${w}" height="25" rx="5" fill="#852058"/><text x="${w/2}" y="17" text-anchor="middle" style="font-size:12px;fill:white">${label}</text></g>`;
  svg.append(layer);return r;
}




export function dragPoint(s,m,others,raw,pixels,alt,origin,group,accept=null){
  const insert=snapPrefs.enabled&&snapPrefs.yieldSpace&&accept!==false&&!alt&&!m.locked&&(!group||group.length===1)
    ?insertPlan(s,m,others,raw,pixels,snapPrefs.policy,accept):null;
  return insert||snapPoint(s,m,others,raw,pixels,alt,origin,snapPrefs,group);
}
