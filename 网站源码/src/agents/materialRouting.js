// Orthogonal shortest path on a grid formed by obstacle edges and transfer ports.
export function transferRoute(start, end, obstacles, length, width, clearance) {
  const boxes = obstacles.map(p => ({
    left: p.x - p.w / 2 - clearance, right: p.x + p.w / 2 + clearance,
    bottom: p.y - p.h / 2 - clearance, top: p.y + p.h / 2 + clearance
  }));
  const coords = (values, max) => [...new Set(values.filter(v => v >= clearance && v <= max - clearance))].sort((a,b) => a-b);
  const xs = coords([start.x, end.x, clearance, length-clearance, ...boxes.flatMap(b => [b.left,b.right])], length);
  const ys = coords([start.y, end.y, clearance, width-clearance, ...boxes.flatMap(b => [b.bottom,b.top])], width);
  const key = (i,j) => j*xs.length+i;
  const inside = (x,y) => boxes.some(b => x>b.left+1e-9 && x<b.right-1e-9 && y>b.bottom+1e-9 && y<b.top-1e-9);
  if (![start,end].every(p => xs.includes(p.x) && ys.includes(p.y) && !inside(p.x,p.y))) return null;
  const first = key(xs.indexOf(start.x),ys.indexOf(start.y));
  const last = key(xs.indexOf(end.x),ys.indexOf(end.y));
  const costs = new Map([[first,0]]);
  const parents = new Map();
  const pending = new Set([first]);
  while (pending.size) {
    const current = [...pending].reduce((best,id) => costs.get(id)<costs.get(best) ? id : best);
    pending.delete(current);
    if (current === last) {
      const path = [];
      for (let id = last; id !== undefined; id = parents.get(id)) path.push({x:xs[id%xs.length],y:ys[Math.floor(id/xs.length)]});
      return { path:path.reverse(), distance:costs.get(last) };
    }
    const i = current%xs.length, j = Math.floor(current/xs.length);
    for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const ni=i+di, nj=j+dj, x=xs[ni], y=ys[nj];
      if (x === undefined || y === undefined || inside(x,y) || inside((x+xs[i])/2,(y+ys[j])/2)) continue;
      const next=key(ni,nj), cost=costs.get(current)+Math.abs(x-xs[i])+Math.abs(y-ys[j]);
      if (cost >= (costs.get(next) ?? Infinity)) continue;
      costs.set(next,cost);
      parents.set(next,current);
      pending.add(next);
    }
  }
  return null;
}

