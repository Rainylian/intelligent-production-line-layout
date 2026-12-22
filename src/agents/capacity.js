import {clearProjectRuns} from './records.js';
import {rackPlan,rackControls} from './racks.js';
import {esc} from './shared.js?v=18.76-ui.20261219';

export function readCapacity(data){
  if(data==null)return undefined;
  const {minutes,target,values,windowSec=60}=data;
  if(!Number.isInteger(windowSec)||windowSec<1||windowSec>3600||!Number.isFinite(minutes)||minutes<.001||minutes>1440||
    !(target===null||Number.isSafeInteger(target)&&target>0)||!Array.isArray(values)||
    !values.every(v=>(v.rack==null||Number.isInteger(v.rack)&&v.rack>=0&&v.rack<=50)&&(v.qty===undefined||Number.isInteger(v.qty)&&v.qty>=1&&v.qty<=16)&&typeof v.key==='string'&&(v.seconds===null||Number.isFinite(v.seconds)&&v.seconds>=.001)&&typeof v.demo==='boolean'))throw Error('产能参数无效');
  return {minutes,target,windowSec,values:values.map(({key,seconds,demo,qty=1,rack=null})=>({key,seconds,demo,qty,rack}))};
}
export const exampleSeconds=i=>[4,6,9,5,4,7,3][i%7];
export function capacityRows(line){
  const counts=new Map();
  return line.steps.map((step,i)=>{
    const m=line.equipment.find(v=>v.id===line.machines[i]);
    const pair=JSON.stringify([step,m.id]),n=counts.get(pair)||0;
    counts.set(pair,n+1);
    const key=JSON.stringify([step,m.id,n]),saved=line.capacity?.values.find(v=>v.key===key);
    return {step,rack:i?saved?.rack??null:null,qty:saved?.qty??1,name:m.name,key,seconds:saved?saved.seconds:m.cycle>0?m.cycle:null,demo:saved?.demo||false};
  });
}
export const deviceCount=line=>capacityRows(line).reduce((n,r)=>n+r.qty,0);
export function groupItem(line,j,gap){
  const m=line.equipment.find(v=>v.id===line.machines[j]);
  if(!m)return null;
  const {qty,rack}=capacityRows(line)[j];
  const group=qty===1?m:{...m,qty,unitH:m.h,unitArea:m.w*m.h*qty,h:+(qty*m.h+(qty-1)*gap).toFixed(6),name:m.name+' × '+qty+' 台'};
  if(!rack)return group;
  const shelf=rackPlan(m.w,rack,group.h);
  return {...group,shelf,h:+(group.h+shelf.extra).toFixed(6),name:group.name+' · 缓存 '+rack+' 件',unitArea:m.w*m.h*qty+shelf.area};
}
const effective=r=>r.seconds/r.qty;
function lineEstimate(rows,minutes,target){
  const missing=rows.filter(v=>!v.seconds).length;
  const label=rows.some(v=>v.demo)?'示例 · ':'';
  if(missing)return {title:label+'还缺 '+missing+' 个工位的节拍',note:'补齐全部工位后再估算整线产能。'};
  const times=rows.map(effective),slow=Math.max(...times);
  const output=t=>Math.floor(Number((minutes*60/t).toPrecision(15)));
  const pieces=output(slow),perHour=Number((3600/slow).toFixed(2));
  const slowest=rows.flatMap((v,i)=>times[i]===slow?[(i+1)+' '+v.step]:[]);
  const next=Math.max(0,...times.filter(t=>t<slow));
  let note=slowest.length>1?'这些工位并列最慢，只缩短其中一个的用时不会提高整线产能。':
    next?'若将最慢工位缩短到 '+next+' 秒/件，理论班产可达 '+output(next)+' 件。':'缩短单件用时可提高产能。';
  if(target){
    const gap=target-pieces;
    note=gap>0?'每班还差 '+gap+' 件。需将'+rows.filter(v=>output(effective(v))<target).map(v=>v.step).join('、')+'的平均出件间隔控制在 '+Number((minutes*60/target).toPrecision(5))+' 秒左右或更短。':'理论班产可满足目标 '+target+' 件。';
  }
  return {slow,title:label+pieces+' 件/班 · '+perHour+' 件/小时',note:'瓶颈工位 '+slowest.join('、')+'（'+Number(slow.toFixed(4))+' 秒/件）。'+note};
}
export function capacitySummary(line,i){
  const minutes=line.capacity?.minutes??480,target=line.capacity?.target??null;
  const result=lineEstimate(capacityRows(line),minutes,target);
  return (i+1)+' 线 · '+line.title+' · '+minutes+' 分钟/班'+(target?' · 目标 '+target+' 件':'')+' · '+result.title+'。'+result.note;
}
const capacityRule='并联工位的平均出件间隔为单台用时除以台数。理论班产为每班净生产秒数除以最慢工位秒数后向下取整，未计搬运、启动、阻塞和不良品。布局评分另按 1 小时物流仿真计算。';
export function capacityText(s){
  return [capacityRule,...s.lines.map(capacitySummary)].join('\n');
}
export function capacityTools(app,s,save,render){
  const host=document.createElement('section');
  host.className='capSummary';
  if(s.stage===1)app.querySelector('#devices').closest('.panel-head').after(host);
  else app.querySelector('#memo').closest('label').before(host);
  const dlg=document.createElement('dialog');dlg.className='capDlg';app.append(dlg);
  function show(){
    host.innerHTML=s.stage===1?'':'<h3>各线理论产能</h3><small>'+capacityRule+'</small>';
    s.lines.forEach((line,i)=>{
      if(s.stage===1&&i!==s.active)return;
      const box=document.createElement('div');
      box.innerHTML=`<span>${esc(capacitySummary(line,i))}</span><button class="soft" data-cap="${i}">节拍与台数</button>`;
      box.querySelector('button').onclick=()=>open(line);
      host.append(box);
    });
  }
  if(s.stage===1){
    const btn=document.createElement('button');btn.type='button';btn.className='soft';btn.id='capPlan';btn.textContent='设备数量与缓存推荐';
    btn.onclick=()=>open(s.lines[s.active]);app.querySelector('#devices').before(btn);
  }
  function open(line){
    const rows=capacityRows(line);
    dlg.innerHTML=`<form>
    <div class="panel-head"><h3>设备数量推荐 · ${esc(line.title)}</h3><button type="button" class="soft" id="capClose">取消</button></div>
    <p>填入单台加工一件的秒数。建议台数按每班目标 × 单台秒数 ÷ 每班净生产秒数向上取整。每组可设 1–16 台。</p>
    <div class="capInputs"><label>每班净生产时间（分钟）<input id="capMinutes" type="number" min="0.001" max="1440" step="any" required value="${line.capacity?.minutes??480}"></label>
    <label>每班目标（件，选填）<input id="capTarget" type="number" min="1" max="9007199254740991" step="1" value="${line.capacity?.target??''}"></label>
    <button class="soft" type="button" id="capDemo">用示例补齐空项</button></div>
    <details class="rackPanel" ${rows.length<2?"hidden":""}></details><div class="capResult" aria-live="polite"></div>
    <div class="capRow headings"><span>工序 / 设备</span><span>平均出件间隔</span><span></span><span>单台秒数</span><span>配置台数</span><span>建议台数</span></div>${rows.map((r,j)=>`<div class="capRow"><span>${j+1} · ${esc(r.step)}<small>${esc(r.name)}</small></span>
    <span class="capTrack"><i></i></span><b></b><input type="number" min="0.001" step="any" data-seconds="${j}" placeholder="秒/件" value="${r.seconds??''}" aria-label="${esc(r.step)} 秒/件"><input type="number" required min="1" max="16" step="1" data-qty="${j}" value="${r.qty}" aria-label="${esc(r.step)} 台数"><strong></strong></div>`).join('')}
    <div class="capActions"><span id="capDelta" aria-live="polite"></span><button type="button" class="soft" id="capAdd">按建议增配</button></div><p><small>并联设备按厂房设备间距并排放置，整组移动和旋转，工位间自动分流和合流，支路耗时可在仿真中查看。${capacityRule} 示例数值仅用于演示。</small></p>
    <button class="primary" type="submit">应用到当前产线</button></form>`;
    const q=x=>dlg.querySelector(x),inputs=[...dlg.querySelectorAll('[data-seconds]')];
    const qty=[...dlg.querySelectorAll('[data-qty]')];
    const before=JSON.stringify(rows.map(r=>[r.seconds,r.demo]));
    const racks=rackControls(dlg,line,rows,update,s.transportConfig?.buffer??0);
    const original=rows.map(r=>r.qty);
    q('#capAdd').onclick=()=>{qty.forEach((v,j)=>v.value=Math.max(rows[j].qty,rows[j].need));update()};
    function update(){
      const minutes=q('#capMinutes').valueAsNumber,target=q('#capTarget').valueAsNumber||null;
      rows.forEach((r,j)=>r.seconds=inputs[j].valueAsNumber||null);
      rows.forEach((r,j)=>r.qty=qty[j].valueAsNumber);
      const valid=q('form').checkValidity(),windowSec=racks.update(valid);
      const result=valid?lineEstimate(rows,minutes,target):{title:'请检查时间、目标和工位秒数',note:'请填写正数时间、整数目标及 1–16 台设备。'};
      q('.capResult').innerHTML='<strong>'+esc(result.title)+'</strong><div>'+esc(result.note)+'</div>';
      let add=0,overflow=false;
      rows.forEach(r=>{
        r.need=valid&&target&&r.seconds?Math.max(1,Math.ceil(+(target*r.seconds/(minutes*60)).toPrecision(15))):null;
        if(r.need>16)overflow=true;
        add+=Math.max(0,r.need-r.qty);
      });
      const top=Math.max(.001,...rows.map(r=>effective(r)||0));
      const count=rows.reduce((n,r)=>n+r.qty,0);
      q('#capAdd').disabled=!valid||overflow||!add||rows.some(r=>!r.need);
      q('#capDelta').textContent=!valid?'请检查输入':rows.length+' 个工位 · 配置 '+count+' 台。'+(overflow?'建议超过每组 16 台，请调整目标或加工时间。':!target?'填写目标即可推荐台数。':rows.some(r=>!r.need)?'请补齐单台秒数。':add?'建议再增配 '+add+' 台，保留已有余量。':'当前配置可满足理论目标。');
      inputs.forEach((v,j)=>{
        const row=v.closest('.capRow'),slow=!!result.slow&&effective(rows[j])===result.slow;
        row.querySelector('strong').textContent=rows[j].need==null?'—':rows[j].need>16?'>16':rows[j].need;
        row.classList.toggle('slow',slow);
        row.querySelector('i').style.width=Math.max(0,100*effective(rows[j])/top)+'%';
        row.querySelector('b').textContent=[rows[j].demo?'示例':'',slow?'瓶颈':''].filter(Boolean).join(' ');
      });
      return {minutes,target,windowSec,values:rows.map(({key,seconds,demo,qty=1,rack=null})=>({key,seconds,demo,qty,rack}))};
    }
    q('#capClose').onclick=()=>dlg.close();
    q('form').oninput=ev=>{if(ev.target.hasAttribute('data-seconds'))rows[ev.target.dataset.seconds].demo=false;update()};
    q('#capDemo').onclick=()=>{inputs.forEach((v,j)=>{if(!v.value){v.value=exampleSeconds(j);rows[j].demo=true}});update()};
    q('form').onsubmit=ev=>{
      ev.preventDefault();const data=readCapacity(update());
      if(racks.changed()||rows.some((r,j)=>r.qty!==original[j])){
        if((s.ran||s.free)&&!confirm('修改台数或缓存配置会清除现有布局和位置约束，需重新生成。继续吗？'))return;
        Object.assign(s,{ran:false,free:undefined,layouts:[],picked:0,active:s.lines.indexOf(line),stage:1,unlocked:1});
      }
      line.capacity=data;if(before!==JSON.stringify(rows.map(r=>[r.seconds,r.demo])))clearProjectRuns(s);s.saved=false;
      app.querySelector('#savedNote')?.remove();dlg.close();save();render();
    };
    update();dlg.showModal();dlg.scrollTop=0;
  }
  show();
  return show;
}





