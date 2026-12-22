import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Local units are fitted to the footprint once, before layout rotation.
export function buildMachine(parent,item,s,w,d){
  const group=new T.Group(), batches=new Map(), body='body', accent=s.color;
  const steel=0xa6becb, dark=0x293e50, rubber=0x142430, glass='glass', amber=0xffac31, paper=0xce9055, pcb=0x107661;
  const finish={'喷涂金属':[0xe4ebef,.16],'工程塑料':[0xf4f3e8,.02],'铝合金':[0xcad8e1,.34],'不锈钢':[0xaabfc9,.5]};
  let action='';
  function add(g,x,y,z,c,q){
    if(q)g.applyQuaternion(q);
    g.translate(x,y,z);
    const key=action+':'+c;
    if(!batches.has(key))batches.set(key,{key:c,parts:[],action});
    batches.get(key).parts.push(g);
  }
  const box=(x,y,z,l,b,h,c=body)=>add(new T.BoxGeometry(l,b,h),x,y,z,c);
  const cyl=(x,y,z,r,h,c=steel,axis='z',top=r)=>{
    const g=new T.CylinderGeometry(top,r,h,r>.2?32:16);
    if(axis==='z')g.rotateX(Math.PI/2);
    if(axis==='x')g.rotateZ(-Math.PI/2);
    add(g,x,y,z,c);
  };
  function rod(a,b,r,c=steel){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a)),mid=v.clone().multiplyScalar(.5).add(new T.Vector3(...a));
    add(new T.CylinderGeometry(r,r,v.length(),12),...mid.toArray(),c,new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
  }
  const sides=[-1,1], row=(n,span,fn)=>{for(let i=0;i<n;i++)fn(n===1?0:span*(i/(n-1)-.5),i)};
  function stand(solid=false){
    for(const i of sides)for(const j of sides){
      cyl(i*1.23,j*.64,.05,.102,.1,rubber);
      box(i*1.23,j*.64,.43,.11,.11,.78,steel);
    }
    if(solid){
      box(0,0,.42,2.68,1.5,.63,dark);
      row(3,1.74,x=>{box(x,-.764,.45,.85,.035,.51);box(x,-.8,.61,.24,.04,.036,rubber)});
    }else box(0,.6,.29,2.5,.08,.11,dark);
    box(0,0,.78,2.83,1.61,.12,accent);
    box(0,0,.86,2.84,1.62,.06,steel);
  }
  function belt(n){
    box(0,0,.91,3.46,1.05,.075,rubber);
    for(const j of sides){
      box(0,j*.56,.965,3.53,.08,.16,dark);
      box(0,j*.56,1.05,3.53,.085,.025,steel);
    }
    row(n,3.28,x=>cyl(x,0,.992,Math.min(.082,1.53/n),1.04,steel,'y'));
    cyl(1.47,-.71,.97,.125,.32,accent,'y');
    cyl(1.47,-.89,.97,.085,.045,dark,'y');
  }
  function panel(x=1.11,y=-.89,z=1.53){
    box(x,y,z,.42,.14,.63,dark);
    box(x,y-.075,z+.078,.34,.02,.28,0x126187);
    row(3,.15,(a,i)=>box(x-.045,y-.09,z+.08+a,.21-i*.042,.014,.021,0x88f4ed));
    row(3,.25,(a,i)=>cyl(x+a,y-.094,z-.17,.043,.055,[0x36ca89,amber,0xeb4436][i],'y'));
  }
  function signal(z){
    cyl(1.07,.51,z+.12,.032,.26,dark);
    [0x20ca89,amber,0xf45042].forEach((c,i)=>cyl(1.07,.51,z+.26+i*.082,.063,.077,c));
  }
  function frame(z=2.1,enclosed=true){
    for(const i of sides)for(const j of sides)box(1.28*i,.72*j,(z+.88)/2,.085,.085,z-.88,steel);
    box(0,0,z,2.75,1.58,.12,accent);
    if(enclosed){
      for(const j of sides){
        box(0,j*.72,(z+.89)/2,2.46,.03,z-.9,glass);
        box(1.28*j,0,(z+.89)/2,.03,1.35,z-.9,glass);
      }
      box(0,-.75,(z+.9)/2,.055,.06,z-.9,dark);
      box(-.12,-.79,1.44,.036,.05,.32,steel);
    }
    panel();signal(z);
  }
  function bottle(x,y,z,c=0x5cbcca){
    cyl(x,y,z+.185,.102,.37,c);
    cyl(x,y,z+.4,.102,.075,c,'z',.047);
    cyl(x,y,z+.47,.047,.075,steel);
    cyl(x,y,z+.52,.055,.045,accent);
    cyl(x,y,z+.2,.105,.16,body);
  }
  function carton(x,y,z,l=.72){
    box(x,y,z+.225,l,.56,.45,paper);
    box(x,y,z+.455,l,.1,.012,0xe6b97c);
    box(x-.09,y-.284,z+.25,.23,.012,.12,body);
    row(5,.12,a=>box(x-.09+a,y-.292,z+.25,.014,.006,.078,dark));
  }
  function board(x,y,z){
    box(x,y,z,.66,.45,.035,pcb);
    box(x,y,z+.04,.21,.18,.048,rubber);
    row(5,.48,a=>box(x+a,y-.162,z+.03,.048,.051,.03,amber));
    box(x+.25,y+.062,z+.052,.1,.16,.07,steel);
  }
  function tank(x,y,z,r,h){
    cyl(x,y,z+h/2,r,h,steel);
    for(const k of [.1,.9])cyl(x,y,z+h*k,r+.015,.055,accent);
    cyl(x,y,z+h+.063,r,.126,body,'z',r*.6);
    cyl(x,y,z+h+.17,r*.38,.09,dark);
    rod([x,y,z+h+.21],[x+r+.13,y,z+h+.21],.045);
    cyl(x+r+.13,y,z+h*.5+.105,.045,h+.21);
  }
  function gantry(n,mode){
    for(const i of sides)box(i*1.1,.34,1.5,.14,.25,1.24,steel);
    box(0,.31,2,2.32,.29,.28,accent);
    box(0,.152,2,2.27,.04,.064,steel);
    row(n,1.5,x=>{
      action='probe';box(x,0,1.88,.24,.32,.43,dark);
      cyl(x,0,1.51,.085,.31,steel);
      cyl(x,0,1.25,mode==='检测设备'?.036:.063,.23,rubber);action='';
    });
  }
  const name=item.custom?'':item.name,kind=s.kind,n=s.count;
  switch(kind){
    case '输送设备':
      stand();belt(n);
      if(name==='原料上料台')action='feed';
      if(name==='原料上料台')row(7,2.58,x=>row(3,.64,y=>bottle(x,y,1.076)));
      action='';if(name==='PCB 自动上板机'){
        for(const a of sides)box(-.83+a*.44,0,1.62,.09,.8,1.09,dark);
        row(7,.9,z=>board(-.83,0,1.6+z));board(.68,0,1.1);
      }
      if(name==='成品分拣台')row(3,2,x=>box(x,0,1.24,.79,.79,.33,accent));
      break;
    case '清洗设备':case '灌装设备':case '封口设备':
      stand(true);belt(18);frame(2.14);
      cyl(0,0,1.99,.063,2.37,steel,'x');
      row(n,1.98,x=>{
        const cap=kind==='封口设备';
        action='lift';cyl(x,0,1.864,Math.min(.125,.82/n),.245,cap?accent:steel);
        cyl(x,0,1.686,cap?.091:.038,.128,dark);action='';
        if(name==='清洗去毛刺机')cyl(x,0,1.27,.145,.37,steel);
        else bottle(x,0,1.074);
        if(kind==='清洗设备')for(const i of sides)rod([x,i*.48,1.95],[x,i*.31,1.56],.045);
      });
      if(kind==='灌装设备')tank(0,0,2.2,.52,.52);
      if(kind==='封口设备')cyl(-.55,0,2.36,.37,.32,steel,'z',.54);
      if(kind==='清洗设备')for(const i of sides)cyl(0,i*.4,2.26,.067,2.3,steel,'x');
      break;
    case '贴标设备':
      stand(true);belt(16);
      row(n,2.12,(x,i)=>{
        const y=i%2?.54:-.54,r=Math.min(.32,1.54/n);
        action='roll:'+x+':'+y;box(x+r*.55,y,1.67,r*.7,.031,.024,dark);action='';cyl(x,y,1.39,r,.48);cyl(x,y,1.64,r+.01,.045,accent);cyl(x,y,1.71,.06,.12,dark);
      });row(4,2,x=>bottle(x,0,1.075));break;
    case '包装设备':
      stand();if(!name.endsWith('台')){
        belt(16);row(n,1.6,x=>{for(const i of sides)box(x,i*.66,1.45,.15,.13,1.17,steel);
          box(x,0,2,.19,1.49,.19,accent);action='press';box(x,0,1.81,.21,.25,.21,dark);action=''});
        row(3,2.1,x=>carton(x,0,1.08));
      }else{carton(.77,0,.9);if(name.includes('防震'))row(5,.32,z=>cyl(-.66,0,1.09+z,.4,.057,body,'z',.46));else board(-.61,0,.92)}
      break;
    case '货架':
      for(const i of sides)for(const j of sides)box(i*1.35,j*.72,1.35,.1,.1,2.7,dark);
      row(n,2.6-2.6/n,z=>{
        const base=z+1.35-1.3/n;
        box(0,0,base,2.76,1.5,.099,accent);
        if(name==='成品缓存区')row(3,1.72,x=>carton(x,0,base+.052));
        if(name==='老化测试柜')row(3,1.72,x=>{box(x,0,base+.21,.75,1.32,.306,steel);box(x,-.68,base+.2,.53,.05,.146,dark);cyl(x+.17,-.72,base+.2,.035,.04,0x50e888,'y')});
      });break;
    case '封闭机床':
      stand(true);frame(2.37);
      for(const i of sides)box(i*1.12,0,1.62,.5,1.58,1.45);
      box(0,.64,1.62,1.83,.12,1.43,dark);
      if(name==='数控车床'){
        action='spindle';box(-.55,0,1.85,.21,.071,.045,dark);cyl(-.55,0,1.52,.35,.56,steel,'x');cyl(0,0,1.52,.114,1.1,amber,'x');
        action='';cyl(.63,0,1.52,.22,.41,dark,'x');
      }else{gantry(n);box(0,0,1,1.5,.87,.2,steel)}
      row(5,.36,z=>box(-1.11,-.8,1.41+z,.31,.03,.034,dark));break;
    case '检测设备':case '贴装设备':case '锁付设备':
      stand(true);gantry(n,kind);
      if(kind==='贴装设备'||name==='自动光学检测机'){frame(2.29);belt(14);board(0,0,1.097);
        if(kind==='贴装设备')row(9,1.87,x=>box(x,-.831,1.015,.148,.54,.21,dark));
      }else if(name==='三坐标测量机'){box(0,0,.96,2.51,1.36,.14,rubber);cyl(0,0,1.08,.24,.095)}
      else{box(.95,.26,1.59,.32,.29,.12,steel);panel(.92,.08,1.59);if(name==='外观检测台')cyl(0,0,.956,.41,.12,body,'z',.51);else board(0,0,.92)}
      break;
    case '加热设备':
      stand(true);belt(16);
      row(n,2.65-2.65/n,x=>{
        const l=2.65/n-.023;
        for(const j of sides)box(x,j*.69,1.47,l,.24,1.18);
        box(x,0,1.89,l,1.58,.37,body);
        box(x,-.82,1.45,l*.81,.034,.36,dark);
        action='heat';box(x,-.843,1.45,l*.69,.026,.21,name==='窑炉'?0xff6626:0x326277);action='';
        box(x,0,2.11,l,1.58,.081,accent);
      });
      if(name==='窑炉'||name==='回流焊炉')for(const j of sides)cyl(j*.81,0,2.41,.166,.53);
      if(name==='干燥箱'){box(0,-.88,1.51,2.1,.09,1.04,steel);row(n,1.9-1.9/n,x=>box(x,-.94,1.5,1.7/n,.055,.79,dark))}
      panel(1.11,-.95);signal(2.15);break;
    case '储罐':
      stand(true);row(n,2.54-2.54/n,x=>{
        const r=Math.min(.67,1.04/n);
        if(name==='供泥机'){cyl(x,0,1.83,.21,1.19,steel,'z',r);cyl(x,0,1.11,.19,.52,dark);cyl(x,-.52,1.07,.151,1.11,accent,'y')}
        else tank(x,0,.89,r,1.38);
      });break;
    case '成型设备':case '抛光设备':
      stand(true);gantry(n);row(n,1.51,x=>{
        const r=Math.min(.59,.74/n);
        cyl(x,0,1,r,.22,dark);cyl(x,0,1.16,r*.73,.105,body,'z',r);
        cyl(x,0,1.37,r*.74,.17,kind==='抛光设备'?amber:steel);
      });break;
    case '机械臂':{
      stand(true);cyl(-.7,0,1,.32,.22,dark);
      action='swing';const joints=[[-.7,0,1.19],[-1.02,0,2.22],[.47,0,1.95],[.77,0,1.49]];
      joints.forEach((p,i)=>{if(i)rod(joints[i-1],p,.182-i*.022,accent);
        cyl(...p,.234-i*.041,.34,dark,'y');cyl(p[0],-.18,p[2],.135-i*.022,.04,steel,'y')});
      box(.77,0,1.415,.51,.17,.092,dark);row(n,.42,x=>box(.77+x,0,1.28,.054,.139,.31,steel));break;
    }
    case '工作台':
      stand();row(n,2.28,x=>box(x,.53,1.04,2.21/n,.43,.3,dark));
      if(name==='毛坯供料台')row(5,2.16,x=>cyl(x,-.18,1.08,.18,.78,steel,'y'));
      if(name.includes('防静电')){
        board(-.46,-.12,.92);
        for(const j of sides)box(j*1.19,.59,1.51,.06,.07,1.24,steel);
        box(0,.53,2.12,2.54,.4,.077,accent);
        if(name.includes('焊台')){panel(.85,.19,1.45);rod([.6,-.4,.94],[.88,-.24,1.37],.045,dark)}
        if(name.includes('插件')){cyl(0,.49,1.63,.038,2.4,steel,'x');row(6,1.72,x=>cyl(x,.49,1.63,.135,.12,accent,'y'))}
      }break;
    default:
      stand(true);box(0,0,1.55,2.72,1.52,1.33);panel();signal(2.22);
      row(n,.65,z=>box(-.42,-.77,1.54+z,1.41,.03,.055,dark));
  }
  // Batch by finish to keep draw calls independent of roller/nozzle count.
  for(const {key,parts,action} of batches.values()){
    const [color,metalness]=key===body?finish[s.material]:[key===glass?0x6ccad8:key,key===steel?.46:.14];
    const material=new T.MeshStandardMaterial({color,metalness,roughness:.42,...(key===glass?{transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide}:{})});
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    mesh.userData.action=action;
    mesh.castShadow=!action&&key!==glass;mesh.receiveShadow=true;group.add(mesh);
    parts.forEach(g=>g.dispose());
  }
  const bounds=new T.Box3().setFromObject(group),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
  group.scale.set(w/size.x,d/size.y,s.height/size.z);
  group.position.set(-center.x,-center.y,-bounds.min.z).multiply(group.scale);
  group.name=item.name||kind;parent.add(group);
}

