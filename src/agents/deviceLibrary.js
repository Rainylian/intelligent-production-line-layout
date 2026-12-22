import {machineSpec,validateSpec} from './spatial.js';
import {attachModel} from './modelFields.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
const inventoryKey='lineflow.equipment.1';
export function parseDevice(item){
  const {id,name,step,w,h,c,cycle,cost}=item;
  if(!/^custom-[a-f0-9-]{36}$/.test(id)||typeof name!=='string'||!name.trim()||typeof step!=='string'||!step.trim()||
    ![w,h].every(v=>Number.isFinite(v)&&v>0)||![cycle,cost].every(v=>v==null||Number.isFinite(v)&&v>=0)||!/^#[0-9a-f]{6}$/i.test(c))throw Error('设备数据无效');
  return {id,name,step,w,h,c,cycle,cost,custom:true,func:step,...(item.spatial?{spatial:validateSpec(item.spatial,false)}:{})};
}
function inventory(){
  try{return JSON.parse(localStorage.getItem(inventoryKey)||'[]').map(parseDevice)}catch{return []}
}
export function deviceTools(app,s,changed){
  const line=s.lines[s.active];
  const btn=document.createElement('button');btn.id='devices';btn.className='primary';btn.textContent='自定义设备库';
  app.querySelector('#add-process').closest('.panel').querySelector('.panel-head').append(btn);
  const dlg=document.createElement('dialog');dlg.className='deviceDlg';app.append(dlg);
  const q=a=>dlg.querySelector(a);
  let cleanup;
  function open(editId){
    cleanup?.();
    const db=inventory();
    const items=[...db];
    for(const l of s.lines)for(const m of l.equipment)if(m.custom&&!items.some(y=>y.id===m.id))items.push(m);
    const m=items.find(x=>x.id===editId);
    dlg.innerHTML=`<div class="panel-head"><h3>自定义设备库</h3><button id="exitDB" class="soft">关闭</button></div>
      <p>当前产线 · ${esc(line.title)}。选择“加入工序”会把设备和工序一起添加到末尾。只想替换现有设备时，选择“加入可选设备”。</p>
      <form id="deviceForm"><div class="devFields">
      <label>设备名称<input name="name" maxlength="45" required value="${esc(m?.name||'')}" placeholder="例如 二次灌装机"></label>
      <label>可执行工序<input name="step" maxlength="48" required value="${esc(m?.step||'')}" list="operations" placeholder="例如 定量灌装"><datalist id="operations">${line.steps.map(v=>`<option value="${esc(v)}"></option>`).join('')}</datalist></label>
      ${[['w','长（米）',2],['h','宽（米）',1.5],['cycle','节拍（秒/件）',''],['cost','单价（元）','']].map(([key,title,val])=>`<label>${title}<input name="${key}" type="number" step="any" min="${key==='cost'?0:.001}" ${val!==''?'required':''} value="${m?.[key]??val}" placeholder="选填"></label>`).join('')}
      <label>标识色<input name="c" type="color" value="${m?.c||'#098574'}"></label>
      <button class="primary" type="submit">${m?'保存为新版设备':'创建设备'}</button></div>
      <small>尺寸参与布局检查。节拍用于理论产能估算，单价用于设备预算。编辑会创建新版本，已使用的设备保持原参数。</small></form><p role="alert" id="deviceError"></p>
      ${items.map((v,i)=>`<div class="devItem"><b style="border-left:5px solid ${v.c};padding-left:8px">${esc(v.name)} · ${esc(v.step)}</b>
      <small>${v.w} × ${v.h} m · 节拍 ${v.cycle??'未填'} · 单价 ${v.cost??'未填'}${i>=db.length?' · 项目设备':''}</small>
      <div class="edbar"><button data-use="${i}">加入工序</button><button data-option="${i}" ${line.equipment.some(e=>e.id===v.id)?'disabled':''}>加入可选设备</button><button data-edit="${i}">编辑副本</button>
      ${i<db.length?`<button data-forget="${i}">移出本机库</button>`:`<button data-store="${i}">存入本机库</button>`}</div></div>`).join('')||'<p>暂无设备，请先填写上方参数。</p>'}`;
    const item=m||{custom:true,name:'通用箱体',c:'#098574'};
    const spec=machineSpec(item);
    cleanup=attachModel(q('#deviceForm'),item,spec,true);
    function store(next){
      try{localStorage.setItem(inventoryKey,JSON.stringify(next));open()}
      catch{q('#deviceError').textContent='无法保存到本机，请检查浏览器存储空间。'}
    }
    q('#exitDB').onclick=()=>dlg.close();
    q('#deviceForm').onsubmit=ev=>{
      ev.preventDefault();
      const v=Object.fromEntries(new FormData(ev.target));
      try{store([parseDevice({...v,spatial:{...spec,example:false,motion:spec.kind===v.kind?spec.motion:({机械臂:"旋转",输送设备:"输送",检测设备:"检测",清洗设备:"清洗",灌装设备:"灌装",贴标设备:"贴标",封口设备:"旋转",包装设备:"包装",加热设备:"加热"}[v.kind]||"加工"),kind:v.kind,count:+v.count,color:v.c,height:+v.height,inlet:Math.min(spec.inlet,+v.height),outlet:Math.min(spec.outlet,+v.height)},id:'custom-'+crypto.randomUUID(),name:v.name.trim(),step:v.step.trim(),w:+v.w,h:+v.h,cost:v.cost===''?null:+v.cost,cycle:v.cycle===''?null:+v.cycle}),...db])}
      catch{q('#deviceError').textContent='请填写名称、工序和有效的正数尺寸。'}
    };
    dlg.querySelectorAll('[data-use],[data-option]').forEach(b=>b.onclick=()=>{
      const item=items[+(b.dataset.use??b.dataset.option)];
      if(b.dataset.use!=null&&s.ran&&!confirm('添加工序后需要重新生成布局，是否继续？'))return;
      if(!line.equipment.some(v=>v.id===item.id))line.equipment.push({...item});
      if(b.dataset.use!=null){line.steps.push(item.step);line.machines.push(item.id);line.reviews={}}
      dlg.close();if(b.dataset.use!=null)changed();else changed(true);
    });
    dlg.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>open(items[b.dataset.edit].id));
    dlg.querySelectorAll('[data-store]').forEach(b=>b.onclick=()=>store([items[b.dataset.store],...db]));
    dlg.querySelectorAll('[data-forget]').forEach(b=>b.onclick=()=>{if(confirm('从本机设备库移除？项目中已引用的设备会保留。'))store(db.filter((_,i)=>i!==+b.dataset.forget))});
    if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
  }
  btn.onclick=()=>open();
}




