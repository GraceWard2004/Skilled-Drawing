// Form-analysis engine for Studio: pure functions shared by the browser and
// Node tests. Nothing here touches the DOM.
//
// Inputs are an RGBA image and, when available, an ESTIMATED relative depth
// map and subject mask (from the local depth model, or from the silhouette
// fallback below). Outputs are smooth vector polylines (contours, edges,
// region outlines) and small raster label maps (planes, value groups).
//
// Honesty: depth here is inferred from a single photograph. Tonal contours
// follow image brightness, not geometry; form contours follow the estimated
// depth; planes are clusters of estimated surface orientation.

/* ---------------- basic fields ---------------- */
/** Perceptual lightness 0..1 (CIE lightness divided by 100) from sRGB, alpha composited on white. */
export function lightness(rgba,w,h){
 const out=new Float32Array(w*h);
 for(let i=0,j=0;j<out.length;i+=4,j++){
  const a=rgba[i+3]/255,lin=c=>{c/=255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;};
  const Y=(0.2126*lin(rgba[i])+0.7152*lin(rgba[i+1])+0.0722*lin(rgba[i+2]))*a+(1-a);
  out[j]=(Y>0.008856?116*Math.cbrt(Y)-16:903.3*Y)/100;
 }
 return out;
}
/** Bilinear resample of a float field. */
export function resample(src,w,h,W,H){
 const out=new Float32Array(W*H);
 for(let y=0;y<H;y++){const sy=Math.min(h-1,Math.max(0,(y+.5)*h/H-.5)),y0=Math.floor(sy),y1=Math.min(h-1,y0+1),fy=sy-y0;
  for(let x=0;x<W;x++){const sx=Math.min(w-1,Math.max(0,(x+.5)*w/W-.5)),x0=Math.floor(sx),x1=Math.min(w-1,x0+1),fx=sx-x0;
   out[y*W+x]=(src[y0*w+x0]*(1-fx)+src[y0*w+x1]*fx)*(1-fy)+(src[y1*w+x0]*(1-fx)+src[y1*w+x1]*fx)*fy;}}
 return out;
}
/** Box blur with radius r (running sums, edges clamped). */
export function boxBlur(src,w,h,r){
 r=Math.max(0,Math.round(r));if(!r)return Float32Array.from(src);
 const tmp=new Float32Array(w*h),out=new Float32Array(w*h),n=2*r+1,col=new Float64Array(w);
 for(let y=0;y<h;y++){const row=y*w;let s=0;for(let k=-r;k<=r;k++)s+=src[row+(k<0?0:k>w-1?w-1:k)];
  for(let x=0;x<w;x++){tmp[row+x]=s/n;const a=x+r+1,b=x-r;s+=src[row+(a>w-1?w-1:a)]-src[row+(b<0?0:b)];}}
 // columns, walked row by row so memory is read in order
 for(let k=-r;k<=r;k++){const row=(k<0?0:k>h-1?h-1:k)*w;for(let x=0;x<w;x++)col[x]+=tmp[row+x];}
 for(let y=0;y<h;y++){const row=y*w,a=y+r+1,b=y-r,ra=(a>h-1?h-1:a)*w,rb=(b<0?0:b)*w;for(let x=0;x<w;x++){out[row+x]=col[x]/n;col[x]+=tmp[ra+x]-tmp[rb+x];}}
 return out;
}
/** Approximate Gaussian blur (three box passes). */
export function blur(src,w,h,sigma){
 if(sigma<=0.3)return Float32Array.from(src);
 const r=Math.max(1,Math.round(Math.sqrt(12*sigma*sigma/3+1)/2));let f=src;for(let i=0;i<3;i++)f=boxBlur(f,w,h,r);return f;
}
/** Guided filter (He, Sun & Tang): edge-preserving smoothing of p, guided by I. */
export function guidedFilter(p,I,w,h,r,eps){
 const n=w*h,Ip=new Float32Array(n),II=new Float32Array(n);
 for(let i=0;i<n;i++){Ip[i]=I[i]*p[i];II[i]=I[i]*I[i];}
 const mI=boxBlur(I,w,h,r),mp=boxBlur(p,w,h,r),mIp=boxBlur(Ip,w,h,r),mII=boxBlur(II,w,h,r);
 const a=new Float32Array(n),b=new Float32Array(n);
 for(let i=0;i<n;i++){const cov=mIp[i]-mI[i]*mp[i],v=mII[i]-mI[i]*mI[i];a[i]=cov/(v+eps);b[i]=mp[i]-a[i]*mI[i];}
 const ma=boxBlur(a,w,h,r),mb=boxBlur(b,w,h,r),q=new Float32Array(n);
 for(let i=0;i<n;i++)q[i]=ma[i]*I[i]+mb[i];
 return q;
}
/** A sorted sample of a field's values (inside the mask when given): at most about 60,000 of them. */
function sortedSample(field,mask){
 const step=Math.max(1,Math.floor(field.length/60000)),v=new Float32Array(Math.ceil(field.length/step));let n=0;
 for(let i=0;i<field.length;i+=step)if(!mask||mask[i])v[n++]=field[i];
 return v.subarray(0,n).sort();
}
const pick=(v,frac)=>v.length?v[Math.min(v.length-1,Math.max(0,Math.floor(frac*(v.length-1))))]:0;
/** Value at the given fraction of the sorted values (inside the mask when given). */
export function percentile(field,frac,mask){return pick(sortedSample(field,mask),frac);}
/** Several percentiles from one sort. */
export function percentiles(field,fracs,mask){const v=sortedSample(field,mask);return fracs.map(f=>pick(v,f));}
/** Stretch a field to 0..1 between its 2nd and 98th percentiles (inside the mask). */
export function normalize(field,mask,lo=0.02,hi=0.98){
 const [a,b]=percentiles(field,[lo,hi],mask),s=b-a||1,out=new Float32Array(field.length);
 for(let i=0;i<out.length;i++)out[i]=Math.min(1,Math.max(0,(field[i]-a)/s));return out;
}

/* ---------------- masks ---------------- */
export function otsu(values,bins=64){
 const hist=new Float64Array(bins);let n=0;for(const v of values){hist[Math.min(bins-1,Math.max(0,Math.floor(v*bins)))]++;n++;}
 let sum=0;for(let i=0;i<bins;i++)sum+=i*hist[i];let wB=0,sB=0,best=0,t=bins/2;
 for(let i=0;i<bins;i++){wB+=hist[i];if(!wB)continue;const wF=n-wB;if(!wF)break;sB+=i*hist[i];const mB=sB/wB,mF=(sum-sB)/wF,between=wB*wF*(mB-mF)**2;if(between>best){best=between;t=i;}}
 return (t+0.5)/bins;
}
/** Connected components (4-neighbour) of a binary mask; returns labels and sizes. */
export function components(mask,w,h){
 const labels=new Int32Array(w*h).fill(-1),sizes=[];const stack=new Int32Array(w*h);
 for(let s=0;s<w*h;s++){if(!mask[s]||labels[s]>=0)continue;const id=sizes.length;let top=0,count=0;stack[top++]=s;labels[s]=id;
  while(top){const p=stack[--top];count++;const x=p%w,y=(p-x)/w;
   if(x>0&&mask[p-1]&&labels[p-1]<0){labels[p-1]=id;stack[top++]=p-1;}if(x<w-1&&mask[p+1]&&labels[p+1]<0){labels[p+1]=id;stack[top++]=p+1;}
   if(y>0&&mask[p-w]&&labels[p-w]<0){labels[p-w]=id;stack[top++]=p-w;}if(y<h-1&&mask[p+w]&&labels[p+w]<0){labels[p+w]=id;stack[top++]=p+w;}}
  sizes.push(count);}
 return {labels,sizes};
}
/** Clean a 0..1 probability map into a solid subject mask: threshold, keep large parts, fill holes, smooth the edge. */
export function cleanMask(prob,w,h,{threshold}={}){
 const t=threshold??Math.min(0.75,Math.max(0.2,otsu(prob)));
 let m=new Uint8Array(w*h);for(let i=0;i<m.length;i++)m[i]=prob[i]>=t?1:0;
 const {labels,sizes}=components(m,w,h);const big=Math.max(0,...sizes);
 for(let i=0;i<m.length;i++)m[i]=labels[i]>=0&&sizes[labels[i]]>=Math.max(big*0.06,w*h*0.002)?1:0;
 // Fill holes: background is what the border can reach.
 const inv=new Uint8Array(w*h);for(let i=0;i<inv.length;i++)inv[i]=m[i]?0:1;
 const bg=components(inv,w,h),edge=new Set();for(let x=0;x<w;x++){edge.add(bg.labels[x]);edge.add(bg.labels[(h-1)*w+x]);}for(let y=0;y<h;y++){edge.add(bg.labels[y*w]);edge.add(bg.labels[y*w+w-1]);}
 for(let i=0;i<m.length;i++)if(!m[i]&&!edge.has(bg.labels[i]))m[i]=1;
 const soft=blur(Float32Array.from(m),w,h,Math.max(1,Math.min(w,h)/220));for(let i=0;i<m.length;i++)m[i]=soft[i]>=0.5?1:0;
 return m;
}
/** Fallback mask without a model: the background is the colour that dominates the picture's border. Works for objects on plain museum backdrops. */
export function borderMask(rgba,w,h){
 const L=lightness(rgba,w,h),border=[];for(let x=0;x<w;x++){border.push(L[x],L[(h-1)*w+x]);}for(let y=0;y<h;y++){border.push(L[y*w],L[y*w+w-1]);}
 border.sort((a,b)=>a-b);const bg=border[Math.floor(border.length/2)],spread=Math.max(0.03,border[Math.floor(border.length*0.9)]-border[Math.floor(border.length*0.1)]);
 // Distance from the backdrop value, scaled by the strongest difference in the picture; the cut is chosen by Otsu's method so the outline sits on the real edge.
 const sm=blur(L,w,h,1),d=new Float32Array(w*h);for(let i=0;i<d.length;i++)d[i]=Math.max(0,Math.abs(sm[i]-bg)-spread*0.5);
 const top=Math.max(0.05,percentile(d,0.99)),prob=new Float32Array(w*h);for(let i=0;i<prob.length;i++)prob[i]=Math.min(1,d[i]/top);
 return cleanMask(prob,w,h);
}
/* ---------------- subject outline without a model ---------------- */
const LIN=new Float32Array(256);for(let i=0;i<256;i++){const c=i/255;LIN[i]=c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;}
/** sRGB → CIELAB planes (L 0..100, D65), alpha composited on white: distances in it are roughly what the eye sees. */
export function labPlanes(rgba,w,h){
 const n=w*h,L=new Float32Array(n),A=new Float32Array(n),B=new Float32Array(n),f=t=>t>0.008856?Math.cbrt(t):7.787*t+16/116;
 for(let i=0,j=0;i<n;i++,j+=4){const a=rgba[j+3]/255,r=LIN[rgba[j]]*a+1-a,g=LIN[rgba[j+1]]*a+1-a,b=LIN[rgba[j+2]]*a+1-a;
  const fx=f((0.4124*r+0.3576*g+0.1805*b)/0.95047),fy=f(0.2126*r+0.7152*g+0.0722*b),fz=f((0.0193*r+0.1192*g+0.9505*b)/1.08883);L[i]=116*fy-16;A[i]=500*(fx-fy);B[i]=200*(fy-fz);}
 return {L,A,B};
}
/** How many set pixels lie in the (2r+1) square around each pixel (edges clamped). */
function boxCount(m,w,h,r){
 const tmp=new Uint16Array(w*h),out=new Uint16Array(w*h),col=new Int32Array(w);
 for(let y=0;y<h;y++){const row=y*w;let s=0;for(let k=-r;k<=r;k++)s+=m[row+(k<0?0:k>w-1?w-1:k)];
  for(let x=0;x<w;x++){tmp[row+x]=s;const a=x+r+1,b=x-r;s+=m[row+(a>w-1?w-1:a)]-m[row+(b<0?0:b)];}}
 for(let k=-r;k<=r;k++){const row=(k<0?0:k>h-1?h-1:k)*w;for(let x=0;x<w;x++)col[x]+=tmp[row+x];}
 for(let y=0;y<h;y++){const row=y*w,a=y+r+1,b=y-r,ra=(a>h-1?h-1:a)*w,rb=(b<0?0:b)*w;for(let x=0;x<w;x++){out[row+x]=col[x];col[x]+=tmp[ra+x]-tmp[rb+x];}}
 return out;
}
const grow=(m,w,h,r)=>{r=Math.min(120,r);const c=boxCount(m,w,h,r),o=new Uint8Array(w*h);for(let i=0;i<o.length;i++)o[i]=c[i]?1:0;return o;};
const shrink=(m,w,h,r)=>{r=Math.min(120,r);const c=boxCount(m,w,h,r),full=(2*r+1)**2,o=new Uint8Array(w*h);for(let i=0;i<o.length;i++)o[i]=c[i]===full?1:0;return o;};
/** The pixels of a mask that the picture's border can reach. */
function reach(pass,w,h){
 const {labels,sizes}=components(pass,w,h),hit=new Uint8Array(sizes.length);
 for(let x=0;x<w;x++){if(labels[x]>=0)hit[labels[x]]=1;const q=(h-1)*w+x;if(labels[q]>=0)hit[labels[q]]=1;}
 for(let y=0;y<h;y++){if(labels[y*w]>=0)hit[labels[y*w]]=1;const q=y*w+w-1;if(labels[q]>=0)hit[labels[q]]=1;}
 const out=new Uint8Array(w*h);for(let i=0;i<out.length;i++)out[i]=labels[i]>=0&&hit[labels[i]]?1:0;return out;
}
const quantile=(v,p)=>{if(!v.length)return 0;const s=Float32Array.from(v).sort();return s[Math.min(s.length-1,Math.floor(p*(s.length-1)))];};
/** A smooth field over the whole picture, carried inward from the pixels known to be ground (coarse grid, then a membrane between the known cells). cap bounds a cell so a subject touching the frame cannot set the level. */
function groundField(P,known,w,h,cell=8,cap=Infinity){
 const gw=Math.ceil(w/cell),gh=Math.ceil(h/cell),gn=gw*gh,sum=new Float32Array(gn),cnt=new Float32Array(gn);
 for(let y=0;y<h;y++){const gy=(y/cell)|0;for(let x=0;x<w;x++){const i=y*w+x;if(known[i]){const g=gy*gw+((x/cell)|0);sum[g]+=P[i];cnt[g]++;}}}
 let val=new Float32Array(gn),ok=new Uint8Array(gn);const fixed=new Uint8Array(gn);
 for(let g=0;g<gn;g++)if(cnt[g]>=cell*cell*0.3){val[g]=Math.min(cap,sum[g]/cnt[g]);ok[g]=fixed[g]=1;}
 for(let guard=0;guard<gw+gh;guard++){let left=0;const nv=Float32Array.from(val),nk=Uint8Array.from(ok);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const g=y*gw+x;if(ok[g])continue;let s=0,c=0;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=gw||Y>=gh)continue;const q=Y*gw+X;if(ok[q]){s+=val[q];c++;}}
   if(c){nv[g]=s/c;nk[g]=1;}else left++;}
  val=nv;ok=nk;if(!left)break;}
 let nv=new Float32Array(gn);
 for(let it=0;it<60;it++){for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const g=y*gw+x;if(fixed[g]){nv[g]=val[g];continue;}let s=0,c=0;if(x>0){s+=val[g-1];c++;}if(x<gw-1){s+=val[g+1];c++;}if(y>0){s+=val[g-gw];c++;}if(y<gh-1){s+=val[g+gw];c++;}nv[g]=c?s/c:val[g];}
  [val,nv]=[nv,val];}
 return resample(boxBlur(val,gw,gh,1),gw,gh,w,h);
}
/** The subject of an ordinary museum photograph, found WITHOUT a model: an object on a plain ground (pale on pale, dark on dark, graded backdrops, soft shadows).
 * 1 the ground is what the frame's border can reach through pixels with no sharp structure (never through a small door into a walled-in space),
 * 2 its colour is carried under the object as a smooth field, 3 evidence of an object is a perceptual colour distance from that field or sharp structure,
 * 4 the outline is closed and everything the ground cannot reach is filled, 5 the edge is settled on the real edge, soft shadows peeled,
 * specks and things clinging to the frame (rulers, colour cards) dropped, pieces in line with a long object joined.
 * Returns {mask,ground,why}: ground=false (mask null) when the picture has no plain ground — a painting, print or photograph that fills the frame
 * (why 'frame') — or nothing stands on the ground (why 'empty'), so nothing is invented. */
export function subjectMask(rgba,w,h,{debug}={}){
 const lab=labPlanes(rgba,w,h),t=trimMargins(lab.L,w,h);
 if(t.x0===0&&t.y0===0&&t.x1===w&&t.y1===h)return outline(lab.L,lab.A,lab.B,w,h,debug);
 // a scan's white margin or a ruled border is not the ground: work inside it
 const cw=t.x1-t.x0,ch=t.y1-t.y0,crop=P=>{const o=new Float32Array(cw*ch);for(let y=0;y<ch;y++)o.set(P.subarray((y+t.y0)*w+t.x0,(y+t.y0)*w+t.x1),y*cw);return o;};
 const r=outline(crop(lab.L),crop(lab.A),crop(lab.B),cw,ch,null);if(!r.mask)return r;
 const mask=new Uint8Array(w*h);for(let y=0;y<ch;y++)mask.set(r.mask.subarray(y*cw,(y+1)*cw),(y+t.y0)*w+t.x0);
 return {...r,mask};
}
/** A straight edge running the whole length of a side, close to it (a margin, a ruled line): where the picture proper begins. */
function trimMargins(L,w,h){
 const mx=Math.max(3,Math.round(w*0.05)),my=Math.max(3,Math.round(h*0.05)),row=y=>{let c=0,t=0;for(let x=2;x<w-2;x+=2){t++;if(Math.abs(L[(y-1)*w+x]-L[(y+1)*w+x])>4)c++;}return c/t;},col=x=>{let c=0,t=0;for(let y=2;y<h-2;y+=2){t++;if(Math.abs(L[y*w+x-1]-L[y*w+x+1])>4)c++;}return c/t;};
 let x0=0,y0=0,x1=w,y1=h;
 for(let y=1;y<=my;y++)if(row(y)>0.7)y0=y+2;for(let y=h-2;y>=h-1-my;y--)if(row(y)>0.7)y1=y-1;
 for(let x=1;x<=mx;x++)if(col(x)>0.7)x0=x+2;for(let x=w-2;x>=w-1-mx;x--)if(col(x)>0.7)x1=x-1;
 return x1-x0>=32&&y1-y0>=32?{x0,y0,x1,y1}:{x0:0,y0:0,x1:w,y1:h};
}
function outline(L,A,B,w,h,debug){
 const n=w*h,diag=Math.hypot(w,h),none=(why,info)=>({mask:null,ground:false,why,info});
 const Ls=blur(L,w,h,1),As=blur(A,w,h,1),Bs=blur(B,w,h,1);
 // sharp structure: what a fine blur keeps and a coarse blur loses. Soft shadows and graded backdrops have none.
 const L3=blur(L,w,h,3),A3=blur(A,w,h,3),B3=blur(B,w,h,3),Sh=new Float32Array(n);for(let i=0;i<n;i++){const a=Ls[i]-L3[i],b=As[i]-A3[i],c=Bs[i]-B3[i];Sh[i]=Math.sqrt(a*a+b*b+c*c);}
 const T=boxBlur(Sh,w,h,3),G=new Float32Array(n);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,a=Ls[i+1]-Ls[i-1],b=Ls[i+w]-Ls[i-w],c=As[i+1]-As[i-1],d=As[i+w]-As[i-w],e=Bs[i+1]-Bs[i-1],f=Bs[i+w]-Bs[i-w];G[i]=Math.sqrt(a*a+b*b+c*c+d*d+e*e+f*f)/2;}
 // the ground's own grain, read from the frame's border and carried inward; the three plainest sides decide whether there is a plain ground at all
 const band=Math.max(4,Math.round(Math.min(w,h)*0.04)),ring=new Uint8Array(n),bt=[];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(x<band||y<band||x>=w-band||y>=h-band){ring[y*w+x]=1;if((x+y)%3===0)bt.push(T[y*w+x]);}
 const med=quantile(bt,0.5),grain=groundField(T,ring,w,h,8,Math.max(0.12,med*3)),tg=new Float32Array(n);for(let i=0;i<n;i++)tg[i]=Math.min(2,Math.max(0.35,2.2*grain[i]+0.12));
 const side=[[0,0],[0,0],[0,0],[0,0]],tally=(k,i)=>{side[k][1]++;if(T[i]<tg[i])side[k][0]++;};
 for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){const i=y*w+x;if(y<band)tally(0,i);else if(y>=h-band)tally(1,i);else if(x<band)tally(2,i);else if(x>=w-band)tally(3,i);}
 const plain=side.map(s=>s[0]/(s[1]||1)).sort((a,b)=>b-a).slice(0,3).reduce((a,b)=>a+b,0)/3;
 const sharp=new Uint8Array(n),smooth=new Uint8Array(n);for(let i=0;i<n;i++){sharp[i]=Sh[i]>tg[i]*1.7?1:0;smooth[i]=T[i]<tg[i]?1:0;}
 {const cc=components(sharp,w,h);for(let i=0;i<n;i++)if(sharp[i]&&cc.sizes[cc.labels[i]]<6)sharp[i]=0;} // lone specks of noise
 // rooms: free space walled in by sharp structure, with at most a small door (a pale bowl whose rim fades into the ground in places). Found at half size, at three door widths.
 const hw=w>>1,hh=h>>1,wall=new Uint8Array(hw*hh),room=new Uint8Array(hw*hh);
 for(let y=0;y<hh;y++)for(let x=0;x<hw;x++){const i=2*y*w+2*x;wall[y*hw+x]=sharp[i]|sharp[i+1]|sharp[i+w]|sharp[i+w+1];}
 for(const f of [0.012,0.025,0.05]){const r=Math.max(2,Math.round(diag*f/2)),blocked=grow(wall,hw,hh,r),open=new Uint8Array(hw*hh);for(let i=0;i<open.length;i++)open[i]=blocked[i]?0:1;
  const out=reach(open,hw,hh);for(let i=0;i<open.length;i++)open[i]=open[i]&&!out[i]?1:0;const g=grow(open,hw,hh,r);for(let i=0;i<room.length;i++)room[i]|=g[i];}
 // 1 the ground the border can reach through smooth pixels, keeping clear of edges and out of rooms
 const pass=shrink(smooth,w,h,Math.max(2,Math.round(diag*0.004)));for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(room[Math.min(hh-1,y>>1)*hw+Math.min(hw-1,x>>1)])pass[y*w+x]=0;
 const B0=reach(pass,w,h);let b0=0;for(let i=0;i<n;i++)b0+=B0[i];
 const info={plain,ground:b0/n};
 if(plain<0.8||b0<n*0.05)return none('frame',info);
 // one ground, not several differently coloured areas that happen to be smooth (a wall and a floor in a painting); a fold or shadow of the backdrop may differ
 {const gc=components(B0,w,h),main=gc.sizes.indexOf(Math.max(...gc.sizes)),others=gc.sizes.map((s,k)=>k!==main&&s>=n*0.005);
  if(others.some(Boolean)){const mm=new Uint8Array(n);for(let i=0;i<n;i++)mm[i]=gc.labels[i]===main?1:0;const mL=groundField(Ls,mm,w,h),mA=groundField(As,mm,w,h),mB=groundField(Bs,mm,w,h),sum=new Float64Array(gc.sizes.length);
   for(let i=0;i<n;i++){const k=gc.labels[i];if(k>=0&&others[k])sum[k]+=Math.hypot(Ls[i]-mL[i],As[i]-mA[i],Bs[i]-mB[i]);}
   let odd=0;others.forEach((o,k)=>{if(o&&sum[k]/gc.sizes[k]>12)odd+=gc.sizes[k];});if(odd>Math.max(n*0.04,b0*0.15))return none('frame',info);}}
 // 2 ground colour everywhere, 3 evidence of something that is not ground
 const fL=groundField(Ls,B0,w,h),fA=groundField(As,B0,w,h),fB=groundField(Bs,B0,w,h),D=new Float32Array(n),dv=[];
 for(let i=0;i<n;i++){const a=Ls[i]-fL[i],b=As[i]-fA[i],c=Bs[i]-fB[i];D[i]=Math.sqrt(a*a+b*b+c*c);}
 for(let i=0;i<n;i+=7)if(B0[i])dv.push(D[i]);
 const td=Math.max(2.5,2.2*quantile(dv,0.99)),Ev=new Uint8Array(n),soft=new Uint8Array(n);
 for(let i=0;i<n;i++){if(B0[i])continue;const dL=Ls[i]-fL[i],da=As[i]-fA[i],db=Bs[i]-fB[i],dc=Math.sqrt(da*da+db*db);
  soft[i]=dL<0&&dL>-45&&dc<2-0.15*dL&&G[i]<Math.max(1.2,3*tg[i])?1:0; // a shadow on the ground: darker, same hue, and no edge of its own (it fades)
  Ev[i]=(D[i]>td&&!soft[i])||sharp[i]?1:0;}
 {const cc=components(Ev,w,h);for(let i=0;i<n;i++)if(Ev[i]&&cc.sizes[cc.labels[i]]<6)Ev[i]=0;}
 // 4 close the outline, fill what the ground cannot reach
 const rc=Math.max(3,Math.round(diag*0.006)),free=grow(Ev,w,h,rc);for(let i=0;i<n;i++)free[i]=free[i]?0:1;
 const outside=grow(reach(free,w,h),w,h,rc);let M=new Uint8Array(n);for(let i=0;i<n;i++)M[i]=outside[i]?0:1;
 // 5 settle the edge: just outside the real edge lies the halo of something far more distinct, plain ground colour, or a soft shadow
 // (a thin pale blade is all sharp structure and barely off the ground's colour: with nothing more distinct within reach, it is kept at half the distance)
 const near=(i,r)=>{const x=i%w,y=(i-x)/w,x0=Math.max(0,x-r),x1=Math.min(w-1,x+r),y1=Math.min(h-1,y+r);let m=0;for(let Y=Math.max(0,y-r);Y<=y1;Y++)for(let X=x0;X<=x1;X++){const v=D[Y*w+X];if(v>m)m=v;}return m;};
 const edgeOf=i=>{const x=i%w;return !(x>0&&x<w-1&&i>=w&&i<n-w&&M[i-1]&&M[i+1]&&M[i-w]&&M[i+w]);},goes=i=>{if(soft[i])return true;if(D[i]<0.45*near(i,3))return true;if(D[i]>=td)return false;return !(D[i]>=td*0.5&&sharp[i]&&near(i,8)<2*td);};
 let front=[];for(let i=0;i<n;i++)if(M[i]&&edgeOf(i))front.push(i);
 for(let it=0;it<rc+4&&front.length;it++){const gone=front.filter(goes);for(const i of gone)M[i]=0;front=[];
  for(const i of gone){const x=i%w;for(const q of [x>0?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(q>=0&&q<n&&M[q]===1){M[q]=2;front.push(q);}}
  for(const q of front)M[q]=1;}
 // thin slivers lying along the frame (the margin line of a scan, a strip of label) are not the subject
 {const core=grow(shrink(M,w,h,4),w,h,5),thin=new Uint8Array(n);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;thin[i]=M[i]&&!core[i]&&(x<band||y<band||x>=w-band||y>=h-band)?1:0;}
  const cling=reach(thin,w,h);for(let i=0;i<n;i++)if(cling[i])M[i]=0;}
 M=subjectParts(M,w,h);
 const sm=blur(Float32Array.from(M),w,h,1);for(let i=0;i<n;i++)M[i]=sm[i]>=0.5||(M[i]&&sm[i]>=0.25)?1:0; // smooth the edge without rubbing out a thin blade
 let area=0;const touch=[0,0,0,0];for(let i=0;i<n;i++)area+=M[i];
 for(let x=0;x<w;x++){touch[0]+=M[x];touch[1]+=M[(h-1)*w+x];}for(let y=0;y<h;y++){touch[2]+=M[y*w];touch[3]+=M[y*w+w-1];}
 info.share=area/n;if(debug)Object.assign(debug,{sharp:Sh,distance:D,ground:B0,evidence:Ev});
 if(area<n*0.004)return none('empty',info);
 // a subject that fills the frame, or runs off three sides of it, is the picture itself, not an object on a ground
 if(area>n*0.8||[touch[0]/w,touch[1]/w,touch[2]/h,touch[3]/h].filter(t=>t>0.12).length>=3||(touch[0]+touch[1]+touch[2]+touch[3])/(2*w+2*h)>0.45)return none('frame',info);
 return {mask:M,ground:true,why:'',info};
}
/** Which parts of a raw mask are the subject: the main part, parts of similar weight (a pair of shoes), and pieces lying along a long object (a blade and its hilt), which are joined to it.
 * Dropped: specks, and smaller parts near the frame's edge (a ruler, a colour card, the corner of a label). */
export function subjectParts(M,w,h){
 const n=w*h,cc=components(M,w,h),k=cc.sizes.length;if(k<2)return M;
 const box=cc.sizes.map(()=>[w,h,0,0,0,0]);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const l=cc.labels[y*w+x];if(l<0)continue;const b=box[l];if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y;b[4]+=x;b[5]+=y;}
 const main=cc.sizes.indexOf(Math.max(...cc.sizes)),big=cc.sizes[main],ex=w*0.04,ey=h*0.04;
 // each part's long axis, when it has one
 const shape=l=>{const s=cc.sizes[l],b=box[l],cx=b[4]/s,cy=b[5]/s;let xx=0,yy=0,xy=0;
  for(let y=b[1];y<=b[3];y++)for(let x=b[0];x<=b[2];x++)if(cc.labels[y*w+x]===l){xx+=(x-cx)**2;yy+=(y-cy)**2;xy+=(x-cx)*(y-cy);}
  xx/=s;yy/=s;xy/=s;const th=0.5*Math.atan2(2*xy,xx-yy),mid=(xx+yy)/2,q=Math.hypot((xx-yy)/2,xy),long=Math.sqrt(mid+q),wide=Math.sqrt(Math.max(0.08,mid-q));
  return {cx,cy,ax:[Math.cos(th),Math.sin(th)],wide,slender:long/wide>=3};};
 const sm=shape(main),off=(a,b)=>Math.abs(-(b.cx-a.cx)*a.ax[1]+(b.cy-a.cy)*a.ax[0]);
 // in line: the piece sits on the long object's axis, or the piece is itself long and points at the main part
 const inLine=cc.sizes.map((s,l)=>{if(l===main||s<8)return false;const sp=shape(l);return (sm.slender&&off(sm,sp)<=Math.max(3,sm.wide*2.5))||(sp.slender&&off(sp,sm)<=Math.max(4,sm.wide*1.5));});
 const keep=cc.sizes.map((s,l)=>{if(l===main)return true;const b=box[l],near=b[0]<ex||b[1]<ey||b[2]>=w-ex||b[3]>=h-ey;
  if(inLine[l])return s>=Math.max(8,big*0.004);
  if(s<Math.max(n*0.0008,big*0.03))return false;
  return !(near&&s<big*0.3);});
 const out=new Uint8Array(n);for(let i=0;i<n;i++)out[i]=cc.labels[i]>=0&&keep[cc.labels[i]]?1:0;
 // join the pieces in line with the long object: a straight bridge between the nearest points, as wide as the thinner piece
 const order=[...cc.sizes.keys()].filter(l=>l!==main&&keep[l]&&inLine[l]).sort((p,q)=>Math.hypot(box[p][4]/cc.sizes[p]-sm.cx,box[p][5]/cc.sizes[p]-sm.cy)-Math.hypot(box[q][4]/cc.sizes[q]-sm.cx,box[q][5]/cc.sizes[q]-sm.cy));
 for(const l of order){
  let best=Infinity,pa=null,pb=null;const b=box[l],step=Math.max(1,Math.round(Math.sqrt(cc.sizes[l])/12)),pts=[];
  for(let y=b[1];y<=b[3];y+=step)for(let x=b[0];x<=b[2];x+=step)if(cc.labels[y*w+x]===l)pts.push([x,y]);
  const far=Math.hypot(w,h)*0.12,m=box[main],mstep=Math.max(1,Math.round(Math.sqrt(big)/40));
  for(let y=m[1];y<=m[3];y+=mstep)for(let x=m[0];x<=m[2];x+=mstep){if(cc.labels[y*w+x]!==main)continue;for(const p of pts){const d=Math.hypot(p[0]-x,p[1]-y);if(d<best){best=d;pa=p;pb=[x,y];}}}
  if(!pa||best>far)continue;
  const r=Math.max(1,Math.min(sm.wide,Math.sqrt(cc.sizes[l])/3,6)),steps=Math.ceil(best*2)+1;
  for(let s=0;s<=steps;s++){const X=pa[0]+(pb[0]-pa[0])*s/steps,Y=pa[1]+(pb[1]-pa[1])*s/steps;
   for(let y=Math.max(0,Math.floor(Y-r));y<=Math.min(h-1,Math.ceil(Y+r));y++)for(let x=Math.max(0,Math.floor(X-r));x<=Math.min(w-1,Math.ceil(X+r));x++)if((x-X)**2+(y-Y)**2<=r*r)out[y*w+x]=1;}
  for(let y=b[1];y<=b[3];y++)for(let x=b[0];x<=b[2];x++)if(cc.labels[y*w+x]===l)cc.labels[y*w+x]=main;m[0]=Math.min(m[0],b[0]);m[1]=Math.min(m[1],b[1]);m[2]=Math.max(m[2],b[2]);m[3]=Math.max(m[3],b[3]);}
 return out;
}
/** Exact Euclidean distance to the nearest background pixel (Felzenszwalb & Huttenlocher). */
export function distanceTransform(mask,w,h){
 const INF=1e20,f=new Float64Array(Math.max(w,h)),d=new Float64Array(Math.max(w,h)),v=new Int32Array(Math.max(w,h)),z=new Float64Array(Math.max(w,h)+1);
 const g=new Float64Array(w*h);for(let i=0;i<g.length;i++)g[i]=mask[i]?INF:0;
 const pass=n=>{let k=0;v[0]=0;z[0]=-INF;z[1]=INF;for(let q=1;q<n;q++){let s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*q-2*v[k]);while(s<=z[k]){k--;s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*q-2*v[k]);}k++;v[k]=q;z[k]=s;z[k+1]=INF;}k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;d[q]=(q-v[k])**2+f[v[k]];}};
 for(let x=0;x<w;x++){for(let y=0;y<h;y++)f[y]=g[y*w+x];pass(h);for(let y=0;y<h;y++)g[y*w+x]=d[y];}
 const out=new Float32Array(w*h);for(let y=0;y<h;y++){for(let x=0;x<w;x++)f[x]=g[y*w+x];pass(w);for(let x=0;x<w;x++)out[y*w+x]=Math.sqrt(d[x]);}
 return out;
}
/** Silhouette inflation: a smooth rounded “pillow” form rising from the outline — the fallback form estimate when no depth model is available. */
export function inflate(mask,w,h){
 const d=distanceTransform(mask,w,h);let max=0;for(const v of d)if(v>max)max=v;max=max||1;
 const out=new Float32Array(w*h);for(let i=0;i<out.length;i++){const t=Math.min(1,d[i]/max);out[i]=mask[i]?Math.sqrt(t*(2-t)):0;}
 return blur(out,w,h,Math.max(1,Math.min(w,h)/120));
}

/* ---------------- contours (marching squares) ---------------- */
/** Iso-lines of a field at the given levels, chained into polylines. Cells outside the mask are skipped.
 * One pass over the cells for all levels; a cell is only looked at for the levels that pass through it, and pieces are joined
 * by the grid edge they share (exact, and far quicker than matching coordinates). */
export function isolines(field,w,h,levels,mask){
 const N=w*h,nl=levels.length,E=levels.map(()=>[]),P=levels.map(()=>[]);
 for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){
  const i=y*w+x;if(mask&&!(mask[i]||mask[i+1]||mask[i+w]||mask[i+w+1]))continue;
  const a=field[i],b=field[i+1],c=field[i+w+1],d=field[i+w],lo=Math.min(a,b,c,d),hi=Math.max(a,b,c,d);if(lo===hi)continue;
  for(let li=0;li<nl;li++){const level=levels[li];if(!(lo<level&&level<=hi))continue;
   const code=(a>=level?8:0)|(b>=level?4:0)|(c>=level?2:0)|(d>=level?1:0),e=E[li],p=P[li];
   // crossings: top, right, bottom, left — each named by the grid edge it sits on
   const T=()=>{e.push(i);p.push(x+(level-a)/((b-a)||1e-9),y);},R=()=>{e.push(N+i+1);p.push(x+1,y+(level-b)/((c-b)||1e-9));},B=()=>{e.push(i+w);p.push(x+(level-d)/((c-d)||1e-9),y+1);},Lf=()=>{e.push(N+i);p.push(x,y+(level-a)/((d-a)||1e-9));};
   switch(code){
    case 1:case 14:Lf();B();break;case 2:case 13:B();R();break;case 3:case 12:Lf();R();break;
    case 4:case 11:T();R();break;case 6:case 9:T();B();break;case 7:case 8:Lf();T();break;
    case 5:if((a+b+c+d)/4>=level){Lf();T();B();R();}else{Lf();B();T();R();}break;
    case 10:if((a+b+c+d)/4>=level){T();R();Lf();B();}else{Lf();T();B();R();}break;
   }}
 }
 const first=new Int32Array(2*N).fill(-1),second=new Int32Array(2*N).fill(-1);
 return levels.map((level,li)=>{
  const e=E[li],p=P[li],m=e.length>>1,used=new Uint8Array(m),lines=[];
  for(let k=0;k<e.length;k++){const s=k>>1;if(first[e[k]]<0)first[e[k]]=s;else second[e[k]]=s;}
  const next=(edge,s)=>{const q=first[edge]===s?second[edge]:first[edge];return q>=0&&!used[q]?q:-1;};
  for(let s=0;s<m;s++){if(used[s])continue;used[s]=1;
   const fwd=[[p[4*s],p[4*s+1]],[p[4*s+2],p[4*s+3]]],back=[];
   for(let edge=e[2*s+1],cur=s;;){const q=next(edge,cur);if(q<0)break;used[q]=1;const far=e[2*q]===edge?1:0;fwd.push([p[4*q+2*far],p[4*q+2*far+1]]);edge=e[2*q+far];cur=q;}
   for(let edge=e[2*s],cur=s;;){const q=next(edge,cur);if(q<0)break;used[q]=1;const far=e[2*q]===edge?1:0;back.push([p[4*q+2*far],p[4*q+2*far+1]]);edge=e[2*q+far];cur=q;}
   lines.push(back.length?back.reverse().concat(fwd):fwd);}
  for(let k=0;k<e.length;k++){first[e[k]]=-1;second[e[k]]=-1;}
  return {level,lines};});
}
const keyOf=p=>`${Math.round(p[0]*1000)},${Math.round(p[1]*1000)}`;
/** Join segments sharing endpoints into polylines (closed loops keep their first point repeated). */
export function chain(segs){
 const ends=new Map();const used=new Uint8Array(segs.length);
 segs.forEach((s,i)=>{for(const e of [0,1]){const k=keyOf(s[e]);(ends.get(k)||ends.set(k,[]).get(k)).push(i);}});
 const lines=[];
 const take=(k,except)=>{const list=ends.get(k);if(!list)return -1;for(const i of list)if(!used[i]&&i!==except)return i;return -1;};
 for(let s=0;s<segs.length;s++){if(used[s])continue;used[s]=1;const line=[segs[s][0],segs[s][1]];
  for(const dir of [1,0]){let guard=0;for(;;){const tip=dir?line[line.length-1]:line[0];const n=take(keyOf(tip),-1);if(n<0||guard++>1e6)break;used[n]=1;const seg=segs[n],other=keyOf(seg[0])===keyOf(tip)?seg[1]:seg[0];if(dir)line.push(other);else line.unshift(other);}}
  lines.push(line);}
 return lines;
}
/** Douglas–Peucker simplification (closed loops are split at their farthest point first). */
export function simplify(pts,tol){
 if(pts.length<3)return pts;
 const n=pts.length;
 if(Math.hypot(pts[0][0]-pts[n-1][0],pts[0][1]-pts[n-1][1])<1e-6){
  let k=0,best=-1;for(let i=1;i<n-1;i++){const d=Math.hypot(pts[i][0]-pts[0][0],pts[i][1]-pts[0][1]);if(d>best){best=d;k=i;}}
  if(k<=0)return pts;const a=simplifyOpen(pts.slice(0,k+1),tol),b=simplifyOpen(pts.slice(k),tol);return [...a,...b.slice(1)];
 }
 return simplifyOpen(pts,tol);
}
function simplifyOpen(pts,tol){
 if(pts.length<3)return pts;const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const stack=[[0,pts.length-1]];
 while(stack.length){const [a,b]=stack.pop();let best=0,idx=-1;const [x1,y1]=pts[a],[x2,y2]=pts[b],dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1e-9;
  for(let i=a+1;i<b;i++){const d=Math.abs(dy*pts[i][0]-dx*pts[i][1]+x2*y1-y2*x1)/len;if(d>best){best=d;idx=i;}}
  if(best>tol&&idx>0){keep[idx]=1;stack.push([a,idx],[idx,b]);}}
 return pts.filter((_,i)=>keep[i]);
}
/** Chaikin corner cutting: smooth, controlled curves. */
export function chaikin(pts,iterations=2){
 let p=pts;const closed=p.length>3&&Math.hypot(p[0][0]-p[p.length-1][0],p[0][1]-p[p.length-1][1])<1e-6;
 for(let k=0;k<iterations;k++){const q=closed?[]:[p[0]];const n=p.length;
  for(let i=0;i<n-1;i++){const [x0,y0]=p[i],[x1,y1]=p[i+1];q.push([x0*.75+x1*.25,y0*.75+y1*.25],[x0*.25+x1*.75,y0*.25+y1*.75]);}
  if(closed)q.push(q[0]);else q.push(p[n-1]);p=q;}
 return p;
}
/** Gradient magnitude, scaled by picture size so thresholds do not depend on resolution. */
export function gradientField(f,w,h){
 const g=new Float32Array(w*h),s=Math.min(w,h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;const dx=(f[y*w+Math.min(w-1,x+1)]-f[y*w+Math.max(0,x-1)])/2,dy=(f[Math.min(h-1,y+1)*w+x]-f[Math.max(0,y-1)*w+x])/2;g[i]=Math.hypot(dx,dy)*s;}
 return g;
}
/** Keep lines that cross real change: a contour wandering through a flat, noisy area (low mean gradient) is noise, not form. */
export function significant(lines,grad,w,h,min){
 return lines.filter(l=>{let s=0;for(const [x,y] of l)s+=grad[Math.min(h-1,Math.max(0,Math.round(y)))*w+Math.min(w-1,Math.max(0,Math.round(x)))];return s/l.length>=min;});
}
export function lineLength(pts){let s=0;for(let i=1;i<pts.length;i++)s+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);return s;}
/** Clean polylines: drop short fragments (noise), simplify, then smooth. */
export function tidy(lines,{minLength=12,tolerance=0.6,smoothing=2}={}){
 return lines.filter(l=>lineLength(l)>=minLength).map(l=>chaikin(simplify(l,tolerance),smoothing));
}
/** Polylines → SVG path data, scaled. */
export function pathData(lines,scale=1){
 return lines.map(l=>'M'+l.map(([x,y])=>`${(x*scale).toFixed(1)} ${(y*scale).toFixed(1)}`).join('L')).join('');
}

/* ---------------- studies ---------------- */
/** Mode A, topographic: lines of equal ESTIMATED depth inside the subject. */
export function formTopo(depth,w,h,{mask,count=18,minLength}={}){
 const levels=Array.from({length:count},(_,i)=>(i+0.5)/count);
 return isolines(depth,w,h,levels,mask).flatMap(x=>tidy(x.lines,{minLength:minLength??Math.max(8,Math.min(w,h)/40)}));
}
/** Form for a whole scene (no single subject): lines of equal ESTIMATED depth across the picture, like the contours of a relief map.
 * Where they would crowd closer than about two pixels the depth is jumping, not sloping — one thing in front of another — and the lines are left out there: an edge is not a surface. */
export function sceneSlices(depth,w,h,{count=16,minLength}={}){
 const step=1/count,levels=Array.from({length:count},(_,i)=>(i+0.5)/count),d=blur(depth,w,h,1.5),steep=new Uint8Array(w*h);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(Math.hypot(d[i+1]-d[i-1],d[i+w]-d[i-w])/2>step/2)steep[i]=1;}
 const out=[],min=minLength??Math.max(12,Math.min(w,h)/20),flank=grow(steep,w,h,3);steep.set(flank); // the blurred flanks of a jump belong to it
 for(const lv of isolines(d,w,h,levels))for(const l of lv.lines){let run=[];
  for(const q of l){if(steep[Math.min(h-1,Math.max(0,Math.round(q[1])))*w+Math.min(w-1,Math.max(0,Math.round(q[0])))]){if(run.length>2)out.push(run);run=[];}else run.push(q);}
  if(run.length>2)out.push(run);}
 return tidy(out,{minLength:min,tolerance:0.8,smoothing:2});
}
/** Mode A, cross-contours: the surface sliced by evenly spaced planes tilted toward the viewer.
 * f = u·cos(tilt) + k·depth·size·sin(tilt), with u the image coordinate across the slicing direction.
 * At tilt 0 the lines are straight; as tilt grows they bend around the estimated volume like a sculptor's wrapping lines. */
export function crossField(depth,w,h,{angle=0,tilt=55,exaggeration=1}={}){
 const a=angle*Math.PI/180,t=tilt*Math.PI/180,size=Math.max(w,h)*0.35*exaggeration,ca=Math.cos(a),sa=Math.sin(a),ct=Math.cos(t),st=Math.sin(t);
 const f=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,u=x*sa+y*ca;f[i]=u*ct+depth[i]*size*st;}
 return f;
}
export function formCrossLegacy(depth,w,h,{mask,count=30,angle=0,tilt=55,exaggeration=1,minLength}={}){
 const f=crossField(depth,w,h,{angle,tilt,exaggeration});let lo=Infinity,hi=-Infinity;
 for(let i=0;i<f.length;i++)if(!mask||mask[i]){if(f[i]<lo)lo=f[i];if(f[i]>hi)hi=f[i];}
 const levels=Array.from({length:count},(_,i)=>lo+(hi-lo)*(i+0.5)/count);
 return isolines(f,w,h,levels,mask).flatMap(x=>tidy(x.lines,{minLength:minLength??Math.max(10,Math.min(w,h)/30)}));
}

/* Cross-contours, rebuilt: sections at right angles to each form's long axis, bowed by the depth profile.
 * 1 split the subject into forms (cut at strong interior depth jumps), 2 trace each form's axis along its medial line,
 * 3 cut evenly spaced sections across it, 4 bow every section by the depth along it (scaled so a round form reads as an ellipse arc),
 * 5 clip at the silhouette, and leave out sections whose depth is too flat or too noisy to say anything. */
const bil=(f,w,h,x,y)=>{x=Math.min(w-1.001,Math.max(0,x));y=Math.min(h-1.001,Math.max(0,y));const x0=x|0,y0=y|0,fx=x-x0,fy=y-y0,i=y0*w+x0;return (f[i]*(1-fx)+f[i+1]*fx)*(1-fy)+(f[i+w]*(1-fx)+f[i+w+1]*fx)*fy;};
function moments(lab,id,w,h,cx,cy,r){
 let n=0,mx=0,my=0;const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(w-1,Math.ceil(cx+r)),y0=Math.max(0,Math.floor(cy-r)),y1=Math.min(h-1,Math.ceil(cy+r)),r2=r*r;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(lab[y*w+x]===id&&(x-cx)**2+(y-cy)**2<=r2){n++;mx+=x;my+=y;}
 if(n<6)return null;mx/=n;my/=n;let sxx=0,syy=0,sxy=0;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(lab[y*w+x]===id&&(x-cx)**2+(y-cy)**2<=r2){const dx=x-mx,dy=y-my;sxx+=dx*dx;syy+=dy*dy;sxy+=dx*dy;}
 sxx/=n;syy/=n;sxy/=n;const th=0.5*Math.atan2(2*sxy,sxx-syy),m=(sxx+syy)/2,q=Math.hypot((sxx-syy)/2,sxy);
 return {mx,my,n,dir:[Math.cos(th),Math.sin(th)],aspect:Math.sqrt((m+q)/Math.max(1e-6,m-q))};
}
/** Split the subject into forms: connected parts of the mask, cut where the estimated depth jumps well inside the silhouette. Returns a label map (-1 outside). */
export function splitForms(depth,w,h,mask,{jump=0.24}={}){
 const dt=distanceTransform(mask,w,h);let maxdt=0;for(const v of dt)if(v>maxdt)maxdt=v;
 const lo=percentile(depth,0.02,mask),hi=percentile(depth,0.98,mask),span=Math.max(1e-6,hi-lo),k=Math.max(2,Math.round(Math.min(w,h)/110)),margin=Math.max(3,maxdt*0.25);
 const cut=new Uint8Array(w*h);
 for(let y=k;y<h-k;y++)for(let x=k;x<w-k;x++){const i=y*w+x;if(!mask[i])continue;
  let j=0;for(const o of [1,w,w+1,w-1]){const q=o*k;if(mask[i+q]&&mask[i-q]){const v=Math.abs(depth[i+q]-depth[i-q])*(o>w?0.8:1);if(v>j)j=v;}}j/=span;
  if(j>(dt[i]<margin?jump*2.2:jump))cut[i]=1;} // near the rim a rounded form's depth falls fast, so ask for a bigger jump there
 const m2=new Uint8Array(w*h);for(let i=0;i<m2.length;i++)m2[i]=mask[i]&&!cut[i]?1:0;
 const {labels,sizes}=components(m2,w,h),total=sizes.reduce((a,b)=>a+b,0),keep=sizes.map(s=>s>=Math.max(80,total*0.012));
 const lab=new Int32Array(w*h).fill(-1);let id=0;const remap=keep.map(k=>k?id++:-1);
 for(let i=0;i<lab.length;i++)if(labels[i]>=0)lab[i]=remap[labels[i]];
 for(let pass=0;pass<4;pass++){const nxt=Int32Array.from(lab);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(lab[i]>=0||!mask[i])continue;const c=Math.max(lab[i-1],lab[i+1],lab[i-w],lab[i+w]);if(c>=0)nxt[i]=c;}lab.set(nxt);}
 return {lab,count:id};
}
function profileStats(D){ // extrema with real prominence: a cylinder has one, noise many
 let ext=0,last=D[0],dir=0,mx=Math.max(...D),mn=Math.min(...D),pr=0.18*(mx-mn);
 for(const v of D){if(dir>=0&&v<last-pr){if(dir>0)ext++;dir=-1;last=v;}else if(dir<=0&&v>last+pr){if(dir<0)ext++;dir=1;last=v;}else if((dir>=0&&v>last)||(dir<=0&&v<last))last=v;}
 return ext;
}
export function crossSections(depth,w,h,{mask,count=30,angle=0,exaggeration=1,tilt=55}={}){
 const m=mask||new Uint8Array(w*h).fill(1),sig=Math.max(1,Math.min(w,h)/220),d=blur(depth,w,h,sig*1.2);
 const lo=percentile(d,0.02,m),hi=percentile(d,0.98,m),span=Math.max(1e-6,hi-lo),{lab,count:nf}=splitForms(d,w,h,m);
 // white noise on the estimated depth (median Laplacian, a robust estimate) larger than a few percent of the depth range: nothing honest to draw
 {const v=[];for(let y=1;y<h-1;y+=2)for(let x=1;x<w-1;x+=2){const i=y*w+x;if(m[i])v.push(Math.abs(4*depth[i]-depth[i-1]-depth[i+1]-depth[i-w]-depth[i+w]));}v.sort((a,b)=>a-b);
  if(v.length&&v[v.length>>1]/3.02>0.06*span)return [];}
 const a=angle*Math.PI/180,fixedAxis=[-Math.sin(a),Math.cos(a)],regions=[];
 for(let id=0;id<nf;id++){let n=0,sx=0,sy=0,x0=w,x1=0,y0=h,y1=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(lab[y*w+x]===id){n++;sx+=x;sy+=y;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  if(!n)continue;const cx=sx/n,cy=sy/n,mo=moments(lab,id,w,h,cx,cy,Math.hypot(x1-x0,y1-y0));if(!mo)continue;
  let ax=mo.aspect>=1.35?mo.dir:fixedAxis;if(ax[1]<-1e-6||(Math.abs(ax[1])<1e-6&&ax[0]<0))ax=[-ax[0],-ax[1]];
  // a head, torso or vase is read upright: a near-round form leans only a little, so keep to the chosen direction when the long axis is within 25 degrees of it
  if(mo.aspect<2.2&&Math.abs(ax[0]*fixedAxis[1]-ax[1]*fixedAxis[0])<Math.sin(25*Math.PI/180)&&ax[0]*fixedAxis[0]+ax[1]*fixedAxis[1]>0)ax=fixedAxis;
  let smin=Infinity,smax=-Infinity;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(lab[y*w+x]===id){const s=(x-cx)*ax[0]+(y-cy)*ax[1];if(s<smin)smin=s;if(s>smax)smax=s;}
  regions.push({id,n,cx,cy,ax,smin,smax,L:smax-smin,round:mo.aspect<1.35,fixed:mo.aspect<2.2});}
 const totalL=regions.reduce((s,r)=>s+r.L,0)||1,dsG=totalL/Math.max(1,count),out=[];
 for(const r of regions){
  let miss=0;const ds=Math.max(3,Math.min(dsG,r.L/3)),secs=[];let d0=r.ax.slice(),px=r.cx+d0[0]*(r.smin+ds/2),py=r.cy+d0[1]*(r.smin+ds/2);
  for(let step=0,maxSteps=Math.ceil(r.L/ds*1.8)+4;step<maxSteps;step++){
   const nrm=[-d0[1],d0[0]];let cx=px,cy=py;
   const inR=(x,y)=>{const X=Math.round(x),Y=Math.round(y);return X>=0&&Y>=0&&X<w&&Y<h&&lab[Y*w+X]===r.id;};
   if(!inR(cx,cy)){let f=false;for(let t=1;t<=Math.max(w,h)*0.15&&!f;t++)for(const sg of [1,-1])if(inR(cx+nrm[0]*t*sg,cy+nrm[1]*t*sg)){cx+=nrm[0]*t*sg;cy+=nrm[1]*t*sg;f=true;break;}
    if(!f){if(r.fixed||!secs.length||miss++<2){px+=d0[0]*ds;py+=d0[1]*ds;continue;}break;}}
   let tn=0,tp=0;while(tn<w+h&&inR(cx-nrm[0]*(tn+0.5),cy-nrm[1]*(tn+0.5)))tn+=0.5;while(tp<w+h&&inR(cx+nrm[0]*(tp+0.5),cy+nrm[1]*(tp+0.5)))tp+=0.5;
   const wid=tn+tp;if(wid<6){if(r.fixed||!secs.length||miss++<2){px+=d0[0]*ds;py+=d0[1]*ds;continue;}break;}
   const mid=(tp-tn)/2;cx+=nrm[0]*mid;cy+=nrm[1]*mid;secs.push({cx,cy,d:d0.slice(),nrm,half:wid/2});
   if(!r.fixed){ // follow the medial line: where the section centres drift, and where the local shape points; ignore the local shape near a rounded end
    let dx=d0[0],dy=d0[1];const pv=secs[secs.length-2];
    if(pv){const vx=cx-pv.cx,vy=cy-pv.cy,l=Math.hypot(vx,vy);if(l>0.5&&(vx*d0[0]+vy*d0[1])/l>0.3){dx=d0[0]*0.6+vx/l*0.4;dy=d0[1]*0.6+vy/l*0.4;}}
    const mo=moments(lab,r.id,w,h,cx,cy,wid*1.4+ds);
    if(mo&&mo.aspect>1.4){let nd=mo.dir;if(nd[0]*d0[0]+nd[1]*d0[1]<0)nd=[-nd[0],-nd[1]];if(nd[0]*d0[0]+nd[1]*d0[1]>0.8){dx=dx*0.7+nd[0]*0.3;dy=dy*0.7+nd[1]*0.3;}}
    const l=Math.hypot(dx,dy);d0=[dx/l,dy/l];}
   px=cx+d0[0]*ds;py=cy+d0[1]*ds;
   if(r.fixed&&(px-r.cx)*d0[0]+(py-r.cy)*d0[1]>r.smax)break;
  }
  // depth profile of every section, then the scale that makes a round form read round
  const floor=0.012*span,prof=[];
  for(const s of secs){const np=Math.max(12,Math.min(64,Math.round(s.half)));const D=[],T=[];
   for(let i=0;i<np;i++){const t=-s.half+2*s.half*i/(np-1);T.push(t);D.push(bil(d,w,h,s.cx+s.nrm[0]*t,s.cy+s.nrm[1]*t));}
   const e0=(D[0]+D[1]+D[2])/3,e1=(D[np-1]+D[np-2]+D[np-3])/3,rel=D.map((v,i)=>v-(e0+(e1-e0)*i/(np-1)));
   for(let i=0;i<np;i++){const t=i/(np-1),wnd=Math.min(1,Math.min(t,1-t)*8);rel[i]*=wnd;} // pin the ends to the silhouette
   // fine relief (hair, stitching, noise) is not roundness: smooth to about a tenth of the section's width, keeping the ends pinned
   let sm=rel;for(let ps=0,n=Math.max(1,Math.round((np*0.1)**2*2));ps<n;ps++)sm=sm.map((v,i)=>i===0||i===np-1?0:(sm[i-1]+2*v+sm[i+1])/4);
   const rng=Math.max(...sm);const hw=Math.max(1,Math.min(4,Math.floor(np/6)));let hf=0;for(let i=hw;i<np-hw;i++){let av=0;for(let j=-hw;j<=hw;j++)av+=D[i+j];hf+=(D[i]-av/(2*hw+1))**2;}hf=Math.sqrt(hf/Math.max(1,np-2*hw));
   prof.push({s,T,rel:sm,rng,hf:hf/Math.max(rng,1e-6),ok:rng>=floor&&(np<24||hf<0.14*rng)&&profileStats(sm)<=5});}
  const good=prof.filter(p=>p.ok).map(p=>p.s.half/p.rng).sort((x,y)=>x-y);
  if(good.length<2)continue;const k=good[good.length>>1]*exaggeration*Math.sin(tilt*0.6*Math.PI/180); // the Wrap slider is the viewing elevation; the full slider range spans a drawable 6 to 48 degrees
  const typical=good[good.length>>1];
  for(const p of prof){if(!p.ok||p.s.half/p.rng<typical/2.2)continue;const {s,T,rel}=p; // a section whose relief is far beyond its neighbours' is an artefact, not roundness
   // near a form's end the bow would leave the silhouette: ease it back rather than chop the line
   const at=(i,f)=>{const o=f*Math.min(k*rel[i],s.half*1.2*Math.sin(tilt*0.6*Math.PI/180)*exaggeration);return [s.cx+s.nrm[0]*T[i]+s.d[0]*o,s.cy+s.nrm[1]*T[i]+s.d[1]*o];};
   const inM=([x,y])=>{const X=Math.round(x),Y=Math.round(y);return X>=0&&Y>=0&&X<w&&Y<h&&m[Y*w+X];};
   let f=1;for(let it=0;it<8;it++){let bad=0;for(let i=0;i<T.length;i++)if(!inM(at(i,f)))bad++;if(bad<=T.length*0.04)break;f*=0.75;}
   if(f<0.5)continue;let run=[];const runs=[];
   for(let i=0;i<T.length;i++){const q=at(i,f);if(inM(q))run.push(q);else{if(run.length>2)runs.push(run);run=[];}}
   if(run.length>2)runs.push(run);for(const r2 of runs)out.push({pts:r2,form:r.id,axis:s.d,half:s.half,c:[s.cx,s.cy]});}
 }
 return out;
}
export function formCross(depth,w,h,{mask,count=30,angle=0,tilt=55,exaggeration=1,minLength}={}){
 const min=minLength??Math.max(10,Math.min(w,h)/30);
 const cut=(a,b,c,d)=>{const o=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0;};
 // (lines that only meet near their ends, where a rounded form turns under at the silhouette, are left alone)
 const mid=(i,n)=>i>=n*0.15&&i<=n*0.85,crosses=(l,m)=>{for(let i=1;i<l.length;i++){if(!mid(i-0.5,l.length-1))continue;for(let j=1;j<m.length;j++)if(mid(j-0.5,m.length-1)&&cut(l[i-1],l[i],m[j-1],m[j]))return true;}return false;};
 // Sections of one surface cannot cross. Where the estimated depth makes two of them cross (a flat face, a muddled patch), the later one is left out rather than drawn as a tangle.
 const kept=[];
 for(const s of crossSections(depth,w,h,{mask,count,angle,tilt,exaggeration})){const l=chaikin(simplify(s.pts,0.35),1);if(lineLength(l)<min)continue;
  if(kept.some(k=>k.form===s.form&&crosses(k.l,l)))continue;kept.push({form:s.form,l});}
 return kept.map(k=>k.l);
}
/** Mode B as it was: iso-lines of absolute lightness in a lightly smoothed copy. Kept to measure the rebuilt version against. */
export function tonalContoursLegacy(L,w,h,{levels=8,smoothing=3,mask,stretch=false}={}){
 const sm=guidedFilter(L,L,w,h,Math.max(1,Math.round(smoothing*1.5)),0.004+smoothing*0.002);
 const lv=Array.from({length:levels-1},(_,i)=>(i+1)/levels);
 const n=stretch?normalize(sm,mask,0.01,0.99):sm,grad=gradientField(n,w,h);
 return {levels:lv,lines:isolines(n,w,h,lv,mask).map(x=>({level:x.level,lines:significant(tidy(x.lines,{minLength:Math.max(10,Math.min(w,h)/45)}),grad,w,h,0.6)}))};
}
/** Signed area of a closed polyline (shoelace). */
export function loopArea(pts){let a=0;for(let i=1;i<pts.length;i++)a+=pts[i-1][0]*pts[i][1]-pts[i][0]*pts[i-1][1];return a/2;}
const isClosed=l=>l.length>3&&Math.hypot(l[0][0]-l[l.length-1][0],l[0][1]-l[l.length-1][1])<1e-6;
/** How far apart the values on the two sides of a line are, a little way off it (mean over the line). A boundary between two value masses scores high;
 * a line through the slow drift of a sheet of paper or a backdrop scores low, however it wriggles. */
export function contrastAcross(line,field,w,h,reach){
 let sum=0,count=0;const at=(x,y)=>field[Math.min(h-1,Math.max(0,Math.round(y)))*w+Math.min(w-1,Math.max(0,Math.round(x)))];
 for(let i=1;i<line.length-1;i+=2){const tx=line[i+1][0]-line[i-1][0],ty=line[i+1][1]-line[i-1][1],tl=Math.hypot(tx,ty);if(tl<1e-6)continue;const nx=-ty/tl*reach,ny=tx/tl*reach;
  sum+=Math.abs(at(line[i][0]+nx,line[i][1]+ny)-at(line[i][0]-nx,line[i][1]-ny));count++;}
 return count?sum/count:0;
}
/** Mode B: tonal contours — the boundaries between the picture's own value steps, each drawn once, like the lines of a value study.
 * 1 smooth without crossing edges (grain first, then small detail), 2 take the steps from the values that are really there, inside the subject when there is one:
 * natural breaks between the value masses (stretch=true: even steps over the picture's own range), never closer than the eye can tell apart,
 * 3 give every pixel its step and merge specks into their surroundings, 4 trace where steps meet — one line however many steps apart the two sides are —
 * 5 drop lines that wander through flat areas, short pieces and tiny loops; simplify and round what is left.
 * Returns {levels (lightness 0..1), lines:[{level,lines}], labels (step per pixel, levels.length+1 = outside the subject), tones (mean lightness of each step)}. */
export function tonalContours(L,w,h,{levels=8,smoothing=3,mask,stretch=false,minLength}={}){
 const n=w*h,short=Math.min(w,h),r=Math.max(2,Math.round(short/220*(1+smoothing*0.7))),empty={levels:[],lines:[],labels:null,tones:[]};
 let sm=guidedFilter(L,L,w,h,Math.max(1,r>>1),0.0015+smoothing*0.0008);sm=guidedFilter(sm,sm,w,h,r,0.003+smoothing*0.002);
 const [lo,p10,p90,hi]=percentiles(sm,[0.02,0.1,0.9,0.98],mask),span=hi-lo;
 // one value, or one value with a few thin marks on it (a line drawing on its sheet): steps there would only trace the drift of the paper
 if(span<0.05||p90-p10<0.045)return empty;
 const want=Math.max(2,Math.min(levels,Math.floor(span/0.03))),nf=new Float32Array(n);for(let i=0;i<n;i++)nf[i]=Math.min(1,Math.max(0,(sm[i]-lo)/span));
 const th=[];for(const t of stretch?Array.from({length:want-1},(_,i)=>(i+1)/want):naturalBreaks(nf,want,mask,{minShare:0.025,minGap:Math.max(0.035/span,0.45/want)}))if(t>0.03&&t<0.97&&(!th.length||t-th[th.length-1]>=0.45/want))th.push(t);
 if(!th.length)return empty;
 const K=th.length+1,labels=new Int32Array(n);let area=0;
 for(let i=0;i<n;i++){if(mask&&!mask[i]){labels[i]=K;continue;}area++;let g=0;while(g<th.length&&nf[i]>=th[g])g++;labels[i]=g;}
 const minArea=Math.max(16,Math.round(area*0.0009*(1+smoothing)));mergeSmall(labels,w,h,minArea,{thin:2});
 const f=blur(Float32Array.from(labels),w,h,1.1),grad=gradientField(sm,w,h),min=minLength??Math.max(10,short/28),reach=Math.max(5,short*0.04),apart=0.02;
 const at=(x,y)=>{const X=Math.round(x),Y=Math.round(y);return X<0||Y<0||X>=w||Y>=h?K:labels[Y*w+X];};
 const lines=isolines(f,w,h,th.map((_,k)=>k+0.5),mask).map((lv,k)=>{
  const runs=[];
  for(const l of lv.lines){let run=[];const closed=isClosed(l);let all=true;
   for(const p of l){const X=Math.min(w-2,Math.max(1,Math.round(p[0]))),Y=Math.min(h-2,Math.max(1,Math.round(p[1]))),i=Y*w+X,gx=f[i+1]-f[i-1],gy=f[i+w]-f[i-w],gl=Math.hypot(gx,gy)||1;
    // the line belongs to the lower of the two steps it separates: where steps jump by more than one, only one of the coincident lines stays
    const a=at(p[0]-2*gx/gl,p[1]-2*gy/gl),b=at(p[0]+2*gx/gl,p[1]+2*gy/gl);
    if(a===k&&b>a&&b<K)run.push(p);else{all=false;if(run.length>2)runs.push(run);run=[];}}
   if(run.length>2)runs.push(closed&&all?l:run);}
  // a line must separate two values that really differ (in the picture's own lightness, not stretched): the slow drift of a sheet of paper or a backdrop draws nothing
  const kept=significant(tidy(runs,{minLength:min,tolerance:0.7,smoothing:2}),grad,w,h,0.5*span).filter(l=>contrastAcross(l,sm,w,h,reach)>=apart).filter(l=>!isClosed(l)||Math.abs(loopArea(l))>=minArea*1.2);
  return {level:lo+th[k]*span,lines:kept};});
 const sum=new Float64Array(K),cnt=new Float64Array(K);for(let i=0;i<n;i++){const g=labels[i];if(g<K){sum[g]+=sm[i];cnt[g]++;}}
 return {levels:th.map(t=>lo+t*span),lines,labels,tones:Array.from(sum,(s,g)=>cnt[g]?s/cnt[g]:lo+span*(g+0.5)/K)};
}
/** Surface normals from a depth field (gradient), z toward the viewer. */
export function normals(depth,w,h,strength=1){
 const nx=new Float32Array(w*h),ny=new Float32Array(w*h),nz=new Float32Array(w*h),s=Math.max(w,h)*0.35*strength;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;
  const dx=(depth[y*w+Math.min(w-1,x+1)]-depth[y*w+Math.max(0,x-1)])/2*s,dy=(depth[Math.min(h-1,y+1)*w+x]-depth[Math.max(0,y-1)*w+x])/2*s;
  const len=Math.hypot(dx,dy,1);nx[i]=-dx/len;ny[i]=-dy/len;nz[i]=1/len;}
 return {nx,ny,nz};
}
/** Replace regions smaller than minArea by the most common neighbouring label (repeat until stable).
 * thin>0 also merges regions that are nowhere wider than about 2*thin pixels: the in-between band along an edge is a transition, not a value mass. */
export function mergeSmall(labels,w,h,minArea,{thin=0}={}){
 const n=w*h,cc=new Int32Array(n),order=new Int32Array(n);let top=0;for(let i=0;i<n;i++)if(labels[i]>top)top=labels[i];
 const votes=new Int32Array(top+2),lo=thin?new Int32Array(n):null,hi=thin?new Int32Array(n):null,solid=thin?new Uint8Array(n):null;
 for(let pass=0;pass<4;pass++){
  if(thin){ // solid: every pixel within reach carries the same label
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=labels[y*w+x],b=a;for(let k=Math.max(0,x-thin),e=Math.min(w-1,x+thin);k<=e;k++){const v=labels[y*w+k];if(v<a)a=v;if(v>b)b=v;}lo[y*w+x]=a;hi[y*w+x]=b;}
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=lo[y*w+x],b=hi[y*w+x];for(let k=Math.max(0,y-thin),e=Math.min(h-1,y+thin);k<=e&&a===b;k++){if(lo[k*w+x]<a)a=lo[k*w+x];if(hi[k*w+x]>b)b=hi[k*w+x];}solid[y*w+x]=a===b?1:0;}}
  cc.fill(-1);const start=[],lab=[];let filled=0;
  for(let s=0;s<n;s++){if(cc[s]>=0)continue;const id=start.length,l=labels[s];start.push(filled);lab.push(l);let head=filled;order[filled++]=s;cc[s]=id;
   while(head<filled){const p=order[head++],x=p%w;
    if(x>0&&cc[p-1]<0&&labels[p-1]===l){cc[p-1]=id;order[filled++]=p-1;}if(x<w-1&&cc[p+1]<0&&labels[p+1]===l){cc[p+1]=id;order[filled++]=p+1;}
    if(p>=w&&cc[p-w]<0&&labels[p-w]===l){cc[p-w]=id;order[filled++]=p-w;}if(p<n-w&&cc[p+w]<0&&labels[p+w]===l){cc[p+w]=id;order[filled++]=p+w;}}}
  start.push(n);const change=[];
  for(let id=0;id<lab.length;id++){const a=start[id],b=start[id+1];
   if(b-a>=minArea){if(!thin)continue;let core=false;for(let k=a;k<b&&!core;k++)core=solid[order[k]]===1;if(core)continue;}
   votes.fill(0);
   for(let k=a;k<b;k++){const p=order[k],x=p%w;if(x>0&&cc[p-1]!==id)votes[labels[p-1]]++;if(x<w-1&&cc[p+1]!==id)votes[labels[p+1]]++;if(p>=w&&cc[p-w]!==id)votes[labels[p-w]]++;if(p<n-w&&cc[p+w]!==id)votes[labels[p+w]]++;}
   let best=-1,bv=0;for(let l=0;l<votes.length;l++)if(votes[l]>bv){bv=votes[l];best=l;}
   if(best>=0&&best!==lab[id])change.push(id,best);}
  if(!change.length)break;
  for(let c=0;c<change.length;c+=2)for(let k=start[change[c]],b=start[change[c]+1];k<b;k++)labels[order[k]]=change[c+1];
 }
 return labels;
}
/** Outlines of each label's region as smooth polylines (each region is traced inside its own bounding box, which is most of the speed). */
export function regionOutlines(labels,w,h,count,{mask,minLength=10}={}){
 const lines=[],box=Array.from({length:count},()=>[w,h,-1,-1]);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const l=labels[y*w+x];if(l>=0&&l<count){const b=box[l];if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y;}}
 for(let k=0;k<count;k++){const b=box[k];if(b[2]<0)continue;
  const pad=5,x0=Math.max(0,b[0]-pad),y0=Math.max(0,b[1]-pad),x1=Math.min(w-1,b[2]+pad),y1=Math.min(h-1,b[3]+pad),cw=x1-x0+1,ch=y1-y0+1;
  const f=new Float32Array(cw*ch),m=mask?new Uint8Array(cw*ch):null;
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const i=(y+y0)*w+x+x0;f[y*cw+x]=labels[i]===k?1:0;if(m)m[y*cw+x]=mask[i];}
  for(const l of tidy(isolines(blur(f,cw,ch,1.2),cw,ch,[0.5],m)[0].lines,{minLength,smoothing:2,tolerance:0.8}))lines.push(x0||y0?l.map(q=>[q[0]+x0,q[1]+y0]):l);}
 return lines;
}
/** Mode C: structural planes — clusters of estimated surface orientation, shaded by a single light. */
export function planeStudy(depth,w,h,{mask,planes=8,smoothing=3,light=[-0.45,-0.55,0.7],minArea}={}){
 const d=blur(depth,w,h,Math.max(1,smoothing*Math.min(w,h)/200));const {nx,ny,nz}=normals(d,w,h,1.2);
 // k-means on unit normals (farthest-point initialisation, deterministic).
 const idx=[];for(let i=0;i<w*h;i+=3)if(!mask||mask[i])idx.push(i);
 const C=[[0,0,1]];while(C.length<planes){let best=-1,bd=-1;for(const i of idx){let m=Infinity;for(const c of C){const dd=1-(nx[i]*c[0]+ny[i]*c[1]+nz[i]*c[2]);if(dd<m)m=dd;}if(m>bd){bd=m;best=i;}}if(best<0)break;C.push([nx[best],ny[best],nz[best]]);}
 const labels=new Int32Array(w*h);
 for(let it=0;it<8;it++){const sum=C.map(()=>[0,0,0,0]);for(const i of idx){let b=0,bv=-2;for(let k=0;k<C.length;k++){const v=nx[i]*C[k][0]+ny[i]*C[k][1]+nz[i]*C[k][2];if(v>bv){bv=v;b=k;}}const s=sum[b];s[0]+=nx[i];s[1]+=ny[i];s[2]+=nz[i];s[3]++;}
  for(let k=0;k<C.length;k++){const s=sum[k];if(!s[3])continue;const l=Math.hypot(s[0],s[1],s[2])||1;C[k]=[s[0]/l,s[1]/l,s[2]/l];}}
 for(let i=0;i<w*h;i++){let b=0,bv=-2;for(let k=0;k<C.length;k++){const v=nx[i]*C[k][0]+ny[i]*C[k][1]+nz[i]*C[k][2];if(v>bv){bv=v;b=k;}}labels[i]=mask&&!mask[i]?C.length:b;}
 mergeSmall(labels,w,h,minArea??Math.max(24,Math.round(w*h*0.0025)));
 const ll=Math.hypot(...light),L=light.map(v=>v/ll);
 const shades=C.map(c=>Math.max(0.12,c[0]*L[0]+c[1]*L[1]+c[2]*L[2]));
 return {labels,count:C.length,normals:C,shades,outlines:regionOutlines(labels,w,h,C.length,{mask})};
}
/** Natural value breaks: 1-D k-means on the lightness histogram (the masses a painter would see), thresholds halfway between them.
 * minShare drops a class too sparse to be a mass (the few in-between pixels along an edge, dust); minGap merges classes too close to tell apart.
 * Either can leave fewer thresholds than groups-1 — or none, when the picture is one value. */
export function naturalBreaks(field,groups,mask,{minShare=0,minGap=0}={}){
 const bins=256,hist=new Float64Array(bins);let total=0;for(let i=0;i<field.length;i++)if(!mask||mask[i]){hist[Math.min(bins-1,Math.max(0,Math.floor(field[i]*bins)))]++;total++;}
 let c=percentiles(field,Array.from({length:groups},(_,k)=>(k+0.5)/groups),mask),n=new Float64Array(groups);
 for(let it=0;it<21;it++){const sum=new Float64Array(groups);n=new Float64Array(groups);for(let b=0;b<bins;b++){if(!hist[b])continue;const v=(b+0.5)/bins;let best=0;for(let k=1;k<groups;k++)if(Math.abs(v-c[k])<Math.abs(v-c[best]))best=k;sum[best]+=v*hist[b];n[best]+=hist[b];}
  if(it===20)break;c=c.map((x,k)=>n[k]?sum[k]/n[k]:x).sort((a,b)=>a-b);}
 const cs=Array.from(c),ws=Array.from(n),join=(into,from)=>{const t=ws[into]+ws[from];if(t)cs[into]=(cs[into]*ws[into]+cs[from]*ws[from])/t;ws[into]=t;cs.splice(from,1);ws.splice(from,1);};
 while(minShare>0&&cs.length>1){let k=-1;for(let i=0;i<cs.length;i++)if(ws[i]<minShare*total&&(k<0||ws[i]<ws[k]))k=i;if(k<0)break;
  join(k===0?1:k===cs.length-1?k-1:cs[k]-cs[k-1]<cs[k+1]-cs[k]?k-1:k+1,k);}
 while(minGap>0&&cs.length>1){let k=-1,d=minGap;for(let i=0;i<cs.length-1;i++)if(cs[i+1]-cs[i]<d){d=cs[i+1]-cs[i];k=i;}if(k<0)break;join(k,k+1);}
 return cs.slice(1).map((x,k)=>(cs[k]+x)/2);
}
/** Mode E: value groups (notan to five values) with small regions merged away. thresholds are fractions 0..1 of the lightness range.
 * With a mask the groups are the subject's own (the backdrop of a museum photograph is not one of the picture's masses; its slow gradient would only draw arcs).
 * Natural groups whose mean values are closer than a painter could separate are merged, so fewer groups than asked for can come back (groups says how many). */
export function valueGroups(L,w,h,{groups=3,thresholds,smoothing=3,mask,minArea}={}){
 const sm=guidedFilter(L,L,w,h,Math.max(1,Math.round(smoothing*1.6)),0.003+smoothing*0.002),[lo,hi]=percentiles(sm,[0.01,0.99],mask),span=hi-lo||1,n=new Float32Array(w*h);
 for(let i=0;i<n.length;i++)n[i]=Math.min(1,Math.max(0,(sm[i]-lo)/span));
 const manual=thresholds&&thresholds.length===groups-1;let th=manual?thresholds.slice():naturalBreaks(n,groups,mask,{minShare:0.02});
 const means=()=>{const sum=new Float64Array(th.length+1),cnt=new Float64Array(th.length+1);for(let i=0;i<n.length;i+=3){if(mask&&!mask[i])continue;let g=0;while(g<th.length&&n[i]>=th[g])g++;sum[g]+=sm[i];cnt[g]++;}return Array.from(sum,(v,g)=>cnt[g]?v/cnt[g]:NaN);};
 for(let tones=means();!manual&&th.length;tones=means()){let k=-1,d=0.065;for(let g=0;g<th.length;g++){const gap=Math.abs(tones[g+1]-tones[g]);if(!(gap>=d)){d=Number.isNaN(gap)?-1:gap;k=g;}}if(k<0)break;th.splice(k,1);}
 const G=th.length+1,labels=new Int32Array(w*h);let area=0;
 for(let i=0;i<labels.length;i++){if(mask&&!mask[i]){labels[i]=G;continue;}area++;let g=0;while(g<th.length&&n[i]>=th[g])g++;labels[i]=g;}
 mergeSmall(labels,w,h,minArea??Math.max(20,Math.round(area*0.0015*(1+smoothing/3))),{thin:manual?0:2});
 // a group left with nothing (the in-between band along an edge, merged away) is not a group: number the rest in order
 const used=new Float64Array(G+1),sum=new Float64Array(G+1);for(let i=0;i<labels.length;i++){used[labels[i]]++;sum[labels[i]]+=sm[i];}
 const order=[];for(let g=0;g<G;g++)if(used[g])order.push(g);const to=new Int32Array(G+1).fill(order.length);order.forEach((g,k)=>{to[g]=k;});
 if(order.length<G)for(let i=0;i<labels.length;i++)labels[i]=to[labels[i]];
 return {labels,groups:order.length,thresholds:th,tones:order.map(g=>sum[g]/used[g]),outlines:regionOutlines(labels,w,h,order.length,{mask})};
}
/** Mode D: Canny edges on lightness, linked into smooth polylines. */
export function cannyLines(L,w,h,{sigma=1.6,low=0.04,high=0.1,minLength}={}){
 const s=blur(L,w,h,sigma),mag=new Float32Array(w*h),dir=new Uint8Array(w*h);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;const gx=(s[i-w+1]+2*s[i+1]+s[i+w+1])-(s[i-w-1]+2*s[i-1]+s[i+w-1]),gy=(s[i+w-1]+2*s[i+w]+s[i+w+1])-(s[i-w-1]+2*s[i-w]+s[i-w+1]);
  mag[i]=Math.hypot(gx,gy)/4;const a=(Math.atan2(gy,gx)*180/Math.PI+180)%180;dir[i]=a<22.5||a>=157.5?0:a<67.5?1:a<112.5?2:3;}
 const nms=new Float32Array(w*h);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,m=mag[i];const [o1,o2]=dir[i]===0?[i-1,i+1]:dir[i]===1?[i-w-1,i+w+1]:dir[i]===2?[i-w,i+w]:[i-w+1,i+w-1];if(m>=mag[o1]&&m>=mag[o2])nms[i]=m;}
 const edge=new Uint8Array(w*h),stack=[];
 for(let i=0;i<w*h;i++)if(nms[i]>=high){edge[i]=2;stack.push(i);}
 while(stack.length){const p=stack.pop();const x=p%w,y=(p-x)/w;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const q=(y+dy)*w+x+dx;if(q<0||q>=w*h||edge[q])continue;if(nms[q]>=low){edge[q]=1;stack.push(q);}}}
 return tidy(traceEdges(edge,w,h),{minLength:minLength??Math.max(8,Math.min(w,h)/50),tolerance:0.7,smoothing:1});
}
/** Follow 8-connected edge pixels into polylines (endpoints first, then loops). */
export function traceEdges(edge,w,h){
 const on=i=>i>=0&&i<w*h&&edge[i]>0,visited=new Uint8Array(w*h),lines=[];
 const nbrs=i=>{const x=i%w,y=(i-x)/w,out=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const q=Y*w+X;if(on(q))out.push(q);}return out;};
 const walk=s=>{const line=[[s%w,(s-s%w)/w]];visited[s]=1;let cur=s;for(;;){const n=nbrs(cur).find(q=>!visited[q]);if(n==null)break;visited[n]=1;line.push([n%w,(n-n%w)/w]);cur=n;}return line;};
 for(let i=0;i<w*h;i++)if(on(i)&&!visited[i]&&nbrs(i).length===1)lines.push(walk(i));
 for(let i=0;i<w*h;i++)if(on(i)&&!visited[i])lines.push(walk(i));
 return lines;
}
/** Silhouette of the subject mask as smooth outlines. */
export function silhouette(mask,w,h){const f=blur(Float32Array.from(mask),w,h,1.2);return tidy(isolines(f,w,h,[0.5])[0].lines,{minLength:Math.max(20,Math.min(w,h)/12),smoothing:2,tolerance:0.8});}
/** Form edges: where the ESTIMATED depth jumps (occluding contours inside the silhouette). */
export function depthEdges(depth,w,h,{strength=0.5,mask}={}){
 const d=blur(depth,w,h,1.2);const lines=cannyLines(d,w,h,{sigma:0.8,low:0.012/(0.3+strength),high:0.03/(0.3+strength)});
 if(!mask)return lines;return lines.filter(l=>{let inside=0;for(const [x,y] of l)if(mask[Math.min(h-1,Math.round(y))*w+Math.min(w-1,Math.round(x))])inside++;return inside>l.length*0.6;});
}
/** A perceptually ordered depth colour ramp (near = light) — for the depth visualisation. */
export function depthColor(t){const stops=[[22,24,46],[58,56,110],[78,104,152],[104,162,168],[176,206,160],[244,236,190]];const x=Math.min(1,Math.max(0,t))*(stops.length-1),i=Math.min(stops.length-2,Math.floor(x)),f=x-i;return stops[i].map((c,k)=>Math.round(c+(stops[i+1][k]-c)*f));}

/* ---------------- presets ---------------- */
export const PRESETS={
 portrait:{label:'Portrait',study:'form',style:'cross',lines:30,tilt:45,angle:0,exaggeration:0.9,local:0.7,smoothing:1.5,silhouette:true,edges:false},
 figure:{label:'Full figure',study:'form',style:'cross',lines:40,tilt:52,angle:0,exaggeration:1,local:0.6,smoothing:2,silhouette:true,edges:false},
 drapery:{label:'Drapery',study:'form',style:'cross',lines:48,tilt:62,angle:0,exaggeration:1.4,local:0.85,smoothing:1,silhouette:true,edges:false},
 sculpture:{label:'Sculpture',study:'form',style:'topo',lines:20,tilt:55,angle:0,exaggeration:1,local:0.5,smoothing:2,silhouette:true,edges:true},
 architecture:{label:'Architecture',study:'planes',planes:6,smoothing:2,silhouette:false,edges:true},
 stilllife:{label:'Still life',study:'values',groups:4,smoothing:3,silhouette:false,edges:false},
 animal:{label:'Animal',study:'form',style:'cross',lines:32,tilt:55,angle:90,exaggeration:1.1,local:0.6,smoothing:2,silhouette:true,edges:false}
};
