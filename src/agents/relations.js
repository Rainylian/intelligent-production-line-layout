import {inspectSpace} from './audit.js';
import {esc} from './shared.js?v=18.76-ui.20261219';

const kindsRel={row:'水平对齐',col:'垂直对齐',left:'左边对齐',right:'右边对齐',top:'上边对齐',bottom:'下边对齐',dx:'固定水平偏移',dy:'固定垂直偏移',offset:'固定相对坐标',gx:'水平净距',gy:'垂直净距',ex:'水平等净距',ey:'垂直等净距',mid:'固定中点',rigid:'刚性组合'};
export const relationsOf=ps=>ps[0]?.relations||[];
const roundRel=v=>Number(v.toFixed(8));
export function describeRel(r){
  return kindsRel[r.kind]+' · '+r.ids.map(i=>i+1).join(' → ')+(['dx','dy','offset','gx','gy'].includes(r.kind)?'（'+r.values.join('，')+' 米）':'');
}
function relationsMatrix(ps,rules,axis){
  const size=axis==='x'?'w':'h',x=axis==='x',eq=[];
  for(const r of rules){
    const {kind:k,ids,values:v}=r;
    const add=(terms,target)=>eq.push({terms,target});
    const half=id=>ps[id][size]/2;
    const pair=(i,j,t)=>add([[i,-1],[j,1]],t);
    if(k==='mid'){add([[ids[0],1],[ids[1],-2],[ids[2],1]],0);continue}
    if(k===(x?'ex':'ey')){
      for(let j=1;j<ids.length-1;j++){
        const [a,b,c]=ids.slice(j-1,j+2);
        add([[a,1],[b,-2],[c,1]],half(c)-half(a));
      }
      continue;
    }
    ids.slice(1).forEach((id,j)=>{
      const a=ids[0];
      if(k==='rigid')pair(a,id,v[j*2+(x?0:1)]);
      if(k==='offset')pair(a,id,v[x?0:1]);
      if(k===(x?'dx':'dy'))pair(a,id,v[0]);
      if(k===(x?'col':'row'))pair(a,id,0);
      if(k===(x?'left':'bottom'))pair(a,id,half(id)-half(a));
      if(k===(x?'right':'top'))pair(a,id,half(a)-half(id));
      if(k===(x?'gx':'gy'))pair(ids[j],id,half(ids[j])+half(id)+v[0]);
    });
  }
  return eq;
}
export function verifyRules(ps,rules){
  if(!Array.isArray(rules))return false;
  for(const r of rules){
    if(!r||!Object.hasOwn(kindsRel,r.kind)||!Array.isArray(r.ids)||!Array.isArray(r.values))return false;
    const {kind:k,ids,values:v}=r;
    const n=ids.length;
    if(n<2||new Set(ids).size!==n||ids.some(i=>!Number.isInteger(i)||!ps[i]))return false;
    if(k==='mid'&&n!==3||['ex','ey'].includes(k)&&n<3||['offset','dx','dy'].includes(k)&&n!==2)return false;
    if(v.length!==(k==='rigid'?2*(n-1):k==='offset'?2:['dx','dy','gx','gy'].includes(k)?1:0)||!v.every(Number.isFinite)||['gx','gy'].includes(k)&&v[0]<0)return false;
  }
  return ['x','y'].every(a=>relationsMatrix(ps,rules,a).every(({terms,target})=>Math.abs(terms.reduce((n,[i,c])=>n+c*ps[i][a],0)-target)<1e-6));
}
// Solve only displacement, keeping free variables at the original coordinates.
export function solveLinks(ps,rules,drivers=[],anchors=[]){
  const out=ps.map(p=>({...p}));
  for(const axis of ['x','y']){
    const n=ps.length,eq=relationsMatrix(ps,rules,axis);
    ps.forEach((p,i)=>{if(p.locked||drivers.includes(i))eq.push({terms:[[i,1]],target:p[axis]})});
    const rows=eq.map(({terms,target})=>{
      const row=new Float64Array(n+1);row[n]=target;
      for(const [i,c] of terms){row[i]+=c;row[n]-=ps[i][axis]*c}
      return row;
    });
    const pivots=[];
    const order=ps.map((_,i)=>i).sort((a,b)=>Number(anchors.includes(a))-Number(anchors.includes(b))||b-a);
    for(const col of order){
      const j=pivots.length,k=rows.findIndex((r,i)=>i>=j&&Math.abs(r[col])>1e-10);
      if(k<0)continue;
      [rows[j],rows[k]]=[rows[k],rows[j]];
      const pivot=rows[j],factor=pivot[col];
      for(let z=0;z<=n;z++)pivot[z]/=factor;
      for(const r of rows)if(r!==pivot&&Math.abs(r[col])>1e-10){
        const f=r[col];for(let z=0;z<=n;z++)r[z]-=f*pivot[z];
      }
      pivots.push(col);
    }
    if(rows.slice(pivots.length).some(r=>Math.abs(r[n])>1e-7))return null;
    pivots.forEach((i,j)=>{if(Math.abs(rows[j][n])>1e-9)out[i][axis]=roundRel(ps[i][axis]+rows[j][n])});
  }
  return verifyRules(out,rules)?out:null;
}
export function linkedMove(ps,next){
  const rules=relationsOf(ps);if(!rules.length)return next;
  const drivers=ps.flatMap((p,i)=>p.x!==next[i].x||p.y!==next[i].y?[i]:[]);
  if(drivers.some(i=>ps[i].locked))return null;
  const anchors=rules.filter(r=>['ex','ey','mid'].includes(r.kind)).flatMap(r=>[r.ids[0],r.ids.at(-1)]);
  return solveLinks(next,rules,drivers,anchors);
}
export function newOverlap(s,ps,next){
  const changed=new Set(next.flatMap((p,i)=>['x','y','w','h'].some(a=>p[a]!==ps[i][a])?[i]:[]));
  return inspectSpace(s,next).find(t=>t.level==='error'&&t.ids.some(i=>changed.has(i)))?.text;
}
export function selectionPanel(app,s,ps,e,refresh,commit){
  const q=a=>app.querySelector(a),map=q('.mapFrame svg');
  if(e.selectionLayout!==s.picked){e.selection=[];e.selectionLayout=s.picked}
  const ids=e.selection=(e.selection||[]).filter(i=>ps[i]);
  const rules=relationsOf(ps);
  const tools=document.createElement('div');tools.className='relTools';
  tools.innerHTML=`<button class="soft" id="boxSelect" aria-pressed="${!!e.box}">框选</button><button id="manageRel" class="soft">多选与约束</button><button id="clearSel" class="soft" ${ids.length?'':'disabled'}>清除选择</button><label><input id="drawRel" type="checkbox" ${e.draw?'checked':''}>显示约束</label><small>已选 ${ids.length} 台 · ${rules.length} 条约束</small>`;
  q('.partList').before(tools);
  const tell=msg=>{const live=q('#live-space');live.hidden=false;live.className='error';live.textContent=msg;clearTimeout(e.timer);e.timer=setTimeout(()=>live.hidden=true,4600)};
  const toggle=i=>{if(e.group)e.group=false;if(ids.includes(i))ids.splice(ids.indexOf(i),1);else ids.push(i);e.index=i;refresh()};
  ids.forEach(i=>{q('[data-station="'+i+'"]').classList.add('multiChosen');q('[data-part="'+i+'"]').classList.add('multiChosen')});
  app.querySelectorAll('[data-part]').forEach(b=>b.addEventListener('click',v=>{
    if(v.ctrlKey||v.metaKey){v.stopImmediatePropagation();toggle(+b.dataset.part)}
    else e.selection=[];
  },true));
  q('#clearSel').onclick=()=>{e.selection=[];refresh()};
  q('#boxSelect').onclick=()=>{e.box=!e.box;refresh()};
  q('#drawRel').onchange=ev=>{e.draw=ev.target.checked;refresh()};
  if(e.draw){
    const overlay=document.createElementNS(map.namespaceURI,'g');overlay.setAttribute('pointer-events','none');
    overlay.innerHTML=rules.map(r=>`<polyline points="${r.ids.map(i=>ps[i].x*48+','+(s.width-ps[i].y)*48).join(' ')}" stroke="#883bc3" stroke-width="2" stroke-dasharray="5 4" fill="none" vector-effect="non-scaling-stroke"/>`).join('');
    map.append(overlay);
  }
  if(e.box)map.style.touchAction='none';
  map.addEventListener('pointerdown',v=>{
    if(v.button!==0||!(e.box||v.shiftKey)||v.target.closest('[data-station]'))return;
    v.preventDefault();v.stopImmediatePropagation();map.setPointerCapture(v.pointerId);
    const inv=map.getScreenCTM().inverse(),pt=t=>new DOMPoint(t.clientX,t.clientY).matrixTransform(inv),a=pt(v);
    const rect=document.createElementNS(map.namespaceURI,'rect');rect.setAttribute('class','selectRect');map.append(rect);
    const drag=t=>{const b=pt(t),box=[Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(a.x-b.x),Math.abs(a.y-b.y)];['x','y','width','height'].forEach((k,i)=>rect.setAttribute(k,box[i]));return box};
    map.onpointermove=drag;map.onpointercancel=refresh;
    map.onpointerup=t=>{
      const [x,y,w,h]=drag(t);
      const found=ps.flatMap((p,i)=>p.x*48>=x&&p.x*48<=x+w&&(s.width-p.y)*48>=y&&(s.width-p.y)*48<=y+h?[i]:[]);
      e.selection=[...new Set([...(v.ctrlKey?ids:[]),...found])];e.index=e.selection[0]??e.index;e.group=e.box=false;refresh();
    };
  },true);
  q('#manageRel').onclick=()=>openRelationDialog(app,s,ps,e,refresh,commit);
  return {tell,toggle};
}
export function openRelationDialog(app,s,ps,e,refresh,commit){
  const dlg=document.createElement('dialog'),rules=relationsOf(ps);
  dlg.className='relDlg';app.append(dlg);
  const q=a=>dlg.querySelector(a);
  let chosen=e.selection.length?[...e.selection]:[e.index];
  dlg.innerHTML=`<div class="panel-head"><h3>多选与位置约束</h3><button class="soft" id="relCancel">取消</button></div>
    <p>按选择顺序编号。也可在画布按 Ctrl 多选，或按 Shift 从空白处框选设备中心。拖动任一选中设备可整体移动。应用关系后自动清除多选。</p>
    <div class="relList">${ps.map((p,i)=>`<button class="soft" data-relid="${i}">${i+1} · ${esc(p.name)} ${p.locked?'🔒':''}</button>`).join('')}</div>
    <div class="relActions"><b id="pickOrder"></b><button class="soft" id="pickLine">选中当前线</button><button class="soft" id="pickNone">清空</button><button class="soft" id="pickDone">只应用选择</button></div>
    <div class="relActions"><label>操作 <select id="relKind">${Object.entries(kindsRel).map(([v,name])=>`<option value="${v}">${name}</option>`).join('')}</select></label><span id="relValues"></span>
    <label><input type="checkbox" id="keepRel" checked> 保持位置关系</label></div>
    <p id="relHelp"></p><div class="relActions"><button class="primary" id="applyRel">应用</button><span role="alert" id="relError"></span></div>
    <h4>本方案的持续约束 · ${rules.length}</h4>
    ${rules.map((r,i)=>`<div class="relActions">${esc(describeRel(r))}<button data-remove-rel="${i}" class="soft">解除</button></div>`).join('')||'暂无约束。取消勾选“保持位置关系”可只调整一次。'}`;
  const close=()=>dlg.close();
  dlg.onclose=()=>dlg.remove();q('#relCancel').onclick=close;
  const saveSelection=()=>{e.selection=chosen;e.index=chosen[0]??e.index;e.group=false;e.box=false};
  q('#pickDone').onclick=()=>{saveSelection();close();refresh()};
  function sync(){
    dlg.querySelectorAll('[data-relid]').forEach(b=>b.setAttribute('aria-pressed',chosen.includes(+b.dataset.relid)));
    q('#pickOrder').textContent=chosen.map(i=>i+1).join(' → ')||'请选择设备';
    const k=q('#relKind').value,a=ps[chosen[0]],b=ps[chosen[1]];
    const fields=k==='offset'?['x','y']:['dx','dy','gx','gy'].includes(k)?[k[1]]:[];
    q('#relValues').innerHTML=fields.map(axis=>`<label>${axis.toUpperCase()}（米）<input type="number" step="any" value="${k.startsWith('g')?s.safety:a&&b?roundRel(b[axis]-a[axis]):0}"></label>`).join('');
    q('#relHelp').textContent=k==='mid'?'按起点、中间、终点的顺序选 3 台，第二台保持在第一和第三台的中心中点。':
    ['gx','gy','ex','ey'].includes(k)?'按当前坐标从左到右或从下到上排列，距离按设备外框计算。等距至少需要 3 台。':
    k==='rigid'?'保留所有中心之间的相对坐标，联动平移。':
    fields.length?'选择两台，第二台相对第一台的中心偏移。右、上为正。':'优先以第一台为参照，锁定设备保持原位。';
    q('#keepRel').disabled=k==='rigid';if(k==='rigid')q('#keepRel').checked=true;
    q('#relError').textContent='';
  }
  dlg.querySelectorAll('[data-relid]').forEach(b=>b.onclick=()=>{const i=+b.dataset.relid;chosen=chosen.includes(i)?chosen.filter(j=>j!==i):[...chosen,i];sync()});
  q('#pickLine').onclick=()=>{chosen=ps.flatMap((p,i)=>p.line===ps[e.index].line?[i]:[]);sync()};
  q('#pickNone').onclick=()=>{chosen=[];sync()};
  q('#relKind').onchange=sync;
  const apply=(next,list)=>{
    next=next.slice();next[0]={...next[0],relations:list};
    saveSelection();e.selection=[];close();commit(next);
  };
  dlg.querySelectorAll('[data-remove-rel]').forEach(b=>b.onclick=()=>apply(ps,rules.filter((_,i)=>i!==+b.dataset.removeRel)));
  q('#applyRel').onclick=()=>{
    const fail=t=>q('#relError').textContent=t;
    const k=q('#relKind').value,ids=[...chosen],values=[...dlg.querySelectorAll('#relValues input')].map(v=>v.valueAsNumber);
    if(ids.length<2)return fail('请至少选择两台设备。');
    if(['dx','dy','offset'].includes(k)&&ids.length!==2)return fail('请按参照、目标的顺序选择两台设备。');
    if(k==='mid'&&ids.length!==3||['ex','ey'].includes(k)&&ids.length<3)return fail('中点需要三台，等距至少需要三台。');
    if(!values.every(Number.isFinite)||k.startsWith('g')&&values[0]<0)return fail('请填写有效数值，净距不能为负。');
    if(['gx','gy','ex','ey'].includes(k))ids.sort((a,b)=>ps[a][k[1]]-ps[b][k[1]]);
    if(k==='rigid')ids.slice(1).forEach(i=>values.push(...['x','y'].map(a=>roundRel(ps[i][a]-ps[ids[0]][a]))));
    const rule={kind:k,ids,values},list=[...rules,rule];
    if(rules.some(r=>describeRel(r)===describeRel(rule)))return fail('这条约束已经存在。');
    const anchors=['mid','ex','ey'].includes(k)?[ids[0],ids.at(-1)]:[ids[0]];
    const next=solveLinks(ps,list,[],anchors);
    if(!next){
      let conflicts=[...rules];
      for(const r of rules)if(!solveLinks(ps,[...conflicts.filter(v=>v!==r),rule],[],anchors))conflicts=conflicts.filter(v=>v!==r);
      return fail('无法同时满足。请检查锁定状态或解除冲突约束。'+conflicts.map(describeRel).join('、'));
    }
    const overlap=newOverlap(s,ps,next);if(overlap)return fail(overlap);
    apply(next,q('#keepRel').checked?list:rules);
  };
  sync();dlg.showModal();
}
