import * as T from 'three';
const eps=1e-8;
const fmt=n=>Math.abs(n)<eps?'0':Math.abs(n)<.00005?'≈0':String(+n.toFixed(4));
const m=n=>fmt(n)+' m';
export function bounds({node,p,info}){
  const {x,y,z}=node.position;
  return [[x-p.w/2,y-p.h/2,z],[x+p.w/2,y+p.h/2,z+info.height]];
}
export function measurePair(a,b){
  const start=[],end=[],gaps=[];
  for(let j=0;j<3;j++){
    const low=Math.max(a[0][j],b[0][j]),high=Math.min(a[1][j],b[1][j]);
    gaps.push(low-high);
    if(low<=high)start[j]=end[j]=(low+high)/2;
    else if(a[0][j]<b[0][j]){start[j]=high;end[j]=low}
    else{start[j]=low;end[j]=high}
  }
  const center=Math.hypot(...[0,1,2].map(j=>(a[0][j]+a[1][j]-b[0][j]-b[1][j])/2));
  return {start,end,center,gaps,axis:Math.max(...gaps.slice(0,2)),distance:Math.hypot(...gaps.map(v=>Math.max(0,v)))};
}
export function serviceArea(s,boxes,i,d){
  const [[x,y],[u,v]]=boxes[i],left=x-d,bottom=y-d,right=u+d,top=v+d;
  const conflicts=[];
  const overlaps=(a,b,c,f)=>a<right-eps&&b<top-eps&&c>left+eps&&f>bottom+eps;
  if(left<-eps||bottom<-eps||right>s.length+eps||top>s.width+eps)conflicts.push('厂房边界');
  boxes.forEach(([[a,b],[c,f]],j)=>{if(i!==j&&overlaps(a,b,c,f))conflicts.push('工位 '+(j+1))});
  s.zones.forEach((z,j)=>{if(overlaps(z.left,z.bottom,z.left+z.w,z.bottom+z.h))conflicts.push(z.type+' '+(j+1))});
  return {left,bottom,right,top,conflicts};
}

export const dimensionBar=`<section class="dimBar" hidden>
<div><select id="dimKind" aria-label="测量类型"><option value="size">设备尺寸</option><option value="gap">工位间距</option><option value="wall">到墙距离</option></select>
<label id="dimPair" hidden>参照工位 <select id="dimRef"></select></label>
<label><input id="showService" type="checkbox"> 检修预留区</label>
<label id="serviceEdit" hidden>四周各留 <input type="number" min="0" max="1000" step="any" id="serviceWidth"> m</label>
<output id="dimRead"></output></div>
<div id="serviceRead" hidden></div></section>`;

const rect=(x,y,u,v,z)=>[[x,y,z],[u,y,z],[u,v,z],[x,v,z]];
function overlay(host){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class','dimLayer');svg.setAttribute('aria-hidden','true');host.append(svg);return svg;
}
function draw(svg,project,marks,area){
  const out=[],used=[],w=svg.clientWidth,h=svg.clientHeight;
  if(!w||!h)return;
  const ok=p=>p&&p.every(Number.isFinite);
  if(area){
    const rings=area.rings.map(r=>r.map(project));
    if(rings.flat().every(ok)){
      const c=area.bad?'#c53c29':'#008476';
      out.push(`<path d="${rings.map(pts=>'M'+pts.join('L')+'Z').join(' ')}" fill="${c}" fill-opacity=".19" fill-rule="evenodd" stroke="${c}" stroke-dasharray="5 3" stroke-width="1.6"/>`);
    }
  }
  for(const {a,b,txt,offset,color='#125878'} of marks){
    const p=project(a),q=project(b);
    if(!ok(p)||!ok(q))continue;
    const dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy);
    if(len<1&&offset)continue;
    const nx=len?dy/len:0,ny=len?-dx/len:-1;
    const move=(pt,k)=>[pt[0]+nx*k,pt[1]+ny*k];
    const start=move(p,offset),end=move(q,offset);
    out.push(`<path d="M${p}L${move(start,5)}M${q}L${move(end,5)}M${start}L${end}M${start}L${move(start,-5)}M${end}L${move(end,-5)}" fill="none" stroke="${color}" stroke-width="1.6"/>`);
    for(const point of [start,end])out.push(`<circle cx="${point[0]}" cy="${point[1]}" r="3" stroke="white" fill="${color}"/>`);
    const width=txt.length*7+16;
    let x=(start[0]+end[0])/2,y=(start[1]+end[1])/2;
    if(x<0||x>w||y<0||y>h)continue;
    x=Math.min(w-width/2-2,Math.max(width/2+2,x));
    y=Math.min(h-12,Math.max(12,y+(len<width+15?(offset?-18:-48):0)));
    for(let j=0;j<5&&used.some(r=>Math.abs(x-r.x)<(width+r.width)/2+2&&Math.abs(y-r.y)<23);j++)y+=y>h-35?-24:24;
    if(used.some(r=>Math.abs(x-r.x)<(width+r.width)/2&&Math.abs(y-r.y)<22))continue;
    if(!offset&&len<width+15)out.push(`<path d="M${(start[0]+end[0])/2} ${(start[1]+end[1])/2}L${x} ${y}" fill="none" stroke="${color}" stroke-dasharray="3 2"/>`);
    used.push({x,y,width});
    out.push(`<g transform="translate(${x} ${y})"><rect x="${-width/2}" y="-10" width="${width}" height="20" rx="5" fill="${color}"/><text y="4" fill="white" text-anchor="middle" font-size="12" font-weight="600">${txt}</text></g>`);
  }
  const result=out.join('');
  if(svg._last!==result){svg.innerHTML=result;svg._last=result}
}
export function mountDimensions(dlg,s,ctx,invalidate){
  const q=k=>dlg.querySelector(k),button=q('#dim3'),bar=q('.dimBar'),kind=q('#dimKind'),ref=q('#dimRef');
  const show=q('#showService'),amount=q('#serviceWidth'),note=q('#serviceRead'),output=q('#dimRead');
  const layer=overlay(q('.facPort')),flat=overlay(q('.flatPane')),map=q('.flatMap');
  ctx().world.units.forEach(({p},i)=>ref.add(new Option((i+1)+' · '+p.name,i)));
  ref.value=ctx().pick;amount.value=s.safety;
  const enabled=()=>!bar.hidden;
  const toggle=()=>{
    bar.hidden=!bar.hidden;button.setAttribute('aria-pressed',String(enabled()));
    layer.style.display=flat.style.display=enabled()?'':'none';
    if(enabled()&&kind.value!=='gap')ref.value=ctx().pick;
    invalidate();
  };
  button.onclick=toggle;
  kind.onchange=()=>{q('#dimPair').hidden=kind.value!=='gap';ref.value=ctx().pick;invalidate()};
  ref.onchange=invalidate;
  show.onchange=()=>{q('#serviceEdit').hidden=note.hidden=!show.checked;invalidate()};
  amount.oninput=invalidate;
  function paint(){
    if(!enabled())return;
    const {world,pick,cam}=ctx(),boxes=world.units.map(bounds);
    const [[x,y,z],[u,v,t]]=boxes[pick],midX=(x+u)/2,midY=(y+v)/2;
    const marks=[],add=(a,b,txt,offset=0,color)=>marks.push({a,b,txt,offset,color});
    let area=null,text='',bad=false;
    if(kind.value==='size'){
      add([x,y,z],[u,y,z],'X '+m(u-x),-28);
      add([u,y,z],[u,v,z],'Y '+m(v-y),-30);
      add([x,y,z],[x,y,t],'高 '+m(t-z),28);
      text=`工位 ${pick+1} · X × Y × 高　${[u-x,v-y,t-z].map(fmt).join(' × ')} m`;
    }else if(kind.value==='wall'){
      const values=[x,s.length-u,y,s.width-v];
      [[0,midY,x,midY],[u,midY,s.length,midY],[midX,0,midX,y],[midX,v,midX,s.width]].forEach(([a,b,c,d],i)=>{
        add([a,b,0],[c,d,0],m(values[i]),0,values[i]<0?'#bd3826':undefined);
      });
      text='工位 '+(pick+1)+' · '+values.map((n,i)=>'左右下上'[i]+' '+m(n)).join('　');
    }else if(+ref.value===pick){
      text=boxes.length>1?'参照已固定，点击另一台设备测量。':'至少需要两台设备。';
    }else{
      const r=measurePair(boxes[+ref.value],boxes[pick]);
      bad=r.axis<s.safety-eps;
      const status=r.axis<-eps?'平面重叠':bad?'轴向间距不足':'达到设定间距';
      const value=r.gaps.every(a=>a<-eps)?'外包框重叠':m(r.distance);
      add(r.start,r.end,value,0,bad?'#b3351d':'#006c5f');
      text=`${+ref.value+1} ↔ ${pick+1} · 空间净距 ${value} · 中心间距 ${m(r.center)} · 水平或竖直净距（取较大值） ${m(Math.max(0,r.axis))} / 要求 ${m(s.safety)} · ${status}`;
    }
    if(output.textContent!==text)output.textContent=text;
    output.classList.toggle('caution',bad);
    if(show.checked){
      const d=amount.valueAsNumber;
      let msg='请输入 0 至 1000 米之间的预留距离。',warn=true;
      if(Number.isFinite(d)&&amount.validity.valid){
        const r=serviceArea(s,boxes,pick,d);
        warn=!!r.conflicts.length;
        area={bad:warn,rings:[rect(r.left,r.bottom,r.right,r.top,0),rect(x,y,u,v,0)]};
        msg='工位 '+(pick+1)+' · '+(warn?'预留区涉及 '+r.conflicts.join('、'):'预留区未遇到占用')+'。仅核对平面设备、设施和厂房边界，未计输送线路。初值取项目间距，实际检修要求请另行核对。';
      }
      if(note.textContent!==msg)note.textContent=msg;note.classList.toggle('caution',warn);
    }
    const W=layer.clientWidth,H=layer.clientHeight;
    draw(layer,p=>{
      const v=new T.Vector3(...p).project(cam);
      return Math.abs(v.z)<=1?[(1+v.x)*W/2,(1-v.y)*H/2]:null;
    },marks,area);
    if(dlg.classList.contains('splitOn')){
      const mat=map.getScreenCTM(),r=flat.getBoundingClientRect();
      const planar=kind.value==='size'?marks.slice(0,2):marks.map(mark=>{
        if(kind.value!=='gap')return mark;
        return {...mark,txt:'平面 '+m(Math.hypot(mark.a[0]-mark.b[0],mark.a[1]-mark.b[1]))};
      });
      if(mat)draw(flat,([a,b])=>{
        const pt=new DOMPoint(a*48,(s.width-b)*48).matrixTransform(mat);return [pt.x-r.left,pt.y-r.top];
      },planar,area);
    }
  }
  return {paint};
}

