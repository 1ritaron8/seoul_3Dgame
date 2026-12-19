import {batch,seeded,paint} from './street-kit.js';
import {plotLayout} from './district-plots.js';

// Scenic planting courts in the remaining open parts of mapped parcels.
// Their size, use and finishes are illustrative. They introduce no entrances,
// alternate routes, amenity records, navigation surfaces or collisions.
export function commonsLayout(context){
  if(!context)return [];
  const {anchors,clear,reserve,inside}=context,plots=[];
  for(const anchor of anchors){
    if(!anchor.inward)continue;
    const {ring,id,kind}=anchor;
    const rand=seeded([...id].reduce((a,b)=>Math.imul(a,33)+b.charCodeAt(0),827));
    // Align with parcel edges, even for a school whose axis differs from
    // the adjacent street. The clear() index accepts half-diagonals <5 m.
    let longest=0,c=1,s=0;
    for(let i=1;i<ring.length;i++){
      const x=ring[i][0]-ring[i-1][0],z=ring[i][1]-ring[i-1][1],l=Math.hypot(x,z);
      if(l>longest){longest=l;c=x/l;s=z/l;}
    }
    if(longest<8)continue;
    const u=ring.map(([x,z])=>c*x+s*z),v=ring.map(([x,z])=>c*z-s*x);
    const x0=Math.min(...u),x1=Math.max(...u),z0=Math.min(...v),z1=Math.max(...v);
    const samples=[];
    for(let a=x0+3;a<x1-2;a+=4.7)for(let b=z0+2;b<z1-1.5;b+=4.7){
      const m=a+rand()*1.5,n=b+rand()*1.5,x=m*c-n*s,z=m*s+n*c;
      if(inside(ring,x,z))samples.push([x,z]);
    }
    for(let i=samples.length-1;i>0;i--){
      const j=Math.floor(rand()*(i+1));
      [samples[i],samples[j]]=[samples[j],samples[i]];
    }
    const proposals=[];
    for(const [x,z] of samples){
      // Try the smallest envelope first. Avoid repeating the same test
      // for larger shapes in the many cells already occupied by geometry.
      let p;
      for(let turn=0;turn<2;turn++){
        const q={id,x,z,w:2.34,d:1.23,c:turn?-s:c,s:turn?c:s};
        if(!clear(q,anchor))continue;
        if(!p)p=q;
        for(const [w,d] of [[4.1,2.68],[3.15,1.68]]){
          const candidate={...q,w,d};
          if(w>p.w&&clear(candidate,anchor)){p=candidate;break;}
        }
        if(p.w>4)break;
      }
      if(p)proposals.push(p);
    }
    for(const p of proposals.sort((a,b)=>b.w-a.w)){
      // Remember the positions already sampled on a confirmed parcel. A
      // lower planting belt can fit between the more widely spaced seats.
      context.openings?.push({p,anchor});
      if(!clear(p,anchor))continue;
      const school=kind!=='land',choice=rand();
      p.item=p.w>4?(choice<(school?.68:.45)?'arbour':'bower'):
        p.w>3?(choice<.61?'terrace':'island'):'border';
      p.seed=Math.floor(rand()*0xffffffff);
      plots.push(p);
      reserve(p,(school?10:8)+rand()*5);
    }
  }
  return plots;
}

// Keep all finishes on one opaque atlas. The white swatch is for beams
// and timber; individual leaves, flowers and the stone joints are painted.
const white=Array(4).fill([.97,.03]).flat();
function foliage(B,scene){
  if(!scene.getEngine().getRenderingCanvas())return;
  return paint(B,scene,'courtyard-canopy',512,512,c=>{
    const rand=seeded(3382);
    c.fillStyle='#fff';c.fillRect(0,0,512,512);
    for(let j=0;j<2;j++){
      c.fillStyle='#859587';c.fillRect(256*j,0,256,314);
      for(let i=0;i<3900;i++){
        const x=256*j+rand()*256,y=rand()*307,r=2+rand()*4;
        c.fillStyle=['#f0efcf','#a4adb1','#fff9ea','#949696','#7c7d76','#c8c8c2'][Math.floor(rand()*6)];
        c.beginPath();c.ellipse(x,y,r,r*.51,rand()*3.14,0,Math.PI*2);c.fill();
      }
      if(j)for(let i=0;i<265;i++){
        const x=264+rand()*237,y=8+rand()*294;
        c.fillStyle=['#ffd8ca','#faf5dd','#ffa788','#ffc579'][i%4];
        c.beginPath();c.arc(x,y,rand()*3.6+2,0,Math.PI*2);c.fill();
      }
    }
    c.fillStyle='#9d9a92';c.fillRect(0,320,512,153);
    for(let j=0;j<3;j++)for(let i=-1;i<6;i++){
      const x=i*90+(j%2)*45,y=321+j*50;
      c.fillStyle=['#ebeae6','#dad7cf','#dadada','#cfd1ca'][Math.floor(rand()*4)];
      c.fillRect(x,y,88,48);
      c.fillStyle='#fbfbef';c.fillRect(x,y,88,2);
    }
    for(let i=0;i<2500;i++){
      c.fillStyle=i%3?'#61544924':'#ffffff75';c.fillRect(rand()*512,323+rand()*148,2,1);
    }
  });
}

function build(kit,p){
  const {item,w,d,x,z,c,s,y}=p,rand=seeded(p.seed);
  const theta=Math.atan2(s,c),metal=0x4a504b;
  const wood=[0xb47a4c,0x9d6542,0xb38759,0x94613d][p.seed%4];
  const stone=[0xbdbbb8,0xd5c7ad,0xb2ada3][p.seed%3];
  const leaf=[0x82a552,0x58793e,0x728c45,0x5d8055,0x8d9848];
  const pt=(u,h,v)=>[x+c*u-s*v,y+h,z+s*u+c*v];
  const box=(u,h,v,a,b,e,color)=>kit.box(...pt(u,h,v),a,b,e,color,theta);
  const rect=(u,v,a,b,h)=>[pt(u-a,h,v-b),pt(u-a,h,v+b),pt(u+a,h,v+b),pt(u+a,h,v-b)];
  function pot(u,v,a,b,h){
    const low=rect(u,v,a,b,-.018),high=rect(u,v,a,b,h);
    const uv=[0,.09,1,.09,1,.36,0,.36];
    for(let j=0;j<4;j++){
      const k=(j+1)%4;
      kit.quad(low[j],low[k],high[k],high[j],stone,uv,[.53,.53,1,1]);
    }
    kit.quad(...high,0x584c3b);
    const cap=rect(u,v,a-.085,b-.085,h);
    for(let j=0;j<4;j++){
      const k=(j+1)%4;
      kit.quad(high[j],high[k],cap[k],cap[j],0xd8d3c7);
    }
  }
  // Faceted domes with a denser top silhouette than a plain hedge box.
  function shrub(u,v,h,r,b,height,flowers=false){
    const color=flowers?0xf3bbac:leaf[Math.floor(rand()*leaf.length)];
    const q=flowers?.5:0,uv=[q+.02,.42,q+.02,.98,q+.48,.98,q+.48,.42];
    function point(i,k,y){
      const a=i*Math.PI/3;
      return pt(u+k*r*Math.cos(a),h+y*height,v+k*b*Math.sin(a));
    }
    const middle=Array.from({length:6},(_,i)=>point(i,.88+.12*rand(),.46+rand()*.17));
    const shoulder=middle.map((_,i)=>point(i,.56+.105*Math.sin(i*4+u),.85+.052*Math.cos(i*2+v)));
    const top=point(0,0,1);
    for(let i=0;i<6;i++){
      const a=middle[i],b=middle[(i+1)%6];
      kit.quad(point(i,.77,0),a,b,point(i+1,.77,0),color,uv,[.41,1,.93,.45]);
      const l=shoulder[i],t=shoulder[(i+1)%6];
      kit.quad(a,l,t,b,color,uv,[.88,1.14,1.07,.91]);
      kit.quad(l,top,top,t,color,uv,[1,1.16,1.16,1.05]);
    }
  }
  function bench(u,v,a,facing){
    for(const sign of [-1,1]){
      box(u+sign*a*.72,.203,v,.135,.417,.49,metal);
      box(u+sign*a*.72,.598,v+facing*.25,.062,.44,.063,metal);
    }
    for(let i=-1;i<=1;i++)box(u,.437,v+.178*i,2*a,.071,.163,wood);
    for(let i=0;i<2;i++)box(u,.633+i*.159,v+.278*facing,2*a,.139,.058,wood);
  }
  const shade=item==='arbour',wide=item==='bower'||shade;
  if(wide){
    // Two wings of layered planting enclose a pair of slatted seats.
    for(const sign of [-1,1]){
      const u=sign*3.17;
      pot(u,0,.76,2.13,.295);
      for(let j=-2;j<=2;j++)shrub(u+.07*sign,j*.77,.28,.61,.51,j===0?1.26:.46+rand()*.54);
      for(const v of [-1.17,.84])shrub(u-.35*sign,v,.3,.30,.43,.38,true);
      bench(sign*1.055,shade?.93:1.25,.99,1);
    }
    if(shade){
      const frame=p.seed%2?0x745439:0x545c57;
      for(const i of [-1,1])for(const j of [-1,1]){
        box(i*2.21,1.26,j*1.36,.16,2.57,.16,frame);
        box(i*2.21,.125,j*1.36,.29,.285,.29,stone);
      }
      for(const j of [-1,1])box(0,2.41,j*1.36,5.22,.19,.14,frame);
      for(let i=-7;i<=7;i++)box(i*.34,2.57,0,.11,.15,3.48,wood);
      for(let j=-1;j<=1;j+=2){
        for(let i=-2;i<=2;i++)if(rand()>.21)
          shrub(i*.97,j*1.33,2.47,.77,.585,.33+rand()*.22);
        shrub(2.2*j,j*1.38,1.68,.31,.23,.96);
      }
    }else{
      pot(0,-1.51,2.18,.66,.235);
      for(let k=-3;k<=3;k++)shrub(k*.58,-1.54,.23,.47,.565,.37+rand()*.53,k%2===0);
      for(const sign of [-1,1]){
        box(sign*2.03,.686,-1.95,.10,1.39,.10,metal);
        for(let j=0;j<4;j++)box(sign*1.015,.903+j*.132,-1.95,2.03,.092,.085,wood);
      }
    }
  }else if(item==='island'){
    // Curved bed with a contrasting stone coping and copper-toned skirt.
    const ring=(i,r,h)=>pt((w-.2)*r*Math.cos(i*Math.PI/7),h,(d-.1)*r*Math.sin(i*Math.PI/7));
    for(let i=0;i<14;i++){
      const j=i+1;
      kit.quad(ring(i,1,-.01),ring(i,1,.355),ring(j,1,.355),ring(j,1,-.01),stone,
        [0,.09,0,.36,.34,.36,.34,.09],[.55,1,1,.55]);
      kit.quad(ring(i,1,.355),ring(i,.75,.36),ring(j,.75,.36),ring(j,1,.355),wood);
      kit.quad(ring(i,.75,.36),pt(0,.36,0),pt(0,.36,0),ring(j,.75,.36),0x4a4a38);
    }
    for(let i=-2;i<=2;i++)shrub(.8*i,0,.35,.56,.69,.89-.19*Math.abs(i));
    for(let i=-1;i<=1;i++)for(const j of [-1,1])shrub(i,j*.72,.345,.58,.35,.32,true);
  }else{
    const terrace=item==='terrace';
    pot(0,terrace?.53:0,w-.17,terrace?.82:d-.14,.255);
    for(let i=-3;i<=3;i++)shrub(i*(w-.65)/3,terrace?.54:0,.25,.449,.62,
      (terrace?.59:.295)+rand()*.19,i%3===0);
    if(terrace){
      bench(0,-.77,1.62,1);
      for(const j of [-1,1]){
        pot(j*2.42,-.82,.52,.54,.28);
        shrub(j*2.42,-.82,.26,.475,.46,.53);
      }
    }
  }
}

export function dressCommons(B,scene,data){
  if(!data)return [];
  let sites=data.commons;
  if(!sites)plotLayout(data,context=>{sites=commonsLayout(context);});
  if(!sites?.length)return [];
  const groups=new Map();
  for(const p of sites){
    const key=Math.floor(p.x/114)+','+Math.floor(p.z/114);
    if(!groups.has(key))groups.set(key,batch(B,scene,'courtyard-planting/'+key,white));
    build(groups.get(key),p);
  }
  const material=new B.StandardMaterial('courtyard-finishes',scene);
  material.diffuseTexture=foliage(B,scene)??null;
  material.specularColor.set(.04,.04,.032);
  material.backFaceCulling=false;
  return [...groups.values()].map(kit=>{
    const mesh=kit.finish({material,receive:false});
    mesh.metadata={mapKind:'courtyardPlanting',illustrative:true,ground:false};
    mesh.isVisible=false;
    return mesh;
  });
}
