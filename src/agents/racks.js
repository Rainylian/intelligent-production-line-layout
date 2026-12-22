import {esc} from './shared.js?v=18.76-ui.20261219';

// Paired side shelves keep the station origin and main transfer ports fixed.
export function rackPlan(width,count,depth=0){
  if(!count)return null;
  const cols=Math.max(1,Math.floor((width-.1)/.5));
  const rows=Math.ceil(count/(2*cols));
  const pitch=Math.min(.5,width/cols);
  const bays=Array.from({length:count},(_,i)=>{
    const slot=Math.floor(i/2),row=Math.floor(slot/cols);
    const n=Math.min(cols,Math.ceil(count/2)-row*cols);
    return {x:(slot%cols-(n-1)/2)*pitch,y:(i%2?-1:1)*(depth/2+.35+row*.5)};
  });
  return {count,bays,depth,extra:+(rows+.2).toFixed(2),pitch,area:count*pitch*.5};
}
export function suggest(prev,next,seconds){
  if(!prev.seconds||!next.seconds||!(seconds>0))return null;
  const excess=seconds*(prev.qty/prev.seconds-next.qty/next.seconds);
  return Math.max(0,Math.ceil(+excess.toPrecision(13)));
}
export function rackControls(dlg,line,rows,refresh,global){
  const box=dlg.querySelector('.rackPanel');
  const initial=rows.map(r=>r.rack);
  box.innerHTML=`<summary>实体缓存区 · 按工位配置与推荐</summary>
  <p>按相邻工位在指定时间内的理论产量差向上取整，考虑并联台数。持续积压仍需调整节拍。示例节拍只供演示。</p>
  <div class="rackActions"><label>缓冲时长（秒） <input id="rackSeconds" type="number" min="1" max="3600" step="1" required value="${line.capacity?.windowSec??60}"></label>
  <button type="button" class="soft" id="rackFill">按建议增设</button></div>
  <div class="rackLine"><b>下游工位</b><b>建议件数</b><b>配置件数</b><b>新增预留面积</b></div>
  ${rows.slice(1).map((r,k)=>`<div class="rackLine"><span>${k+2} · ${esc(r.step)}</span><strong></strong><input type="number" min="0" max="50" step="1" data-rack="${k+1}" value="${r.rack??''}" placeholder="沿用" aria-label="${esc(r.step)} 缓存件数"><span></span></div>`).join('')}
  <p class="rackSum" aria-live="polite"></p>
  <small>留空沿用全项目仿真缓存（当前 ${global} 件，不占地）。填 0 关闭，填 1–50 建实体位，替代全局值。每件按 0.5 × 0.5 米示例位估算，两侧对称预留，含各 0.1 米间隔。随工位移动，进出料走局部左右侧。未计货架费用及存取时间。</small>`;
  const inputs=[...box.querySelectorAll('[data-rack]')],win=box.querySelector('#rackSeconds'),fill=box.querySelector('#rackFill');
  fill.onclick=()=>{
    inputs.forEach((input,k)=>{
      const r=rows[k+1];
      if(r.rec>0&&r.rec<=50&&r.rec>(r.rack??0))input.value=r.rec;
    });
    refresh();
  };
  return {
    changed:()=>rows.some((r,j)=>r.rack!==initial[j]),
    update(valid){
      const seconds=win.valueAsNumber;
      let area=0,count=0,over=false,missing=false,add=false;
      inputs.forEach((input,k)=>{
        const i=k+1,r=rows[i],el=input.parentNode;
        r.rack=input.value===''?null:input.valueAsNumber;
        const w=line.equipment.find(m=>m.id===line.machines[i]).w;
        r.rec=valid?suggest(rows[k],r,seconds):null;
        if(r.rec==null)missing=true;
        if(r.rec>50)over=true;
        if(r.rec>0&&r.rec<=50&&r.rec>(r.rack??0))add=true;
        el.querySelector('strong').textContent=r.rec==null?'—':r.rec>50?'>50':r.rec;
        const extra=input.validity.valid&&r.rack?rackPlan(w,r.rack).extra*w:0;
        area+=extra;count+=input.validity.valid?r.rack||0:0;
        el.lastElementChild.textContent=extra?extra.toFixed(2)+' m²':r.rack===0?'关闭':'—';
      });
      fill.disabled=!valid||!add;
      box.querySelector('.rackSum').textContent=!valid?'请检查输入，缓存件数须为 0–50 的整数。':'本线实体缓存 '+count+' 件 · 新增预留 '+area.toFixed(2)+' m²。'+(missing?'缺少节拍的工位暂不推荐。':'')+(over?'超过 50 件的建议不自动应用，请优先调整节拍。':'');
      return seconds;
    }
  };
}
