import {model} from './operating.js';
import {transportSettings} from './throughput.js';

self.onmessage=({data:{s,layouts,hours}})=>{
  const active=layouts[0],tests=[];
  const add=(name,layout=active,settings=s,boost,n)=>tests.push({name,layout,settings,boost,n});
  add('当前配置',active,s,null,s.freight&&s.trucks||undefined);
  for(const l of layouts.slice(1))add('改用'+l.name,l);
  if(s.freight)for(let n=1;n<=12;n++)if(n!==s.trucks)add('共享车队 '+n+' 辆',active,{...s,trucks:n},null,n);
  const cfg=transportSettings(s.transportConfig);
  if((s.freight||active.transfers.some(t=>t.kind==='cart'))&&(cfg.load||cfg.unload))
    add('装卸用时减少 20%',active,{...s,transportConfig:{...cfg,load:cfg.load*.8,unload:cfg.unload*.8}});
  if(s.freight)for(const l of layouts.slice(1)){
    for(let n=1;n<=12;n++)if(n!==s.trucks)
      add(l.name+" · "+n+" 辆",l,{...s,trucks:n});
  }
  for(let i=0;i<tests.length;i++){
    const {name,settings,layout,boost,n}=tests[i];
    try{
      const {output,perLine,example,analysis}=model(settings,layout,boost,hours*3600);
      if(!i)analysis.forEach(({stations},k)=>{
        const j=stations.reduce((best,r,index)=>r.cycle>stations[best].cycle?index:best,0);
        add((k+1)+' 线 '+stations[j].name+' 加工时间减半',active,s,{k,j});
      });
      self.postMessage({name,n,output,perLine,example,total:tests.length});
    }catch(error){
      self.postMessage({name,n,error:error.message,total:tests.length});
      if(!i)return;
    }
  }
};

