// One input becomes one finished unit. Counts are cumulative, stocks are instantaneous.
const count=row=>row.filter(d=>d!==null).length;
export function ledger(line){
  const {raw:r,lastStation:i}=line.run;
  const stages=[{units:r.completed[i],at:r.firstComplete[i]}];
  const freight=!!line.legs?.length;
  if(freight)for(const index of [i,i+1,i+2]){
    stages.push({units:r.released[index],at:r.firstRelease[index]});
  }
  const input=r.released[0]+(freight?0:count(r.slots[0]));
  const remaining=r.queues.reduce((n,q)=>n+q.items.length,0)+r.slots.slice(freight?1:0).reduce((n,row)=>n+count(row),0);
  const waiting=r.slots[i].filter(t=>t!==null&&t<=r.time).length;
  const moving=freight?count(r.slots[i+1])+count(r.slots[i+2]):0;
  const stock=freight?r.queues[i+1].items.length:0;
  const produced=stages[0].units,exit=stages.at(-1).units;
  const valid=input===remaining+exit&&produced===waiting+moving+stock+exit&&
    (!freight||produced-stages[1].units===waiting&&stages[1].units-stages[2].units===count(r.slots[i+1])&&
    stages[2].units-exit===stock+count(r.slots[i+2]));
  return {stages,input,remaining,waiting,moving,stock,valid};
}
export function validStages(stages,made,shipped,time){
  return Array.isArray(stages)&&stages.length===(shipped==null?1:4)&&stages[0]?.units===made&&
    (shipped==null||stages[3]?.units===shipped)&&stages.every((v,k)=>v&&Number.isSafeInteger(v.units)&&v.units>=0&&
    (!k||v.units<=stages[k-1].units)&&(v.units===0?v.at===null:Number.isFinite(v.at)&&v.at>0&&v.at<=time&&(!k||v.at>=stages[k-1].at)));
}
const names=['加工完成','车辆接货','成品入库','出厂'];
const stamp=t=>t===null?'—':t<.005?'不足 0.01 秒':+t.toFixed(2)+' 秒';
export function savedLedger(r){
  return r.stages?'<small>首件时间　'+r.stages.map((v,k)=>names[k]+' '+stamp(v.at)).join('　·　')+'</small>':'';
}
export function balancePanel(line){
  const {stages,input,remaining,waiting,moving,stock,valid}=ledger(line);
  const freight=stages.length===4;
  const ok=valid&&validStages(stages,line.run.made,freight?line.run.raw.made:null,line.run.time);
  return `<section class="materialCheck">
    ${freight?`<div class="stageCounts">${stages.map((v,i)=>`<div>${names[i]}<b>${v.units} 件</b><small>首件 ${stamp(v.at)}</small></div>`).join('')}</div>
    <p>已完工的 ${stages[0].units} 件中，待接货 ${waiting} 件，运输中 ${moving} 件，成品库存 ${stock} 件，已出厂 ${stages[3].units} 件。车辆开始装货时记为接货，送达成品区并交接后记为入库。</p>`:''}
    <p class="${ok?'balanced':'warning'}"><b>${ok?'数量核对一致':'数量异常，请复核仿真'}</b>　${freight?'原料区累计接收':'首站累计投料'} ${input} 件 ＝ ${freight?'厂内留存':'线内留存'} ${remaining} 件 ＋ ${freight?'已出厂':'已完工'} ${stages.at(-1).units} 件</p>
  </section>`;
}
