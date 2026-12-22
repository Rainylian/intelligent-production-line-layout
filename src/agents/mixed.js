import {groupItem,capacityRows,deviceCount} from './capacity.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
export const mixTitle='分线布局';
const kindNames=['直线型','U 型','并行型'];
const metres15=v=>Number(v.toFixed(2));
export function splitPlan(s,lines=s.lines,custom=true,baseKind=0){
  const gap=Math.max(s.safety,.6);
  const specs=lines.map(l=>{
    const ms=l.machines.map((id,j)=>groupItem(l,j,s.safety)).filter(Boolean);
    const run=ms.reduce((n,m)=>n+m.w+gap,-gap);
    const area=ms.reduce((n,m)=>n+m.w*m.h,0);
    const h=Math.max(...ms.map(m=>m.h),.1);
    return {ms,run,h,area};
  });
  const longest=specs.reduce((a,b)=>a.run>=b.run?a:b);
  const bands=specs.map(({ms,run,h,area},i)=>{
    const line=lines[i], choice=custom?line.pattern:baseKind;
    const auto=run>s.length || (specs[i]===longest && lines.length>1 && ms.length>1 && s.width>=(h+s.aisle)/.44+specs.reduce((n,v)=>n+v.h+s.safety,0))?1:0;
    const kind=choice==null?auto:choice;
    const split=Math.ceil(ms.length/2);
    const group=kind?[ms.slice(0,split),ms.slice(split)]:[ms];
    const extent=Math.max(...group.map(row=>row.reduce((n,m)=>n+m.w+gap,-gap)));
    const frac=kind===1?.44:.36;
    const need=kind&&ms.length>1?Math.max((h+Math.max(s.aisle,s.safety))/frac,(h+s.safety)/(1-frac)):h+s.safety;
    return {kind,label:kindNames[kind],need,extent,weight:Math.sqrt(area||1),fixed:custom?line.bandWidth:null};
  });
  const flexible=bands.filter(b=>b.fixed==null);
  const left=s.width-bands.reduce((n,b)=>n+(b.fixed??0),0);
  const demand=flexible.reduce((n,b)=>n+b.need,0),weight=flexible.reduce((n,b)=>n+b.weight,0);
  let error='';
  if(bands.some(b=>b.fixed!=null&&(!Number.isFinite(b.fixed)||b.fixed<=0)))error='手动宽度必须大于 0，清空可恢复自动分配。';
  else if(left< -1e-8||flexible.length&&left<=1e-8)error='手动分配过多，请为其他线留出宽度。';
  else if(!flexible.length&&Math.abs(left)>1e-8)error='全部手填时总宽应为 '+s.width+' m。也可以留一条线自动分配余量。';
  let high=s.width;
  for(const b of bands){
    b.width=b.fixed??(left<demand?left*b.need/demand:b.need+(left-demand)*b.weight/weight);
    b.low=high-b.width;high=b.low;
  }
  return {bands,error};
}
export function bandDrawing(plan,s,y,scale){
  if(!plan)return '';
  return plan.bands.map((b,i)=>`<g pointer-events="none"><rect x="0" y="${y(b.low+b.width)}" width="${scale*s.length}" height="${b.width*scale}" fill="${i%2?'#4464c5':'#087e76'}" opacity=".045"/>
    ${i?`<path d="M0 ${y(b.low+b.width)}h${s.length*scale}" stroke="#617b91" stroke-width="2" stroke-dasharray="10 7"/>`:''}</g>`).join('');
}
export function checkBands(plan,ps,report){
  for(const [i,p] of ps.entries()){
    const b=plan.bands[p.line];
    if(p.y-p.h/2<b.low-1e-7||p.y+p.h/2>b.low+b.width+1e-7)
      report('工位 '+(i+1)+' 超出第 '+(p.line+1)+' 条线的分区，请调整位置或增加分区宽度。',[i]);
  }
}
export function mixedControls(app,s,render,generate,score){
  if(s.lines.length<2)return;
  const host=app.querySelector('#optimize');
  const btn=document.createElement('button');btn.className='soft';btn.id='configureMix';btn.textContent='分线排布与宽度';
  host.before(btn);
  const dlg=document.createElement('dialog');dlg.className='mixConfig';app.append(dlg);
  btn.onclick=()=>{
    dlg.innerHTML=`<div class="panel-head"><h3>分线排布与宽度</h3><button class="soft" id="cancelMix">取消</button></div>
    <p>厂房宽 ${s.width} m，从上至下依次分区。留空的产线先按排数、设备高度和通道估算宽度，再按设备面积的平方根分配余量。</p>
    <div id="bandPreview"></div>
    ${s.lines.map((l,i)=>`<div class="mixRow"><b>${i+1} · ${esc(l.title)}<small id="advice${i}"></small></b>
      <label>排布方式<select data-pattern="${i}">${['自动',...kindNames].map((v,k)=>`<option value="${k-1}" ${(l.pattern??-1)===k-1?'selected':''}>${v}</option>`).join('')}</select></label>
      <label>分区宽度 (m)<input data-band="${i}" type="number" step="any" min="0" value="${l.bandWidth??''}" placeholder="自动"></label></div>`).join('')}
    <p id="mixMessage" role="status"></p><div class="panel-head"><button class="soft" id="autoMix">全部自动</button><button class="primary" id="applyMix">生成分线布局</button></div>`;
    const q=sel=>dlg.querySelector(sel);
    function read(){
      const lines=s.lines.map((l,i)=>{
        const k=+q('[data-pattern="'+i+'"]').value,v=q('[data-band="'+i+'"]');
        return {...l,pattern:k<0?null:k,bandWidth:v.validity.badInput?NaN:v.value===''?null:v.valueAsNumber};
      });
      const plan=splitPlan(s,lines);
      q('#applyMix').disabled=!!plan.error;
      q('#bandPreview').innerHTML=plan.error?'':plan.bands.map((b,i)=>`<span style="width:${100*b.width/s.width}%">${i+1}线</span>`).join('');
      plan.bands.forEach((b,i)=>{
        const el=q('#advice'+i);
        el.textContent=plan.error?'':b.label+' · '+metres15(b.width)+' m'+(b.extent>s.length?' · 长度不足':b.width<b.need-1e-7?' · 建议宽 '+metres15(b.need)+' m':'');
      });
      q('#mixMessage').textContent=plan.error||'只更新分线布局。虚线用于划分设备区域，搬运路线可跨区。生成后仍需通过设计检查。';
      return {lines,plan};
    }
    dlg.oninput=read;
    q('#cancelMix').onclick=()=>dlg.close();
    q('#autoMix').onclick=()=>{dlg.querySelectorAll('select').forEach(el=>el.value='-1');dlg.querySelectorAll('input').forEach(el=>el.value='');read()};
    q('#applyMix').onclick=()=>{
      const {lines,plan}=read();if(plan.error)return;
      const hist=s.edit?.history?.[3];
      if(s.ran&&hist&&s.layouts[3].placements!==hist.original&&!confirm('更新将重置分线方案的手动调整和锁定。其他方案保持原样，继续吗？'))return;
      const next=generate({...s,lines});
      s.lines=lines;
      if(!s.ran){s.layouts=next;s.edit={index:0,group:false,full:false,history:[]};s.unlocked=4}
      else {s.layouts[3]=next[3];s.edit.history[3]=undefined;score(s.layouts,s.flow,s)}
      s.edit.dirty=true;s.picked=3;s.ran=true;s.saved=false;dlg.close();render();
    };
    read();dlg.showModal();
  };
}

