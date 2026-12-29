type Point={x:number;y:number};
type Glyph={character:string;points:Point[]};
export function sheetLayout(glyphs:Glyph[],d:number){
  if(!glyphs.length||!(d>0))throw Error('Tomt alfabet.');
  const ys=glyphs.flatMap(g=>g.points.map(p=>p.y));
  const top=Math.min(...ys),height=Math.max(...ys)-top+3*d;
  let x=0,y=0,width=0;
  const items=glyphs.map((g,i)=>{
    if(i&&i%7===0){x=0;y+=height;}
    const left=Math.min(...g.points.map(p=>p.x));
    const w=Math.max(...g.points.map(p=>p.x))-left+3*d;
    const points=g.points.map(p=>({x:p.x-left+1.5*d,y:p.y-top+1.5*d}));
    const result={...g,x,y,width:w,height,points};
    x+=w;width=Math.max(width,x);
    return result;
  });
  return {items,width,height:y+height,points:items.flatMap(g=>g.points.map(p=>({x:p.x+g.x,y:p.y+g.y})))};
}
type Plan={width:number;height:number;points:Point[]};
export function vectors(plan:Plan,d:number,ss:string){
  const {width:w,height:h,points}=plan;
  if(!/^SS\d+$/.test(ss)||!Number.isFinite(w+h+d)||d<=0||points.some(p=>!Number.isFinite(p.x+p.y)||p.x<d/2||p.y<d/2||p.x>w-d/2||p.y>h-d/2))
    throw Error('Kontrollera hålen och arkets mått.');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'">'+
    points.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="'+d/2+'"/>').join('')+'</svg>';
  const dxf=['0','SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',
    0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,1,0,'LAYER',2,ss,70,0,62,7,6,'CONTINUOUS',0,'ENDTAB',0,'ENDSEC',
    0,'SECTION',2,'ENTITIES',...points.flatMap(p=>[0,'CIRCLE',100,'AcDbEntity',8,ss,100,'AcDbCircle',10,p.x,20,h-p.y,30,0,40,d/2]),0,'ENDSEC',0,'EOF',''].join('\r\n');
  return {svg,dxf};
}
