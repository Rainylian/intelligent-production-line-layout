import {recordRun} from './records.js';
import {freightErrors,freightPanel,sampleZones,viaStore,segments,vehiclePose,cargoText} from './freight.js';
import {resetRuns,loadsAt,queueLabel} from './throughput.js';
import {speedLabel,transportPose,openEfficiency,snapshot} from './throughput.js';
import {dynamicCheck} from './dynamicCheck.js';
import * as T from 'three';
import {flowRun,simulationLines} from './simulation.js';
export const runBar=`<section class="run3">
  <div><button id="play3">开始仿真</button><button id="step3">前进 1 秒</button><button id="reset3">重置</button>
  <select aria-label="仿真速度" id="speed3"><option value="1">1 倍速</option><option value="2">2 倍速</option><option value="5">5 倍速</option><option value="10">10 倍速</option></select>
  <button id="minute3">前进 60 秒</button><button id="stats3">效率分析与缓存设置</button><b id="time3"></b><span id="made3"></span></div>
  <div class="read3"><span id="station3"></span><span class="runKey"><i>●</i> 加工中　<i>●</i> 等料　<i>●</i> 堵塞</span><span id="sample3"></span></div>
</section>`;
const clamp=v=>Math.min(1,Math.max(0,v)),V=T.Vector3;
function piece(root,geometry,color,x=0,y=0,z=0){
  const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.55}));
  m.position.set(x,y,z);root.add(m);return m;
}
function bar(root,a,b,width,h,color){
  const v=b.clone().sub(a);
  const mesh=piece(root,new T.BoxGeometry(Math.max(.001,v.length()),width,h),color);
  mesh.position.lerpVectors(a,b,.5);
  mesh.quaternion.setFromUnitVectors(new V(1,0,0),v.normalize());
  return mesh;
}
function connect(root,route,start,finish,check,cells){
  const {kind,path}=route,cart=kind==='cart',arm=kind==='arm';
  const segments=[];let length=0;
  for(let i=1;i<path.length;i++){
    const p=path[i-1],q=path[i],span=Math.hypot(q.x-p.x,q.y-p.y);
    if(span<1e-9)continue;
    const a=new V(p.x,p.y,0),b=new V(q.x,q.y,0);
    segments.push({a,b,span,offset:length,angle:Math.atan2(b.y-a.y,b.x-a.x)});length+=span;
  }
  if(!segments.length)return ()=>{};
  for(const {a,b,span,offset,angle} of segments){
    const z=f=>cart?.022:start+(finish-start)*f;
    a.z=z(offset/length);b.z=z((offset+span)/length);
    if(!arm)bar(root,a,b,cart?.095:.46,cart?.016:.072,cart?0x247c91:0x273f50);
    if(!arm&&!cart){
      for(const j of [-1,1]){
        const shift=new V(-Math.sin(angle)*.234*j,Math.cos(angle)*.234*j,.032);
        bar(root,a.clone().add(shift),b.clone().add(shift),.036,.085,0xaabcc6);
      }
      if(span>1.2){
        const m=a.clone().lerp(b,.5);
        bar(root,new V(m.x,m.y,0),m,.087,.087,0x607987);
      }
    }
  }
  for(const [rail,z,color] of [[route.merge,start,0x9652b6],[route.split,finish,0x008e8a]]){
    if(!rail)continue;
    const at=p=>new V(p.x,p.y,z);
    bar(root,at(rail.points[0]),at(rail.points.at(-1)),.32,.08,color);
    for(const p of rail.points){
      const disk=piece(root,new T.CylinderGeometry(.19,.19,.07,16),color,p.x,p.y,z+.026);
      disk.rotation.x=Math.PI/2;
      if(z>.09)bar(root,new V(p.x,p.y,0),at(p),.075,.075,0x435666);
    }
  }
  const parcel=new T.Group();root.add(parcel);
  piece(parcel,new T.BoxGeometry(.32,.31,.29),0xff8128,0,0,.19);
  piece(parcel,new T.BoxGeometry(.33,.057,.302),0xffefbb,0,0,.19);
  const vehicle=cart?new T.Group():null;
  if(cart){
    root.add(vehicle);piece(vehicle,new T.BoxGeometry(.54,.44,.16),0x197386,0,0,-.055);
    for(const x of [-.17,.17])for(const y of [-.21,.21])piece(vehicle,new T.CylinderGeometry(.087,.087,.055,12),0x203545,x,y,-.116);
  }
  let base,elbow,wrist,upper,lower,reach;
  if(arm){
    const a=segments[0].a,b=segments[0].b;
    base=a.clone().lerp(b,.5);base.z=Math.max(start,finish)+.48;
    const side=new V(b.y-a.y,a.x-b.x,0).normalize().multiplyScalar(.35);
    base.add(side);bar(root,new V(base.x,base.y,0),base,.13,.13,0x264358);
    elbow=piece(root,new T.SphereGeometry(.102,12,8),0x273949);
    wrist=piece(root,new T.BoxGeometry(.24,.16,.085),0x345367);
    upper=piece(root,new T.BoxGeometry(1,.12,.12),0xf5ac39);
    lower=piece(root,new T.BoxGeometry(1,.097,.097),0xf5ac39);
    reach=Math.hypot(length/2,.35,Math.abs(start-finish)+.48)*.56;
  }
  check.transport(route,parcel,arm?[elbow,wrist,upper,lower]:[],vehicle);
  const extra=Array.from({length:cells-1},()=>{
    const item=parcel.clone();root.add(item);check.transport(route,item,[],null);return item;
  });
  const update=(visible,f,returning=false,branch=null,positions=[],empty=null)=>{
    extra.forEach((item,k)=>{
      const v=positions[k+1];item.visible=v!=null;
      if(item.visible){item.position.lerpVectors(segments[0].a,segments[0].b,v);item.rotation.z=segments[0].angle}
    });
    parcel.visible=visible;
    const pos=parcel.position,t=f*length;
    const seg=segments.find(s=>s.offset+s.span>=t)||segments.at(-1);
    pos.lerpVectors(seg.a,seg.b,clamp((t-seg.offset)/seg.span));parcel.rotation.z=seg.angle;
    if(cart){
      pos.z=.21;vehicle.position.copy(pos);vehicle.rotation.z=seg.angle;
      if(empty){vehicle.position.set(empty.x,empty.y,.21);vehicle.rotation.z=empty.angle||0}
      vehicle.visible=visible||returning;
    }
    if(arm){
      pos.z+=.17*Math.sin(Math.PI*f);
      const end=wrist.position.copy(pos);end.z+=.38;
      const dir=end.clone().sub(base),axis=new V(1,0,0);
      const up=new V(0,0,1).addScaledVector(dir,-dir.z/dir.lengthSq()).normalize();
      const joint=elbow.position.lerpVectors(base,end,.5).addScaledVector(up,Math.sqrt(Math.max(0,reach**2-dir.lengthSq()/4)));
      for(const [link,p,q] of [[upper,base,joint],[lower,joint,end]]){
        link.position.lerpVectors(p,q,.5);link.scale.x=p.distanceTo(q);
        link.quaternion.setFromUnitVectors(axis,q.clone().sub(p).normalize());
      }
    }
    if(branch){
      pos.set(branch.x,branch.y,branch.out?start:finish);
      const h=(branch.out?route.merge:route.split).hub;
      parcel.rotation.z=Math.atan2(branch.y-h.y,branch.x-h.x);
      if(vehicle)vehicle.visible=false;
    }
    return vehicle?.position;
  };
  update(false,0);return update;
}
function movement(node,info){
  const parts=[];
  node.traverse(mesh=>{
    const action=mesh.userData.action;
    if(!action||info.motion==='静止')return;
    const [type,x,y]=action.split(':');
    const pivot=type==='roll'?new V(+x,+y,0):type==='spindle'?new V(0,0,1.52):new V(-.7,0,0);
    parts.push((f,pulse)=>{
      if(type==='heat'){mesh.material.emissive.setHex(0xff5a0a);mesh.material.emissiveIntensity=pulse*1.2}
      else if(type==='feed')mesh.position.x=.168*pulse;
      else if(['roll','spindle','swing'].includes(type)){
        mesh.rotation[type==='spindle'?'x':'z']=type==='swing'?.35*Math.sin(2*Math.PI*f):f*Math.PI*4;
        mesh.position.copy(pivot).applyQuaternion(mesh.quaternion).negate().add(pivot);
      }else mesh.position.z=-pulse*({press:.16,lift:.026,probe:.085}[type]||0);
    });
  });
  return f=>{const pulse=Math.sin(Math.PI*f)**2;for(const move of parts)move(f,pulse)};
}
export function mountRun(dlg,state,layout,world,invalidate,locate,refresh){
  const q=k=>dlg.querySelector('#'+k+'3'),play=q('play'),step=q('step'),reset=q('reset'),speed=q('speed');
  const enabled=layout.feasible;
  const panel=dlg.querySelector('#dynamic3');
  panel.hidden=!enabled;
  panel.querySelector('.dynamicList').replaceChildren();
  panel.querySelector('button').onclick=null;
  for(const el of [play,step,reset,speed,q('stats'),q('minute')])el.disabled=!enabled;
  if(!enabled){for(const k of ['time','made','sample'])q(k).textContent='';q('station').textContent='请先点「检查」核对空间问题，或返回二维布局查看未通过原因。';return}
  const lines=simulationLines(state,layout),root=new T.Group();
  world.scene.add(root);
  const modes=['等料','加工中','堵塞'],colors=[0x70859a,0x009f75,0xe34835];
  const check=dynamicCheck(dlg,state,world,locate,invalidate);
  const rows=[],fleet={};
  const plates=Array.from({length:state.freight?state.trucks||0:0},(_,k)=>world.tag('车'+(k+1),0,0,.86,'#007775'));
  for(const l of lines)for(const t of l.legs){
    t.move=connect(root,t,.21,.21,check,1);
  }
  for(const line of lines)for(const r of line.rows){
    const {node,info,p}=world.units[r.id];
    rows[r.id]=r;
    r.moves=world.units[r.id].lanes.map(n=>movement(n,info));
    const ring=new T.Mesh(new T.RingGeometry(.91,1,4,1,Math.PI/4),new T.MeshBasicMaterial({side:T.DoubleSide}));
    ring.scale.set((p.w+.24)/Math.SQRT2,(p.h+.24)/Math.SQRT2,1);
    ring.position.set(p.x,p.y,.032);root.add(ring);r.ring=ring;
    if(r.route){
      const next=world.units[r.route.to].info;
      r.transport=connect(root,r.route,info.z+info.outlet,next.z+next.inlet,check,line.cells[2*line.rows.indexOf(r)+1]);
    }
  }
  let touched=false;
  let time=0,playing=false,last=0,pick=0;
  q('sample').textContent=(rows.some(r=>r.example)?'含示例节拍 · ':'')+speedLabel(state)+(lines.some(l=>l.branches.some(Boolean))?' · 青色分流，紫色合流':'')+(lines.some(l=>l.buffers.some(Boolean))?' · 橙色编号边框表示满仓':'')+' · 橙色为物料，平面蓝点为空驶';
  function inspect(i){
    pick=i;const r=rows[i];
    q('station').textContent='工位 '+(i+1)+' · '+r.seconds+' 秒/件'+(r.queue?.cap?' · 缓存 '+r.queue.items.length+'/'+r.queue.cap:'')+(r.qty>1?' · 加工 '+(r.busy||0)+'/'+r.qty:time?' · '+modes[r.mode]+' '+Math.round(r.progress*100)+'%':'');
  }
  function pose(){
    for(const plate of plates)plate.visible=false;
    for(const line of lines){
      line.run.advance(time);
      for(const t of line.legs){
        const pose=vehiclePose(line.run,t);
        fleet[t.key]={travel:pose.loaded||pose.returning?pose.f:null,returning:pose.returning,branch:pose.empty};
        const position=t.move(pose.loaded,pose.f,pose.returning,null,[],pose.empty);
        if(t.job&&position){
          const plate=plates[t.job.vehicle.id-1];plate.visible=true;
          plate.position.set(position.x,position.y,.86);
        }
        if(t.cap){
          const n=line.run.raw.queues[t.idx].items.length,boxes=world.stock[t.zone];
          const visible=Math.ceil(n*boxes.length/t.cap);
          boxes.forEach((pair,j)=>pair.forEach(m=>m.visible=j<visible));
        }
      }
      const end=line.run.end;
      line.rows.forEach((r,j)=>{
        const due=end[2*j],arrival=end[2*j+1];
        r.queue=line.run.queues[2*j-1];
        world.units[r.id].cargo.forEach((m,k)=>m.visible=k<r.queue.items.length);
        const full=r.queue?.cap&&r.queue.items.length===r.queue.cap;
        world.units[r.id].label.material.color.setHex(full?0xff9150:0xffffff);
        r.mode=due===null?0:due>time?1:2;
        r.progress=due===null?0:clamp(1-(due-time)/r.seconds);
        r.ring.visible=time>0;r.ring.material.color.setHex(colors[r.mode]);const lanes=line.run.slots[2*j];
        r.busy=lanes.filter(t=>t>time).length;
        r.moves.forEach((move,k)=>move(lanes[k]===null?0:clamp(1-(lanes[k]-time)/r.seconds)));
        if(r.transport){
          r.positions=loadsAt(line,j);
          const {loaded,returning,f,branch}=line.cells[2*j+1]>1?{loaded:r.positions.length>0,f:r.positions[0]}:transportPose(line,j);
          r.returning=returning;r.travel=loaded||returning?f:null;
          r.branch=branch;r.transport(loaded,f,returning,branch,r.positions);
        }
      });
    }
  }
  function advance(seconds){
    if(seconds>0)touched=true;
    const origin=time,n=Math.max(1,Math.ceil(seconds/.05));
    for(let i=1;i<=n;i++){
      time=origin+seconds*i/n;pose();
      if(time>0&&check.sample(time)){pause();break}
    }
    q('time').textContent=time.toFixed(2)+' 秒';
    q('made').textContent=lines.map((l,i)=>(i+1)+' 线完工 '+l.run.made+' 件 · '+queueLabel(l)).join('　');
    inspect(pick);
  }
  function pause(){playing=false;step.disabled=false;play.textContent=time?'继续仿真':'开始仿真'}
  play.onclick=()=>{
    if(playing)return pause();
    playing=true;last=performance.now();step.disabled=true;play.textContent='暂停';invalidate();
  };
  step.onclick=()=>{advance(1);pause();invalidate()};
  const initialize=()=>{
    time=0;pause();resetRuns(lines,state,layout);
    check.reset();advance(0);invalidate();
  };
  initialize();
  reset.onclick=()=>{touched=true;initialize()};
  q('minute').onclick=()=>{pause();advance(60);pause();invalidate()};
  q('stats').onclick=()=>{pause();openEfficiency(dlg,state,lines,refresh)};
  return {fleet,inspect,pause,storeRun(){
    if(!touched)return false;
    recordRun(layout,'3d',time,snapshot(lines),check.events.slice());
    return true;
  },status:i=>time?rows[i]:null,tick(t){
    if(!playing)return;
    advance(Math.max(0,Math.min(.2,(t-last)/1000))*Number(speed.value));last=t;invalidate();
  },dispose(){playing=false;play.onclick=step.onclick=reset.onclick=q("stats").onclick=q("minute").onclick=null}};
}




