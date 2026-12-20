// View preferences are local to this browser session, not part of a layout.
const tips={
  0:'选一种产线，写下产品和要求，核对识别出的参数后点「分析需求」。想先试用，可以保留示例文字。',
  1:'先确认每道工序由哪台设备完成。需要多条线时点「新增产线」。产能和费用可以稍后填写。',
  2:'填入厂房长宽和设备间距。需要避开柱子或预留通道时，再添加设施。厂房尺寸用米，安装偏差用毫米。',
  4:'先选一个布局方案。点设备修改位置，点「搬运」设置它如何把产品送到下一台。',
  5:'先看方案是否通过检查，再比较分数。用快速定位按钮查看安全复核、日目标、瓶颈和车队。'
};
let simple=true;
try{simple=sessionStorage.getItem('lineflow.simple')!=='false'}catch{}
export function workflowUI(app,s){
  const q=sel=>app.querySelector(sel);
  const button=document.createElement('button');
  button.id='simpleUI';button.className='soft';
  q('#help').before(button);
  const tip=document.createElement('div');tip.className='workflowTip';
  tip.textContent=s.stage===4&&!s.ran?'点「生成布局」让系统先排一版，或从空白厂房开始摆放设备。':tips[s.stage];
  const bench=q('.bench');
  if(bench){
    const pane=q('.editFields'),rail=q('.railEdit'),e=s.edit;
    const tabs=document.createElement('div');tabs.className='taskTabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','设备与检查');
    const l=s.layouts[s.picked],errors=l.violations.length;
    tabs.innerHTML=`<button data-pane="position">位置</button><button data-pane="route">搬运</button><button data-pane="issues">检查${errors?' · '+errors:''}</button>`;
    rail.querySelector('.benchHead').after(tabs);
    const audit=q('.audit'),links=q('.linkbox'),detail=q('.routesBox');
    const coords=q('#posx').closest('.edbar');
    const note=q('.ed > small'),report=q('#runReport');
    const desc=document.createElement('p');desc.className='fieldGuide';coords.before(desc);
    const activate=key=>{
      e.propertyPane=key;
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.pane===key));
      for(const [el,show] of [[coords,key==='position'],[note,key==='position'],[links,key==='route'],[detail,key==='route'],[audit,key==='issues'],[report,key==='issues']]){
        if(el)el.classList.toggle('taskHidden',!show);
      }
      if(key==='issues')audit.open=true;
      desc.textContent={position:'拖动图中设备，或填写设备中心的坐标。X 向右增加，Y 向上增加。',route:'先选送出物料的设备，再设置从哪边送出、怎样送到下一台。',issues:'红色问题需要修正。点工位编号定位设备，黄色提示请按实际情况核对。'}[key];
      pane.scrollTop=0;
    };
    for(const b of tabs.children)b.onclick=()=>activate(b.dataset.pane);
    q('#showChecks').onclick=()=>{activate('issues');rail.scrollIntoView({block:'nearest'})};
    if(report&&e.seenReport!==report.textContent){e.seenReport=report.textContent;e.propertyPane='issues'}
    if(e.taskLayout!==s.picked){e.taskLayout=s.picked;e.propertyPane=errors?'issues':'position'}
    activate(e.propertyPane||(errors?'issues':'position'));
    tip.textContent='可切换方案，拖动设备试排。调整位置后先看「检查」，再进入三维预览或运行仿真。';
    q('#tips').append(tip);
    const railHead=rail.querySelector('.benchHead');
    railHead.firstChild.textContent='当前工位 ';
    const controls=document.createElement('button');controls.className='soft moreTools';
    controls.textContent='更多操作';q('.mapTools').append(controls);
    if(e.moreTools||e.group){
      bench.classList.add('expandTools');controls.textContent='收起操作';
    }
    controls.setAttribute('aria-expanded',String(bench.classList.contains('expandTools')));
    controls.onclick=()=>{
      const expanded=e.moreTools=bench.classList.toggle('expandTools');
      controls.setAttribute('aria-expanded',String(expanded));controls.textContent=expanded?'收起操作':'更多操作';
    };
  }else{
    q('#tips').after(tip);
  }
  const apply=()=>{
    app.classList.toggle('simpleUI',simple);
    button.textContent=simple?'简洁模式':'完整模式';
    button.setAttribute('aria-pressed',String(simple));button.title=simple?'点击展开全部工具和参数':'点击精简常用操作并显示提示';
  };
  button.onclick=()=>{simple=!simple;apply();try{sessionStorage.setItem('lineflow.simple',String(simple))}catch{}};apply();
}


