// Fixed scale within a project. Lower travel and smaller envelope are always better.
export function ratingBasis(state){
  return {travel:state.length+state.width,space:state.length*state.width};
}
export function rating(layout,flow=60){
  if(!layout.feasible||!Number.isFinite(layout.distance)||!Number.isFinite(layout.envelope))return null;
  const {travel,space}=layout.basis;
  const transport=flow/(1+layout.distance/travel);
  const compact=(100-flow)/(1+layout.envelope/space);
  return {transport,compact,raw:transport+compact,score:Number((transport+compact).toFixed(1))};
}
export function formulaNote(s){
  const b=ratingBasis(s);
  return '从空线开始仿真 1 小时，按以下权重合成百分制得分。产出 30 点，按各线出厂量（未启用完整物流时用完工量）除以理论产量后取平均，每线最高 100%。理论产量按最慢工位的等效加工节拍计算。设备利用 15 点，按所有单机加工时间占比计算。搬运效率 10 点，按载货用时占载货、返程、空驶、堵塞及调度等待总时间的比例计算。距离和紧凑度共 25 点，按滑块分配，各自用权重除以（1 + 指标值 ÷ 基准），距离基准 '+Number(b.travel.toFixed(3))+' 米，面积基准 '+Number(b.space.toFixed(3))+' 平方米。周边留空 10 点，按各工位距墙或设施的最近间隙与设定间距之比取平均，最高 100%，间距为零时按满分。预算 10 点，在预算内得满分，超支按预算与设备总价之比折算。缺少预算或完整报价时按其余 90 点折算到百分制。仿真超限时全部方案只比较几何指标。';
}
export function comparisonMarkup(r){
  const a=r.before,b=r.after;
  const value=(n,u='')=>n==null?'—':Number(n.toFixed(3))+u;
  const row=(label,x,y,u='')=>'<tr><th>'+label+'</th><td>'+value(x,u)+'</td><td>'+value(y,u)+'</td></tr>';
  const change=a.score==null?'修复后可评分':'提高 '+(b.score-a.score).toFixed(1)+' 分';
  return `<h3>比较优化结果 · ${change}</h3><p>搬运权重 ${r.flow}% · 紧凑权重 ${100-r.flow}% · 已检查 ${r.trials} 个位置组合</p>
    <table><thead><tr><th>指标</th><th>原方案</th><th>建议方案</th></tr></thead><tbody>
    ${row('冲突项',a.errors,b.errors)}${row('搬运距离',a.d,b.d,' m')}${row('布局范围',a.a,b.a,' m²')}
    ${row('距离筛选分',a.transport,b.transport)}${row('紧凑筛选分',a.compact,b.compact)}${row('综合评分',a.score,b.score)}
    </tbody></table>
    <p>调整工位 ${r.moved.join('、')} · 锁定 ${r.locked} 台</p>
    ${a.d!=null&&b.d>a.d+1e-7?'<p class="trade">注意：搬运距离增加了 '+value(b.d-a.d,' m')+'。</p>':''}
    ${b.a>a.a+1e-7?'<p class="trade">注意：布局范围增加了 '+value(b.a-a.a,' m²')+'。</p>':''}
    <div class="edbar"><button id="keepOriginal" class="soft" autofocus>保留原方案</button><button id="acceptPlan" class="primary">采用建议方案</button></div>`;
}

