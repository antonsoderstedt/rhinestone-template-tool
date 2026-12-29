// Image observations only. Normalize to mm before constructing glyphs.
type XY = { x:number; y:number };
export type Observation = XY & { diameter:number; uncertain:boolean };
const median = (v:number[]) => v.sort((a,b)=>a-b)[Math.floor(v.length/2)] ?? 0;
export function inspectSheet(data:ArrayLike<number>, w:number, h:number, threshold:number, polarity='auto') {
  const n=w*h;
  if(!Number.isSafeInteger(n)||n<1||n>16000000||data.length!==4*n) throw Error('Välj en mindre bild.');
  const mask=new Uint8Array(n), queue=new Int32Array(n);
  for(let i=0;i<n;i++){
    const k=i*4;
    mask[i]=data[k+3]<64?0:(data[k]+data[k+1]+data[k+2]>=threshold*3?1:2);
  }
  const sets:Observation[][]=[[],[],[]];
  const pairs:{v:number;size:number;points:XY[]}[]=[];
  function add(i:number,value:number,end:number){
    if(mask[i]===value){mask[i]=0;queue[end++]=i;}
    return end;
  }
  for(let i=0;i<n;i++){
    const v=mask[i];
    if(!v)continue;
    let end=add(i,v,0),sx=0,sy=0,l=w,r=0,t=h,b=0;
    for(let j=0;j<end;j++){
      const k=queue[j],x=k%w,y=Math.floor(k/w);
      sx+=x;sy+=y;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      if(x)end=add(k-1,v,end);
      if(x+1<w)end=add(k+1,v,end);
      if(y)end=add(k-w,v,end);
      if(y+1<h)end=add(k+w,v,end);
    }
    const a=r-l+1,c=b-t+1,ratio=Math.max(a/c,c/a),fill=end/(a*c);
    if(ratio>1.55&&ratio<2.2&&Math.min(a,c)>=4&&fill>.56&&fill<.9&&end<n*.1&&pairs.length<12000){
      const horizontal=a>c,mid=horizontal?(l+r)/2:(t+b)/2;
      const parts=[{x:0,y:0,n:0},{x:0,y:0,n:0}];
      let neck=0;
      for(let j=0;j<end;j++){
        const x=queue[j]%w,y=Math.floor(queue[j]/w),z=horizontal?x:y;
        if(z===Math.floor(mid))neck++;
        const part=parts[z<=mid?0:1];
        part.x+=x+.5;part.y+=y+.5;part.n++;
      }
      if(neck<Math.min(a,c)*.78&&parts.every(p=>p.n>end*.36))
        pairs.push({v,size:Math.sqrt(2*end/Math.PI),points:parts.map(p=>({x:p.x/p.n,y:p.y/p.n}))});
    }
    if(Math.min(a,c)<3||fill<.45||fill>.96||ratio>1.45||end>n*.15)continue;
    sets[v].push({x:sx/end+.5,y:sy/end+.5,diameter:2*Math.sqrt(end/Math.PI),uncertain:ratio>1.22||fill<.6||fill>.9});
    if(sets[v].length>40000)throw Error('För många markeringar. Beskär bilden.');
  }
  const light=polarity==='light'||(polarity==='auto'&&sets[1].length>sets[2].length);
  const all=sets[light?1:2],diameter=median(all.map(p=>p.diameter));
  const dots=all.map(p=>({...p,uncertain:p.uncertain||Math.abs(p.diameter-diameter)>diameter*.2}));
  for(const pair of pairs)if(pair.v===(light?1:2)&&Math.abs(pair.size-diameter)<diameter*.2)
    for(const p of pair.points)dots.push({...p,diameter:pair.size,uncertain:true});
  return {dots,diameter,light};
}
export function groups<T extends XY>(points:T[],axis:'x'|'y',distance:number) {
  const out:T[][]=[];
  let last=-Infinity;
  for(const p of [...points].sort((a,b)=>a[axis]-b[axis])){
    if(p[axis]-last>distance)out.push([]);
    out[out.length-1].push(p);
    last=p[axis];
  }
  return out;
}
export function inferRows(points:XY[],diameter:number){
  return groups(points,'y',diameter*2.1).map(row=>groups(row,'x',diameter*1.65));
}
export function baselineFor(points:{y:number}[],d:number){
  const ys=points.map(p=>p.y).sort((a,b)=>a-b);
  if(!ys.length)throw Error('Tom rad.');
  let best=0,base=ys[ys.length-1];
  for(let i=0,j=0;i<ys.length;i++){
    while(ys[i]-ys[j]>d*.32)j++;
    if(ys[i]>=ys[Math.floor(ys.length*.65)]&&i-j+1>=best){
      best=i-j+1;base=(ys[i]+ys[j])/2;
    }
  }
  return base+d/2;
}

export function letterCuts(points:XY[],count:number,width:number,d:number){
  const clusters=groups(points,'x',d*1.65);
  if(clusters.length!==count)return;
  return [0,...clusters.slice(1).map((g,i)=>(clusters[i][clusters[i].length-1].x+g[0].x)/2),width];
}

export function commonBaseline(points:XY[],edges:number[],d:number){
  const bottoms=edges.slice(1).map((right,i)=>{
    let bottom=-Infinity;
    for(const p of points)if(p.x>=edges[i]&&p.x<right)bottom=Math.max(bottom,p.y);
    return bottom;
  }).filter(Number.isFinite);
  return bottoms.length>1?bottoms.sort((a,b)=>a-b)[Math.floor((bottoms.length-1)/2)]+d/2:baselineFor(points,d);
}
