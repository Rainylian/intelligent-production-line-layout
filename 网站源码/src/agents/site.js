import {clearProjectRuns} from './records.js';
import {freightErrors,freightPanel,sampleZones,viaStore,segments,vehiclePose,cargoText} from './freight.js';
import {isStore,storage} from './storage.js';
import {inventory,library,location as storeLocation} from './storage.js';
import {doorErrors,doorName} from './doors.js';
const kindsOfZone = {'出入口':'#00866c','立柱':'#475569','固定障碍物':'#b45309','禁布区':'#be3455','公共通道':'#2563b5'};
const passable = z=>['出入口','公共通道'].includes(z.type);
export const boxOf = z=>({...z,x:z.left+z.w/2,y:z.bottom+z.h/2});
export const hits = (a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2-1e-8 && Math.abs(a.y-b.y)<(a.h+b.h)/2-1e-8;
export function siteErrors(s) {
  if(s.installMM!==undefined&&(!Number.isFinite(s.installMM)||s.installMM<0||s.installMM>Number.MAX_SAFE_INTEGER))return ["安装偏差请填写非负毫米数，关闭时填 0。"];
  const {length:L,width:W,safety,aisle,zones=[]}=s;
  if(![L,W,aisle,safety].every(Number.isFinite)||L<=0||W<=0||aisle<=0||safety<0) return ['长、宽和通道宽度须大于零，设备间距不能为负。'];
  const errors=[];
  zones.forEach((z,i)=>{
    const {left:x,bottom:y,w,h,type}=z, label=type+(i+1);
    if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0||x<0||y<0||x+w>L+1e-8||y+h>W+1e-8)errors.push(label+' 的尺寸或位置无效，请检查是否越界。');
    if(isStore(z)){
      const d=storage[type].size,clear=s.hall?.clear??6;
      if(w<d||h<d)errors.push(label+' 的长和宽均须至少 '+d+' 米。');
      if(!Number.isFinite(z.height)||z.height<.6||z.height>clear)errors.push(label+' 的高度须在 0.6 米与厂房净高 '+clear+' 米之间。');
    }
    if(type==='出入口'&&x!==0&&y!==0&&Math.abs(x+w-L)>1e-8&&Math.abs(y+h-W)>1e-8)errors.push(label+' 必须紧贴一面外墙。');
    if(type==='公共通道'&&Math.min(w,h)<aisle)errors.push(label+' 的短边小于设定通道宽度。');
    zones.slice(0,i).forEach((b,j)=>{
      if(hits(boxOf(z),boxOf(b))&&!(passable(z)&&passable(b)&&[type,b.type].includes('公共通道')))
        errors.push(label+' 与 '+b.type+(j+1)+' 重叠。');
    });
  });
  return errors.concat(freightErrors(s),doorErrors({...s,zones}));
}
export function facilityLayer(s,x,y,scale) {
  return (s.zones||[]).map((z,i)=>{
    const c=(storage[z.type]?.color??kindsOfZone[z.type]);
    return `<g data-facility="${i}"><title>${doorName(z)}${i+1} · ${z.w} × ${z.h} m${isStore(z)?" · "+inventory(z):""}</title><rect x="${x(z.left)}" y="${y(z.bottom+z.h)}" width="${z.w*scale}" height="${z.h*scale}" fill="${c}" fill-opacity="${passable(z)?.14:.36}" stroke="${c}" stroke-width="1.6" stroke-dasharray="${passable(z)?'6 3':'none'}"/><text x="${x(z.left+z.w/2)}" y="${y(z.bottom+z.h/2)}" text-anchor="middle" dominant-baseline="central" fill="${c}" font-size="14" font-weight="800">${isStore(z)?storage[z.type].short:""}${i+1}</text></g>`;
  }).join('');
}
export function zoneKey(s){
  return (s.zones||[]).map((z,i)=>`<b style="color:${(storage[z.type]?.color??kindsOfZone[z.type])};margin-right:15px">${i+1} · ${doorName(z)}${isStore(z)?" · "+inventory(z):""}</b>`).join('');
}
function sitePreview(s){
  const errors=siteErrors(s);
  const warning=errors.length?'<div class="warning" role="alert">'+errors.join('<br>')+'</div>':'';
  if(!(s.length>0&&s.width>0)||s.zones.some(z=>!(z.w>0&&z.h>0)||z.left==null||z.bottom==null))return warning;
  const k=Math.min(700/s.length,330/s.width),w=k*s.length,h=k*s.width;
  return warning+`<svg viewBox="-4 -4 ${w+8} ${h+8}" style="display:block;width:100%;max-height:330px;margin:15px auto" aria-label="厂房预览"><rect width="${w}" height="${h}" stroke="#627b84" stroke-width="2" fill="#f5fafb"/>${facilityLayer(s,x=>x*k,y=>h-y*k,k)}</svg><p>左下角为原点 · ${s.length} × ${s.width} m　${zoneKey(s)}</p>`;
}
export function sitePanel(s){
  return `<section class="panel"><h3>厂房设施与预留区域（可选）</h3><p>可拖动设施或填写坐标。未设置出入口时，只检查工位间的搬运。</p><details><summary>坐标和出入口怎么设置？</summary><p>拖动预览图中的设施或在下方输入坐标。出入口自动贴墙。从左下角量起，向右为 X，向上为 Y。长沿 X 轴，宽沿 Y 轴，单位为米。出入口用贴墙的预留区域表示。可添加一扇共用门，或分设原料入口和成品出口。系统按通道宽度寻找可达的门，检查公共通道中心能否连到所选门。</p></details>
  <div class="line-tools">${Object.keys(kindsOfZone).map(t=>`<button class="soft" data-zone-add="${t}" style="color:${kindsOfZone[t]}">＋ ${t}</button>`).join('')}</div>
  ${library()}${freightPanel(s)}<div id="zone-preview">${sitePreview(s)}</div>
  ${s.zones.map((z,i)=>`<div class="line-tools"><b>${i+1} · ${z.type}</b>${z.type==='出入口'?`<label class="field">门的用途<select data-gate="${i}">${[['both','共用门'],['in','原料入口'],['out','成品出口']].map(([v,t])=>`<option value="${v}" ${(z.role||'both')===v?'selected':''}>${t}</option>`).join('')}</select></label>`:''}${Object.entries({left:'左下角 X',bottom:'左下角 Y',w:'长',h:'宽',...(isStore(z)?{height:'高'}:{})}).map(([f,label])=>`<label class="field" style="min-width:80px">${label}<input type="number" min="0" step="any" data-zone="${i}" data-field="${f}" value="${z[f]??''}"></label>`).join('')}${isStore(z)?'<button class="soft" data-turn-store="'+i+'">旋转 90°</button>':""}<button class="soft" data-zone-remove="${i}">删除</button></div>`).join('')}
  <p>所有区域都禁止放置设备。转运车可穿过公共通道和出入口，其他区域需要绕行。固定传送带和机械臂不能横穿预留区域。</p></section>`;
}
export function bindSite(app,s,render){
  app.querySelector('#truckCount').onchange=e=>{
    const trucks=+e.target.value;
    if(trucks===(s.trucks||0))return;
    s.trucks=trucks;
    clearProjectRuns(s);
    render();
  };
  app.querySelector('#freight').onchange=e=>{s.freight=e.target.checked;invalidate();render()};
  const pairDemo=app.querySelector('#pairDemo');
  if(pairDemo)pairDemo.onclick=()=>{
    s.width=Math.max(s.width,24);
    const [a,b,c,d]=sampleZones(s),y=s.width/2;
    s.zones=[{...a,bottom:y-1},{...b,bottom:y+1},{...c,bottom:y+1},{...b,bottom:y-3},{...c,bottom:y-3},{...d,bottom:y-1}];
    s.freight=true;s.trucks=3;invalidate();render();
  };
  const demo=app.querySelector('#freightDemo');
  if(demo)demo.onclick=()=>{s.zones=sampleZones(s);s.freight=true;invalidate();render()};
  const preview=app.querySelector('#zone-preview');
  preview.onpointerdown=ev=>{
    const g=ev.target.closest('[data-facility]');
    if(!g||ev.button!==0)return;
    ev.preventDefault();
    const i=+g.dataset.facility,z=s.zones[i],k=Math.min(700/s.length,330/s.width);
    const inv=g.ownerSVGElement.getScreenCTM().inverse();
    const point=v=>new DOMPoint(v.clientX,v.clientY).matrixTransform(inv);
    const start=point(ev);
    let x=z.left,y=z.bottom;
    g.setPointerCapture(ev.pointerId);
    g.onpointermove=v=>{
      const pt=point(v);
      x=Math.min(s.length-z.w,Math.max(0,+(z.left+(pt.x-start.x)/k).toFixed(1)));
      y=Math.min(s.width-z.h,Math.max(0,+(z.bottom-(pt.y-start.y)/k).toFixed(1)));
      if(z.type==='出入口'){
        const d=[x,y,s.length-z.w-x,s.width-z.h-y];
        const side=d.indexOf(Math.min(...d));
        if(side===0)x=0;if(side===1)y=0;if(side===2)x=s.length-z.w;if(side===3)y=s.width-z.h;
      }
      g.setAttribute('transform','translate('+(x-z.left)*k+' '+(z.bottom-y)*k+')');
    };
    g.onpointerup=()=>{z.left=x;z.bottom=y;invalidate();render()};
    g.onpointercancel=render;
  };
  function invalidate(){
    s.ran=s.saved=false;s.layouts=[];s.unlocked=2;
    app.querySelectorAll('[data-stage]').forEach(b=>b.disabled=+b.dataset.stage>2);
    app.querySelector('#zone-preview').innerHTML=sitePreview(s);
    app.querySelector('#save-constraints').disabled=siteErrors(s).length>0;
  }
  for(const field of ['length','width','safety','aisle','installMM']){
    const el=app.querySelector('#'+field);
    el.value=s[field]??(field==='installMM'&&s[field]===undefined?0:'');
    el.oninput=()=>{s[field]=el.value===''||field==='installMM'&&(!el.validity.valid||el.valueAsNumber>Number.MAX_SAFE_INTEGER)?null:+el.value;invalidate()};
  }
  app.querySelectorAll('[data-zone]').forEach(el=>el.oninput=()=>{
    s.zones[+el.dataset.zone][el.dataset.field]=el.value===''?null:+el.value;invalidate();
  });
  app.querySelectorAll('[data-gate]').forEach(el=>el.onchange=()=>{
    s.zones[+el.dataset.gate].role=el.value;invalidate();
  });
  app.querySelectorAll('[data-zone-add]').forEach(b=>b.onclick=()=>{
    const type=b.dataset.zoneAdd, a=s.aisle||1.5;
    if(Object.hasOwn(storage,type)){s.zones.push(storeLocation(s,type));invalidate();render();return}
    const [w,h]=type==='公共通道'?[s.length,a]:type==='立柱'?[1,1]:type==='出入口'?[2,Math.max(2,a)]:[2,2];
    s.zones.push({type,left:type==='出入口'?(s.zones.some(z=>z.type==='出入口'&&z.left===0)?s.length-w:0):Math.max(0,+( (s.length-w)/2 ).toFixed(2)),bottom:Math.max(0,+((s.width-h)/2).toFixed(2)),w,h});
    invalidate();render();
  });
  app.querySelectorAll('[data-turn-store]').forEach(btn=>btn.onclick=()=>{
    const z=s.zones[+btn.dataset.turnStore];
    [z.w,z.h]=[z.h,z.w];
    z.left=Math.max(0,Math.min(z.left,s.length-z.w));
    z.bottom=Math.max(0,Math.min(z.bottom,s.width-z.h));
    invalidate();render();
  });
  app.querySelectorAll('[data-zone-remove]').forEach(b=>b.onclick=()=>{s.zones.splice(+b.dataset.zoneRemove,1);invalidate();render()});
  app.querySelector('#save-constraints').disabled=siteErrors(s).length>0;
}

function bridge(a,b){
  return {x:(a.x+b.x)/2,y:a.y,w:Math.abs(a.x-b.x),h:0};
}
export function fitSite(s,placements,band,lines,violations,automatic=true,plan=null){
  const boxes=(s.zones||[]).map((z,i)=>({...boxOf(z),label:z.type+(i+1)}));
  if(!boxes.length)return [];
  // Shift each row group as a unit while preserving its internal geometry.
  for(let k=0;automatic&&k<lines.length;k++){
    const group=placements.filter(p=>p.line===k);
    if(!group.length)continue;
    const objects=group.slice();
    group.slice(1).forEach((b,j)=>{if(b.y===group[j].y)objects.push(bridge(group[j],b))});
    const blocked=(dx,dy)=>objects.some(o=>boxes.some(b=>hits({...o,x:o.x+dx,y:o.y+dy},b)));
    if(!blocked(0,0))continue;
    const changes=[];
    for(const axis of ['x','y']){
      const size=axis==='x'?'w':'h';
      const deltas=new Set();
      for(const o of objects)for(const b of boxes)for(const side of [-1,1])
        deltas.add(b[axis]-o[axis]+side*(b[size]+o[size])/2);
      for(const d of deltas)changes.push(axis==='x'?[d,0]:[0,d]);
    }
    const low=plan?.bands[k].low??band*(lines.length-1-k),allocated=plan?.bands[k].width??band;
    const move=changes.sort(([x,y],[u,v])=>Math.hypot(x,y)-Math.hypot(u,v)).find(([dx,dy])=>
      group.every(p=>p.x+dx>=p.w/2 && p.x+dx<=s.length-p.w/2 && p.y+dy>=low+p.h/2 && p.y+dy<=low+allocated-p.h/2 &&
        placements.every(q=>q.line===k||Math.abs(p.x+dx-q.x)>=(p.w+q.w)/2+s.safety-1e-8||Math.abs(p.y+dy-q.y)>=(p.h+q.h)/2+s.safety-1e-8))
      && !blocked(dx,dy));
    if(move)group.forEach(p=>{p.x+=move[0];p.y+=move[1]});
  }

  return boxes;
}
export function blockedSpan(a,b,box){
  // Clip the segment against the open rectangle, including slanted direct connections.
  let lo=0,hi=1;
  for(const [axis,size] of [['x','w'],['y','h']]){
    const d=b[axis]-a[axis],centre=box[axis]-a[axis],half=box[size]/2-1e-8;
    if(Math.abs(d)<1e-10){if(Math.abs(centre)>=half)return false;continue}
    const t1=(centre-half)/d,t2=(centre+half)/d;
    lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));
    if(hi<=lo)return false;
  }
  return true;
}


