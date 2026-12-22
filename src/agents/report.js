import {inspectionHTML,checkLabel} from './inspection.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
import {decisionData} from './decision.js';
import {capacityRows,capacitySummary} from './capacity.js';
import {priceList,investmentStatus,subtotal} from './investment.js';
import {relationsOf,describeRel} from './relations.js';
import {doorName} from './doors.js';

export function reportPage(s,title,svg){
  const l=s.layouts[s.picked],decision=decisionData(s),prices=priceList(s),cost=investmentStatus(prices,s.budget);
  const fmt=n=>Number(n.toFixed(4)),money=n=>n==null?'待报价':'¥'+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const table=(head,rows)=>'<table><thead><tr>'+head.map(t=>'<th>'+esc(String(t))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+esc(String(cell))+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const chapter=(no,label)=>`<header><b>LineForge 智造经纬　/　${no}</b><span>${esc(title)}</span></header><h1>${label}</h1>`;
  const box=t=>'<div class="box">'+esc(t)+'</div>';
  const time=s.lines.flatMap(capacityRows);
  const links=relationsOf(l.placements);
  const long=l.placements.length>9;
  const investmentBlock=`<h2>设备投资</h2>
  ${box((s.budget==null?'未设全厂预算':'全厂预算 '+money(s.budget))+' · '+cost.title)}
  ${table(['产线','设备数量','购置费'],prices.map(v=>[v.name,v.items.reduce((n,t)=>n+t.qty,0),subtotal(v.items).text]))}
  <small>仅统计购置费。标有示例的价格、节拍仅供演示，缺失报价不按零元处理。</small>`;
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>LineForge 智造经纬 · ${esc(title)} · 生产线布局设计报告</title><style>
  @page{size:A4;margin:14mm 15mm}
  *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  body{margin:0;background:#eaf0f0;color:#203945;font:14px/1.62 "Microsoft YaHei",system-ui,sans-serif;overflow-wrap:anywhere}
  section{max-width:210mm;margin:16px auto;background:white;padding:14mm 15mm;break-before:page}
  section:first-of-type{break-before:auto}
  header{display:flex;justify-content:space-between;gap:18px;border-top:4px solid #006a60;padding-top:10px;color:#096b60;font-size:13px}
  header b{white-space:nowrap}h1{font-size:27px;margin:16px 0}h2{font-size:17px;color:#07665e;margin:19px 0 7px;break-after:avoid}
  .summary{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
  .summary div,.box{padding:10px 12px;background:#e9f5f1;border-radius:5px}
  .summary b{display:block;font-size:17px}.box{border-left:3px solid #048070;margin:10px 0;white-space:pre-wrap}
  svg{display:block;width:100%;height:auto;max-height:94mm;break-inside:avoid}
  table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:10px;font-variant-numeric:tabular-nums}
  th,td{text-align:left;padding:7px 5px;border-bottom:1px solid #d5e1de}th{background:#224452;color:white}tr{break-inside:avoid}tr:nth-child(even){background:#f5f8f8}
  small{display:block;color:#526673;font-size:12px}p{margin:7px 0;white-space:pre-wrap}
  @media print{body{background:white}section{padding:0;margin:0;max-width:none}}
  .compact svg{max-height:79mm}.compact td,.compact th{padding:5px 4px}.compact h2{margin-top:12px}.compact h1{margin:11px 0}.compact .box{margin:7px 0;padding:8px 10px}small{break-before:avoid}p{orphans:2;widows:2}</style><body class="${long?'compact':''}"><section>${chapter('01','生产线布局设计报告')}
  <div class="summary">${[['已选布局',l.name],['综合评分',l.score+' 分'],['搬运距离',fmt(l.distance)+' m'],['布局范围',fmt(l.envelope)+' m²']].map(([k,v])=>'<div>'+k+'<b>'+esc(v)+'</b></div>').join('')}</div>
  <p>厂房 ${s.length} × ${s.width} 米　设备间距 ${s.safety} 米　通道宽 ${s.aisle} 米　${s.lines.length} 条线 · ${l.placements.reduce((n,p)=>n+(p.qty||1),0)} 台设备</p>
  ${svg}<small>每格 1 米，左下角为原点。蓝点为进料，橙点为出料，编号对应设备清单。</small>
  <h2>方案比较</h2>
  ${table(['方案','搬运距离','布局范围','评分','特点或未通过原因'],decision.rows.map(({l:v,cells,summary})=>[v.name+" · "+checkLabel(v),...(cells?cells.map(c=>c.amount+' '+c.unit):['—','—']),v.score??'未通过',summary]))}
  ${box(decision.reason)}<small>几何部分共 25 点，其中搬运占 ${s.flow}%，紧凑占 ${100-s.flow}%。布局范围包括设备间的空隙，设备本身占地 ${fmt(l.area)} m²。</small>
  ${s.memo?'<h2>设计备注</h2><p>'+esc(s.memo)+'</p>':''}</section>
  <section>${chapter('02','工序、设备与投入')}
  ${s.lines.map((line,i)=>'<h2>'+(i+1)+' 线 · '+esc(line.title)+'</h2><p>'+esc(line.request)+'</p>').join('')}
  ${table(['工位','产线','工序 / 设备','长 × 宽 (m)','中心 X，Y (m)','角度','节拍 (秒/件)'],l.placements.map((p,i)=>[i+1,p.line+1,p.step+' / '+p.name,p.w+' × '+p.h,fmt(p.x)+'，'+fmt(p.y),(p.angle||0)+'°'+(p.locked?' 锁定':''),time[i].seconds==null?'未填':time[i].seconds+(time[i].demo?' 示例':'')]))}
  <h2>理论产能</h2>${s.lines.map((v,i)=>'<p>'+esc(capacitySummary(v,i))+'</p>').join('')}
  <small>按各线稳定串联生产估算，每班净生产秒数除以最慢工位节拍后向下取整，未计启动、阻塞和故障。</small>
  ${long?'':investmentBlock}</section>
  <section>${chapter('03','搬运路线与检查结果')}
  ${inspectionHTML(l)}${box((s.zones.some(z=>z.type==='出入口')?'已包含厂门接入路线。':'未设置出入口，仅检查工位间搬运。'))}
  ${s.zones.length?'<h2>设施与预留区</h2>'+table(['设施','左下角坐标 (m)','长 × 宽 (m)'],s.zones.map(z=>[doorName(z),z.left+'，'+z.bottom,z.w+' × '+z.h])):''}
  <h2>分段搬运</h2>
  ${table(['产线','起点 → 终点','方式','方向','距离 (m)'],l.transfers.map(t=>[t.line+1,t.label||((t.from+1)+' → '+(t.to+1)),({belt:'传送带',cart:'转运车',arm:'机械臂',in:'进厂',out:'出厂'})[t.kind],t.ports||'—',fmt(t.distance)]))}
  <h2>持续位置约束</h2>${links.length?links.map(r=>'<p>'+esc(describeRel(r))+'</p>').join(''):'未设置'}
  <h2>需要留意</h2>${l.issues.map(v=>'<p>'+esc(v.text)+'</p>').join('')||'本轮检查没有额外提示。'}
  ${long?'</section><section>'+chapter('04','投资预算与设备报价'):''}${long?investmentBlock:''}<h2>设备报价明细</h2>${table(['产线','设备','数量','单价','小计'],prices.flatMap((v,i)=>v.items.map(t=>[i+1,t.name,t.qty,money(t.cents)+(t.demo?' 示例':''),money(t.cents===null?null:t.qty*t.cents)])))}
  <small>课程设计演示 · 结论仅适用于本次输入和已实现的检查规则，实际建设前需另行工程复核。</small></section></body></html>`;
}
export function openReport(app,s){
  const svg=app.querySelector('.fit-map .drawing-scroll>svg').cloneNode(true);
  const html=reportPage(s,app.querySelector('#projectTitle').value,svg.outerHTML);
  const dlg=document.createElement('dialog');dlg.className='reportDlg';
  dlg.innerHTML=`<div class="relActions"><b>${s.layouts[s.picked].lastRun?.events?.length?"待复核 · ":""}报告预览 · A4</b><button class="primary" disabled>打印 / 保存为 PDF</button><button class="soft">下载网页版报告</button><button class="soft">关闭</button></div><iframe title="设计报告预览"></iframe>`;
  const [print,download,close]=dlg.querySelectorAll('button'),frame=dlg.querySelector('iframe');
  frame.onload=()=>print.disabled=false;frame.srcdoc=html;
  print.onclick=()=>frame.contentWindow.print();
  download.onclick=()=>{const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));link.download='产线布局设计报告.html';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)};
  close.onclick=()=>dlg.close();dlg.onclose=()=>dlg.remove();app.append(dlg);dlg.showModal();
}
