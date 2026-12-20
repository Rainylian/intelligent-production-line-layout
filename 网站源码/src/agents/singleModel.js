import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {buildMachine} from './equipment3d.js';
export function preview(host){
  const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.01,100);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0xe9f1f5);host.append(renderer.domElement);
  camera.up.set(0,0,1);camera.position.set(2,-4,2.35).setLength(2.4);
  const orbit=new OrbitControls(camera,renderer.domElement);orbit.enablePan=false;orbit.minDistance=.78;orbit.maxDistance=6;
  const sun=new T.DirectionalLight(0xfff7ea,2.6);sun.position.set(4,-5,8);
  const model=new T.Group();scene.add(new T.HemisphereLight(0xffffff,0xc5deed,2.05),sun,model);
  const render=()=>renderer.render(scene,camera);
  const observer=new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);render();
  });
  observer.observe(host);orbit.addEventListener('change',render);
  function clear(){model.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});model.clear()}
  return {
    draw(item,s,w,d){
      clear();buildMachine(model,item,s,w,d);
      model.scale.setScalar(1/Math.max(w,d,s.height));model.position.z=-.5*s.height*model.scale.x;render();
    },
    dispose(){observer.disconnect();orbit.dispose();clear();renderer.dispose();renderer.forceContextLoss()}
  };
}
