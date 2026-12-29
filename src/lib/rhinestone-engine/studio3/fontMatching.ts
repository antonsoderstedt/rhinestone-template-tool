type Point={x:number;y:number};
export function assignSize(measured:number,holes:Record<string,number>,allowed:string[]){
  const best=allowed.filter(id=>Object.hasOwn(holes,id)).map(ss=>({ss,error:Math.abs(holes[ss]-measured)}))
    .sort((a,b)=>a.error-b.error);
  return {ss:best[0]?.ss,uncertain:!best.length||best[0].error>.22||
    (best.length>1&&best[1].error-best[0].error<.12)};
}

// Interpolated tile percentiles prevent abrupt threshold seams in uneven light.
export function localContrast(input:Uint8ClampedArray,w:number,h:number){
  if(w*h>16000000||input.length!==w*h*4)throw Error('Felaktigt bildmått.');
  const result=input.slice(),size=80,cols=Math.ceil(w/size),rows=Math.ceil(h/size);
  const tiles=Array.from({length:cols*rows},(_,index)=>{
    const x0=index%cols*size,y0=Math.floor(index/cols)*size;
    const hist=new Uint32Array(256);
    let count=0;
    for(let y=y0;y<Math.min(h,y0+size);y++)for(let x=x0;x<Math.min(w,x0+size);x++){
      const i=(y*w+x)*4;
      if(input[i+3]<64)continue;
      hist[Math.round((input[i]+input[i+1]+input[i+2])/3)]++;count++;
    }
    function quantile(q:number){
      let sum=0;
      for(let i=0;i<256;i++){sum+=hist[i];if(sum>=q*count)return i;}
      return 255;
    }
    const a=quantile(.025),b=quantile(.975);
    return b-a>=15?[a,b]:[0,255];
  });
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=Math.max(0,x/size-.5),v=Math.max(0,y/size-.5),a=Math.floor(u),b=Math.floor(v);
    const i=4*(y*w+x),fx=u-a,fy=v-b;
    const tl=tiles[b*cols+a],tr=tiles[b*cols+Math.min(cols-1,a+1)];
    const bl=tiles[Math.min(rows-1,b+1)*cols+a],br=tiles[Math.min(rows-1,b+1)*cols+Math.min(cols-1,a+1)];
    const lo=(tl[0]*(1-fx)+tr[0]*fx)*(1-fy)+(bl[0]*(1-fx)+br[0]*fx)*fy;
    const hi=(tl[1]*(1-fx)+tr[1]*fx)*(1-fy)+(bl[1]*(1-fx)+br[1]*fx)*fy;
    result[i]=result[i+1]=result[i+2]=255*((input[i]+input[i+1]+input[i+2])/3-lo)/(hi-lo);
  }
  return result;
}

// Compare the same character at several spatial resolutions, independent of translation.
function features(points:Point[],d:number){
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const l=Math.min(...xs),t=Math.min(...ys),w=Math.max(...xs)-l,h=Math.max(...ys)-t;
  const bins=[3,6,12].map(n=>{
    const grid=new Float64Array(n*n);
    for(const p of points){
      const x=w?(p.x-l)*(n-1)/w:(n-1)/2,y=h?(p.y-t)*(n-1)/h:(n-1)/2;
      for(let i=Math.floor(x);i<=Math.ceil(x);i++)for(let j=Math.floor(y);j<=Math.ceil(y);j++)
        if(i<n&&j<n)grid[j*n+i]+=(1-Math.abs(x-i))*(1-Math.abs(y-j))/points.length;
    }
    return grid;
  });
  return {bins,aspect:(w+d)/(h+d),density:points.length*d*d/((w+d)*(h+d))};
}
export function styleDistance(source:Point[],ref:Point[],d:number){
  if(!source.length||!ref.length)return Infinity;
  const a=features(source,d),b=features(ref,d);
  let cost=0;
  a.bins.forEach((g,i)=>g.forEach((value,k)=>{cost+=Math.abs(value-b.bins[i][k])*[.45,.35,.2][i];}));
  return cost+.32*Math.abs(Math.log(a.aspect/b.aspect))+.09*Math.abs(Math.log(a.density/b.density))+
    .08*Math.abs(Math.log(source.length/ref.length));
}

export function filterSpecks<T extends {diameter:number}>(points:T[],median:number){
  return points.filter(p=>p.diameter>=median*.45&&p.diameter<=median*2.2);
}
