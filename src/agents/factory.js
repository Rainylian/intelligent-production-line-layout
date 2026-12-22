import {factoryUI} from './factoryUI.js';
import {mountDimensions,dimensionBar} from './dimensions.js';
import {splitView,splitMarkup} from './splitView.js';
import {editor3D,editBar} from './edit3d.js';
import {renderChecks} from './spacePanel.js';
import {mountRun,runBar} from './run3d.js';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {buildScene} from './scene.js';
import {editSpec,hallDefaults} from './spatial.js';
import {esc} from './shared.js?v=18.76-ui.20261219';

export function openFactory(app,state,save,render){
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  let measures,split,layout=state.layouts[state.picked],editor;const W=state.length,D=state.width;
  const dlg=document.createElement('dialog');dlg.className='factory';
  const q=x=>dlg.querySelector(x);
  const views={'等轴测':[1,-1,1],'俯视':[0,-.00001,1],'正视':[0,-1,.00001],'左视':[-1,0,.00001],'右视':[1,0,.00001],'后视':[0,1,.00001]};
  dlg.innerHTML=`<div class="factoryHead"><b>三维预览</b><span>${esc(layout.name)}　/　${state.lines.length} 条产线 · ${layout.placements.reduce((n,p)=>n+(p.qty||1),0)} 台设备</span><button id="full3">全屏</button><button id="exit3">返回二维布局</button></div>
  <div class="facBody"><div class="facStage"><div class="facBar">
  ${Object.keys(views).slice(0,5).map(k=>`<button data-view="${k}">${k}</button>`).join('')}
  <select id="projection" aria-label="投影方式"><option>透视</option><option>正交</option></select><button id="split3" aria-pressed="false">二维分屏</button><button id="mode3" aria-pressed="false">编辑布局</button><button id="dim3" aria-pressed="false">尺寸测量</button><button id="home3" title="Home">重置视角</button></div>
  ${dimensionBar}
  ${editBar}
  ${splitMarkup}<div class="facPort"><div class="viewGizmo"><div class="viewCube">${[['正视','rotateX(-90deg)'],['后视','rotateX(-90deg) rotateY(180deg)'],['俯视',''],['左视','rotateX(-90deg) rotateY(-90deg)'],['右视','rotateX(-90deg) rotateY(90deg)']].map(([v,t])=>`<button data-view="${v}" style="transform:${t} translateZ(22px)">${v[0]}</button>`).join('')}</div></div>
  <div class="facAxis"><svg viewBox="-48 -48 96 96">${['#b34037','#05735d','#215da6'].map((c,i)=>`<line stroke="${c}" stroke-width="2.5"/><text text-anchor="middle" dominant-baseline="central" fill="${c}">${'XYZ'[i]}</text>`).join('')}</svg></div>
  <div class="facLegend"></div></div></div>
  ${runBar}
  <div class="facHint">左键旋转 · 右键平移 · 滚轮缩放 · 双击设备或按 F 聚焦 · Home 复位</div></div>
  <aside class="facSide"><h3>车间概况</h3><div class="facData"></div><button id="editHall3">修改厂房参数</button>
  <div class="facSwitch"><label><input type="checkbox" id="grid3" checked> 网格</label><label><input type="checkbox" id="labels3" checked> 编号</label><label><input type="checkbox" id="walls3" checked> 墙体</label></div>
  <details id="space3"></details>
  <details id="dynamic3"><summary>动态检查 · 等待仿真</summary>
    <label><input type="checkbox"> 新发现干涉时暂停</label>
    <p>每隔至多 0.05 秒检查一次运动外包框。同组仅记录首次相交。接驳不查两端设备外壳，设备不查自身内部。可能误报或漏检。</p>
    <div class="dynamicList"></div><button type="button">隐藏记录点</button>
    <p>红色标记为历史位置。定位会暂停播放，重置仿真或修改布局后清除记录。</p>
  </details><h3>查看工位</h3><select id="facPick" aria-label="三维设备">${layout.placements.map((p,i)=>`<option value="${i}">${i+1} · ${esc(p.name)}</option>`).join('')}</select>
  <div id="facDetails"></div><div class="facEdit"><button id="focus3">聚焦设备</button><button id="edit3">三维参数</button></div>
  <p class="facNote">设备为教学示意模型。长宽、位置和朝向取自二维布局。接驳使用设定的进出料高度。空间检查使用静态外包尺寸。运行仿真可查运动干涉，检修预留区可在尺寸测量中查看。修改参数后会重新检查并重置仿真。</p></aside></div>`;
  app.append(dlg);
  const port=q('.facPort'),canvas=renderer.domElement;
  port.prepend(canvas);canvas.tabIndex=0;canvas.setAttribute('aria-label','三维厂房画布');
  let playback,world,cam,orbit,width=1,height=1,pick=state.edit.index||0,dirty=0,flight=null,closed=false;
  const halfFov=Math.tan(T.MathUtils.degToRad(18)),up=new T.Vector3(0,0,1);
  const invalidate=()=>{if(!dirty&&!closed)dirty=requestAnimationFrame(paint)};
  function project(){
    const aspect=width/height;
    if(cam.isPerspectiveCamera)cam.aspect=aspect;
    else{
      const half=cam.position.distanceTo(orbit.target)*halfFov;
      Object.assign(cam,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
    }
    cam.updateProjectionMatrix();
  }
  function camera(){
    const target=orbit?.target.clone()||new T.Vector3(W/2,D/2,0);
    const pos=cam?.position.clone()||target.clone().add(new T.Vector3(10,-20,15));
    if(cam?.isOrthographicCamera)pos.sub(target).divideScalar(cam.zoom).add(target);
    orbit?.dispose();flight=null;
    const far=Math.max(2000,W*100,D*100,10000);
    cam=q('#projection').selectedIndex?new T.OrthographicCamera(-1,1,1,-1,.01,far):new T.PerspectiveCamera(36,1,.01,far);
    cam.up.copy(up);cam.position.copy(pos);
    orbit=new OrbitControls(cam,canvas);orbit.target.copy(target);orbit.maxPolarAngle=Math.PI/2-.000001;
    orbit.minDistance=.4;orbit.maxDistance=far*.45;orbit.minZoom=.02;orbit.maxZoom=100;
    orbit.screenSpacePanning=false;orbit.addEventListener('change',invalidate);
    orbit.addEventListener('start',()=>{flight=null});
    orbit.update();project();invalidate();
  }
  function paint(t){
    dirty=0;if(closed)return;
    playback?.tick(t);
    if(flight){
      const f=flight,u=Math.min(1,(t-f.start)/380),a=u*u*(3-2*u);
      orbit.target.lerpVectors(f.origin,f.target,a);
      const direction=new T.Vector3().setFromSphericalCoords(1,T.MathUtils.lerp(f.phi,f.toPhi,a),T.MathUtils.lerp(f.theta,f.toTheta,a)).applyAxisAngle(new T.Vector3(1,0,0),Math.PI/2);
      cam.position.copy(orbit.target).addScaledVector(direction,T.MathUtils.lerp(f.distance,f.radius,a));
      cam.zoom=T.MathUtils.lerp(f.zoom,1,a);
      if(u>=1)flight=null;else invalidate();
      orbit.update();
    }
    project();cam.updateMatrixWorld();
    const dir=cam.position.clone().sub(orbit.target).normalize();
    for(const {wall,vertical,sign} of world.walls)wall.visible=(vertical?dir.x:dir.y)*sign<-.015;
    for(const label of world.labels.children){
      const px=(cam.isPerspectiveCamera?Math.max(.1,-label.position.clone().applyMatrix4(cam.matrixWorldInverse).z):cam.position.distanceTo(orbit.target)/cam.zoom)*halfFov*2/height;
      const size=Math.min(36,Math.max(15,width/18));label.scale.set(size*px,size*px/2,1);
    }
    const m=cam.matrixWorldInverse.elements;
    q('.viewCube').style.transform='matrix3d('+[m[0],-m[1],m[2],0,-m[4],m[5],-m[6],0,m[8],-m[9],m[10],0,0,0,0,1].join(',')+')';
    const axes=q('.facAxis').querySelectorAll('line,text');
    for(let i=0;i<3;i++){
      const x=m[i*4],y=-m[i*4+1];
      axes[2*i].setAttribute('x2',x*31);axes[2*i].setAttribute('y2',y*31);
      axes[2*i+1].setAttribute('x',x*40);axes[2*i+1].setAttribute('y',y*40);
    }
    editor?.paint();split?.paint();measures?.paint();renderer.render(world.scene,cam);
  }
  function go(name='等轴测',focus=false,now=false,point=null){
    const unit=world.units[pick],hall=state.hall||hallDefaults;
    const h=Math.max(hall.wall,hall.column,...world.units.map(v=>v.info.z+v.info.height));
    const target=point?point.clone():focus?unit.center.clone():new T.Vector3(W/2,D/2,h*.34);
    const d=focus?cam.position.clone().sub(orbit.target).normalize():new T.Vector3(...(name==='等轴测'&&cam.isPerspectiveCamera?[1,-1.55,1.12]:views[name])).normalize();
    const right=new T.Vector3().crossVectors(up,d).normalize(),vertical=d.clone().cross(right);
    const extent=point?[2.8,2.8,2.8]:focus?[unit.p.w,unit.p.h,unit.info.height]:[W,D,h];
    let radius=.5;
    for(const i of [-.5,.5])for(const j of [-.5,.5])for(const k of [-.5,.5]){
      const p=new T.Vector3(i*extent[0],j*extent[1],(k+(focus?0:.16))*extent[2]);
      const size=Math.max(Math.abs(p.dot(right))*height/width,Math.abs(p.dot(vertical)));
      radius=Math.max(radius,size/halfFov*(focus?1.7:1.15)+(cam.isPerspectiveCamera?p.dot(d):0));
    }
    if(cam.isOrthographicCamera)radius=Math.max(radius,extent[2]*.65);
    const start=cam.position.clone().sub(orbit.target);
    const theta=Math.atan2(start.x,-start.y),end=Math.atan2(d.x,-d.y);
    flight={start:performance.now()-(now?400:0),target,radius,origin:orbit.target.clone(),distance:start.length(),zoom:cam.zoom,
      phi:start.angleTo(up),toPhi:d.angleTo(up),theta,toTheta:theta+Math.atan2(Math.sin(end-theta),Math.cos(end-theta))};
    invalidate();
  }
  function select(i){
    pick=i;editor?.sync();playback?.inspect(i);q('#facPick').value=String(i);
    const {p,info,node}=world.units[i];
    const values=[['所在产线',state.lines[p.line].title],['工序',p.step],...(p.shelf?[['实体缓存',p.shelf.count+' 件 · 随工位移动']]:[]),...(p.qty>1?[['并联配置',p.qty+' 台 · 并排布置']]:[]),['中心 X / Y',+p.x.toFixed(4)+' / '+ +p.y.toFixed(4)+' m'],['占地 X × Y',p.w+' × '+p.h+' m'],['旋转', (p.angle||0)+'°'],['设备高度',info.height+' m'],['安装高度',info.z+' m'],['顶部余量',+( (state.hall||hallDefaults).clear-info.z-info.height).toFixed(4)+' m'],['进料 / 出料离地',+(info.z+info.inlet).toFixed(4)+' / '+ +(info.z+info.outlet).toFixed(4)+' m'],['模型类别',info.kind],['材质',info.material]];
    q('#facDetails').innerHTML=`<dl>${values.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${info.example?'<small>高度与材质为教学示例</small>':''}`;
    world.outline.box.setFromObject(node).expandByScalar(.035);invalidate();
  }
  function rebuild(){
    layout=state.layouts[state.picked];
    playback?.dispose();world?.dispose();world=buildScene(state,layout);renderer.shadowMap.needsUpdate=true;
    const hall=state.hall||hallDefaults;
    q('.facData').textContent=W+' × '+D+' m　净高 '+hall.clear+' m'+(hall.example?'（示例）':'');
    q('.facLegend').textContent='每格 '+world.step+' m · Z 轴向上';
    for(const [id,key] of [['grid3','grid'],['walls3','shell'],['labels3','labels']]){
      const el=q('#'+id);el.onchange=()=>{world[key].visible=el.checked;invalidate()};el.onchange();
    }
    renderChecks(q('#space3'),state,layout,world,i=>{playback?.pause();editor?.switchTo(i);select(i);go(null,true)},invalidate);
    const count=q('#space3').querySelectorAll('article').length;
    const entry=app.querySelector('#view3d');
    if(entry)entry.textContent=count?'三维预览 · '+count+' 项待查':'三维预览';
    playback=mountRun(dlg,state,layout,world,invalidate,(i,point)=>{
      playback?.pause();editor?.switchTo(i);select(i);go(null,true,false,point);
    },()=>{save();refreshParameters()});
    select(pick);
  }
  function resize(){
    width=Math.max(1,port.clientWidth);height=Math.max(1,port.clientHeight);
    renderer.setSize(width,height,false);invalidate();
  }
  const observer=new ResizeObserver(resize);
  let nativeFull=false;
  let parameterChange=false;
  const refreshParameters=()=>{parameterChange=true;rebuild()};
  function cleanup(){
    const recorded=playback?.storeRun();
    if(recorded){state.saved=false;save()}
    if(nativeFull&&document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});
    closed=true;playback?.dispose();cancelAnimationFrame(dirty);observer.disconnect();orbit?.dispose();world?.dispose();renderer.dispose();renderer.forceContextLoss();dlg.remove();if(editor?.changed||parameterChange||recorded){state.edit.index=pick;render()}
  }
  dlg.onclose=cleanup;
  try{dlg.showModal();resize();camera();rebuild();go('等轴测',false,true);observer.observe(port)}catch(err){cleanup();throw err}
  let start;
  canvas.onpointerdown=v=>{start=[v.clientX,v.clientY]};
  const ray=new T.Raycaster();
  function hit(v){
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2*(v.clientX-rect.left)/width-1,1-2*(v.clientY-rect.top)/height),cam);
    if(world.labels.visible){const label=ray.intersectObjects(world.units.map(u=>u.label),false)[0]?.object;if(label)return world.labels.children.indexOf(label)}
    return ray.intersectObjects(world.targets,false)[0]?.object.userData.station;
  }
  measures=mountDimensions(dlg,state,()=>({world,pick,cam}),invalidate);
  split=splitView(dlg,state,()=>({world,layout,pick,playback,editor,invalidate}),()=>{resize();go('等轴测',false,true)});
  editor=editor3D({dlg,canvas,split,state,save,hit,select,rebuild,invalidate,context:()=>({world,cam,orbit,pick,playback,stop:()=>{flight=null;start=null}})});
  canvas.onclick=v=>{if(start&&Math.hypot(v.clientX-start[0],v.clientY-start[1])<5){const i=hit(v);if(i!=null)select(i)}};
  canvas.ondblclick=v=>{if(v.ctrlKey||v.metaKey||v.shiftKey)return;const i=hit(v);if(i!=null){select(i);go(null,true)}};
  dlg.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>go(b.dataset.view));
  q('#facPick').onchange=v=>{editor.switchTo(+v.target.value);select(+v.target.value)};
  q('#home3').onclick=()=>go();q('#projection').onchange=()=>{camera();invalidate()};
  q('#focus3').onclick=()=>go(null,true);
  q('#edit3').onclick=()=>{playback?.pause();editSpec(dlg,state,world.units[pick].item,save,refreshParameters)};
  q('#editHall3').onclick=()=>{playback?.pause();editSpec(dlg,state,null,save,refreshParameters)};
  q('#exit3').onclick=()=>dlg.close();
  function fullMode(on){
    dlg.classList.toggle('max3',on);q('#full3').textContent=on?'退出全屏':'全屏';resize();go();
  }
  q('#full3').onclick=async()=>{
    if(dlg.classList.contains('max3')){
      if(nativeFull&&document.fullscreenElement)await document.exitFullscreen().catch(()=>{});
      nativeFull=false;fullMode(false);return;
    }
    if(document.fullscreenEnabled&&!document.fullscreenElement){
      try{await document.documentElement.requestFullscreen();nativeFull=true}catch{}
    }
    fullMode(true);
  };
  const fullscreenChanged=()=>{if(nativeFull&&!document.fullscreenElement){nativeFull=false;fullMode(false)}};
  document.addEventListener('fullscreenchange',fullscreenChanged);
  dlg.addEventListener('close',()=>document.removeEventListener('fullscreenchange',fullscreenChanged),{once:true});
  factoryUI(dlg,{pause:()=>playback?.pause(),resize,fit:()=>go(),dragging:()=>!!editor.dragging});
  dlg.onkeydown=v=>{
    if(v.target.closest('.specDialog,.snapSettings,.relDlg,.effDialog')||v.target.matches('input,select'))return;
    if(v.key==='Home'||v.key.toLowerCase()==='f'){v.preventDefault();go('等轴测',v.key!=='Home')}
  };
}




