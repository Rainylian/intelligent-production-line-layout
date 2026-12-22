import {freightErrors,freightPanel,sampleZones,viaStore,segments,vehiclePose,cargoText} from './freight.js';
import {availableSides} from './links.js';
import {transferRoute} from './materialRouting.js?v=18.76-ui.20261219';

export function doorName(z){
  return z.type!=='出入口'?z.type:({in:'原料入口',out:'成品出口',both:'共用门'}[z.role||'both']);
}

// Wall midpoint and the first cart centre inside the wall. A corner door may have two faces.
function gatePorts(s,z){
  const c=s.aisle/2,L=s.length,W=s.width,ports=[];
  const x=z.left+z.w/2,y=z.bottom+z.h/2;
  if(z.h>=s.aisle){
    if(z.left===0)ports.push([{x:0,y},{x:c,y}]);
    if(Math.abs(z.left+z.w-L)<1e-8)ports.push([{x:L,y},{x:L-c,y}]);
  }
  if(z.w>=s.aisle){
    if(z.bottom===0)ports.push([{x,y:0},{x,y:c}]);
    if(Math.abs(z.bottom+z.h-W)<1e-8)ports.push([{x,y:W},{x,y:W-c}]);
  }
  return ports;
}
export function doorErrors(s){
  const gates=s.zones.filter(z=>z.type==='出入口'),errors=[];
  if(!gates.length)return errors;
  if(gates.every(z=>z.role==='in'))errors.push('还缺成品出口。请添加出口或把入口改为共用门。');
  if(gates.every(z=>z.role==='out'))errors.push('还缺原料入口。请添加入口或把出口改为共用门。');
  gates.forEach(z=>{
    if(!gatePorts(s,z).length)errors.push(doorName(z)+(s.zones.indexOf(z)+1)+' 需要贴墙，且沿墙宽度至少为 '+s.aisle+' m。');
  });
  return errors;
}
export function connectDoors(s,placements,solids,report){
  const gates=(s.zones||[]).flatMap((z,k)=>z.type==='出入口'?gatePorts(s,z).map(([wall,start])=>({wall,start,k,z})):[]);
  if(!s.zones?.some(z=>z.type==='出入口'))return [];
  const obstacles=placements.concat(solids),c=s.aisle/2;
  function shortest(options,ports){
    const choices=options.flatMap(g=>ports.map(([face,end])=>({g,face,end,lower:Math.abs(end.x-g.start.x)+Math.abs(end.y-g.start.y)})));
    let best=null;
    for(const v of choices.sort((a,b)=>a.lower-b.lower)){
      if(best&&v.lower>=best.route.distance-1e-8)break;
      const route=transferRoute(v.g.start,v.end,obstacles,s.length,s.width,c);
      if(route&&(!best||route.distance<best.route.distance))best={...v,route};
    }
    return best;
  }
  const routes=[],used=new Set();
  for(const line of new Set(placements.map(p=>p.line))){
    for(const inbound of [true,false]){
      const i=inbound?placements.findIndex(p=>p.line===line):placements.findLastIndex(p=>p.line===line);
      const p=placements[i],kind=inbound?'in':'out';
      const ports=availableSides(p,inbound?'inputSide':'outputSide').map(([dx,dy])=>{
        const face={x:p.x+dx*p.w/2,y:p.y+dy*p.h/2};
        return [face,{x:face.x+dx*c,y:face.y+dy*c}];
      });
      const candidates=gates.filter(g=>!g.z.role||g.z.role==='both'||g.z.role===kind);
      if(s.freight){routes.push(viaStore(s,line,inbound,candidates,ports,shortest,i,report,used));continue}
      const best=shortest(candidates,ports);
      const gate=best?doorName(best.g.z)+(best.g.k+1):(inbound?'入口':'出口');
      const station='工位 '+(i+1);
      const label=inbound?gate+' → '+station:station+' → '+gate;
      const path=best?[best.g.wall,...best.route.path,best.face]:[];
      if(!inbound)path.reverse();
      if(best)used.add(best.g);
      else report('第 '+(line+1)+' 条线 · '+label+' 不通。请检查门前、工位周围和沿途是否留足 '+s.aisle+' m 通行宽度。',[i],candidates.length===1?candidates[0].k:undefined);
      routes.push({kind,line,label,station:i,gate:best?.g.k,path,distance:best?best.route.distance+2*c:null});
    }
  }
  s.zones.forEach((z,k)=>{
    if(z.type!=='公共通道')return;
    const mid={x:z.left+z.w/2,y:z.bottom+z.h/2};
    if(!shortest([...used],[[mid,mid]]))report('公共通道'+(k+1)+' 未连接到本次选用的门，请检查通道与门之间的障碍。',[],k);
  });
  return routes;
}
export function gateSummary(layout){
  const gates=layout.transfers.filter(t=>t.label);
  return gates.length?gates.map(t=>'第 '+(t.line+1)+' 条线 · '+t.label+' · '+(t.distance==null?'不通':t.distance.toFixed(2)+' m')).join(' ｜ '):'未设置出入口，仅计算工位间搬运，未检查进出厂和公共通道连通性。';
}
