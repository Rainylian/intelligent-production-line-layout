// Relative entries are converted once, never stored as linked constraints.
export function coordinateEntry({inputs,button,items,index,points,mode,site,group=false}){
  const bar=button.parentElement,first=inputs[0].closest('label');
  const previous=index>0&&items[index-1].line===items[index].line;
  const ref=previous?points[index-1]:null;
  const reason=group?'整线移动时使用厂房坐标。':!previous?'本线首台设备没有上一台。':!ref?'请先放置本线的上一台设备。':'';
  const select=document.createElement('select');
  select.id=button.id==='moveTo'?'coordMode':'freeMode';
  select.className='coordMode';select.setAttribute('aria-label','坐标输入方式');
  select.add(new Option('厂房坐标（米）','absolute'));
  select.add(new Option('相对上一台设备（米）','relative'));
  select.options[1].disabled=!!reason;
  if(mode.relative&&!reason)select.value='relative';
  const info=document.createElement('div'),preview=document.createElement('div');
  info.className='coordInfo';preview.className='coordPreview';preview.setAttribute('role','status');
  first.before(select,info);button.before(preview);
  const locked=button.disabled;
  const round=n=>Number(n.toFixed(8));
  let relative=select.value==='relative';
  const axes=['x','y'];
  function read(){
    return inputs.map((input,i)=>{
      const n=input.valueAsNumber;
      return Number.isFinite(n)?round(n+(relative?ref[axes[i]]:0)):NaN;
    });
  }
  function update(){
    const [x,y]=read(),valid=Number.isFinite(x)&&Number.isFinite(y);
    const outside=valid&&(x<0||x>site.length||y<0||y>site.width);
    preview.classList.toggle('outside',outside);
    preview.textContent=outside?'目标中心超出厂房范围，请调整坐标。':relative&&valid?'目标中心（'+x+'，'+y+'）米':'';
    button.disabled=locked||!valid||outside;
  }
  function display(values){
    info.textContent=relative?'参照工位 '+index+' · '+items[index-1].name+'，中心（'+round(ref.x)+'，'+round(ref.y)+'）米。向右、向上为正，向左、向下为负。':reason;
    inputs.forEach((input,i)=>{
      const axis=axes[i];
      input.closest('label').firstChild.nodeValue=(relative?'Δ':'')+axis.toUpperCase()+' ';
      input.setAttribute('aria-label',(relative?'相对上一台的中心偏移 ':'厂房中心坐标 ')+axis.toUpperCase()+'（米）');
      input.value=Number.isFinite(values[i])?round(values[i]-(relative?ref[axis]:0)):'';
      input.oninput=update;
    });
    update();
  }
  select.onchange=()=>{
    const values=read();
    mode.relative=relative=select.value==='relative';
    display(values);
  };
  display(axes.map(k=>points[index]?.[k]));
  return read;
}
