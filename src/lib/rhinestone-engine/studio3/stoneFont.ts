type Point={x:number;y:number;d?:number};
type Glyph={character:string;points:Point[]};
export function fontGeometry(glyphs:Glyph[],diameter:number,tracking:number){
  const all=glyphs.flatMap(g=>g.points);
  if(!all.length||all.length>12000||!Number.isFinite(diameter)||diameter<=0||!Number.isFinite(tracking)||tracking<0)
    throw Error('Kontrollera typsnittets mått.');
  diameter=Math.max(diameter,...all.map(p=>p.d??diameter));
  const high=Math.max(0,...all.map(p=>-p.y))+diameter/2;
  const low=Math.max(0,...all.map(p=>p.y))+diameter/2;
  const scale=3350/(high+low),r=Math.round(diameter*scale/2);
  const top=Math.ceil(high*scale)+2,bottom=-Math.ceil(low*scale)-2;
  const letters=glyphs.map(g=>{
    const left=Math.min(...g.points.map(p=>p.x));
    const points=g.points.map(p=>({r:Math.round((p.d??diameter)*scale/2),x:Math.round((p.x-left+tracking/2)*scale)+r,y:Math.round(-p.y*scale)}));
    const advance=Math.max(...points.map(p=>p.x))+r+Math.round(tracking*scale/2);
    if(!Number.isFinite(advance)||advance>30000||points.some(p=>p.r<4||p.r>r)||points.length>4000)
      throw Error('Tecknet '+g.character+' kräver mindre bredd eller färre stenar för fontexport.');
    return {code:g.character.codePointAt(0)!,points,advance};
  }).sort((a,b)=>a.code-b.code);
  return {letters,r,top,bottom};
}
type Geometry=ReturnType<typeof fontGeometry>;
const u=(...a:number[])=>a.flatMap(x=>[(x>>8)&255,x&255]);
const long=(...a:number[])=>a.flatMap(x=>u(x>>>16,x));
const zero=(n:number)=>Array<number>(n).fill(0);
const ascii=(s:string)=>Array.from(s,c=>c.charCodeAt(0));
function sum(a:ArrayLike<number>){
  let n=0;
  for(let i=0;i<a.length;i+=4)n=(n+((a[i]<<24)|(a[i+1]<<16)|(a[i+2]<<8)|a[i+3]))>>>0;
  return n;
}
export function makeTTF({letters,top,bottom}:Geometry,name:string){
  const glyphs=[{code:0,points:[],advance:1200},{code:32,points:[],advance:1200},...letters];
  const count=glyphs.length,max=Math.max(...glyphs.map(g=>g.advance));
  const glyf:number[]=[],loca:number[]=[],hmtx:number[]=[];
  let maxContours=0;
  for(const {points,advance} of glyphs){
    loca.push(...long(glyf.length));
    if(!points.length){hmtx.push(...u(advance,0));continue;}
    const n=points.length;
    maxContours=Math.max(n,maxContours);
    const xs:number[]=[],ys:number[]=[],flags:number[]=[];
    let px=0,py=0;

    for(const p of points)for(let i=0;i<8;i++){
      const r=p.r,k=Math.tan(Math.PI/8)*r;
      const a=-i*Math.PI/4,c=Math.cos(a),s=Math.sin(a);
      for(const t of [0,k]){
        const x=Math.round(p.x+r*c+t*s),y=Math.round(p.y+r*s-t*c);
        xs.push(x-px);ys.push(y-py);px=x;py=y;flags.push(t===0?1:0);
      }
    }
    const left=Math.min(...points.map(p=>p.x-p.r));
    hmtx.push(...u(advance,left));
    glyf.push(...u(n,left,Math.min(...points.map(p=>p.y-p.r)),Math.max(...points.map(p=>p.x+p.r)),Math.max(...points.map(p=>p.y+p.r))));
    for(let i=1;i<=n;i++)glyf.push(...u(i*16-1));
    glyf.push(0,0);
    for(const f of flags)glyf.push(f);
    for(const coords of [xs,ys])for(const v of coords)glyf.push(...u(v));
    while(glyf.length%4)glyf.push(0);
  }
  loca.push(...long(glyf.length));
  const names=[name,'Regular',name+' Regular 1.0',name+' Regular','Version 1.0',name.replace(/[^a-zA-Z0-9]/g,'')+'-Regular'];
  const strings:number[]=[],records:number[]=[];
  names.forEach((s,i)=>{
    records.push(...u(3,1,1033,i+1,s.length*2,strings.length));
    strings.push(...u(...ascii(s)));
  });
  const mapped=glyphs.slice(1),bmp=mapped.filter(g=>g.code<65535);
  const segments=bmp.length+1,pow=2**Math.floor(Math.log2(segments));
  const ends=[...bmp.map(g=>g.code),65535];
  const c4=u(4,16+8*segments,0,segments*2,2*pow,Math.log2(pow),2*(segments-pow),
    ...ends,0,...ends,...bmp.map((g,i)=>i+1-g.code),1,...zero(segments));
  const c12=long(12<<16,16+12*mapped.length,0,mapped.length,...mapped.flatMap((g,i)=>[g.code,g.code,i+1]));
  const tables:Record<string,number[]>={
    'OS/2':[...u(4,1200,400,5,0,2600,2800,0,560,2600,2800,0,1900,200,1000,0),...zero(10),
      ...long(3,0,0,0),...ascii('STUD'),...u(64,32,Math.min(65535,mapped[mapped.length-1].code),top,bottom,0,top,-bottom),
      ...long(1,0),...u(Math.round(top*.7),top,0,32,1)],
    cmap:[...u(0,2,3,1),...long(20),...u(3,10),...long(20+c4.length),...c4,...c12],
    glyf,head:[...long(65536,65536,0,0x5f0f3cf5),...u(3,4096),...long(0,3800000000,0,3800000000),...u(0,bottom,max,top,0,8,2,1,0)],
    hhea:[...long(65536),...u(top,bottom,0,max,0,0,max,1,0,0,0,0,0,0,0,count)],hmtx,loca,
    maxp:[...long(65536),...u(count,maxContours*16,maxContours,0,0,1,0,0,0,0,0,0,0,0)],
    name:[...u(0,names.length,6+records.length),...records,...strings],
    post:[...long(3<<16,0),...u(-250,100),...zero(20)],
  };
  const tags=Object.keys(tables).sort();
  const bytes=new Uint8Array(12+16*tags.length+tags.reduce((n,t)=>n+Math.ceil(tables[t].length/4)*4,0));
  bytes.set([...long(65536),...u(10,128,3,32)]);
  let offset=12+16*tags.length,adjust=0;
  tags.forEach((tag,i)=>{
    const table=tables[tag];
    if(tag==='head')adjust=offset+8;
    bytes.set([...ascii(tag),...long(sum(table),offset,table.length)],12+16*i);
    bytes.set(table,offset);offset+=Math.ceil(table.length/4)*4;
  });
  bytes.set(long(0xb1b0afba-sum(bytes)),adjust);
  return bytes;
}
