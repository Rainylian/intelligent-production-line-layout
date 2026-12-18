import * as T from 'three';
import {checkSpace} from './clearance.js';
export function renderChecks(panel,state,layout,world,locate,invalidate){
  const issues=checkSpace(state,layout);
  const errors=issues.filter(x=>x.level==='error').length;
  const markers=new T.Group();world.scene.add(markers);
  const summary=document.createElement('summary');
  summary.textContent='空间检查 · '+(issues.length?errors+' 冲突 / '+(issues.length-errors)+' 需复核':'未发现冲突');
  panel.dataset.level=issues[0]?.level||'clear';
  panel.open=issues.length>0;
  panel.replaceChildren(summary);
  const note=document.createElement('p');
  note.textContent='按设备外包框、厂房净高、立柱、独立物流设施、固定障碍物和传送带中心线检查。固定障碍物按 1.5 m 与净高中的较小值计算。';
  panel.append(note);
  const list=document.createElement('div');list.className='spaceList';panel.append(list);
  for(const issue of issues){
    const item=document.createElement('article'),title=document.createElement('strong'),desc=document.createElement('p');
    const error=issue.level==='error',color=error?0xe33436:0xf59b18;
    item.dataset.level=issue.level;title.textContent=(error?'冲突 · ':'复核 · ')+issue.title;
    desc.textContent=issue.detail;item.append(title,desc);list.append(item);
    const group=new T.Group();markers.add(group);
    const mark=issue.mark;
    if(Array.isArray(mark)){
      for(let i=1;i<mark.length;i++){
        const a=new T.Vector3(...mark[i-1]),b=new T.Vector3(...mark[i]);
        const delta=b.clone().sub(a);
        const tube=new T.Mesh(new T.CylinderGeometry(.055,.055,Math.max(.001,delta.length()),10),
          new T.MeshBasicMaterial({color,depthTest:false,transparent:true,opacity:.88,depthWrite:false}));
        tube.position.lerpVectors(a,b,.5);tube.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
        tube.renderOrder=14;group.add(tube);
      }
    }else{
      const bounds=new T.Box3(new T.Vector3().copy(mark.min),new T.Vector3().copy(mark.max));
      const block=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color,transparent:true,opacity:.38,depthTest:false,depthWrite:false}));
      bounds.getSize(block.scale);bounds.getCenter(block.position);block.renderOrder=13;
      const edges=new T.Box3Helper(bounds,color);edges.material.depthTest=false;edges.renderOrder=12;
      group.add(block,edges);
    }
    for(const i of issue.ids){
      const button=document.createElement('button');button.textContent='定位 '+(i+1);
      button.onclick=()=>{
        for(const other of markers.children)other.visible=other===group;
        for(const el of list.children)el.classList.toggle('current',el===item);
        locate(i);
      };
      item.append(button);
    }
  }
  if(issues.length){
    const all=document.createElement('button');all.textContent='显示全部标记';
    all.onclick=()=>{markers.children.forEach(g=>g.visible=true);for(const el of list.children)el.classList.remove('current');invalidate()};
    panel.append(all);
  }
  panel.ontoggle=()=>{markers.visible=panel.open;invalidate()};
  markers.visible=panel.open;
  return errors;
}
