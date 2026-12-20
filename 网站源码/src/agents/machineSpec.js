import {types,counts,special} from './modelFields.js';
const definitions=[
 [/清洗|去毛刺/,2,2.1],[/灌装/,3,2.4],[/旋盖|封口/,4,2.1],[/贴标|喷码/,5,1.65],
 [/缓存|分拣|上板|上料|输送/,1,1.05],[/包装|装箱/,6,1.9],[/车床|加工中心|贴片|成型|抛光/,7,2.3],
 [/测量|检验|检测|测试/,8,1.8],[/窑|热|焊炉|干燥|波峰/,9,2.6],[/罐|供泥/,10,2.5],[/货架/,11,2.1],[/台|供料/,0,1.2]
];
export const metals=['喷涂金属','不锈钢','铝合金','工程塑料'];
export const motions=['静止','输送','清洗','灌装','旋转','贴标','包装','加工','检测','加热'];
export function machineSpec(m){
  const [,i,height]=definitions.find(([re])=>re.test(m.name))||[null,12,1.6];
  const [kind,H]=(!m.custom&&special[m.name])||[types[i],height];
  const data=m.spatial||{height:H,z:0,inlet:.85,outlet:.85,kind,material:metals[i===2||i===3?1:0],color:m.c,motion:kind==='锁付设备'?'加工':motions[i]||motions[0],example:true};
  return {...data,count:data.count??counts[data.kind][1]};
}
export const hallDefaults={clear:6,wall:4,thickness:.18,column:6,door:3,floor:'浅灰地坪',example:true};
