export const stages = ['说明需求','配置生产线','设置厂房','设计布局','比较与保存'];

export const catalog = [
  { id: 'E1', name: '原料上料台', func: '空瓶/原料供给', type: '上料', w: 2.2, h: 1.6, c: '#45a8d8' },
  { id: 'E2', name: '瓶身清洗机', func: '清洗与吹干', type: '清洗', w: 2.8, h: 1.8, c: '#43b4a2' },
  { id: 'E3', name: '定量灌装机', func: '饮料定量灌装', type: '灌装', w: 3.2, h: 2.2, c: '#8876dc' },
  { id: 'E4', name: '旋盖封口机', func: '瓶盖旋紧密封', type: '封口', w: 2.6, h: 2, c: '#e6a949' },
  { id: 'E5', name: '贴标喷码机', func: '贴标与批次标识', type: '贴标', w: 2.6, h: 1.8, c: '#df7b88' },
  { id: 'E6', name: '装箱包装机', func: '成品装箱', type: '包装', w: 3, h: 2.2, c: '#49a879' },
  { id: 'E7', name: '成品缓存区', func: '暂存待出库', type: '缓存', w: 2.4, h: 2, c: '#71849c' }
];

export const defaultSteps = ['空瓶上料', '瓶身清洗', '定量灌装', '旋盖封口', '贴标喷码', '装箱包装', '成品缓存'];

// 教学用设备类别和示例占地（米），按工序顺序列出。
const profiles = {
  '电子产品装配线': [
    ['元件供料','防静电备料台',1.8,1.2], ['PCB 上板','PCB 自动上板机',1.4,1],
    ['元件贴装','贴片机',2,1.6], ['焊接','回流焊炉',4,1.5],
    ['螺钉紧固','扭矩控制锁螺丝机',1.6,1.2], ['功能检测','功能测试台',1.8,1.2],
    ['成品包装','防静电包装台',2,1.4]
  ],
  '机械零件加工线': [
    ['毛坯上料','毛坯供料台',2,1.5], ['粗加工','数控车床',3,2],
    ['精加工','数控加工中心',3.5,2.5], ['去毛刺与清洗','清洗去毛刺机',2,1.6],
    ['尺寸检测','三坐标测量机',2,1.8], ['成品分拣','成品分拣台',2,1.4]
  ],
  '陶瓷餐盘生产线': [
    ['陶土供料','供泥机',2,1.5], ['坯体成型','滚压成型机',2.4,2],
    ['干燥','干燥箱',2.5,2], ['烧制','窑炉',4,2.5], ['表面处理','抛光机',2,1.6],
    ['质量检测','外观检测台',1.8,1.2], ['包装入库','防震包装台',2,1.4]
  ]
};
export function equipmentFor(product, request) {
  if (product === '自定义生产线') {
    product = /电子|PCB|贴装/i.test(request) ? '电子产品装配线'
      : /陶瓷|餐盘/.test(request) ? '陶瓷餐盘生产线'
      : /机械|切削|车削/.test(request) ? '机械零件加工线'
      : /饮料|灌装/.test(request) ? '饮料包装生产线' : product;
  }
  if (product === '饮料包装生产线') return catalog.map((m,i) => ({ ...m, step: defaultSteps[i] }));
  let rows = profiles[product] || [['备料','备料台',2,1.5], ['产品加工（待确认）','通用工作台',2,1.5], ['成品检验','检验台',2,1.5]];
  if (product === '电子产品装配线') {
    rows = [...rows];
    if (/插件|插装/.test(request) && !/贴装|贴片/.test(request)) {
      rows.splice(2, 2, ['元件插件','防静电插件工作台',2,1.2], ['插件焊接','选择性波峰焊机',3,1.6]);
    }
    if (/光学检测|AOI/i.test(request)) rows.splice(4, 0, ['焊点光学检测','自动光学检测机',1.6,1.2]);
    if (/老化/.test(request)) rows.splice(-1, 0, ['老化测试','老化测试柜',1.6,1.2]);
    if (/手工焊|手动焊/.test(request)) rows[3] = ['手工焊接','防静电焊台',1.5,1];
    if (/无需螺钉|不需要螺钉|免螺钉/.test(request)) rows = rows.filter(([step]) => step !== '螺钉紧固');
  }
  return rows.map(([step,name,w,h],i) => ({
    id: product + '-' + i, step, name, func: step, w,h, c: catalog[i % catalog.length].c
  }));
}

export function esc(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

export function sectionTitle(kicker, heading, description) {
  return `<div class="section-title"><small>${kicker}</small><h2>${heading}</h2><p>${description}</p></div>`;
}
