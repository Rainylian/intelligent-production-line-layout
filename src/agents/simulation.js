import {recordRun} from './records.js';
import {freightErrors,freightPanel,sampleZones,viaStore,segments,vehiclePose,cargoText} from './freight.js';
import {snapshot,resetRuns,loadsAt,queueLabel} from './throughput.js';
import {esc} from './shared.js?v=18.76-ui.20261219';
import {capacityRows,exampleSeconds} from './capacity.js';

import {flowRun,transportSettings,routeTiming,transportPose,speedLabel,openEfficiency} from './throughput.js';
export {flowRun};
export function bindSimulation(app,s,save,render){
  const layout=s.layouts[s.picked],btn=app.querySelector('#simulate');
  if(!btn)return;
  if(!layout.feasible){btn.disabled=true;btn.textContent='检查通过后可仿真';return}
  btn.onclick=()=>{
    const dlg=document.createElement('dialog');
    dlg.className='simDlg';
    const q=x=>dlg.querySelector(x);
    const lines=simulationLines(s,layout);
    const sample=lines.some(l=>l.rows.some(r=>r.example));
    dlg.innerHTML=`<div class="simHead"><h3>生产仿真 · ${esc(layout.name)}</h3><button class="soft" id="simExit">关闭</button></div>
    <div class="simBar"><button id="simPlay" class="primary">开始仿真</button><button id="simNext" class="soft">前进 1 秒</button><button class="soft" id="simReset">重置</button>
    <select id="simSpeed" aria-label="播放速度">${[1,2,5,10].map(v=>`<option value="${v}">${v} 倍速</option>`).join('')}</select>
    <button id="simMinute" class="soft">前进 60 秒</button><button class="primary" id="simStats">效率分析与缓存设置</button><b id="simClock"></b><span>● 加工中</span><span>● 等料</span><span>● 堵塞</span><span>● 物料</span><span style="color:#247c91">● 返程</span></div>
    <div class="simTotals"></div><div class="simView"><div class="simMap"></div><div class="simPanel">
    ${lines.map(l=>`<section><header><b>${esc(l.name)}</b><strong></strong></header>
    ${l.rows.map(r=>`<div class="simRow"><span>${String(r.id+1).padStart(2,'0')}　${esc(r.step)}<small>${r.seconds} 秒/件${r.example?' · 示例':''}</small></span><b></b><i></i></div>`).join('')}</section>`).join('')}</div></div>
    <p>${sample?'<b>含示例节拍。</b> 缺失值仅在本次演示中补齐，可在第 2 步修改。 ':''}从空线开始，末站完工计入产量。<span id="simTransport"></span>。普通直带可分段积放，缓存满后上游等待。机械臂与专车需返程。下游未腾空时物料原地等待。${s.freight?"原料由入口送入，成品送到出口后计入出厂量。":"未开启完整物流，首站持续供料。"}共享车队只调度厂门与仓储相关运输。</p>`;
    const map=app.querySelector('.mapFrame .drawing-scroll > svg').cloneNode(true);
    map.querySelectorAll('[id]').forEach(v=>{const id=v.id;v.id='sim-'+id;map.querySelectorAll('[fill="url(#'+id+')"]').forEach(a=>a.setAttribute('fill','url(#sim-'+id+')'))});
    map.removeAttribute('style');map.querySelectorAll('.chosen').forEach(v=>v.classList.remove('chosen'));
    q('.simMap').append(map);
    app.append(dlg);
    const labels=dlg.querySelectorAll('.simRow'),counts=dlg.querySelectorAll('.simPanel strong');
    const totals=q(".simTotals");let row=0;
    for(const l of lines)for(const r of l.rows){
      r.node=labels[row++];
      r.badge=document.createElement('small');r.node.querySelector('span').append(r.badge);r.block=q('[data-station="'+r.id+'"]');
      if(r.route){
        const points=r.route.path.map(p=>[48*p.x,48*(s.width-p.y)]);
        const path=document.createElementNS(map.namespaceURI,'path');
        path.setAttribute('d','M'+points.map(p=>p.join(',')).join('L'));path.setAttribute('fill','none');
        map.append(path);r.path=path;r.length=path.getTotalLength();
        r.dot=document.createElementNS(map.namespaceURI,'circle');
        r.dot.setAttribute('r','11');r.dot.setAttribute('fill','#ef6725');r.dot.setAttribute('stroke','#fff');r.dot.setAttribute('stroke-width','3');map.append(r.dot);r.extra=[];
      }
    }
    for(const l of lines)for(const t of l.legs){
      const path=document.createElementNS(map.namespaceURI,'path'),dot=document.createElementNS(map.namespaceURI,'circle');
      path.setAttribute('d','M'+t.path.map(p=>[48*p.x,48*(s.width-p.y)]).join('L'));
      path.setAttribute('fill','none');dot.setAttribute('r','11');dot.setAttribute('stroke','#fff');dot.setAttribute('stroke-width','3');
      const plate=document.createElementNS(map.namespaceURI,'text');
      plate.setAttribute('text-anchor','middle');plate.setAttribute('font-size','18');plate.setAttribute('font-weight','bold');
      plate.setAttribute('stroke','white');plate.setAttribute('stroke-width','4');plate.setAttribute('paint-order','stroke');plate.setAttribute('fill','#075b5d');
      map.append(path,dot,plate);t.paint=()=>{
        const {loaded,returning,f,empty}=vehiclePose(l.run,t);
        dot.style.display=loaded||returning?'':'none';dot.setAttribute('fill',loaded?'#ef6725':'#247c91');
        const pt=empty?{x:48*empty.x,y:48*(s.width-empty.y)}:path.getPointAtLength(f*path.getTotalLength());dot.setAttribute('cx',pt.x);dot.setAttribute('cy',pt.y);plate.textContent=t.job?'车'+t.job.vehicle.id:'';plate.setAttribute('x',pt.x);plate.setAttribute('y',pt.y-15);
      };
    }
    const play=q('#simPlay'),next=q('#simNext'),speed=q('#simSpeed');
    let touched=false,time,playing=false,frame,last,changed=false;
    function draw(){
      if(time>0)touched=true;
      q('#simClock').textContent='已运行 '+time.toFixed(1)+' 秒';
      lines.forEach((l,k)=>{
        l.run.advance(time);for(const t of l.legs)t.paint();
        counts[k].textContent='完工 '+l.run.made+' 件';
        const end=l.run.end;
        l.rows.forEach((r,j)=>{
          const queue=l.run.queues[2*j-1];
          if(r.rack){
            r.block?.querySelectorAll('[data-rack-slots] rect').forEach((v,k)=>v.setAttribute('fill',k<queue.items.length?'#df6813':'#ffdf98'));
          }
          if(queue?.cap){
            r.badge.textContent='缓存 '+queue.items.length+' / '+queue.cap+(queue.items.length===queue.cap?' · 已满':'');
            r.badge.style.color=queue.items.length===queue.cap?'#ae4219':'#10756a';
          }else r.badge.textContent='';
          const t=end[2*j],mode=t===null?'wait':t<=time?'blocked':'busy';
          if(r.qty>1||r.node.dataset.mode!==mode){
            r.node.dataset.mode=r.block.dataset.mode=mode;
            r.node.querySelector('b').textContent=r.qty>1?l.run.slots[2*j].filter(t=>t>time).length+'/'+r.qty+' 加工':{wait:'等料',blocked:'堵塞',busy:'加工中'}[mode];
          }
          r.node.querySelector('i').style.transform='scaleX('+(t===null?0:Math.min(1,Math.max(0,1-(t-time)/r.seconds)))+')';
          if(!r.route)return;
          const positions=loadsAt(l,j);
          while(r.extra.length<positions.length-1){
            const extra=r.dot.cloneNode();map.append(extra);r.extra.push(extra);
          }
          r.extra.forEach((dot,k)=>{
            const f=positions[k+1];dot.style.display=f==null?'none':'';
            if(f!=null){const p=r.path.getPointAtLength(f*r.length);dot.setAttribute('cx',p.x);dot.setAttribute('cy',p.y)}
          });
          const {loaded,returning,f,branch}=l.cells[j*2+1]>1?{loaded:positions.length>0,f:positions[0]}:transportPose(l,j);
          r.dot.style.display=loaded||returning?'':'none';r.dot.setAttribute('fill',returning?'#247c91':'#ef6725');
          if(loaded||returning){
            const pt=branch?{x:48*branch.x,y:48*(s.width-branch.y)}:r.path.getPointAtLength(f*r.length);
            r.dot.setAttribute('cx',pt.x);r.dot.setAttribute('cy',pt.y);
          }
        });
      });
      totals.textContent=lines.map((l,i)=>(i+1)+" 线完工 "+l.run.made+" 件 · "+queueLabel(l)).join("　　");
    }
    function pause(){
      playing=false;cancelAnimationFrame(frame);next.disabled=false;
      play.textContent=time?'继续仿真':'开始仿真';
    }
    function tick(now){
      if(!playing||!dlg.open)return;
      time+=Math.min(.2,Math.max(0,now-last)/1000)*Number(speed.value);last=now;
      draw();frame=requestAnimationFrame(tick);
    }
    function reset(){time=0;pause();q('#simTransport').textContent=speedLabel(s);lines.forEach(l=>configure(l,s));resetRuns(lines,s,layout);draw()}
    play.onclick=()=>{
      if(playing)return pause();
      playing=true;next.disabled=true;play.textContent='暂停';last=performance.now();frame=requestAnimationFrame(tick);
    };
    next.onclick=()=>{time++;draw();pause()};
    q('#simMinute').onclick=()=>{pause();time+=60;draw();pause()};
    q('#simStats').onclick=()=>{pause();openEfficiency(dlg,s,lines,()=>{changed=true;touched=false;save();reset()})};
    q('#simReset').onclick=()=>{touched=true;reset()};
    q('#simExit').onclick=()=>dlg.close();
    dlg.onclose=()=>{
      pause();dlg.remove();
      if(touched){
        recordRun(layout,'2d',time,snapshot(lines));
        s.saved=false;save();
      }
      if(changed||touched)render();
    };
    dlg.showModal();reset();
  };
}


export function simulationLines(s,layout){
    return s.lines.map((line,k)=>{
      const rows=capacityRows(line),durations=[];
      const ids=layout.placements.flatMap((p,i)=>p.line===k?[i]:[]);
      rows.forEach((r,i)=>{
        r.id=ids[i];r.example=r.demo||!r.seconds;
        r.seconds??=exampleSeconds(i);
        durations.push(r.seconds);
        if(i<rows.length-1){
          r.route=layout.transfers.find(t=>t.from===r.id&&t.to===ids[i+1]&&['belt','arm','cart'].includes(t.kind));
          durations.push(Math.max(1e-8,r.route.distance));
        }
      });
      const legs=['in','out'].flatMap(kind=>layout.transfers.find(t=>t.line===k&&t.kind===kind)?.legs||[]).map(t=>({...t}));
      return configure({legs,rows,durations,name:(k+1)+' 线 · '+line.title},s);
    });
}

function configure(line,s){
  const cfg=transportSettings(s.transportConfig);
  for(const t of line.legs)t.timing=routeTiming(t,cfg);
  line.branches=[];line.buffer=cfg.buffer;line.buffers=line.rows.map((r,i)=>i?r.rack??cfg.buffer:0);line.cells=line.durations.map(()=>1);
  line.counts=line.durations.map((_,i)=>i%2?1:line.rows[i/2].qty);
  line.returns=line.durations.map(()=>0);
  line.rows.forEach((r,j)=>{
    if(!r.route)return;
    if(r.route.kind==='belt'&&!r.route.merge&&!r.route.split){
      line.cells[2*j+1]=Math.min(cfg.loads,Math.max(1,Math.floor((r.route.distance+1e-8)/.4)));
    }
    r.timing=routeTiming(r.route,cfg);
    if(r.route.merge||r.route.split)line.branches[2*j+1]={route:r.route,timing:r.timing,speed:cfg.belt};
    line.durations[2*j+1]=r.timing.forward;
    line.returns[2*j+1]=r.timing.back;
  });
  return line;
}
