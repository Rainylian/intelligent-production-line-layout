import {freightErrors,freightPanel,sampleZones,viaStore,segments,vehiclePose,cargoText} from './freight.js';
import {branchSVG} from './branches.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
import {facilityLayer} from './site.js';
import {relationsOf} from './relations.js';

export const splitMarkup=`<div class="dualView"><section class="flatPane">
<div class="flatHead"><b>二维平面</b><button id="flatMinus" aria-label="平面缩小">−</button><button id="flatFit">适应</button><button id="flatPlus" aria-label="平面放大">+</button></div>
<svg class="flatMap" aria-label="联动平面图" tabindex="0"></svg>
<div class="flatInfo"></div></section>`;

export function splitView(dlg,state,context,refit){
  const q=x=>dlg.querySelector(x),svg=q('.flatMap'),btn=q('#split3');
  const k=48,W=state.length*k,H=state.width*k,margin=Math.max(W,H)*.061;
  let shown=false,prior=null,zoom=1,cx=W/2,cy=H/2,pan,units=[],routes=[],links=[],lastInfo='';
  const x=a=>a*k,y=b=>H-b*k;
  function scale(){
    const w=(W+margin*2)/zoom,h=(H+margin*2)/zoom;
    context().invalidate();svg.setAttribute('viewBox',[cx-w/2,cy-h/2,w,h].join(' '));
  }
  function point(u,v){
    const p=new DOMPoint(u,v).matrixTransform(svg.getScreenCTM().inverse());
    return {x:p.x/k,y:(H-p.y)/k};
  }
  function resize(factor,u,v){
    const old=zoom;zoom=Math.min(15,Math.max(1,zoom*factor));
    if(zoom===1){cx=W/2;cy=H/2}
    else if(u!=null){
      const a=point(u,v);cx+=(x(a.x)-cx)*(1-old/zoom);cy+=(y(a.y)-cy)*(1-old/zoom);
    }
    scale();
  }
  q('#flatFit').onclick=()=>resize(0);
  q('#flatPlus').onclick=()=>resize(1.35);
  q('#flatMinus').onclick=()=>resize(1/1.35);
  svg.onwheel=ev=>{ev.preventDefault();if(!pan&&!context().editor.dragging)resize(ev.deltaY>0?.84:1/.84,ev.clientX,ev.clientY)};
  svg.onpointerdown=ev=>{
    if(pan||context().editor.dragging)return;
    const node=ev.target.closest('[data-flat]');
    if(node&&ev.button===0)return;
    if(![0,1,2].includes(ev.button))return;
    ev.preventDefault();svg.setPointerCapture(ev.pointerId);
    pan={id:ev.pointerId,x:ev.clientX,y:ev.clientY,cx,cy,s:svg.getScreenCTM().a};
  };
  svg.oncontextmenu=ev=>ev.preventDefault();
  svg.onpointermove=ev=>{
    if(pan?.id!==ev.pointerId)return;
    cx=pan.cx-(ev.clientX-pan.x)/pan.s;cy=pan.cy-(ev.clientY-pan.y)/pan.s;scale();
  };
  svg.onlostpointercapture=()=>{pan=null};
  svg.ondblclick=ev=>{if(ev.target.closest('[data-flat]')&&!ev.ctrlKey&&!ev.metaKey)q('#focus3').click()};
  btn.onclick=()=>{
    shown=!shown;dlg.classList.toggle('splitOn',shown);
    btn.setAttribute('aria-pressed',String(shown));btn.textContent=shown?'关闭分屏':'二维分屏';
    refit();paint();
  };
  scale();
  function build(world,layout){
    prior=world;
    const step=Math.max(1,Math.ceil(Math.max(W,H)/k/50))*k;
    const font=Math.max(W,H)*.018;
    const paths=segments(layout).filter(t=>t.path?.length>1);
    svg.innerHTML=`<defs><pattern id="flatGrid" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><path d="M0 ${step}V0H${step}" fill="none" stroke="#cddbe2" stroke-width="2"/></pattern></defs>
      <rect width="${W}" height="${H}" fill="white"/><rect width="${W}" height="${H}" fill="url(#flatGrid)" stroke="#78919e" stroke-width="3"/>
      <g font-size="${font}" fill="#506979" text-anchor="middle"><text x="${W/2}" y="${-font*.55}">${state.length} m</text><text transform="translate(${-font*.62} ${H/2}) rotate(-90)">${state.width} m</text></g>
      ${facilityLayer(state,x,y,k)}
      ${paths.map(t=>`<polyline class="flatRoute" points="${t.path.map(p=>x(p.x)+','+y(p.y)).join(' ')}" fill="none" stroke="#6f8896" stroke-width="4" stroke-linejoin="round"/>`).join('')}
      ${world.units.map(({p,info},i)=>{
        const w=p.w*k,h=p.h*k,f=Math.min(w*.52,h*.58,font*1.35);
        return `<g data-flat="${i}"><title>${esc(p.name)}</title>
          <rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="5" fill="#eff6f7" stroke="#64818b" vector-effect="non-scaling-stroke"/>
          <rect x="${-w/2+2}" y="${-h/2+2}" width="${Math.max(0,w-4)}" height="${Math.max(0,h-4)}" fill="${info.color}" opacity=".38"/>
          <text font-size="${f}" text-anchor="middle" y="${f*.34}" fill="#183b4a" font-weight="700">${String(i+1).padStart(2,'0')}</text>
          <path d="M${-w*.26} ${h*.37}h${w*.52}" stroke="${info.color}" stroke-width="${h*.09}"/>
          ${p.locked?`<circle cx="${w*.34}" cy="${-h*.32}" r="${f*.14}" fill="#173646"/>`:''}</g>`;
      }).join('')}
      <g pointer-events="none" class="flatLinks">${relationsOf(layout.placements).map(()=>'<polyline fill="none" stroke="#8035a8" stroke-width="4" stroke-dasharray="11 7"/>').join('')}</g>
      ${branchSVG(paths,x,y)}<g pointer-events="none">${paths.map(()=>'<circle class="flatLoad" r="10" fill="#ec731b" stroke="white" stroke-width="3"/>').join('')}</g>
      <g class="flatGuides" stroke="#bd2873" stroke-dasharray="5 4" pointer-events="none"><line/><line/></g>`;
    units=[...svg.querySelectorAll('[data-flat]')];
    links=[...svg.querySelectorAll('.flatLinks polyline')];
    const dots=svg.querySelectorAll('.flatLoad');
    routes=[...svg.querySelectorAll('.flatRoute')].map((line,i)=>({line,dot:dots[i],extra:[],length:line.getTotalLength(),t:paths[i]}));
  }
  function paint(){
    if(!shown)return;
    const {world,pick,layout,editor,playback}=context();
    if(prior!==world)build(world,layout);
    const editing=dlg.classList.contains('editing3'),drag=editor.dragging;
    const pos=world.units.map(({node})=>[x(node.position.x),y(node.position.y)]);
    units.forEach((el,i)=>{
      el.setAttribute('transform','translate('+pos[i].join(' ')+')');
      const row=playback?.status(i);
      el.setAttribute('class',i===pick?(drag?.plan?.error?'flatBad':'flatChosen'):editing&&state.edit.selection.includes(i)?'flatMulti':'');
      el.children[1].style.fill=row?['#e5eaec','#a5efd0','#ffaea3'][row.mode]:'#eff6f7';
    });
    links.forEach((el,j)=>{
      el.style.display=editing&&state.edit.draw?'':'none';
      el.setAttribute('points',relationsOf(layout.placements)[j].ids.map(i=>pos[i].join(',')).join(' '));
    });
    routes.forEach(({line,dot,length,t,extra})=>{
      const positions=t.kind==='belt'?playback?.status(t.from)?.positions||[]:[];
      while(extra.length<positions.length-1){
        const m=dot.cloneNode();dot.parentNode.append(m);extra.push(m);
      }
      extra.forEach((m,k)=>{
        const f=positions[k+1];m.style.display=f==null||drag?.plan?'none':'';
        if(f!=null){const p=line.getPointAtLength(length*f);m.setAttribute('cx',p.x);m.setAttribute('cy',p.y)}
      });
      line.style.opacity=drag?.plan?'.18':'1';
      const current=t.freight?playback?.fleet[t.key]:['arm','belt','cart'].includes(t.kind)?playback?.status(t.from):null;const f=current?.travel;
      dot.style.display=f==null||drag?.plan?'none':'';
      if(f!=null){dot.setAttribute('fill',current.returning?'#247c91':'#ec731b');const v=current.branch;const p=v?{x:x(v.x),y:y(v.y)}:line.getPointAtLength(length*f);dot.setAttribute('cx',p.x);dot.setAttribute('cy',p.y)}
    });
    svg.querySelectorAll('.flatGuides line').forEach((el,i)=>{
      const guide=drag?.hints?.[i];el.style.display=guide?'':'none';if(!guide)return;
      const v=guide.value+guide.offset,h=guide.axis==='y';
      [h?0:x(v),h?y(v):0,h?W:x(v),h?y(v):H].forEach((n,j)=>el.setAttribute(['x1','y1','x2','y2'][j],n));
      el.setAttribute('vector-effect','non-scaling-stroke');
    });
    const u=world.units[pick],v=u.node.position;
    const info=(pick+1)+' · '+u.p.name+'　X '+ +v.x.toFixed(4)+'　Y '+ +v.y.toFixed(4)+' m';
    if(lastInfo!==info){q('.flatInfo').textContent=info;lastInfo=info}
  }
  function enableBox(choose){
    let box;
    const move=ev=>{
      if(!box||box.id!==ev.pointerId)return;
      const a=box.a,b=point(ev.clientX,ev.clientY);
      const left=Math.min(a.x,b.x),top=Math.max(a.y,b.y),w=Math.abs(a.x-b.x),h=Math.abs(a.y-b.y);
      [x(left),y(top),w*k,h*k].forEach((v,i)=>box.el.setAttribute(['x','y','width','height'][i],v));
      return context().layout.placements.flatMap((p,i)=>p.x>=left&&p.x<=left+w&&p.y<=top&&p.y>=top-h?[i]:[]);
    };
    function end(ev,cancel=false){
      if(!box||ev&&box.id!==ev.pointerId)return;
      const ids=cancel?null:move(ev),r=box;box=null;r.el.remove();
      if(svg.hasPointerCapture(r.id))svg.releasePointerCapture(r.id);
      if(ids)choose([...new Set([...(r.add?state.edit.selection:[]),...ids])]);
      else if(q('#box3').getAttribute('aria-pressed')==='true')q('#box3').click();
    }
    svg.addEventListener('pointerdown',ev=>{
      if(!dlg.classList.contains('editing3')||ev.button!==0||(!ev.shiftKey&&q('#box3').getAttribute('aria-pressed')!=='true'))return;
      ev.preventDefault();ev.stopImmediatePropagation();
      if(box||pan||context().editor.dragging)return;
      const el=document.createElementNS(svg.namespaceURI,'rect');el.setAttribute('class','flatBox');svg.append(el);
      svg.setPointerCapture(ev.pointerId);box={el,id:ev.pointerId,a:point(ev.clientX,ev.clientY),add:ev.ctrlKey||ev.metaKey};
    },true);
    svg.addEventListener('pointermove',move);
    svg.addEventListener('pointerup',ev=>end(ev));
    for(const type of ['lostpointercapture','pointercancel'])svg.addEventListener(type,ev=>end(ev,true));
    dlg.addEventListener('keydown',ev=>{
      if(!box)return;
      ev.preventDefault();ev.stopImmediatePropagation();if(ev.key==='Escape')end(null,true);
    },true);
    svg.addEventListener('wheel',ev=>{if(box){ev.stopImmediatePropagation();ev.preventDefault()}},{capture:true,passive:false});
  }
  return {paint,svg,point,enableBox};
}

