import {esc} from './shared.js?v=18.76-ui.20261219';
import {analyzeDemand} from './requirementsAgent.js?v=18.76-ui.20261219';

export function guideSteps(app,s){
  const q=x=>app.querySelector(x),nav=q('.stages');
  app.classList.add('studio');
  app.dataset.page=s.stage;
  nav.setAttribute('aria-label','设计步骤');
  nav.querySelectorAll('[data-stage]').forEach(b=>b.setAttribute('aria-label',b.querySelector('span').textContent));
  const terms={
    0:'工序是生产中的一个步骤，工位是完成这一步的设备位置。分析结果来自所选模板和描述中的关键词，勾选识别出的数值后点击分析，在第 3 步复核尺寸。',
    1:'每台设备对应一个工位。节拍表示完成一件产品需要的时间。只做布局时，可以跳过节拍和预算。',
    2:'间距是相邻设备外框之间要留出的距离。通道宽度是搬运时需要的通行空间。未设置出入口时，只检查工位之间的路线。',
    4:'按 Ctrl 点选多台设备，或按 Shift 从空白处框选。左侧“多选与约束”可对齐、等距排列或固定位置关系。蓝点是进料位置，橙点是出料位置。设备占地只计算设备本身，布局范围还包含设备之间的空隙。通过检查后可播放生产仿真。',
    5:'评分越高，方案越符合你设置的偏好。各方案使用同一批设备，设备购置费不随摆放位置改变，搬运路线会影响仿真产出。保存版本供本机回看，导出项目可换电脑继续编辑。'
  };
  q('#tips').insertAdjacentHTML('beforeend','<div>'+terms[s.stage]+'</div>');
  if(s.stage===4){
    if(!s.ran)q('#freeStart').insertAdjacentHTML('beforebegin','<p class="routeHint">初次使用可直接生成方案，再拖动设备调整。想自己摆放每台设备，可选“从空白厂房设计”。</p>');
    return;
  }
  q('.top').insertBefore(q('main > .projectBar'),q('.top-status'));
  const actions=q('.stage-content > .nav-actions');
  nav.append(actions);
  const jump=(label,selector)=>{
    const b=document.createElement('button');b.className='soft guideJump';b.textContent=label;
    b.onclick=()=>{
      const item=q(selector);
      if(!item)return;
      item.scrollIntoView({block:'center'});
      if(!item.matches('input,textarea,button,select'))item.tabIndex=-1;
      item.focus({preventScroll:true});
    };
    actions.prepend(b);return b;
  };
  if(s.stage===0){
    actions.querySelector('span')?.remove();
    const preview=q('.placeholder');
    if(preview){
      const steps=analyzeDemand(s.product,s.request).steps;
      preview.outerHTML=`<p class="templateLead">所选模板有 ${steps.length} 道工序，分析后可在下一步调整。</p><ol class="flowPreview">${steps.map(t=>'<li>'+esc(t)+'</li>').join('')}</ol><p class="routeHint">可直接使用预填示例。第二条产线在下一步添加，厂房尺寸可在第 3 步复核。</p>`;
    }
    const advise=()=>{
      q('#analyze').textContent=s.analyzed?'重新分析需求':'分析需求';
      q('#analyze').className=s.analyzed?'soft':'primary';
      q('#next').hidden=!s.analyzed;
    };
    q('#request').addEventListener('input',advise);advise();
    if(s.analyzed)q('#request').addEventListener('input',()=>{
      const result=q('.cols > section:last-child');
      result.innerHTML='<h3>需求已修改</h3><p>请重新分析，更新建议工序后再继续。</p>';
    },{once:true});
  }
  if(s.stage===1){
    q('#lineName').closest('section').classList.add('manageLines');
    if(q('#confirm-equip').disabled)jump('查看待处理项','.pc');
    const extras=document.createElement('div');extras.className='optionalTools';
    const mapping=q('#devices').closest('section');
    mapping.after(extras);
    extras.innerHTML='<h3>产能与费用 <small>调整台数后需重新布局</small></h3>';
    extras.append(q('.capSummary'),q('.investBox'));
    jump('产能与费用','.optionalTools');
  }
  if(s.stage===2){
    const issue=jump('查看填写问题','#zone-preview .warning');
    const sync=()=>{issue.hidden=!q('#save-constraints').disabled};
    sync();q('.stage-content').addEventListener('input',sync);q('.stage-content').addEventListener('change',sync);
  }
  if(s.stage===5){
    q('.stage-content > footer').before(q('#restart'));
    if(q('#memo'))jump('前往保存区 ↓','#memo').className='primary guideJump';
    else jump('查看未通过原因','.warning');
  }
}

