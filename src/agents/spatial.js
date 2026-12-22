import {clearRuns} from './records.js';
import {combineChecks} from './layoutChecks.js';
import {scoreLayouts} from './layoutGenerationAgent.js?v=18.76-ui.20261219';
import {checkSpace} from './clearance.js';
import {esc} from './shared.js?v=18.76-ui.20261219';

import {types,counts,attachModel} from './modelFields.js';
import {metals,motions,machineSpec,hallDefaults} from './machineSpec.js';
export {machineSpec,hallDefaults};
const hallFields=[['clear','厂房净高'],['wall','墙体高度'],['thickness','墙体厚度'],['column','立柱高度'],['door','出入口高度'],['floor','地面材质',['浅灰地坪','青灰环氧','暖灰混凝土']]];
const deviceFields=[['height','设备高度'],['z','底面离地'],['inlet','进料口高度'],['outlet','出料口高度'],['kind','模型类别',types],['material','主体材质',metals],['color','标识色','color'],['motion','动作类别（静止可关闭）',motions]];
export function validateSpec(data,hall){
  const result={example:data.example===true};
  for(const [k,label,options] of hall?hallFields:deviceFields){
    const v=data[k];
    const ok=options==='color'?typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v):options?options.includes(v):
      Number.isFinite(v)&&v>=0&&v<=1000&&(v>0||['z','inlet','outlet'].includes(k));
    if(!ok)throw Error('请检查'+label+'。尺寸须为正数且不超过 1000 米。');
    result[k]=v;
  }
  if(hall&&result.door>result.wall)throw Error('出入口高度不能超过墙高。');
  if(!hall&&Math.max(result.inlet,result.outlet)>result.height)throw Error('进出料口以设备底面为起点，高度不能超过设备高度。');
  if(!hall){
    const [label,initial,max]=counts[result.kind];
    result.count=data.count??initial;
    if(!Number.isInteger(result.count)||result.count<1||result.count>max)throw Error(label+'须为 1 至 '+max+' 的整数。');
  }
  return result;
}
export function loadSpatial(line,items=[]){
  if(!Array.isArray(items))throw Error('三维参数格式不正确');
  for(const {id,spec} of items){
    const m=line.equipment.find(v=>v.id===id);if(!m)throw Error('未找到设备');
    m.spatial=validateSpec(spec,false);
  }
}
export const loadHall=data=>data==null?{...hallDefaults}:validateSpec(data,true);
export function editSpec(app,state,m,save,updated){
  const dlg=document.createElement('dialog'),fields=m?deviceFields:hallFields;
  dlg.className='specDialog';
  const val=m?machineSpec(m):state.hall||hallDefaults;
  dlg.innerHTML=`<form><h3>${m?esc(m.name)+' · 三维参数':'厂房三维参数'}</h3>
    <p>尺寸单位为米。${m?'进出料口高度从设备底面量起。同线同型号共用参数，不改本机设备库。':'墙体沿厂房边界向外扩展，立柱与出入口取自平面图。'} 默认值为教学示例。</p>
    <div class="specFields">${fields.map(([k,label,o])=>`<label>${label}${o&&o!=='color'?`<select name="${k}">${o.map(v=>`<option ${v===val[k]?'selected':''}>${v}</option>`).join('')}</select>`:`<input required type="${o||'number'}" step="any" name="${k}" value="${esc(val[k])}">`}</label>`).join('')}</div>
    <div role="alert"></div><footer><button type="button" class="soft">取消</button><button class="primary">应用参数</button></footer></form>`;
  app.append(dlg);dlg.onclose=()=>dlg.remove();dlg.querySelector('button').onclick=()=>dlg.close();
  dlg.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const data=Object.fromEntries(new FormData(e.target));for(const [k,,o] of fields)if(!o)data[k]=Number(data[k]);
    if(m)data.count=+data.count;
    let spec;try{spec=validateSpec(data,!m)}catch(err){dlg.querySelector('[role=alert]').textContent=err.message;return}
    if(m)m.spatial=spec;else state.hall=spec;
    if(state.ran&&state.layouts?.length){
      for(const [i,l] of state.layouts.entries()){
        combineChecks(state,l);
        clearRuns(l);delete l.optimization;
        const history=state.edit?.history?.[i];if(history)history.reports=new WeakMap();
      }
      scoreLayouts(state.layouts,state.flow,state);
    }
    state.saved=false;save();dlg.close();updated();
  };
  if(m)attachModel(dlg.querySelector("form"),m,val);
  dlg.showModal();
}
export function spatialTools(app,state,save,render){
  const button=(label,handler)=>{
    const b=document.createElement('button');b.className='soft';b.textContent=label;b.onclick=handler;return b;
  };
  if(state.stage===1){
    const line=state.lines[state.active];
    app.querySelectorAll('[data-map]').forEach((el,i)=>{
      const m=line.equipment.find(v=>v.id===line.machines[i]);
      const update=()=>{const spec=machineSpec(m);b.textContent='三维 · 高 '+spec.height+' m'+(spec.example?'（示例）':'')};
      const b=button('',()=>editSpec(app,state,m,save,update));b.classList.add('modelEdit');update();
      el.closest('.mapping-row').querySelector('small').append(document.createElement('br'),b);
    });
  }
  if(state.stage===2){
    const update=()=>{const v=state.hall||hallDefaults;b.textContent='设置三维厂房 · 净高 '+v.clear+' m'+(v.example?'（示例）':'')};
    const b=button('',()=>editSpec(app,state,null,save,update));b.id='hallEdit';update();app.querySelector('.inputs-grid').after(b);
  }
  if(state.stage!==4||!state.ran)return;
  const caption=()=>{
  const issues=checkSpace(state,state.layouts[state.picked]);
  return issues.length?'三维预览 · '+issues.length+' 项待查':'三维预览';
  };
  const b=button(caption(),async()=>{
    b.disabled=true;b.textContent='加载中…';
    try{
      const {openFactory}=await import('./factory.js');
      if(b.isConnected)openFactory(app,state,save,render);
    }catch(err){console.error(err);alert('三维预览未能启动。请使用本地服务打开，并检查浏览器是否启用了 WebGL 2。二维功能仍可用。')}
    finally{b.disabled=false;b.textContent=caption()}
  });
  b.id='view3d';b.title='打开三维预览查看空间冲突和接驳提示';app.querySelector('#simulate').before(b);
}

