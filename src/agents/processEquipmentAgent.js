import {groupItem,capacityRows,deviceCount} from './capacity.js';
import {checkLine} from './processRules.js';
import { esc, sectionTitle } from './shared.js?v=18.76-ui.20261219';

export function renderEquipmentPage(state,manager="",blocked=false) {
  const flags=checkLine(state).blocking;
  const config=capacityRows(state);
  const rows = state.steps.map((step, index) => `<div class="mapping-row ${flags.some(f=>f.i===index)?"flagged":""}" draggable="true" data-process-row="${index}">
    <span class="drag-handle" aria-label="拖动调整工序顺序" title="拖动调整工序顺序">⠿</span><span class="step-no">${String(index + 1).padStart(2, '0')}</span>
    <b>${esc(step)} <button class="soft" data-remove-step="${index}" aria-label="移除工序" ${state.steps.length<2?"disabled":""}>×</button></b><span class="map-arrow">→</span><select data-map="${index}" aria-label="${esc(step)}对应设备">${state.equipment.map(machine =>
      `<option ${state.machines[index] === machine.id ? 'selected' : ''} value="${machine.id}">${esc(machine.name)}${machine.custom?" · 自建":""}</option>`).join('')}</select>
    <small>${config[index].qty>1?"<b style='color:#087664'>"+config[index].qty+" 台并联</b> · ":""}${esc(state.equipment.find(machine => machine.id === state.machines[index])?.func || '')}</small></div>`).join('');
  return `${sectionTitle('第 2 步 / 5', '配置生产线', '单线可直接核对下方工序。需要多线时，选择类型并新增产线。拖动工序可调整顺序。')}
    ${manager}<section class="panel"><div class="panel-head"><h3>当前生产线的工序与设备</h3></div>
      <div class="mapping-head"><span></span><span>序号</span><span>工序</span><span></span><span>使用设备</span><span>设备用途</span></div>${rows}
      <div class="mapping-bottom"><button class="soft" id="add-process">＋ 添加工序</button><span>添加工序后可拖动调整顺序。</span></div></section>
    <details class="learn"><summary>查看这条线的设计要求</summary><p>${esc(state.request)}</p><ul>${state.needs.filter(n=>n.selected!==false).map(n=>`<li>${esc(n.text)}</li>`).join('')}</ul></details>
    <div class="nav-actions"><button class="soft" id="back">← 上一步</button><button class="primary" id="confirm-equip" ${blocked?"disabled":""}>设置厂房 →</button></div>`;
}

