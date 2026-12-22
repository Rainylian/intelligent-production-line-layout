import {groupItem,capacityRows,deviceCount} from './capacity.js';
import {esc} from './shared.js?v=18.76-ui.20261219';

const investmentRule='按配置台数计费，同线同型号合并数量。仅计设备购置费，不含安装、搬运设施和运营支出。各布局共用设备清单，不重复计费。';
const yuan=n=>'¥'+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const validCents=v=>v===null||Number.isSafeInteger(v)&&v>=0;
export function readPrices(data,line){
  if(data==null)return [];
  if(!Array.isArray(data)||!data.every(p=>line.equipment.some(m=>m.id===p.id)&&validCents(p.cents)&&typeof p.demo==='boolean'))throw Error('设备单价无效');
  return data.map(({id,cents,demo})=>({id,cents,demo}));
}
export function readBudget(value){
  if(value===undefined)return null;
  if(!validCents(value))throw Error('预算无效');
  return value;
}
export function priceList(s){
  return s.lines.map((l,i)=>{
    const items=new Map();
    const rows=capacityRows(l);for(const [j,id] of l.machines.entries()){const qty=rows[j].qty;
      if(items.has(id)){items.get(id).qty+=qty;continue}
      const m=l.equipment.find(v=>v.id===id),saved=l.prices?.find(v=>v.id===id);
      const initial=m.cost==null?null:Math.round(Number((m.cost*100).toPrecision(15)));
      items.set(id,{id,name:m.name,qty,cents:saved?saved.cents:validCents(initial)?initial:null,demo:saved?.demo||false});
    }
    return {name:(i+1)+' 线 · '+l.title,items:[...items.values()]};
  });
}
export function subtotal(items){
  const sum=items.reduce((n,r)=>n+(r.cents??0)*r.qty,0);
  const missing=items.reduce((n,r)=>n+(r.cents===null?r.qty:0),0);
  const demo=items.some(r=>r.demo);
  const text=(demo?'含示例价格 · ':'')+(missing?'已知金额 ':'设备合计 ')+(Number.isSafeInteger(sum)?yuan(sum):'金额过大')+(missing?' · '+missing+' 台待报价':'');
  return {sum,missing,text};
}
export function investmentStatus(lines,budget){
  const items=lines.flatMap(l=>l.items);
  const {sum,missing,text}=subtotal(items);
  if(!Number.isSafeInteger(sum))return {title:'合计超出精确计算范围，请核对单价',invalid:true,note:''};
  const over=budget!=null&&sum>budget;
  const status=budget==null?'未设预算':over?(missing?'至少':'')+'超预算 '+yuan(sum-budget):missing?'报价未齐，暂不能判定是否达标':budget===sum?'恰好用完预算':'预算剩余 '+yuan(budget-sum);
  const max=Math.max(0,...items.map(r=>r.cents*r.qty));
  const largest=lines.flatMap(l=>l.items.filter(r=>r.cents*r.qty===max).map(r=>l.name.split(' · ')[0]+' '+r.name));
  const note=max?(missing?'已报价项目中，':'')+'最高单项支出为 '+largest.join('、')+(largest.length>1?'，每项 ':'，金额 ')+yuan(max)+'，占'+(missing?'已知金额':'总额')+'的 '+(100*max/sum).toFixed(1)+'%。'+(over?'可优先核对数量与报价。':''):'';
  return {title:text+' · '+status,note,over};
}
export function investmentText(s){
  const lines=priceList(s),r=investmentStatus(lines,s.budget);
  return [investmentRule,'全厂预算 '+(s.budget==null?'未设':yuan(s.budget)),r.title,r.note,...lines.flatMap(l=>[l.name+' · '+subtotal(l.items).text,...l.items.map(v=>v.name+' × '+v.qty+' 台 · '+(v.cents===null?'待报价':(v.demo?'示例 ':'')+yuan(v.cents)+' / 台 · '+yuan(v.cents*v.qty)))])].join('\n');
}
export function investmentTools(app,s,save,render){
  const host=document.createElement('section'),dlg=document.createElement('dialog');
  host.className='investBox';dlg.className='capDlg investDlg';
  app.querySelector('.capSummary').after(host);app.append(dlg);
  function show(){
    const lines=priceList(s),r=investmentStatus(lines,s.budget);
    host.innerHTML=`<div><span><strong>全厂设备投资</strong>　${s.budget==null?"":"预算 "+yuan(s.budget)+" · "}${esc(r.title)}</span><button class="soft" id="investment">设备与预算</button></div>
    ${s.stage===5?lines.map(l=>`<div>${esc(l.name)} · ${subtotal(l.items).text}</div>`).join('')+'<p>'+esc(r.note)+'</p><small>'+investmentRule+'</small>':''}`;
    host.classList.toggle('over',!!r.over);
    host.querySelector('button').onclick=()=>open(priceList(s));
  }
  function open(lines){
    const items=lines.flatMap(l=>l.items);
    const field=(n,label,key)=>`<input type="number" min="0" step="0.01" max="90071992547409.9" aria-label="${esc(label)}" ${key} placeholder="选填" value="${n==null?'':n/100}">`;
    dlg.innerHTML=`<form><div class="panel-head"><h3>设备投资与预算</h3><button type="button" class="soft" id="cancelPrice">取消</button></div>
    <p>${investmentRule}</p>
    <div class="capInputs"><label>全厂设备预算（元）${field(s.budget,'全厂设备预算','id="budget"')}</label><button type="button" class="soft" id="priceDemo">用示例补齐空项</button></div>
    <div class="capResult" aria-live="polite"></div>
    <p><small>留空表示待报价，填 0 表示无需购置支出。各线单独定价，不修改设备库原价。示例价格仅用于演示。</small></p>
    ${lines.map(l=>`<div class="moneyHead"><strong>${esc(l.name)}</strong><b></b></div>
    <div class="moneyRow"><small>设备</small><small>数量</small><small>单价（元）</small><small>小计（元）</small></div>
    ${l.items.map(v=>`<label class="moneyRow"><span>${esc(v.name)} <small></small></span><span>${v.qty}</span>${field(v.cents,l.name+' '+v.name+' 单价','data-price')}<output></output></label>`).join('')}`).join('')}
    <button type="submit" class="primary">应用设备预算</button></form>`;
    const q=x=>dlg.querySelector(x),inputs=[...dlg.querySelectorAll('[data-price]')];
    const parse=v=>v.value===''?null:Math.round(v.valueAsNumber*100);
    function update(){
      inputs.forEach((v,i)=>{
        const r=items[i];r.cents=v.validity.valid?parse(v):null;
        const row=v.closest('label');
        row.querySelector('small').textContent=r.demo?'示例':'';
        row.querySelector('output').textContent=r.cents===null?'待报价':yuan(r.cents*r.qty);
      });
      dlg.querySelectorAll('.moneyHead b').forEach((v,i)=>v.textContent=subtotal(lines[i].items).text);
      const budget=parse(q('#budget')),r=investmentStatus(lines,budget),box=q('.capResult');
      const valid=q('form').checkValidity()&&!r.invalid;
      box.classList.toggle('over',!!r.over||!valid);
      box.innerHTML=valid?'<strong>'+esc(r.title)+'</strong><div>'+esc(r.note)+'</div>':r.invalid?r.title:'请输入非负金额，最多保留两位小数。';
      q('[type=submit]').disabled=!valid;
      return budget;
    }
    q('#cancelPrice').onclick=()=>dlg.close();
    q('#priceDemo').onclick=()=>{inputs.forEach((v,i)=>{if(!v.value){v.value=[8500,24000,36000,18000,12500,22000,6000][i%7];items[i].demo=true}});update()};
    q('form').oninput=ev=>{const i=inputs.indexOf(ev.target);if(i>=0)items[i].demo=false;update()};
    q('form').onsubmit=ev=>{
      ev.preventDefault();const budget=update();if(q('[type=submit]').disabled)return;
      s.budget=budget;
      lines.forEach((l,i)=>s.lines[i].prices=readPrices(l.items,s.lines[i]));
      s.saved=false;app.querySelector('#savedNote')?.remove();dlg.close();save();render();
    };
    update();dlg.showModal();dlg.scrollTop=0;
  }
  show();
}


