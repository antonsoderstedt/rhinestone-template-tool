type Point={x:number;y:number;ss?:string;d?:number};
type Glyph={character:string;points:Point[]};
export function sheetLayout(glyphs:Glyph[],d:number){
  if(!glyphs.length||!(d>0))throw Error('Tomt alfabet.');
  d=Math.max(d,...glyphs.flatMap(g=>g.points.map(p=>p.d??d)));
  const ys=glyphs.flatMap(g=>g.points.map(p=>p.y));
  const top=Math.min(...ys),height=Math.max(...ys)-top+3*d;
  let x=0,y=0,width=0;
  const items=glyphs.map((g,i)=>{
    if(i&&i%7===0){x=0;y+=height;}
    const left=Math.min(...g.points.map(p=>p.x));
    const w=Math.max(...g.points.map(p=>p.x))-left+3*d;
    const points=g.points.map(p=>({...p,x:p.x-left+1.5*d,y:p.y-top+1.5*d}));
    const result={...g,x,y,width:w,height,points};
    x+=w;width=Math.max(width,x);
    return result;
  });
  return {items,width,height:y+height,points:items.flatMap(g=>g.points.map(p=>({...p,x:p.x+g.x,y:p.y+g.y})))};
}
type Plan={width:number;height:number;points:Point[]};
export function vectors(plan:Plan,d:number,ss:string){
  const {width:w,height:h,points}=plan;
  if(!/^SS\d+$/.test(ss)||!Number.isFinite(w+h+d)||d<=0||points.some(p=>!Number.isFinite(p.x+p.y)||p.x<(p.d??d)/2||p.y<(p.d??d)/2||p.x>w-(p.d??d)/2||p.y>h-(p.d??d)/2))
    throw Error('Kontrollera hålen och arkets mått.');
  const layers=[...new Set(points.map(p=>p.ss??ss))];
  if(layers.some(id=>!/^SS\d+$/.test(id))||points.some(p=>!Number.isFinite(p.d??d)||(p.d??d)<=0))throw Error('Felaktig hålprofil.');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'">'+
    points.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="'+(p.d??d)/2+'"/>').join('')+'</svg>';
  const dxf=['0','SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',
    0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,layers.length,...layers.flatMap(id=>[0,'LAYER',2,id,70,0,62,7,6,'CONTINUOUS']),0,'ENDTAB',0,'ENDSEC',
    0,'SECTION',2,'ENTITIES',...points.flatMap(p=>[0,'CIRCLE',100,'AcDbEntity',8,p.ss??ss,100,'AcDbCircle',10,p.x,20,h-p.y,30,0,40,(p.d??d)/2]),0,'ENDSEC',0,'EOF',''].join('\r\n');
  return {svg,dxf};
}

// Preserve each glyph and only move the following origin. A bounded inset prevents
// isolated punctuation on different vertical bands from collapsing together.
export function opticalPairs(text:string,glyphs:Glyph[],factor:number,d:number,tracking:number,gap:number){
  const map=new Map(glyphs.map(g=>[g.character,g.points]));
  const letters=Array.from(text.normalize('NFC'));
  const target=d+Math.max(tracking,gap+.01),pairs:number[]=[];
  const cache=new Map<string,number>();
  let prev='',separated=false;
  for(const char of letters){
    if(char===' '||char==='\n'){separated=true;continue;}
    if(!map.has(char))throw Error('Saknar '+char);
    if(prev){
      const key=prev+char;
      if(!separated&&!cache.has(key)){
        const left=map.get(prev)!,right=map.get(char)!;
        const end=Math.max(...left.map(p=>p.x)),start=Math.min(...right.map(p=>p.x));
        let correction=-Math.min(d,tracking+d*.35);
        const edge=right.filter(p=>(p.x-start)*factor<=target);
        for(const a of left){
          if((end-a.x)*factor>target)continue;
          for(const b of edge){
            const dy=(b.y-a.y)*factor;
            if(Math.abs(dy)>=target)continue;
            const dx=(end-a.x+b.x-start)*factor+d+tracking;
            correction=Math.max(correction,Math.sqrt(target*target-dy*dy)-dx);
          }
        }
        cache.set(key,Math.ceil(correction*100-1e-9)/100);
      }
      pairs.push(separated?0:cache.get(key)!);
    }
    prev=char;separated=false;
  }
  return pairs;
}
