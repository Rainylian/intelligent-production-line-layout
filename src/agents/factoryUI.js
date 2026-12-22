export function factoryUI(dlg,{pause,resize,fit,dragging}){
  const q=s=>dlg.querySelector(s),side=q('.facSide'),bar=q('.facBar'),stage=q('.facStage');
  const nav=document.createElement('div');nav.className='factoryTasks';nav.setAttribute('role','group');nav.setAttribute('aria-label','三维工具');
  bar.before(nav);
  const mode=q('#mode3'),dim=q('#dim3'),edit=mode.onclick,measure=dim.onclick;
  const create=(id,text)=>{
    const b=document.createElement('button');b.id=id;b.textContent=text;nav.append(b);return b;
  };
  const view=create('viewTask','查看');
  nav.append(mode,dim);
  const run=create('runTask','仿真'),check=create('checkTask','检查');
  const buttons={view,edit:mode,measure:dim,run,check};
  const spacer=document.createElement('span');spacer.className='taskSpace';nav.append(spacer,q('#split3'));
  const toggle=create('sideTask','收起属性'),sideHead=document.createElement('div');
  sideHead.className='sideHead';sideHead.textContent='工位属性';
  const hide=document.createElement('button');hide.textContent='收起';hide.setAttribute('aria-label','收起侧栏');sideHead.append(hide);
  const checks=[q('#space3'),q('#dynamic3')];
  const station=q('#facPick'),details=q('#facDetails'),actions=q('.facEdit'),switches=q('.facSwitch');
  const hallTitle=q('.facSide h3'),data=q('.facData'),hall=q('#editHall3');
  const info=document.createElement('section');info.className='stationInfo';
  info.append(station,actions,details);
  const building=document.createElement('section');building.className='hallInfo';
  building.append(hallTitle,data,hall);
  const checking=document.createElement('section');checking.className='checkingInfo';checking.append(...checks);
  side.replaceChildren(sideHead,info,building,checking,q('.facNote'));
  bar.append(switches);
  const projection=q('#projection');
  projection.title='透视会显示远近大小差异，正交适合核对尺寸';
  projection.setAttribute('aria-label','视图投影方式');
  const hint=q('.facHint');
  const pinLabel=document.createElement('label');
  pinLabel.innerHTML='<input type="checkbox" id="keepDims">编辑时保留标注';
  q('.dimBar>div').append(pinLabel);
  const pin=q('#keepDims');
  pin.onchange=()=>{if(task==='edit'&&!pin.checked){measure();dim.setAttribute('aria-pressed','false');resize()}};

  const tips={
    view:'拖动旋转 · 右键平移 · 滚轮缩放 · 双击设备聚焦 · Home 恢复全景',
    edit:'拖动设备移动，拖动空白处旋转。按 Alt 暂停吸附，按 Esc 取消拖动。',
    measure:'选择设备查看尺寸。测量两台设备的间距时，先固定参照工位，再点另一台。',
    run:'先点「前进 60 秒」试跑，再点「效率分析与搬运设置」查看哪一步最慢。',
    check:'点检查结果中的「定位」查看问题位置。动态检查记录来自本次三维仿真。'
  };
  const narrow=()=>window.matchMedia('(max-width:900px)').matches;
  const setSide=(open,focus=false)=>{
    dlg.classList.toggle('foldSide',!open);
    toggle.textContent=open?'收起属性':'展开属性';toggle.setAttribute('aria-expanded',String(open));
    if(open&&focus&&narrow())side.scrollIntoView({block:'start'});
    resize();
  };
  toggle.onclick=()=>setSide(dlg.classList.contains('foldSide'),true);
  hide.onclick=()=>{setSide(false);toggle.focus({preventScroll:true})};
  const count=()=>{
    const n=q('#space3').querySelectorAll('article').length+q('.dynamicList').children.length;
    check.textContent=n?'检查 '+n:'检查';check.classList.toggle('attention',n>0);
  };
  const observer=new MutationObserver(count);
  for(const el of checks)observer.observe(el,{childList:true,subtree:true});
  count();
  let task='view';
  function switchTask(next){
    if(dragging())return;
    if(next!=='run')pause();
    if((next==='edit')!==dlg.classList.contains('editing3'))edit();
    const showDims=next==='measure'||(next==='edit'&&pin.checked);
    if(showDims===q('.dimBar').hidden)measure();
    task=next;dlg.dataset.task=next;
    mode.textContent='编辑';dim.textContent='测量';
    for(const [id,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(id===next));
    hint.textContent=tips[next];
    sideHead.firstChild.textContent=next==='check'?'检查结果':next==='run'?'运行与检查':'工位属性';
    if(next==='check'||next==='run'){
      sideHead.after(checking);
      if(next==='check'){
        if(!checks.some(el=>el.open&&!el.hidden))checks[0].open=true;
        setSide(true,true);
      }
    }else sideHead.after(info,building);
    side.scrollTop=0;
    stage.scrollTop=0;resize();
  }
  for(const [key,b] of Object.entries(buttons))b.onclick=()=>switchTask(key===task?'view':key);
  const camera=create('cameraTask','视角');toggle.before(camera);
  camera.onclick=()=>{const on=dlg.classList.toggle('cameraOpen');camera.setAttribute('aria-expanded',String(on))};
  bar.addEventListener('click',ev=>{if(ev.target.closest('button')&&narrow()){dlg.classList.remove('cameraOpen');camera.setAttribute('aria-expanded','false')}});
  switchTask('view');setSide(!narrow());
  const dual=q('.dualView'),handle=document.createElement('div');
  handle.className='splitHandle';handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-label','调整二维和三维窗口比例');
  handle.title='拖动调整分屏比例，双击恢复';handle.setAttribute('aria-valuemin','28');handle.setAttribute('aria-valuemax','70');
  q('.flatPane').after(handle);
  let tracking=null,ratio=44;
  const vertical=()=>getComputedStyle(dual).flexDirection==='column';
  function setRatio(v){
    ratio=Math.max(28,Math.min(70,Math.round(v)));
    dual.style.setProperty('--flatSize',ratio+'%');handle.setAttribute('aria-valuenow',String(ratio));
    resize();
  }
  const onSize=new ResizeObserver(()=>handle.setAttribute('aria-orientation',vertical()?'horizontal':'vertical'));onSize.observe(dual);
  setRatio(44);
  handle.onpointerdown=ev=>{if(ev.button!==0)return;ev.preventDefault();handle.setPointerCapture(ev.pointerId);tracking=ev.pointerId};
  handle.onpointermove=ev=>{
    if(tracking!==ev.pointerId)return;
    const r=dual.getBoundingClientRect();
    setRatio(100*(vertical()?(ev.clientY-r.top)/r.height:(ev.clientX-r.left)/r.width));
  };
  handle.onlostpointercapture=()=>{tracking=null};
  handle.ondblclick=()=>{setRatio(44);fit()};
  handle.onkeydown=ev=>{
    if(!['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Home'].includes(ev.key))return;
    ev.preventDefault();ev.stopPropagation();
    setRatio(ev.key==='Home'?44:ratio+(['ArrowLeft','ArrowUp'].includes(ev.key)?-3:3));
  };
  dlg.addEventListener('close',()=>{observer.disconnect();onSize.disconnect()},{once:true});
}

