const fields={
  length:['厂房长','m'],width:['厂房宽','m'],safety:['设备间距','m'],aisle:['通道宽','m'],
  installMM:['安装偏差','mm'],budget:['设备预算','元'],target:['日产目标','件'],hours:['每日净工时','小时']
};
const scale={米:1,m:1,毫米:.001,mm:.001,厘米:.01,cm:.01};
export function extract(text){
  const t=text.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1');
  const data={},bad=new Set();
  const add=(k,v)=>{
    v=Number(v.toPrecision(15));
    if(!Number.isFinite(v)||v<0||v>Number.MAX_SAFE_INTEGER||(!v&&!['budget','installMM','safety'].includes(k))||
      k==='hours'&&(v<.01||v>24)||k==='target'&&!Number.isSafeInteger(v)||k==='budget'&&!Number.isSafeInteger(v)||
      k in data&&data[k]!==v)bad.add(k);
    else data[k]=v;
  };
  const prefix='(?:约为|约|为|是|:|=|不低于|至少|不超过)?',num='(\\d+(?:\\.\\d+)?)',unit='(毫米|厘米|米|mm|cm|m)';
  const matches=(pattern,cb)=>{for(const m of t.matchAll(new RegExp(pattern,'g')))cb(...m.slice(1))};
  matches('(?:厂房|厂区|车间|场地)(?:尺寸|大小|长宽)?'+prefix+num+unit+'?[×x*]'+num+unit+'?(?![²平方\\d])',(x,a,y,b)=>{
    add('length',+x*scale[a||b||'m']);add('width',+y*scale[b||a||'m']);
  });
  for(const [k,key] of Object.entries({
    length:'(?:厂房|车间|厂区|场地)(?:尺寸)?(?:长|长度)|(?:^|[,。;])长(?:度)?',
    width:'(?:厂房|车间|厂区|场地)宽(?:度)?|(?:^|[,。;])宽(?:度)?|(?:厂房|车间|厂区|场地)(?:尺寸)?长(?:度)?[^,。;宽]{1,22}宽(?:度)?',
    safety:'(?:最小)?(?:设备|安全|设备安全|设备之间的)?间距',aisle:'(?:安全|公共|物流)?通道(?:宽度|宽)?',
    installMM:'(?:安装|定位)(?:允许)?(?:误差|偏差|公差)(?:为|:)?(?:±|\\+/-)?'
  }))matches('(?:'+key+')'+prefix+num+unit+'(?![²平方])',(x,u)=>add(k,+x*scale[u]*(k==='installMM'?1000:1)));
  matches('(?:设备预算|预算|投资上限)'+prefix+'[¥￥]?'+num+'(万元|万|千元|元|块)?(?![\\d.])',(v,u)=>add('budget',+v*(u?.startsWith('万')?1000000:u==='千元'?100000:100)));
  matches('(?:每日|每天|日产量?|日目标|日生产目标)(?:需要|计划|要求)?(?:生产|产量|目标|出厂|完成)?'+prefix+num+'(万)?(?:件|个|套|瓶|台)',(v,w)=>add('target',+v*(w?10000:1)));
  matches(num+'(万)?(?:件|个|套|瓶|台)/(?:天|日)',(v,w)=>add('target',+v*(w?10000:1)));
  matches('(?:每天|每日|工作|净生产时间|生产时间|工时|运行|开工|生产)'+prefix+num+'(小时|分钟|h)',(v,u)=>add('hours',+v/(u==='分钟'?60:1)));
  for(const k of bad)delete data[k];
  return {data,bad};
}
export function bindFields(app,s){
  const input=app.querySelector('#request');
  if(!input)return;
  const box=document.createElement('div');box.className='demandFields';box.id='demandFields';
  app.querySelector('#analyze').before(box);
  const old={...s,target:s.daily?.target,hours:s.daily?.hours??s.dayHours,budget:s.budget==null?null:s.budget/100};
  const excluded=new Set();
  box.onchange=e=>{const k=e.target.dataset.param;if(e.target.checked)excluded.delete(k);else excluded.add(k)};
  function show(){
    const {data,bad}=extract(input.value),items=Object.entries(data);
    const missing=Object.keys(fields).filter(k=>!(k in data)&&!bad.has(k)&&k!=='installMM');
    const entries=items.map(([k,v])=>{
      const [label,u]=fields[k],value=k==='budget'?v/100:v;
      const keep=!!s.lines.length&&old[k]!=null&&old[k]!==value;
      return `<label><input type="checkbox" data-param="${k}" ${!keep&&!excluded.has(k)?'checked':''}>${label} <b>${value} ${u}</b>${keep?'<small>当前 '+old[k]+u+'，勾选替换</small>':''}</label>`;
    });
    box.innerHTML=`<strong>识别参数 · ${items.length} 项</strong>
      ${entries.length?'<div>'+entries.join('')+`</div><p>点击分析时应用勾选项。未勾选的参数沿用当前设置。${data.target&&!data.hours?'未填工时则沿用已有值，首次默认 8 小时。':''}</p>`:'<p>可写“厂房 42×22 米，设备预算 50 万元，每天 2000 件，工作 8 小时”。</p>'}
      ${bad.size?'<p class="parseWarn">数值冲突或超出范围，请核对 '+[...bad].map(k=>fields[k][0]).join('、')+'</p>':''}
      ${missing.length?'<small>未从文字识别 · '+missing.map(k=>fields[k][0]).join('、')+'。可在后续步骤填写。</small>':''}`;
  }
  input.addEventListener('input',show);show();
}
export function applyFields(app,s){
  const {data}=extract(s.request);
  for(const el of app.querySelectorAll('#demandFields input:checked')){
    const k=el.dataset.param;if(!(k in data))continue;
    if(k==='hours'){s.dayHours=data[k];if(s.daily)s.daily.hours=data[k]}
    else if(k==='target')s.daily={hours:s.daily?.hours??s.dayHours??8,split:s.daily?.split??false,target:data[k]};
    else s[k]=data[k];
  }
}

