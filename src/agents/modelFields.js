export const counts={
  工作台:['料盒数',4,10],输送设备:['滚筒数',16,28],清洗设备:['喷淋组数',4,8],灌装设备:['灌装头数',5,8],
  封口设备:['旋盖头数',3,8],贴标设备:['卷筒数',4,8],包装设备:['封装架数',2,5],封闭机床:['主轴数',1,4],
  检测设备:['探头数',1,5],加热设备:['温区数',4,8],储罐:['罐体数',1,3],货架:['层数',3,6],
  通用箱体:['散热槽数',5,10],机械臂:['夹指数',2,5],成型设备:['工位数',1,3],抛光设备:['工位数',1,3],
  贴装设备:['贴装头数',3,6],锁付设备:['锁付头数',1,4]
};
export const types=Object.keys(counts);
export const special={
  成品缓存区:['货架',1.8],老化测试柜:['货架',2.2],滚压成型机:['成型设备',2.3],抛光机:['抛光设备',1.9],
  贴片机:['贴装设备',1.9],扭矩控制锁螺丝机:['锁付设备',1.7],防静电焊台:['工作台',1.8],
  'PCB 自动上板机':['输送设备',1.7],防静电备料台:['工作台',1.7],防静电插件工作台:['工作台',1.7]
};
export function attachModel(form,item,spec,library=false){
  const area=document.createElement('div');area.className='singleModel';
  area.innerHTML=`<div class="modelViewport"></div><div class="modelConfig">
    ${library?`<label>模型类别<select name="kind">${types.map(t=>`<option>${t}</option>`).join('')}</select></label>
    <label>设备高度（米）<input type="number" name="height" step="any" min=".001" max="1000" required></label>`:''}
    <label><span></span><input type="number" name="count" min="1" required></label>
    <small>拖动旋转 · 滚轮缩放<br><output></output></small></div>`;
  (form.querySelector('.specFields')||form.querySelector('.devFields')).after(area);
  const el=form.elements,host=area.firstChild;
  if(library){el.kind.value=spec.kind;el.height.value=spec.height}
  let view,frame,dead=false;
  function configure(initial){
    const [label,count,max]=counts[el.kind.value];
    const fixed=!item.custom&&((item.name==='数控车床'&&el.kind.value==='封闭机床')||(item.name.endsWith('包装台')&&el.kind.value==='包装设备'));
    el.count.parentElement.hidden=fixed;
    el.count.previousElementSibling.textContent=label+'（1–'+max+'）';
    el.count.max=max;el.count.value=initial?spec.count:count;
  }
  configure(true);
  function update(){
    const w=library?+el.w.value:item.w,d=library?+el.h.value:item.h,height=+el.height.value;
    const valid=w>0&&d>0&&height>0&&height<=1000&&el.count.validity.valid;
    area.querySelector('output').textContent=valid?[w,d,height].join(' × ')+' m':'请检查尺寸和数量';
    if(!view||!valid)return;
    view.draw(item,{...spec,height,kind:el.kind.value,count:+el.count.value,color:(library?el.c:el.color).value,material:el.material?.value||spec.material},w,d);
  }
  function change(e){
    if(e.target===el.kind)configure(false);
    cancelAnimationFrame(frame);frame=requestAnimationFrame(update);
  }
  const dlg=form.closest('dialog');
  function dispose(){
    dead=true;cancelAnimationFrame(frame);view?.dispose();form.removeEventListener('input',change);
    dlg.removeEventListener('close',dispose);
  }
  dlg.addEventListener('close',dispose);form.addEventListener('input',change);
  update();
  import('./singleModel.js').then(({preview})=>{
    if(dead||!area.isConnected)return;
    view=preview(host);update();
  }).catch(err=>{console.warn(err);host.textContent='无法显示单机预览，仍可填写参数。'});
  return dispose;
}
