import {equipmentFor,esc} from './shared.js?v=18.76-ui.20261219';

// Named operations belong to the course templates. Unknown operations need a human review.
const operationKey=value=>value.normalize('NFKC').replace(/\s/g,'').toLowerCase();
const knownOperations=new Map();
for(const [product,request] of [
  ['饮料包装生产线',''],['机械零件加工线',''],['陶瓷餐盘生产线',''],
  ['电子产品装配线','AOI 老化'],['电子产品装配线','插件'],['电子产品装配线','手工焊']
])for(const m of equipmentFor(product,request))knownOperations.set(operationKey(m.step),m.step);
const reviewKey=(line,i)=>JSON.stringify([i,line.steps[i],line.machines[i]]);
export function checkLine(line){
  const rows=[], equipment=line.equipment;
  const template=equipmentFor(line.product,line.request||'');
  const generic=template.some(m=>m.step==='产品加工（待确认）');
  const required=generic?[]:template.map(m=>m.step);
  const keyList=line.steps.map(operationKey);
  const rank=required.map(step=>keyList.indexOf(operationKey(step)));
  if(!line.steps.length||line.steps.length!==line.machines.length)rows.push({msg:'请为每道工序选择设备型号。'});
  required.forEach((step,k)=>{
    if(rank[k]<0)rows.push({msg:'缺少模板必需工序「'+step+'」。',action:'insert',step,k});
  });
  let max=-1;
  keyList.forEach((key,i)=>{
    const step=line.steps[i], m=equipment.find(m=>m.id===line.machines[i]);
    const k=required.findIndex(v=>operationKey(v)===key);
    if(k>=0){
      if(k<max)rows.push({msg:'「'+step+'」应在「'+required[max]+'」之前。',i,action:'sort'});
      max=Math.max(max,k);
    }
    const target=knownOperations.get(key);
    if(target||!m||m.custom){
      const match=equipment.find(q=>operationKey(q.step)===key);
      if(!m||operationKey(m.step)!==key)rows.push({i,msg:'「'+step+'」需要'+(target||step)+'能力。'+(m?m.name+'用于'+m.func+'。':'未选择有效设备。')+(match?'建议使用'+match.name+'。':'当前设备库没有匹配项，请调整工序或生产线类型。'),action:match?'assign':'',id:match?.id});
    }else{
      const approved=line.reviews?.[reviewKey(line,i)];
      rows.push({i,manual:true,approved:!!approved,action:approved?'revoke':'approve',msg:'「'+step+'」与「'+m.name+'」的匹配关系'+(approved?'已经人工确认。':'不在已知规则中，请核对设备能力。')});
    }
  });
  return {rows,required,blocking:rows.filter(r=>!r.approved),generic};
}
export function processBlocks(s){
  return (s.lines?.length?s.lines:[s]).flatMap((l,i)=>checkLine(l).blocking.map(r=>'第 '+(i+1)+' 条线 · '+r.msg));
}
export function applyCorrection(line,issue){
  const {i,action}=issue;
  if(action==='approve'||action==='revoke'){
    line.reviews??={};
    line.reviews[reviewKey(line,i)]=action==='approve';return;
  }
  const required=checkLine(line).required;
  if(action==='assign')line.machines[i]=issue.id;
  if(action==='insert'){
    const pos=line.steps.findIndex(v=>required.findIndex(t=>operationKey(t)===operationKey(v))>issue.k);
    const at=pos<0?line.steps.length:pos;
    line.steps.splice(at,0,issue.step);line.machines.splice(at,0,line.equipment.find(m=>m.step===issue.step).id);
  }
  if(action==='sort'){
    const pairs=line.steps.map((step,j)=>({step,id:line.machines[j],j,k:required.findIndex(t=>operationKey(t)===operationKey(step))})).filter(v=>v.k>=0);
    const sorted=pairs.slice().sort((a,b)=>a.k-b.k);
    pairs.forEach(({j},n)=>{line.steps[j]=sorted[n].step;line.machines[j]=sorted[n].id});
  }
  line.reviews={};
}
export function processPanel(lines,active){
  const checks=lines.map(checkLine),current=checks[active];
  const total=checks.reduce((a,c)=>a+c.blocking.length,0);
  const labels={assign:'换用推荐设备',insert:'补回工序',sort:'按模板理顺顺序',approve:'我已核对，可使用',revoke:'撤回确认'};
  return `<section class="panel pc" aria-live="polite"><div class="panel-head"><h3>工艺检查</h3><strong>${total?'还有 '+total+' 项待处理':'所有产线已核对'}</strong></div>
    ${checks.map((c,i)=>i!==active&&c.blocking.length?`<button class="soft" data-switch-line="${i}">第 ${i+1} 条线 · ${c.blocking.length} 项待处理 →</button>`:'').join('')}
    ${current.rows.map((r,j)=>`<div class="pc-row ${r.approved?'accepted':r.manual?'pending':'wrong'}"><span><b>${r.approved?'人工确认':r.manual?'待核对':'需修正'}${r.i==null?'':' · 工序 '+(r.i+1)}</b>　${esc(r.msg)}</span>${r.action?`<button class="soft" data-fix="${j}">${labels[r.action]}</button>`:''}</div>`).join('')}
    ${current.rows.length?'':'<p>当前线的必需工序齐全，顺序和设备用途符合模板。</p>'}
    <details><summary>查看本线的检查依据</summary><p>${current.generic?'通用自定义线没有预设必需顺序，请自行核对工艺完整性。':'本课程示例要求依次包含 '+current.required.map(esc).join(' → ')}。设备用途按示例库核对。人工确认只记录你的判断，不代表系统已验证该能力。改变工序或设备后请重新核对。</p></details>
    ${total?'<p>请处理所有产线的问题后继续。可先下载工序草稿留档。</p><button class="soft" id="processDraft">下载工序草稿（JSON）</button>':''}</section>`;
}

