import {batch,paint} from './street-kit.js';
import {isSlabEnd} from './district-frontage.js';

// Names come from the map. The position and size of the plaques are
// illustrative and do not assert that a particular entrance is here.
const key=(x,z)=>Math.round(x*10000)+','+Math.round(z*10000);
const edge=(a,b)=>a<b?a+'/'+b:b+'/'+a;
const named=f=>/^way\/\d+$/.test(f.id)&&f.source?.url==='https://www.openstreetmap.org/'+f.id;
function inside([x,z],ring){
  let hit=false;
  for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[u,v]=ring[i];
    if((b>z)!==(v>z)&&x<a+(u-a)*(z-b)/(v-b))hit=!hit;
  }
  return hit;
}

// Use the actual projected window heads, including estimated-height blocks
// without a floor count. Never place a plate over a missing or shared face.
function wallIndex(chunks){
  const walls=new Map(),windows=new Map();
  for(const {kind,positions:p} of chunks){
    if(!['apartment','building','commercial','windows'].includes(kind))continue;
    for(let i=0;i<p.length;i+=9){
      if(p[i]!==p[i+3]||p[i+2]!==p[i+5]||p[i+4]<=p[i+1]||p[i+4]!==p[i+7])continue;
      if(kind==='windows'){
        const x=p[i],z=p[i+2];
        const id=Math.round(x*10)+','+Math.round(z*10);
        if(!windows.has(id))windows.set(id,[]);
        windows.get(id).push({x,z,low:p[i+1],high:p[i+4]});
      }else{
        const id=edge(key(p[i],p[i+2]),key(p[i+6],p[i+8]));
        walls.set(id,walls.has(id)?null:{kind,height:p[i+4]});
      }
    }
  }
  return {walls,windows};
}

function faces(b,index,school){
  const plan=b.rings[0],out=[];
  const area=plan.slice(1).reduce((sum,[x,z],i)=>sum+plan[i][0]*z-plan[i][1]*x,0);
  const ring=area>0?plan:[...plan].reverse();
  for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1],[X,Z]=ring[i],w=Math.hypot(X-x,Z-z);
    const wall=index.walls.get(edge(key(x,z),key(X,Z)));
    if(w<(school?8:4)||wall?.kind!==b.kind||Math.abs(wall.height-b.height)>.001)continue;
    const c=(X-x)/w,s=(Z-z)/w;
    const u=w/(4*Math.max(1,Math.floor(w/3.2)));
    const left=x+c*u+s*.035,front=z+s*u-c*.035;
    const rows=(index.windows.get(Math.round(left*10)+','+Math.round(front*10))??[])
      .filter(o=>Math.hypot(o.x-left,o.z-front)<.001).sort((a,b)=>a.low-b.low);
    const bands=[];
    for(let k=1;k<rows.length;k++){
      const low=Math.max(school?2.91:3,rows[k-1].high+.28);
      const high=rows[k].low-.28;
      if(high-low<.66||high-low>2.5||high>b.height-.4)continue;
      bands.push({y:(low+high)/2,height:Math.min(school?.79:.84,high-low)});
    }
    if(!bands.length)continue;
    out.push({b,c,s,w,x:(x+X)/2,z:(z+Z)/2,bands});
  }
  return out.sort((a,b)=>b.w-a.w);
}

function plaques(data){
  const features=data.features??[],index=wallIndex(data.chunks??[]),items=[];
  const eligible=features.filter(f=>!f.entrances&&f.id!=='way/252997596'&&
    f.id!==data.report?.preservedLandmark?.id&&f.rings?.length===1);
  for(const f of eligible){
    if(!named(f))continue;
    if(f.kind==='apartment'&&/^[1-9]\d{0,2}$/.test(f.name)&&
      !(f.surveyCandidate?.conflicts??[]).some(c=>c!=='floorCount')){
      const walls=faces(f,index,false);
      if(!walls.length)continue;
      const ends=walls.filter(f=>isSlabEnd(f.b,f.w));
      const a=ends[0]??walls[0],b=walls.find(w=>w.c*a.c+w.s*a.s<-.75);
      for(const face of [a,b].filter(Boolean)){
        if(ends.includes(face)){
          items.push({...face,y:face.b.height*.79,height:1.23,end:true,text:f.name+'동',source:f.id});
          continue;
        }
        const tier=Math.round((face.bands.length-1)*.64);
        items.push({...face,...face.bands[tier],text:f.name+'동',source:f.id});
      }
    }
    if(f.kind==='school'&&/^[가-힣]{2,10}학교$/.test(f.name)){
      const matches=eligible.filter(b=>b.kind==='building'&&['yes','교육연구시설'].includes(b.use)&&
        b.rings[0].every(p=>inside(p,f.rings[0])));
      const face=matches.flatMap(b=>faces(b,index,true)).sort((a,b)=>b.w-a.w)[0];
      if(face)items.push({...face,...face.bands[0],text:f.name,source:f.id,school:true});
    }
  }
  return items;
}
function atlas(B,scene,tiles){
  if(!scene.getEngine().getRenderingCanvas())return;
  return paint(B,scene,'district-labels',1024,1024,ctx=>{
    for(const [text,tile] of tiles){
      const x=(tile%4)*256,y=(tile>>2)*64,school=text.endsWith('학교');
      ctx.fillStyle=school?'#255456':'#233f59';ctx.fillRect(x,y,256,64);
      ctx.fillStyle=school?'#dfbf79':'#90bfcb';ctx.fillRect(x+9,y+7,5,50);
      ctx.fillStyle='#f6f6ed';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold '+(school?41:53)+'px "Malgun Gothic", sans-serif';
      ctx.fillText(text,x+131,y+34,222);
    }
  });
}

export function dressLabels(B,scene,data){
  const items=plaques(data);
  if(!items.length)return [];
  const tiles=new Map([...new Set(items.map(p=>p.text))].slice(0,64).map((name,i)=>[name,i]));
  const blocks=new Map();
  for(const {x,y,z,c,s,b,height,text,source,school,end} of items){
    if(!tiles.has(text))continue;
    const cell=Math.floor(x/144)+','+Math.floor(z/144);
    if(!blocks.has(cell))blocks.set(cell,{kit:batch(B,scene,'district-labels/'+cell),labels:[]});
    const {kit,labels}=blocks.get(cell);
    const tile=tiles.get(text),u=(tile%4)/4+.003,v=1-(tile>>2)/16-.002;
    const r=school?2.55:end?Math.min(2.45,b.height*.082):1.35,d=school?.19:.378;
    const pt=(t,h,q)=>[x+c*t+s*q,y+h,z+s*t-c*q];
    const rect=q=>[pt(-r,-height/2,q),pt(-r,height/2,q),pt(r,height/2,q),pt(r,-height/2,q)];
    const front=rect(d),back=rect(.062);
    // Exterior viewer looks along +Z at a north wall, hence -X is right.
    kit.quad(...front,0xffffff,[u+.244,v-.058,u+.244,v,u,v,u,v-.058]);
    const uv=Array(4).fill([u+.001,v-.02]).flat();
    for(let i=0;i<4;i++){
      const k=(i+1)%4;
      kit.quad(front[i],front[k],back[k],back[i],0xb3bac1,uv);
    }
    labels.push({text,source,building:b.id});
  }
  const material=new B.StandardMaterial('district-labels',scene);
  material.diffuseTexture=atlas(B,scene,tiles)??null;
  material.specularColor.set(.03,.03,.03);
  material.backFaceCulling=false;
  return [...blocks.values()].map(({kit,labels})=>{
    const mesh=kit.finish({material});
    mesh.metadata={mapKind:'districtLabels',labels,placement:'schematic_not_surveyed'};
    return mesh;
  });
}
