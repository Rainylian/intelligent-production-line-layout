// Schematic top views. All marks stay inside the measured footprint.
export function machineView(p,i,x,y,k){
  if(p.shelf){
    const a=p.angle||0,inner={...p,shelf:null,[a%180?'w':'h']:p.shelf.depth};
    const w=p.shelf.pitch*k;
    const slots=p.shelf.bays.map(b=>'<rect x="'+(b.x*k-w/2+1)+'" y="'+(-b.y*k-.25*k+1)+'" width="'+Math.max(1,w-2)+'" height="'+Math.max(1,.5*k-2)+'" rx="2" fill="#ffdf98" stroke="#ad660d" stroke-width="2"/>').join('');
    return machineView(inner,i,x,y,k)+'<g data-rack-slots="'+p.shelf.count+'" transform="translate('+x+' '+y+') rotate('+a+')"><title>实体缓存 '+p.shelf.count+' 件</title>'+slots+'</g>';
  }
  if(p.qty>1){
    const swap=(p.angle||0)%180!==0;
    const pitch=((swap?p.w:p.h)-p.unitH)*k/(p.qty-1);
    return Array.from({length:p.qty},(_,j)=>{
      const offset=(j-(p.qty-1)/2)*pitch;
      return machineView({...p,qty:1,[swap?'w':'h']:p.unitH},i,x+(swap?offset:0),y+(swap?0:offset),k);
    }).join('');
  }
  const name=(p.step||'')+' '+p.name;
  const icons=[
    [/灌装|混合|搅拌|配料|储罐/,'M18 25a19 19 0 1 0 38 0a19 19 0 1 0-38 0M37 12v26M24 25h26M56 25h12V10h18v30H68V25M72 19h10M72 26h10M72 33h10'],
    [/清洗|漂洗|水洗/,'M10 8H90V42H10Z M16 18q8-8 16 0t16 0t16 0t16 0M16 30q8-8 16 0t16 0t16 0t16 0'],
    [/检测|测量|检验|质检|测试/,'M12 8h76v34H12Z M20 9v32M78 9v32M21 18h56M49 18v8m-7 6a7 7 0 1 0 14 0a7 7 0 1 0-14 0'],
    [/封口|旋盖|压装|冲压/,'M10 9H90V41H10Z M16 25H34M66 25H84M35 25a15 15 0 1 0 30 0a15 15 0 1 0-30 0M44 25a6 6 0 1 0 12 0a6 6 0 1 0-12 0'],
    [/贴标|喷码|印刷/,'M10 13H90M10 37H90M15 25a10 10 0 1 0 20 0a10 10 0 1 0-20 0M65 25a10 10 0 1 0 20 0a10 10 0 1 0-20 0M42 7h16v36H42Z'],
    [/车床|数控|加工|切割|磨削/,'M9 9h82v32H9Z M15 14h14v22H15ZM29 25h43M72 17h12v16H72ZM43 9v14h12V9M37 35h26'],
    [/包装|装箱|分拣|码垛|缓存|仓储/,'M9 8H91V42H9ZM16 14h28v22H16ZM56 14h28v22H56ZM30 14v22M70 14v22'],
    [/上料|供料|输送|下料/,'M9 8H91V42H9ZM18 10v30M31 10v30M44 10v30M57 10v30M70 10v30M83 10v30'],
    [/窑|干燥|热|烘/,'M9 8H91V42H9ZM17 25l8-10 10 20 10-20 10 20 10-20 10 20 8-10']
  ];
  const d=icons.find(([re])=>re.test(name))?.[1]||'M10 8H90V42H10ZM17 15h43v20H17ZM68 16h15M68 25h15M68 34h15';
  const w=p.w*k,h=p.h*k,a=p.angle||0,vertical=a%180!==0;
  const font=Math.min(h*.34,w/(p.locked?3:1.65),29*k/48);
  return `<g class="machineArt" transform="translate(${x} ${y})" pointer-events="none">
   <g transform="translate(0 ${-h*.16}) rotate(${a}) scale(${(vertical?h*.58:w*.94)/100} ${(vertical?w*.94:h*.58)/50}) translate(-50 -25)">
    <path d="${d}" fill="#ffffff" fill-opacity=".63" stroke="#234658" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
   </g>
   <path transform="rotate(${a}) scale(${vertical?h:w} ${vertical?w:h})" d="M-.46 -.35V-.46H-.26" fill="none" stroke="${p.c}" stroke-width=".06"/>
   <text y="${h*.27}" dominant-baseline="central" text-anchor="middle" fill="#163349" style="font-size:${font}px;font-weight:800">${p.locked?'◆ ':''}${String(i+1).padStart(2,'0')}</text>
  </g>`;
}

export function mapNavigation(map,e){
  const pane=map.parentElement, frame=pane.parentElement, box=map.viewBox.baseVal;
  const bar=frame.closest('.bench').querySelector('.mapTools');
  const zoom=bar.querySelector('#zoom');
  const controls=document.createElement('div');
  controls.className='mapScale';
  controls.innerHTML='<button aria-label="缩小画布">−</button><output></output><button aria-label="放大画布">＋</button>';
  bar.insertBefore(controls,zoom);
  const [minus,plus]=controls.querySelectorAll('button');
  const fit=()=>Math.min(pane.clientWidth/box.width,pane.clientHeight/box.height);
  let level=e.full?(e.factor||Math.min(6,Math.max(1.5,1/fit()))):1;
  function size(){
    const unit=fit()*level;
    map.style.width=box.width*unit+'px';map.style.height=box.height*unit+'px';
    controls.querySelector('output').textContent=Math.round(level*100)+'%';
    minus.disabled=level<=1;plus.disabled=level>=6;
    zoom.textContent=level===1?'放大查看':'适应画布';
    frame.classList.toggle('fit-map',level===1);
    pane.classList.toggle('pannable',level>1);
    if(level===1)map.style.width=map.style.height='100%';
  }
  function change(next,ev){
    const r=pane.getBoundingClientRect(), cx=ev?.clientX??r.left+pane.clientWidth/2,cy=ev?.clientY??r.top+pane.clientHeight/2;
    const pt=new DOMPoint(cx,cy).matrixTransform(map.getScreenCTM().inverse());
    level=e.factor=Math.max(1,Math.min(6,next));e.full=level>1;size();
    const dest=pt.matrixTransform(map.getScreenCTM());
    pane.scrollBy(dest.x-cx,dest.y-cy);
  }
  size();
  plus.onclick=()=>change(level*1.25);minus.onclick=()=>change(level/1.25);
  zoom.onclick=()=>change(level>1?1:2);
  pane.title='按住 Shift 滚动缩放，放大后拖动空白处平移';controls.title=pane.title;
  pane.onwheel=ev=>{if(ev.shiftKey){ev.preventDefault();change(level*((ev.deltaY||ev.deltaX)>0 ? .8 : 1.25),ev)}};
  map.onpointerdown=ev=>{
    if(level===1||ev.button!==0||ev.target.closest('[data-station]'))return;
    ev.preventDefault();map.setPointerCapture(ev.pointerId);
    const x=pane.scrollLeft+ev.clientX,y=pane.scrollTop+ev.clientY;
    map.onpointermove=v=>{if(map.hasPointerCapture(v.pointerId))pane.scrollTo(x-v.clientX,y-v.clientY)};
    map.onlostpointercapture=()=>{map.onpointermove=null};
  };
}

