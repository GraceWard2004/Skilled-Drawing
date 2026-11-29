// Illustrative oil-paint study model, not measured spectral/brand matching.
// Trait source and model limitations: docs/PIGMENT-MODEL.md.
export const PIGMENTS = Object.freeze([
 {id:'PW6',pigment:'PW6',name:'Titanium white',hex:'#f4f1e8',opacity:'opaque',tintStrength:2.8,drying:'Depends strongly on binder and formulation; not a drying-time prediction.',notes:'Strong covering white. Add in small increments; white raises value and reduces chroma.'},
 {id:'PY74',pigment:'PY74',name:'Hansa yellow medium',hex:'#f4c52b',opacity:'semi-transparent',tintStrength:1.5,drying:'Check the manufacturer; film thickness and medium alter drying.',notes:'Clean yellow for brighter greens and oranges; stronger tints than many earth yellows.'},
 {id:'PY43',pigment:'PY43',name:'Yellow ochre',hex:'#b9903d',opacity:'semi-transparent',tintStrength:.8,drying:'Check the manufacturer and ground; do not infer an exact time.',notes:'Earth yellow for subdued naturalistic mixtures. Natural deposits and brands vary.'},
 {id:'PR112',pigment:'PR112',name:'Naphthol red',hex:'#c83f32',opacity:'semi-transparent',tintStrength:1.7,drying:'Check the manufacturer; binder and additives matter.',notes:'Warm red for orange mixtures. Selected reference formulation is ASTM lightfastness II: consult its permanence guidance.'},
 {id:'PV19',pigment:'PV19',name:'Quinacridone red',hex:'#a82d60',opacity:'transparent',tintStrength:2,drying:'Check the manufacturer; not a fixed pigment-only property.',notes:'Cool red useful with ultramarine for violet. PV19 crystal forms can have different hues.'},
 {id:'PB29',pigment:'PB29',name:'Ultramarine blue',hex:'#344b9b',opacity:'transparent',tintStrength:1,drying:'Check the manufacturer and actual paint film.',notes:'Reddish blue with moderate tinting strength; useful with burnt umber for chromatic darks.'},
 {id:'PB15:2',pigment:'PB15:2',name:'Phthalo blue',hex:'#16577c',opacity:'transparent',tintStrength:4,drying:'Check the manufacturer; do not infer an exact time.',notes:'Very high tinting strength. Begin with a tiny touch in the lighter paint, then increase gradually.'},
 {id:'PBr7-umber',pigment:'PBr7',name:'Burnt umber',hex:'#604530',opacity:'semi-transparent',tintStrength:.9,drying:'Manganese-containing umbers can accelerate oil drying; formulation still matters.',notes:'Warm earth dark. With ultramarine, makes a practical adjustable chromatic dark.'},
 {id:'PBk9',pigment:'PBk9',name:'Ivory black',hex:'#252325',opacity:'semi-transparent',tintStrength:.7,drying:'Slower than Mars black in the cited formulation; check the actual tube.',notes:'Relatively weak tinting black. Add sparingly; it lowers value and can mute mixtures.'}
].map(Object.freeze));
const byId = new Map(PIGMENTS.map(p=>[p.id,p]));
const clamp = (n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function parseHex(hex) {
 if(typeof hex!=='string'||!/^#[\da-f]{6}$/i.test(hex))throw Error('Use a six-digit hex color, for example #8a6f52.');
 return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
}
const rgbHex = rgb=>'#'+rgb.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('');
const linear = v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
const gamma = v=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055);
const references = new Map(PIGMENTS.map(p=>[p.id,parseHex(p.hex).map(linear)]));
function normalized(recipe) {
 if(!Array.isArray(recipe)||!recipe.length||recipe.length>12)throw Error('Choose one to twelve pigments.');
 const combined=new Map();
 for(const part of recipe){if(!byId.has(part?.id))throw Error('Unknown pigment.');if(typeof part.parts!=='number'||!Number.isFinite(part.parts)||part.parts<0)throw Error('Parts must be finite, nonnegative numbers.');combined.set(part.id,(combined.get(part.id)||0)+part.parts);}
 const total=[...combined.values()].reduce((a,b)=>a+b,0);if(!Number.isFinite(total)||total<=0)throw Error('Add a positive amount of paint.');
 return [...combined].filter(([,parts])=>parts>0).map(([id,parts])=>({id,parts:parts/total}));
}
function rgbFor(recipe) {
 // Weighted optical density in linear-light RGB. This is deliberately named a
 // heuristic: three RGB samples cannot reconstruct pigment K/S spectra.
 const weights=recipe.map(r=>r.parts*byId.get(r.id).tintStrength),total=weights.reduce((a,b)=>a+b,0);
 return [0,1,2].map(c=>gamma(Math.exp(recipe.reduce((s,r,i)=>s+weights[i]*Math.log(Math.max(.0001,references.get(r.id)[c])),0)/total)));
}
function adviceFor(recipe) {
 const ids=new Set(recipe.map(r=>r.id)),advice=['Starting ratios are approximate parts of tube paint, not pigment mass. Make a small swatch, let it dry, and compare under the same light.'];
 if(ids.has('PB15:2'))advice.push('Phthalo blue is powerful: add it to the larger lighter pile a small touch at a time.');
 if(ids.has('PW6'))advice.push('Reserve some unmixed color. Titanium white raises value quickly and can make a mixture look chalkier or less saturated.');
 if(ids.has('PBk9'))advice.push('Add black gradually. For a warmer or cooler dark, try burnt umber with ultramarine before adding more black.');
 if(ids.has('PB29')&&ids.has('PBr7-umber'))advice.push('Adjust the ultramarine/umber balance for a cooler or warmer chromatic dark.');
 if(ids.has('PBr7-umber'))advice.push('Manganese in some umbers speeds drying. Do not use this preview to plan layer drying or fat-over-lean structure.');
 if(ids.has('PR112'))advice.push('Check the actual red’s permanence rating; the reference Naphthol Red is lightfastness II.');
 if(recipe.every(r=>byId.get(r.id).opacity==='transparent'))advice.push('Transparent colors can look very different in a thin glaze over a light ground and in a thick mass tone.');
 return advice;
}
export function mixPigments(input,options={}) {
 const recipe=normalized(input);let rgb=rgbFor(recipe);
 if(options.coverage!==undefined){const coverage=options.coverage;if(typeof coverage!=='number'||!Number.isFinite(coverage)||coverage<0||coverage>1)throw Error('Coverage must be between zero and one.');const ground=parseHex(options.ground||'#ffffff');rgb=rgb.map((v,c)=>gamma(linear(v)*coverage+linear(ground[c])*(1-coverage)));}
 const rounded=rgb.map(v=>Math.round(clamp(v,0,255)));
 return {rgb:rounded,hex:rgbHex(rounded),recipe,opacity:recipe.some(r=>byId.get(r.id).opacity==='opaque')?'contains opaque paint':'mostly transparent or semi-transparent',advice:adviceFor(recipe)};
}
function lab(rgb) {
 const [r,g,b]=rgb.map(linear),x=(r*.4124564+g*.3575761+b*.1804375)/.95047,y=r*.2126729+g*.7151522+b*.072175,z=(r*.0193339+g*.119192+b*.9503041)/1.08883;
 const f=t=>t>216/24389?Math.cbrt(t):t*(24389/27)/116+16/116;
 return [116*f(y)-16,500*(f(x)-f(y)),200*(f(y)-f(z))];
}
export function colorDistance(a,b){const x=lab(typeof a==='string'?parseHex(a):a),y=lab(typeof b==='string'?parseHex(b):b);return Math.sqrt(x.reduce((s,v,i)=>s+(v-y[i])**2,0));}
export function suggestMix(targetHex) {
 const target=parseHex(targetHex);let best=null,error=Infinity;
 const consider=recipe=>{const result=rgbFor(recipe),e=colorDistance(target,result);if(e<error-1e-8||(Math.abs(e-error)<1e-8&&recipe.length<best.length)){best=recipe;error=e;}};
 for(const p of PIGMENTS)consider([{id:p.id,parts:1}]);
 for(let a=0;a<PIGMENTS.length;a++)for(let b=a+1;b<PIGMENTS.length;b++)for(let step=1;step<20;step++)consider([{id:PIGMENTS[a].id,parts:step/20},{id:PIGMENTS[b].id,parts:1-step/20}]);
 // Bounded, deterministic three-color search; a neutral plus two colors.
 for(const neutral of ['PW6','PBk9'])for(let a=0;a<PIGMENTS.length;a++)for(let b=a+1;b<PIGMENTS.length;b++){
  if([PIGMENTS[a].id,PIGMENTS[b].id].includes(neutral))continue;
  for(let n=1;n<8;n++)for(let k=1;k<8-n;k++)consider([{id:neutral,parts:n/8},{id:PIGMENTS[a].id,parts:k/8},{id:PIGMENTS[b].id,parts:1-(n+k)/8}]);
 }
 // Refine the selected recipe without unbounded image-wide optimization.
 for(const delta of [.05,.02,.005])for(let repeat=0;repeat<3;repeat++){
  const basis=best.map(r=>({...r}));for(let a=0;a<basis.length;a++)for(let b=0;b<basis.length;b++)if(a!==b&&basis[b].parts>delta){const next=basis.map(r=>({...r}));next[a].parts+=delta;next[b].parts-=delta;consider(next);}
 }
 const result=mixPigments(best);result.error=Number(colorDistance(target,result.rgb).toFixed(2));result.target=rgbHex(target);
 result.advice.unshift(result.error>15?'This target is outside the useful range of this small illustrative palette. Use the recipe as a direction, not a match.':'Use this recipe as a starting direction, not a measured color match.');
 return result;
}
