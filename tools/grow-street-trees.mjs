// Rebuild the street trees from scratch. Keep only the small Kenney garden
// meshes in the project's existing GLB. No other source models are required.
// Run in the project root with an explicit output path, then review before use.
import {readFileSync,writeFileSync} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';

const input=readFileSync('web/assets/street-plants.glb');
const end=20+input.readUInt32LE(12);
const src=JSON.parse(input.toString('utf8',20,end));
const bin=input.subarray(end+8);
const gl={asset:{version:'2.0',generator:'GUIL procedural street trees 5',
  copyright:'GUIL original trees and bark. Garden groundcover: Kenney Nature Kit CC0 https://kenney.nl/assets/nature-kit'},
  scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],buffers:[],bufferViews:[],accessors:[],
  materials:[{name:'plant',doubleSided:true,pbrMetallicRoughness:{metallicFactor:0}},
    {name:'bark',pbrMetallicRoughness:{metallicFactor:0,baseColorTexture:{index:0}}}],
  textures:[{source:0}],images:[]};
const chunks=[];
let length=0;
function view(bytes){
  const i=gl.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length})-1;
  const pad=(-bytes.length)&3;
  chunks.push(bytes,Buffer.alloc(pad));length+=bytes.length+pad;
  return i;
}
const clamp=x=>Math.min(255,Math.max(0,Math.round(x)));
function attr(values,n,T=Float32Array,bounds=false){
  const data=new T(values);
  const spec={bufferView:view(Buffer.from(data.buffer)),componentType:T===Uint8Array?5121:T===Uint16Array?5123:5126,
    count:data.length/n,type:['','SCALAR','VEC2','VEC3','VEC4'][n]};
  if(T===Uint8Array)spec.normalized=true;
  if(bounds)for(const op of ['min','max'])spec[op]=[0,1,2].map(k=>Math[op](...data.filter((v,i)=>i%3===k)));
  return gl.accessors.push(spec)-1;
}
function emit(name,p){
  gl.scenes[0].nodes.push(gl.nodes.length);
  gl.nodes.push({name,mesh:gl.meshes.length});
  gl.meshes.push({name,primitives:[p]});
}
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
// Seamless ridges and lenticels in cylindrical UV space. One shared bark map.
function bark(){
  const int=v=>{const b=Buffer.alloc(4);b.writeUInt32BE(v);return b};
  function block(type,bytes){
    const b=Buffer.concat([Buffer.from(type),bytes]);
    return Buffer.concat([int(bytes.length),b,int(crc32(b))]);
  }
  const rand=random(2456),size=256,data=Buffer.alloc(size*(3*size+1));
  function grid(w,h){
    const a=Float32Array.from({length:w*h},()=>rand()-.5);
    return (x,y)=>{
      const i=Math.floor(x*w),j=Math.floor(y*h),u=x*w-i,v=y*h-j;
      const get=(i,j)=>a[(i+w)%w+(j+h)%h*w];
      return (1-v)*(get(i,j)*(1-u)+get(i+1,j)*u)+v*(get(i,j+1)*(1-u)+get(i+1,j+1)*u);
    };
  }
  // Bend fissures around patches of mature bark. All noise fields are
  // periodic, including the pale flaking plates beside the dark fissures.
  const warp=grid(7,4),base=grid(16,8),scale=grid(34,20),ridge=grid(62,11),fine=grid(127,44);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const v=y/size,u=x/size+.068*warp(x/size,v)+.017*base(x/size,v)+.006*scale(x/size,v);
    const grain=base(u,v),flake=scale(u,v),crack=ridge(u,v)+fine(u,v)*.21;
    const seam=Math.max(0,Math.min(1,(-.17-crack)*4.8));
    const plate=grain+flake*.46;
    const peel=plate>.12?1:plate>-.06?.42:0;
    const l=149+14*grain+9*flake+16*crack+15*fine(u,v)+12*(rand()-.5)+15*peel-19*seam;
    const at=y*(3*size+1)+1+3*x;
    data[at]=clamp(l+5);data[at+1]=clamp(l+peel);data[at+2]=clamp(l*.965);
  }
  const bytes=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    block('IHDR',Buffer.concat([int(size),int(size),Buffer.from([8,2,0,0,0])])),
    block('IDAT',deflateSync(data)),block('IEND',Buffer.alloc(0))]);
  gl.images.push({mimeType:'image/png',bufferView:view(bytes)});
}
bark();
const add=(a,b,t=1)=>a.map((x,i)=>x+t*b[i]);
const unit=a=>a.map(x=>x/Math.hypot(...a));
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const dir=(angle,y=0,r=1)=>[r*Math.cos(angle),y,r*Math.sin(angle)];
function geometry(){
  const xyz=[],uv=[],rgb=[],normal=[],tri=[];
  function vertex(p,n,u,v,col){
    xyz.push(...p);normal.push(...n);uv.push(u,v);rgb.push(...col.map(x=>clamp(x*255)),255);
    return xyz.length/3-1;
  }
  function finish(name,height){
    const pos=xyz.map(v=>v/height);
    emit(name,{attributes:{POSITION:attr(pos,3,Float32Array,true),NORMAL:attr(normal,3),
      TEXCOORD_0:attr(uv,2),COLOR_0:attr(rgb,4,Uint8Array)},indices:attr(tri,1,Uint16Array),material:name.endsWith('trunk')?1:0});
  }
  return {vertex,tri,finish,xyz};
}
// Dimensions are fractions of mature height. The profiles describe pruning
// and growth habits, not surveyed species or additional collision geometry.
function grow(name,seed,width,lift,first,lean){
  const rand=random(seed),wood=geometry(),leaves=geometry();
  const jitter=s=>(rand()-.5)*2*s;
  const speciesTile=['round','slender','oval','vase'].indexOf(name);
  function branch(points,radii,sides){
    let distance=0,side;
    for(let j=0;j<points.length;j++){
      const p=points[j],axis=unit(add(points[Math.min(j+1,points.length-1)],points[Math.max(0,j-1)],-1));
      if(j)distance+=Math.hypot(...add(p,points[j-1],-1));
      side=unit(cross(axis,side?cross(side,axis):[0,0,1]));
      const across=cross(axis,side);
      for(let i=0;i<=sides;i++){
        const a=i/sides*Math.PI*2;
        const n=add(side.map(x=>x*Math.cos(a)),across,Math.sin(a));
        const r=radii[j]*(1+.085*Math.sin(3*a+1)+.055*Math.cos(5*a));
        const t=.7+.19*Math.min(1,p[1]*10)+.045*Math.cos(a*3);
        const k=wood.vertex(add(p,n,r),n,i/sides,distance*6,[t,t,t]);
        if(i&&j)wood.tri.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1);
      }
    }
  }
  // Three buds grow from the actual end of each woody twig. Join four
  // folded patches around the central bud and two around each lateral.
  // The ring angles, lengths and droop vary even within one crown.
  const leafRand=random(seed+22171),detail=random(seed+50791);
  function spray(center,azimuth,span,tilt){
    const tint=leafRand(),out=unit(dir(azimuth,tilt));
    const axis=unit(dir(azimuth+.58*(leafRand()-.5),tilt+.42));
    const transverse=dir(Math.atan2(axis[2],axis[0])+Math.PI/2);
    const vertical=cross(transverse,axis);
    const twist=leafRand()*Math.PI*2;
    function bud(direction,length,radius,main){
      const tip=add(center,direction,span*length);
      const right=unit(cross(direction,[0,1,0])),up=cross(direction,right);
      const count=main?4:2,start=leafRand()*Math.PI*2;
      const ring=[];
      for(let j=0;j<(main?4:3);j++){
        const a=start+j*Math.PI/2+.57*(leafRand()-.5);
        const ray=add(right.map(v=>v*Math.cos(a)),up,Math.sin(a));
        // Stagger the outer tips along the stem. A level shoulder on each
        // bud makes a row of straight edges when seen from underneath.
        const mid=add(center,direction,length*span*(.21+.57*leafRand()));
        const p=add(mid,ray,span*radius*(.67+.53*leafRand()));
        ring.push({p,n:unit(add(ray,direction,.24))});
      }
      for(let j=0;j<count;j++){
        const k=leaves.xyz.length/3;
        const tile=leafRand()<.74?speciesTile:Math.floor(leafRand()*4);
        // Four different shoots per species share a texture. Sparse tips
        // break up the silhouette of the splayed laterals, even on edge.
        const pattern=(main?0:2)+(detail()<.5?0:1);
        const tx=2*(tile%2)+pattern%2,ty=2*(tile>>1)+(pattern>>1);
        const flip=detail()<.5;
        function point({p,n},u,v,exposure){
          const normal=unit(add(add(n,out,.13),[0,.12,0]));
          const reach=Math.min(1,Math.hypot(p[0]-lean*p[1],p[2])/width);
          const light=Math.min(1,.58+.16*reach+.17*(p[1]-.37)+.1*tint+.095*normal[1]+exposure);
          // The runtime paints a canvas atlas and uploads it with Y flipped.
          leaves.vertex(p,normal,(tx+(flip?1-u:u))/4,1-(ty+v)/4,
            [light*(.84+.14*tint+exposure*.5),light,light*(1.02-.19*tint-exposure*.59)]);
        }
        const left=ring[j],right=ring[(j+1)%ring.length];
        const flare=unit(add(add(left.n,right.n),direction,-.46));
        // Fold *along* the woody midrib. Each triangle supports a separate
        // set of lateral leaves, on a different side of the stem in space.
        const end=add(tip,flare,(main?.4:.31)*span);
        point({p:center,n:unit(add(flare,direction,-1.25))},.5,.99,-.095);
        point(left,.99,.5,.045);
        point({p:end,n:unit(add(direction,flare,.86))},.5,.01,.13);
        point(right,.01,.5,.045);
        leaves.tri.push(k,k+3,k+2,k,k+2,k+1);
      }
    }
    bud(axis,1.26+.32*leafRand(),.94,true);
    for(const angle of [twist,twist+2.34+.85*leafRand()]){
      const side=add(transverse.map(x=>x*Math.cos(angle)),vertical,Math.sin(angle));
      bud(unit(add(side,axis,.07+.24*leafRand())),1.1+.41*leafRand(),.79,false);
    }
  }
  // Keep the bole close to the root until the first scaffold. Mature
  // limbs fork in several staggered tiers with light between the tiers.
  const axis=y=>[lean*y+.009*Math.sin(13*y),y,.012*Math.sin(y*10)+.013*Math.max(0,y-first)];
  branch([0,.023,.081,.15,.235,first,.455,.55,.65,.75,.84,.912].map(axis),
    [.035,.025,.021,.019,.018,.0175,.015,.012,.009,.007,.004,.001],13);
  for(let i=0;i<6;i++){
    const d=dir(i*1.047+jitter(.15));
    branch([add(axis(.09),d,.012),add(axis(.018),d,.022),add(axis(.001),d,.055)],[.008,.013,.001],4);
  }
  for(let i=0;i<13;i++){
    const t=i/13,az=i*2.39996+jitter(.38),base=first+(.83-first)*t;
    const form=name==='slender'?.67+.29*t:name==='vase'?1.18-t*.3:name==='round'?1.05:1;
    const r=width*(.94+jitter(.19))*Math.sqrt(1-t*t)*form;
    const rise=(.965-base)*(i===0?Math.max(.24,lift*.61):lift+jitter(.15));
    const start=axis(base),sway=jitter(.28);
    const elbow=add(start,dir(az+sway,rise*.35,r*.3));
    const fork=add(start,dir(az-sway*.47,rise*.71,r*.64));
    const tip=add(start,dir(az+sway*.32,rise,r));
    branch([start,elbow,fork,tip],[.012-.006*t,.009-.004*t,.005,.0014],6);
    for(let j=0;j<5;j++){
      const p=[elbow,elbow,fork,fork,tip][j],a=az+(j%2?1:-1)*(.67+rand()*.82);
      const delta=dir(a,.026+rand()*.078,(.3+rand()*.24)*r);
      const q=add(p,delta),bend=add(add(p,delta,.53),dir(a+.76,.009,.013));
      branch([p,bend,q],[.0045,.0026,.0006],3);
      const span=.067+rand()*.038;
      spray(q,a,span,delta[1]*9);
      if(j===1||j===3){
        const forkAngle=a-1.28;
        const twig=add(bend,dir(forkAngle,.026+jitter(.022),.036+.064*rand()*r/width));
        branch([bend,twig],[.0022,.0005],3);
        spray(twig,forkAngle,.072+rand()*.026,.35);
      }
    }
  }
  spray(axis(.912),1,.102,1.5);
  // Half detail keeps the full height and both laterals of every twig.
  // Closer ranges fill the central ring, then the backs of the laterals.
  const order=[0,2,4,6,1,3,5,7],sorted=[];
  for(const j of order)for(let k=j*6;k<leaves.tri.length;k+=48)
    sorted.push(...leaves.tri.slice(k,k+6));
  leaves.tri.splice(0,leaves.tri.length,...sorted);
  const h=Math.max(...leaves.xyz.filter((_,i)=>i%3===1));
  wood.finish('trees-'+name+'-trunk',h);
  leaves.finish('trees-'+name+'-crown',h);
}
grow('round',395,.211,.37,.355,.03);
grow('slender',544,.153,.31,.306,-.026);
grow('oval',971,.198,.46,.33,.062);
grow('vase',192,.223,.59,.321,-.05);
for(const mesh of src.meshes.filter(m=>m.name.startsWith('garden-'))){
  const p=mesh.primitives[0];
  function copy(index){
    const a=src.accessors[index],v=src.bufferViews[a.bufferView];
    if(v.byteStride||a.byteOffset)throw Error('Unexpected garden layout');
    return gl.accessors.push({...a,bufferView:view(bin.subarray(v.byteOffset,v.byteOffset+v.byteLength))})-1;
  }
  emit(mesh.name,{attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,copy(v)])),indices:copy(p.indices),material:0});
}
gl.buffers.push({byteLength:length});
const json=Buffer.from(JSON.stringify(gl)),pad=Buffer.alloc((-json.length)&3,32);
const info=new Uint32Array([0x46546c67,2,28+json.length+pad.length+length,json.length+pad.length,0x4e4f534a]);
const out=Buffer.concat([Buffer.from(info.buffer),json,pad,Buffer.from(new Uint32Array([length,0x004e4942]).buffer),...chunks]);
if(out.length>=1024*1024)throw Error('Asset exceeds 1 MiB: '+out.length);
writeFileSync(process.argv[2],out);
