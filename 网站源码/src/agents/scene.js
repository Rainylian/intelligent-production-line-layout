import {drawStore,isStore} from './storage.js';
import {buildMachine} from './equipment3d.js';
import * as T from 'three';
import {hallDefaults,machineSpec} from './spatial.js';

export function buildScene(s,layout){
  const scene=new T.Scene(),spec=s.hall||hallDefaults,W=s.length,D=s.width;
  scene.background=new T.Color(0xe6edf1);
  const shell=new T.Group(),grid=new T.Group(),labels=new T.Group(),units=[],targets=[],walls=[];
  scene.add(shell,grid,labels);
  const cube=new T.BoxGeometry(),cache=new Map();
  function mat(color,metal=.1,alpha=1){
    const key=[color,metal,alpha].join('/');
    if(!cache.has(key))cache.set(key,new T.MeshStandardMaterial({color,metalness:metal,roughness:.55,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1}));
    return cache.get(key);
  }
  function box(parent,x,y,z,w,d,h,color,shadow=true){
    if(Math.min(w,d,h)<=0)return;
    const mesh=new T.Mesh(cube,typeof color==='object'?color:mat(color));
    mesh.position.set(x,y,z+h/2);mesh.scale.set(w,d,h);mesh.castShadow=shadow;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  const light=new T.HemisphereLight(0xf8fbff,0xd9e5ec,1.85);
  light.position.set(0,0,1);scene.add(light);
  const sun=new T.DirectionalLight(0xfff7e8,2.15),r=Math.max(W,D,spec.clear);
  sun.position.set(W*.5-r*.38,D*.5-r*.65,r*1.5);sun.target.position.set(W/2,D/2,0);
  Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.1,far:5*r});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.012;sun.shadow.bias=-.00012;sun.castShadow=true;
  scene.add(sun,sun.target);
  const floorColor={'浅灰地坪':0xc7d3d7,'青灰环氧':0x80a9ac,'暖灰混凝土':0xcbbfae}[spec.floor];
  box(scene,W/2,D/2,-.28,W+.12,D+.12,.27,0x4d6575,false);
  box(scene,W/2,D/2,-.09,W,D,.09,floorColor,false);
  const pts=[],step=Math.max(1,Math.ceil(Math.max(W,D)/250));
  for(let i=0;i<=W;i+=step)pts.push(i,0,.005,i,D,.005);
  for(let j=0;j<=D;j+=step)pts.push(0,j,.005,W,j,.005);
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  grid.add(new T.LineSegments(geom,new T.LineBasicMaterial({color:0x687e88,transparent:true,opacity:.31})));
  const mark=(x,y,w,d,color,z=.012)=>box(scene,x,y,z,w,d,.008,color,false);
  for(const y of [.16,D-.16])mark(W/2,y,W-.3,.07,0xffba32);
  for(const x of [.16,W-.16])mark(x,D/2,.07,D-.3,0xffba32);
  const gates=s.zones.filter(z=>z.type==='出入口');
  for(const [vertical,far] of [[false,false],[true,false],[false,true],[true,true]]){
    const length=vertical?D:W,edge=vertical?W:D,sign=far?1:-1;
    const wall=new T.Group();shell.add(wall);walls.push({wall,sign,vertical});
    const run=(a,b,z,h,t,color)=>{
      const mid=(a+b)/2,v=far?edge+t/2:-t/2;
      box(wall,vertical?v:mid,vertical?mid:v,z,vertical?t:b-a,vertical?b-a:t,h,color,false);
    };
    const openings=gates.filter(z=>Math.abs((vertical?z.left:z.bottom)+(far?(vertical?z.w:z.h)-edge:0))<1e-6)
      .map(z=>vertical?[z.bottom,z.bottom+z.h]:[z.left,z.left+z.w]).sort((a,b)=>a[0]-b[0]);
    let start=0;
    for(const [a,b] of [...openings,[length,length]]){
      const t=spec.thickness,H=spec.wall;
      run(start,a,Math.min(.55,H),H-.55,t,0xe1e8ec);run(start,a,0,Math.min(.55,H),t+.015,0x57858e);
      run(start,a,H,.065,t+.02,0x537180);
      if(b>a){
        run(a,b,spec.door,H-spec.door,t,0xc8d6df);
        run(a,b,spec.door,.09,t+.04,0x007867);
        for(const j of [a,b])run(j-.055,j+.055,0,spec.door,t+.04,0x007867);
      }
      start=b;
    }
  }
  for(const z of s.zones){
    if(isStore(z))continue;
    const x=z.left+z.w/2,y=z.bottom+z.h/2;
    if(z.type==='立柱'||z.type==='固定障碍物'){
      const h=z.type==='立柱'?spec.column:Math.min(1.5,spec.clear);
      box(scene,x,y,0,z.w,z.h,h,z.type==='立柱'?0x748795:0xb57a51);
      box(scene,x,y,.04,z.w+.03,z.h+.03,Math.min(h,.4),0xf1b63e);
    }else{
      mark(x,y,z.w,z.h,{'公共通道':0x739daf,'禁布区':0xd38676,'出入口':0x3d9989}[z.type],.022);
      for(const f of [-1,1]){
        mark(x+f*z.w/2,y,.055,z.h,0xffc54c,.035);mark(x,y+f*z.h/2,z.w,.055,0xffc54c,.035);
      }
      if(z.type==='公共通道'){
        const horiz=z.w>z.h,L=horiz?z.w:z.h;
        for(let a=-L/2+.6;a<L/2-.4;a+=1.4)mark(x+(horiz?a:0),y+(horiz?0:a),horiz?.72:.06,horiz?.06:.72,0xffffff,.04);
      }
    }
  }
  function tag(text,x,y,z,tint){
    const c=document.createElement('canvas');c.width=160;c.height=80;
    const ctx=c.getContext('2d');ctx.fillStyle='#ffffff';ctx.beginPath();ctx.roundRect(3,3,154,74,20);ctx.fill();
    ctx.fillStyle=tint;ctx.beginPath();ctx.roundRect(7,7,146,66,16);ctx.fill();ctx.fillStyle='white';ctx.font='bold 49px Arial';ctx.textAlign='center';ctx.fillText(text,80,57);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const sprite=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,depthWrite:false}));
    sprite.position.set(x,y,z);sprite.renderOrder=20;labels.add(sprite);return sprite;
  }
  layout.placements.forEach((p,i)=>{
    const item=s.lines[p.line].equipment.find(m=>m.id===p.id);
    const info=machineSpec(item),rot=p.angle||0,swap=rot%180!==0,w=swap?p.h:p.w,d=swap?p.w:p.h,h=info.height;
    const node=new T.Group();node.position.set(p.x,p.y,info.z);node.rotation.z=-rot*Math.PI/180;scene.add(node);
    const lanes=[];
    if(p.qty>1){
      for(let j=0;j<p.qty;j++){
        const lane=new T.Group();lane.position.y=(j-(p.qty-1)/2)*(item.h+s.safety);
        node.add(lane);lanes.push(lane);buildMachine(lane,item,info,w,item.h);
      }
    }else {lanes.push(node);buildMachine(node,item,info,w,p.shelf?.depth??d)}
    const cargo=[];
    if(p.shelf)for(const {x,y} of p.shelf.bays){
      const width=p.shelf.pitch,z=-info.z;
      box(node,x,y,z,width-.025,.48,.11,0x435b66);
      box(node,x,y,z+.11,width-.01,.49,.06,0xffb62e);
      for(const side of [-1,1])box(node,x,y+side*.22,z+.17,width-.02,.025,.10,0xd28b21);
      const load=box(node,x,y,z+.17,width*.76,.37,.31,0xe36b19);load.visible=false;cargo.push(load);
    }
    node.traverse(c=>{if(c.isMesh){c.userData.station=i;targets.push(c)}});
    const label=tag(String(i+1).padStart(2,'0'),p.x,p.y,info.z+h+.48,'#213c50');
    units.push({cargo,lanes,node,item,p,info,label,center:new T.Vector3(p.x,p.y,info.z+h/2)});
  });
  const stock=[];
  s.zones.forEach((z,i)=>{if(isStore(z))stock[i]=drawStore(z,scene,box,tag,i)});
  const outline=new T.Box3Helper(new T.Box3(),0xe0571b);outline.material.depthTest=false;outline.renderOrder=10;scene.add(outline);
  return {tag,stock,scene,units,grid,labels,targets,shell,walls,outline,step,dispose(){
    const disposed=new Set();
    scene.traverse(o=>{for(const v of [o.geometry,o.material,o.material?.map])if(v&&!disposed.has(v)){disposed.add(v);v.dispose()}});
    sun.shadow.dispose();
  }};
}

