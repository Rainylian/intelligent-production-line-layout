import {isStore,storage} from './storage.js';
import {transportSettings} from './throughput.js';
import {draftLabel,readRun} from './layoutChecks.js';
import {loadSpatial,loadHall,hallDefaults} from './spatial.js';
import {relationsOf,verifyRules} from './relations.js';
import {readBudget,readPrices} from './investment.js';
import {readCapacity} from './capacity.js';
import {parseDevice} from './deviceLibrary.js';
import {freeTitle,freeSignature} from './freeLayout.js';
import {esc} from './shared.js?v=18.76';
import {analyzeDemand} from './requirementsAgent.js?v=18.76';
import {processBlocks} from './processRules.js';
import {siteErrors} from './site.js';
import {generateLayouts,evaluatePositions,scoreLayouts} from './layoutGenerationAgent.js?v=18.76';

const projectFormat='lineflow-1',projectPrefix='lineflow.project.',lastProject='lineflow.latest';
function projectData(s){
  const {product,request,analyzed,stage,unlocked,active,length,width,aisle,safety,zones,flow,picked,memo,query}=s;
  return {dayHours:s.dayHours,installMM:s.installMM,daily:s.daily,trucks:s.trucks||0,freight:!!s.freight,transportConfig:s.transportConfig,statusLabel:draftLabel(s.layouts?.[picked]),hall:s.hall||hallDefaults,compareBase:s.compareBase,budget:s.budget,free:s.free,product,request,analyzed,stage,unlocked,active,length,width,aisle,safety,zones,flow,picked,memo,query,
    lines:s.lines.map(({product,request,title,steps,machines,needs,reviews,pattern,bandWidth,equipment,capacity,prices})=>({models:equipment.filter(m=>m.spatial).map(m=>({id:m.id,spec:m.spatial})),prices,capacity,devices:equipment.filter(m=>m.custom),pattern,bandWidth,product,request,title,steps,machines,reviews,needs:needs.map(({selected,weight})=>({selected,weight}))})),
    layouts:s.ran?s.layouts.map(l=>({branchVersion:1,trafficVersion:1,lastRun:l.lastRun,lastRun2d:l.lastRun2d,relations:relationsOf(l.placements),free:l.name===freeTitle,optimization:l.optimization,placements:l.placements.map(({x,y,angle,locked,transport,tolerance,inputSide,outputSide})=>({x,y,angle,locked,transport,tolerance,inputSide,outputSide}))})):[]};
}
function projectCheck(ok){if(!ok)throw Error('项目数据不完整或格式不兼容。')}
function restoreProject(d,blank){
  const str=x=>typeof x==='string',num=Number.isFinite,ok=projectCheck;
  const products=['饮料包装生产线','机械零件加工线','陶瓷餐盘生产线','电子产品装配线','自定义生产线'];
  ok(products.includes(d.product)&&str(d.request)&&str(d.memo)&&num(d.flow)&&d.flow>=0&&d.flow<=100);
  ok([0,1,2,4,5].includes(d.stage)&&Array.isArray(d.lines)&&Array.isArray(d.zones)&&Array.isArray(d.layouts));
  const s=structuredClone(blank);s.trucks=d.trucks??0;ok(Number.isInteger(s.trucks)&&s.trucks>=0&&s.trucks<=12);s.freight=d.freight===true;s.hall=loadHall(d.hall);s.transportConfig=transportSettings(d.transportConfig);s.budget=readBudget(d.budget);
  s.installMM=d.installMM===undefined?0:d.installMM;ok(s.installMM===null||num(s.installMM)&&s.installMM>=0&&s.installMM<=Number.MAX_SAFE_INTEGER);
  if(d.dayHours!=null){ok(num(d.dayHours)&&d.dayHours>=.01&&d.dayHours<=24);s.dayHours=d.dayHours}
  if(d.daily!=null){
    const {target,hours,split}=d.daily;
    ok(Number.isSafeInteger(target)&&target>0&&Number.isFinite(hours)&&hours>=.01&&hours<=24&&typeof split==="boolean");
    s.daily={target,hours,split};
  }
  for(const key of ['length','width','aisle','safety']){
    ok(d[key]===null||num(d[key]));s[key]=d[key];
  }
  s.zones=d.zones.map(({type,left,bottom,w,h,role,height})=>{
    ok((Object.hasOwn(storage,type)?height===null||num(height):['出入口','固定障碍物','立柱','公共通道','禁布区'].includes(type))&&[left,bottom,w,h].every(v=>v===null||num(v))&&[undefined,'in','out','both'].includes(role));
    return {type,left,bottom,w,h,role,height};
  });
  s.lines=d.lines.map(l=>{
    ok(products.includes(l.product)&&str(l.title)&&str(l.request)&&Array.isArray(l.steps)&&l.steps.length>0&&l.steps.every(str)&&l.machines.length===l.steps.length);
    const line=analyzeDemand(l.product,l.request);
    for(const v of l.devices||[]){
      const m=parseDevice(v);ok(!line.equipment.some(x=>x.id===m.id));line.equipment.push(m);
    }
    loadSpatial(line,l.models);
    ok(l.machines.every(id=>line.equipment.some(m=>m.id===id)));
    line.needs.forEach((n,i)=>{const v=l.needs?.[i];if(v&&num(v.weight)){n.selected=v.selected!==false;n.weight=v.weight}});
    ok((l.pattern==null||[0,1,2].includes(l.pattern))&&(l.bandWidth==null||num(l.bandWidth)&&l.bandWidth>0));
    return {...line,prices:readPrices(l.prices,line),capacity:readCapacity(l.capacity),pattern:l.pattern,bandWidth:l.bandWidth,title:l.title,steps:l.steps.slice(),machines:l.machines.slice(),reviews:Object.fromEntries(Object.entries(l.reviews||{}).filter(([,v])=>v===true))};
  });
  if(s.lines.length)Object.assign(s,s.lines[0]);
  Object.assign(s,{product:d.product,request:d.request,stage:d.stage,flow:d.flow,memo:d.memo,analyzed:!!d.analyzed&&s.lines.length>0,query:str(d.query)?d.query:''});
  s.active=Number.isInteger(d.active)&&s.lines[d.active]?d.active:0;
  if(d.free&&d.free.signature===freeSignature(s)){
    ok(Array.isArray(d.free.points)&&d.free.points.length===s.lines.reduce((n,l)=>n+l.steps.length,0)&&d.free.points.every(v=>v===null||num(v.x)&&num(v.y)));
    s.free=d.free;
  }
  let max=s.analyzed?processBlocks(s).length?1:siteErrors(s).length?2:4:0;
  if(d.layouts.length&&max===4){
    const base=generateLayouts(s);
    if(d.layouts.at(-1)?.free){
      ok(d.layouts.length===base.length+1);
      base.push({...base[0],name:freeTitle});
    }else ok(d.layouts.length===3||s.lines.length>1&&d.layouts.length===4);
    s.edit={index:0,group:false,full:false,dirty:true,history:[]};
    s.layouts=base.map((layout,i)=>{
      if(!d.layouts[i])return layout;
      const raw=d.layouts[i],original=layout.placements;
      ok(raw.placements.length===original.length);
      const ps=original.map((p,j)=>{
        const {x,y,angle=0,locked,transport,tolerance,inputSide,outputSide}=raw.placements[j];
        ok(num(x)&&num(y)&&[0,90,180,270].includes(angle));
        const sides=[0,1,2,3];
        ok((p.inputSide==null&&inputSide==null||sides.includes(inputSide))&&(p.outputSide==null&&outputSide==null||sides.includes(outputSide)));
        if(p.transport)ok(['cart','arm','belt'].includes(transport)&&num(tolerance)&&tolerance>=0);
        const swap=angle%180!==0;
        return {...p,x,y,angle,locked:!!locked,w:swap?p.h:p.w,h:swap?p.w:p.h,inputSide,outputSide,transport:p.transport?transport:undefined,tolerance:p.transport?tolerance:undefined};
      });
      ok(verifyRules(ps,raw.relations??[]));ps[0].relations=raw.relations??[];
      const result=evaluatePositions(s,layout.name,ps);
      const oldTraffic=raw.trafficVersion!==1&&!(s.freight&&s.trucks)&&result.transfers.some(t=>t.legs?.length||t.kind==='cart');
      if(!oldTraffic&&(raw.branchVersion===1||!result.placements.some(p=>p.qty>1))){
        result.lastRun=readRun(raw.lastRun);
        result.lastRun2d=readRun(raw.lastRun2d);
      }
      const reports=new WeakMap();
      if(raw.optimization){
        const r=raw.optimization;
        ok(Array.isArray(r.log)&&Array.isArray(r.moved)&&r.moved.every(num)&&[r.before,r.after,...r.log].every(v=>v&&num(v.a)&&(num(v.d)||v.d===null)&&num(v.errors)));
        ok([r.before,r.after].every(v=>v.score==null||num(v.score))&&[r.locked,r.flow,r.trials,r.round].every(num));
        result.optimization=r;reports.set(ps,r);
      }
      s.edit.history.push({original:raw.free?ps:original,past:[],future:[],reports});
      return result;
    });
    scoreLayouts(s.layouts,s.flow,s);if(s.layouts.some(v=>v.feasible&&v.name===d.compareBase))s.compareBase=d.compareBase;s.ran=true;s.picked=Number.isInteger(d.picked)&&s.layouts[d.picked]?d.picked:0;max=5;
  }
  s.stage=Math.min(max,s.stage);
  s.unlocked=Math.max(s.stage,Math.min(max,[0,1,2,4,5].includes(d.unlocked)?d.unlocked:0));
  return s;
}

// V17 stored just one selected layout, without the site parameters or product.
function recoverV17(raw,blank){
  const {request,steps,layout,memo}=JSON.parse(raw);
  const ps=layout?.placements;
  projectCheck(typeof request==='string'&&typeof memo==='string'&&Array.isArray(steps)&&
    steps.length>0&&steps.length<=100&&steps.every(t=>typeof t==='string')&&
    Array.isArray(ps)&&ps.length===steps.length&&ps.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
  const product=['饮料包装生产线','机械零件加工线','电子产品装配线','陶瓷餐盘生产线','自定义生产线'].find(type=>{
    const {equipment}=analyzeDemand(type,request);
    return ps.every(p=>equipment.some(m=>m.id===p.id&&m.name===p.name));
  });
  projectCheck(product);
  const line={...analyzeDemand(product,request),title:product,steps,machines:ps.map(p=>p.id)};
  const state={...structuredClone(blank),...line,lines:[line],analyzed:true,stage:1,unlocked:1,memo};
  const warning='V17 未保存厂房参数，暂用 30×16 米、间距 1 米、通道 1.5 米，请复核。';
  if(processBlocks(state).length){
    state.free={signature:freeSignature(state),points:ps.map(({x,y})=>({x,y}))};
  }else{
    state.layouts=generateLayouts(state);
    state.picked=state.layouts.findIndex(l=>l.name===layout.name);
    projectCheck(state.picked>=0);
    const target=state.layouts[state.picked];
    target.placements=target.placements.map((p,i)=>({...p,x:ps[i].x,y:ps[i].y}));
    state.stage=state.unlocked=4;
    state.ran=true;
  }
  const restored=restoreProject(projectData(state),blank);
  const note=restored.ran?warning:'请先核对旧工序，原坐标保存在“继续空白设计”中。'+warning;
  restored.memo=[memo,note].filter(Boolean).join('\n');
  return {data:projectData(restored),note};
}

export function projectBar(){
  return `<div class="projectBar"><button class="soft" id="myProjects">我的项目</button><input maxlength="60" id="projectTitle" aria-label="项目名称"><small id="syncStatus" role="status"></small><button class="soft" id="checkpoint">保存版本</button><button class="soft" id="exportProject">导出项目</button></div>
  <dialog id="library" aria-label="我的项目"></dialog>`;
}
export function createLibrary(app,blank,get,show){
  const copy=x=>JSON.parse(JSON.stringify(x));
  const uid=()=>crypto.randomUUID();
  let current={id:uid(),name:'未命名项目',versions:[]},timer,notice='',ready=false;
  const find=id=>app.querySelector('#'+id);
  function status(text){notice=text;if(find('syncStatus'))find('syncStatus').textContent=text}
  function read(id){return JSON.parse(localStorage.getItem(projectPrefix+id)||'null')}
  function save(manual=false){
    clearTimeout(timer);timer=null;
    const s=get();
    if(!manual&&!current.time&&!s.lines.length&&s.request===blank.request&&s.product===blank.product&&current.name==='未命名项目')return true;
    const data=copy(projectData(s)),time=Date.now();
    try{
      const disk=read(current.id);
      const fork=disk&&disk.time!==current.time;
      const next={...current,data,time};
      // Keep one separate restore point when an upstream change invalidates layouts.
      if(current.data?.layouts?.length && !data.layouts.length){
        next.previousPlan={time:current.time,data:{...current.data,stage:4}};
      }
      if(fork){next.id=uid();next.name+='（并行副本）'}
      if(manual)next.versions=[{time,data},...next.versions].slice(0,10);
      let backupSkipped=false;try{localStorage.setItem(projectPrefix+next.id,JSON.stringify(next))}
      catch(err){
        if(!next.previousPlan)throw err;
        delete next.previousPlan;
        localStorage.setItem(projectPrefix+next.id,JSON.stringify(next));
        backupSkipped=true;
      }
      localStorage.setItem(lastProject,next.id);current=next;
      status(backupSkipped?'空间不足，未保留改动前的布局':fork?'检测到其他窗口的修改，已另存副本':manual?'已保存版本':'草稿已自动保存');return true;
    }catch{status('本地保存失败，请导出项目文件');return false}
  }
  function schedule(){clearTimeout(timer);status('正在保存…');timer=setTimeout(()=>save(),300)}
  function load(record,fresh=false){
    const next=restoreProject(record.data,blank);
    if(!save())return;
    if(record.id===current.id)record=current;
    current=fresh?{id:uid(),name:record.name,versions:[]}:record;
    lastSeen='';show(next);save();
  }
  function create(){
    if(!save())return;
    current={id:uid(),name:'新项目',versions:[]};notice='';lastSeen='';show(structuredClone(blank));save();
  }
  const stamp=t=>new Date(t).toLocaleString('zh-CN',{hour12:false});
  function list(){
    const dlg=find('library');
    let projects=[];
    try{
      for(let i=0;i<localStorage.length;i++){
        const k=localStorage.key(i);if(k.startsWith(projectPrefix))projects.push(read(k.slice(projectPrefix.length)));
      }
    }catch{status('无法读取本地项目')}
    projects.sort((a,b)=>b.time-a.time);
    dlg.innerHTML=`<div class="panel-head"><h3>我的项目</h3><button class="soft" id="closeLibrary">关闭</button></div>
    <div class="projectBar"><button class="primary" id="newProject">新建项目</button><button class="soft" id="duplicate">另存为副本</button><button class="soft" id="importProject">导入项目</button><input hidden type="file" id="projectFile" accept=".json"></div>
    <p>自动保存当前草稿。每个项目保留最近 10 次手动保存的版本，恢复时会新建副本。换浏览器或移动网页前请导出项目文件。</p>
    <div id="libraryError" role="alert"></div>
    ${projects.map((p,i)=>`<section class="projectRow"><div class="panel-head"><b>${esc(p.name)}</b><button class="soft" data-open-project="${i}" ${p.id===current.id?'disabled':''}>${p.id===current.id?'当前项目':'打开'}</button></div>
    <small>${stamp(p.time)} · ${p.data.lines.length} 条线 · 第 ${[0,1,2,4,5].indexOf(p.data.stage)+1} 步 · ${esc(p.data.statusLabel||"打开后重新检查")}</small>
    ${p.previousPlan?`<div class="projectBar"><small>最近一次配置变更前 · ${stamp(p.previousPlan.time)}</small><button class="soft" data-previous="${i}">恢复布局为副本</button></div>`:""}
    <details><summary>历史版本（${p.versions.length}）</summary>${p.versions.map((v,j)=>`<div class="projectBar"><span>${stamp(v.time)} · ${v.data.lines.length} 条线 · ${esc(v.data.memo.slice(0,24))}</span><button class="soft" data-version="${i},${j}">恢复为副本</button></div>`).join('')}</details></section>`).join('')||'<p>还没有本地项目。</p>'}`;
    find('closeLibrary').onclick=()=>dlg.close();find('newProject').onclick=create;
    find('duplicate').onclick=()=>load({name:current.name+' 副本',data:projectData(get())},true);
    const error=()=>find('libraryError').textContent='无法打开。请选择本系统导出的完整项目 JSON 文件，当前设计已保留。';
    dlg.querySelectorAll('[data-open-project]').forEach(b=>b.onclick=()=>{try{load(projects[+b.dataset.openProject])}catch{error()}});
    dlg.querySelectorAll('[data-previous]').forEach(b=>b.onclick=()=>{
      const p=projects[+b.dataset.previous];
      try{load({name:p.name+' 布局恢复版',data:p.previousPlan.data},true)}catch{error()}
    });
    dlg.querySelectorAll('[data-version]').forEach(b=>b.onclick=()=>{const [i,j]=b.dataset.version.split(',');try{load({name:projects[i].name+' 恢复版',data:projects[i].versions[j].data},true)}catch{error()}});
    find('importProject').onclick=()=>find('projectFile').click();
    find('projectFile').onchange=async ev=>{
      try{const file=ev.target.files[0];if(!file)return;
        const obj=JSON.parse(await file.text());projectCheck(obj.format===projectFormat&&typeof obj.name==='string');
        load({name:obj.name+' 导入版',data:obj.data},true);
      }catch{error()}finally{ev.target.value=''}
    };
    dlg.showModal();
  }
  let lastSeen='';
  function bind(){
    find('projectTitle').value=current.name;
    find('projectTitle').oninput=e=>{current.name=e.target.value.trim()||'未命名项目';schedule()};
    find('myProjects').onclick=()=>{save();list()};
    find('checkpoint').onclick=()=>save(true);
    find('exportProject').onclick=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify({format:projectFormat,name:current.name,data:projectData(get())})],{type:'application/json'}));
      a.download=current.name+'.lineflow.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
    };
    status(notice||'本机自动保存');
    const now=JSON.stringify(projectData(get()));
    if(ready&&lastSeen&&now!==lastSeen)save();
    lastSeen=now;
  }
  function start(){
    let initial=blank;
    try{
      const p=read(localStorage.getItem(lastProject));
      if(p){initial=restoreProject(p.data,blank);current=p;notice='已恢复上次设计'}
    }catch{notice='上次设计未能恢复，可在我的项目中重新打开'}
    try{
      const raw=localStorage.getItem('lineflow-case'),id='legacy-v17';
      if(raw&&!localStorage.getItem('lineflow.migrated.v17')&&!read(id)){
        const {data,note}=recoverV17(raw,blank);
        const record={id,name:'V17 迁移草稿（请复核厂房）',data,time:Date.now(),versions:[]};
        localStorage.setItem(projectPrefix+id,JSON.stringify(record));
        if(initial===blank&&!localStorage.getItem(lastProject)){
          initial=restoreProject(data,blank);current=record;
          localStorage.setItem(lastProject,id);
        }
        localStorage.setItem('lineflow.migrated.v17','1');
        notice='V17 草稿已加入我的项目。'+note;
      }
    }catch{notice='未能迁移 V17 案例，原始数据仍保留，请检查格式或存储空间。'}
    ready=true;show(initial===blank?structuredClone(blank):initial);
    app.addEventListener('input',ev=>{if(!ev.target.closest('dialog')&&ev.target.id!=='projectTitle')schedule()});
    window.addEventListener('pagehide',()=>{if(timer)save()});
  }
  return {start,bind,save,create};
}
