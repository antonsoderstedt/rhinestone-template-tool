import {it,expect} from 'vitest';
import {previewMask,taggedRows,vectorDots} from '@/src/lib/rhinestone-engine/artwork/protectedFrame';
import {sizeLayers} from '@/app/editor/sizeComparison';
import {spec} from '@/src/lib/rhinestone-engine/artwork/sizeQuality';

it('renders only the foreground for review without filling the inner hole',async()=>{
 const svg='<svg viewBox="0 0 90 90"><path fill-rule="evenodd" d="M45 3L87 45L45 87L3 45Z M45 21L69 45L45 69L21 45Z"/></svg>';
 const art=await sizeLayers({type:'svg',svg,widthMm:100},true);
 const {path,box}=JSON.parse(previewMask(art));
 const middle=Math.floor(Number(box.split(' ')[3])/2);
 expect(path.match(new RegExp('M[0-9]+ '+middle+'h','g'))).toHaveLength(2);
 for(const l of art.layers) l.role='ignore';
 expect(previewMask(art)).toBe('');
});
it('keeps source row provenance on a copy',()=>{
 const s={id:'a',center:{x:1,y:2},holeDiameterMm:spec('SS10').holeDiameterMm,stoneSize:'SS10' as const,metadata:{partId:'leaf',hybridSource:'area'}};
 expect(taggedRows([s],'curves')[0]?.metadata).toMatchObject({protectedSource:'area',rowId:'leaf'});
 expect(s.metadata).not.toHaveProperty('rowId');
});

it('preserves true circle centres without re-sampling or silently dropping a dot',async()=>{
 const recipe={name:'circles',width:80,profile:'magic-flock-cricut-maker',source:'vector',pair:['SS6','SS10'] as ['SS6','SS10'],mode:'large' as const};
 const svg='<svg viewBox="0 0 120 40">'+[0,1,2,3,4,5].map(i=>'<circle cx="'+(10+i*20)+'" cy="12" r="3"/>').join('')+'</svg>';
 const art=await sizeLayers({type:'svg',svg,widthMm:80},true);
 expect(vectorDots(art,recipe)?.map(s=>s.center)).toEqual(art.placedShapes!.map(s=>s.oval!.center));
 const small=await sizeLayers({type:'svg',svg,widthMm:15},true);
 expect(()=>vectorDots(small,{...recipe,width:15})).toThrow('SIZE_UNAVAILABLE');
 expect(vectorDots(art,{...recipe,mode:'both'})).toBeUndefined();
 const unequal=await sizeLayers({type:'svg',svg:svg.replace('r="3"','r="2"'),widthMm:80},true);
 expect(vectorDots(unequal,recipe)).toBeUndefined();
});
