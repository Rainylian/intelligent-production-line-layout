import {reviewPanel} from './layoutChecks.js';
import {formulaNote} from './rating.js';
import {checkLine,processBlocks} from './processRules.js';
import { esc, sectionTitle } from './shared.js?v=18.76-ui.20261219';
import { preference, recommendation, renderLayoutSVG } from './layoutGenerationAgent.js?v=18.76-ui.20261219';

// Agent 4: compare candidate layouts against the current evaluation indicators.
export function canConfirm(state) {
  const layout = state.layouts[state.picked];
  return state.ran && !processBlocks(state).length && layout?.feasible === true && layout.violations?.length === 0
    && layout.placements?.length > 0 && layout.placements.length === (state.lines?.length ? state.lines.reduce((n,l)=>n+l.machines.length,0) : state.machines.length)
    && layout.transfers?.length === layout.placements.length + (state.zones?.some(z=>z.type==='出入口')?1:-1)*(state.lines?.length || 1)
    && layout.transfers.every(t => Number.isFinite(t.distance));
}

export function renderEvaluationPage(state) {
  const selected = state.layouts[state.picked];
  const advice = state.layouts.some(l => l.feasible)
    ? '请改选通过检查的方案，或返回上一步查看布局。'
    : '请返回布局查看检查结果。设备超高时，可在三维预览中核对净高、设备高度和底面离地。';
  return `${sectionTitle('第 5 步 / 5', '比较与保存方案', '点击方案卡片查看平面图。调整偏好只会更新推荐，不会替你切换方案。')}
    <section class="panel"><div class="panel-head"><h3>调整偏好</h3><span class="pill">不自动切换方案</span></div>
      ${preference(state)}
      <p id="recommend" aria-live="polite">${recommendation(state)}</p>
      <details><summary>分数怎么算？</summary><p>只有通过二维与三维静态检查的方案才计分。${formulaNote(state)}</p><p>布局范围按平行厂房边界、包住全部设备的最小矩形计算，包含设备之间的空隙。设备购置费按项目预算达标程度计分。调整偏好不会改变当前选中项，请点击卡片选择方案。</p></details></section>
    <section class="panel" id="decision"></section>
    ${reviewPanel(selected)}
    ${canConfirm(state) ? '' : `<section class="warning" role="alert"><b>暂时无法确认 · ${esc(selected?.name || '尚无方案')}</b><ul>${(selected?.violations || []).map(v => '<li>' + esc(v) + '</li>').join('')}</ul>${advice}</section>`}
    ${canConfirm(state)?renderClosurePage(state):''}
    <div class="nav-actions"><button class="soft" id="back">← 返回修改布局</button><button class="soft" id="restart">新建设计</button></div>`;
}

// Agent 4: save the selected solution locally and prepare the design summary.
export function renderClosurePage(state) {
  if(!canConfirm(state))return '';
  const layout=state.layouts[state.picked];
  return `<section class="panel"><div class="panel-head"><h3>已选 · ${esc(layout.name)}</h3><b class="pill" id="selectedScore">${layout.score} 分</b></div>
    <div class="fit-map">${renderLayoutSVG(layout,state)}</div>
    <details class="learn"><summary>查看生产需求和工序</summary><p>${esc(state.request)}</p>${state.lines.map((p,i)=>`<p>${i+1} · ${esc(p.title)}：${p.steps.map(esc).join(' → ')}</p>`).join('')}</details>
      ${state.lines.map((l,i)=>checkLine(l).rows.map(r=>`<p>第 ${i+1} 条线 · ${esc(r.msg)}</p>`).join("")).join("")}<label class="field">方案备注<textarea id="memo" placeholder="记录本方案的设计取舍">${esc(state.memo || '')}</textarea></label>
      <p>保存方案会创建历史版本。下载摘要可供阅读，导出项目文件可在其他浏览器继续编辑。</p>
      <div class="nav-actions"><button class="primary" id="save">保存方案版本</button><button class="primary" id="report">设计报告 / PDF</button><button class="soft" id="download">下载设计摘要（TXT）</button></div>
      ${state.saved?'<div class="success" id="savedNote">已保存，可在“我的项目”中查看历史版本。</div>':''}</section>`;
}



