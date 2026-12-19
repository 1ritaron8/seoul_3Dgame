import {batch,paint,seeded} from './street-kit.js';

// The source shell supplies only a glazed strip. Merchandise, fabric, lighting,
// bay divisions and graphic patterns are illustrative. No store, brand, entrance
// or accessible interior is inferred from an address or from the strip length.
const W=2048,H=1024;
const white=Array(4).fill([.125,.025]).flat();
function fascia(index){
  const u=.25+(index%3)*.25;
  return [u+.004,.007,u+.004,.056,u+.246,.056,u+.246,.007];
}
function tile(index,cloth=false){
  const x=index%4*512,h=cloth?96:256,y=cloth?768+(index>>2)*h:(index>>2)*h;
  const l=(x+8)/W,r=(x+504)/W,t=1-(y+8)/H,b=1-(y+h-8)/H;
  return [l,b,l,t,r,t,r,b];
}
const fabrics=['#842f27','#3f6855','#295579','#a86c2f','#e1c998','#497f84','#ad563a','#49465c'];
const metals=[0xbfa771,0x77918a,0x99b1bd,0xbd9163,0xb7a583,0xa0b8b7,0xb49072,0x8a8a9e];

function atlas(B,scene){
  if(!scene.getEngine().getRenderingCanvas())return;
  return paint(B,scene,'shop-window-dressing',W,H,c=>{
    const rand=seeded(1319);
    function rect(x,y,w,h,fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}
    function oval(x,y,r,h,a,fill){
      c.beginPath();c.ellipse(x,y,r,h,a,0,Math.PI*2);c.fillStyle=fill;c.fill();
    }
    function grad(x,y,X,Y,...colors){
      const g=c.createLinearGradient(x,y,X,Y);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
      return g;
    }
    function shelf(x,y,w){
      rect(x,y,w,16,grad(x,y,x,y+16,'#ffebba','#af8359','#1e1a1a','#17141222'));
      rect(x,y-1,w,2,'#fff9e1');
    }
    function pot(x,y,k){
      c.save();c.translate(x,y);c.scale(k,k);
      for(let i=-3;i<=3;i++){
        const a=i*.41+rand()*.2,len=15+rand()*14;
        oval(Math.sin(a)*len,-23-Math.cos(a)*len,6+rand()*4,len+4,a,
          ['#7f9245','#486440','#abb55d'][Math.floor(rand()*3)]);
      }
      rect(-14,-23,28,23,grad(-14,0,14,0,'#875b44','#f3ca91','#fff1d5','#92684e'));
      rect(-17,-26,34,5,'#ffefd1');c.restore();
    }
    function goods(x,y,w){
      const colors=['#d48944','#fbecbe','#e9b578','#c96952','#8ab3b3','#98b277','#f8dcc7'];
      for(let j=0;j<10;j++){
        const u=x+j*w/10,d=w/10-1.8,h=16+rand()*19;
        rect(u,y-h,d,h,colors[Math.floor(rand()*colors.length)]);
        rect(u,y-h,d,2,'#f9e5be');rect(u,y-.6*h,d,4,'#fffdf7ad');
        rect(u+d*.73,y-h,d*.27,h,'#2a131747');
      }
    }
    rect(0,0,W,H,'#fff');
    for(let i=0;i<12;i++){
      c.save();c.translate(i%4*512,(i>>2)*256);
      c.beginPath();c.rect(0,0,512,256);c.clip();
      const wood=i%3!==0;
      rect(0,0,512,256,grad(0,0,0,256,'#161f2c',wood?'#906849':'#829599','#403939'));
      for(let x=4;x<512;x+=24){
        rect(x,8,1,228,'#10182055');rect(x+2,8,1,220,'#ffffcc31');
      }
      for(let k=0;k<3;k++){
        const x=27+k*159,m=x+69,y=33+rand()*34;
        const lamp=c.createRadialGradient(m,y,2,m,y,132);
        lamp.addColorStop(0,'#fff3c8cf');lamp.addColorStop(.38,'#ffd09256');
        lamp.addColorStop(1,'#ffb24c00');rect(x-44,y-33,225,165,lamp);
        if(i%3===1){
          rect(m-1,1,3,y-5,'#303339');oval(m,y,20,15,0,'#a46d42');
          oval(m,y+8,20,6,0,'#fff7cc');
        }else{
          rect(x+8,23,123,11,'#ffdf9480');rect(x+11,24,117,5,'#fffce4');
        }
        const theme=i>=7?i-4:(i%4===3)?(k+(i>>2))%3:i%4;
        if(theme===0){
          rect(x,69,139,163,'#47342eab');
          for(const level of [110,162,214]){
            goods(x+5,level,131);shelf(x,level,139);
          }
        }else if(theme===1){
          rect(x+5,99,129,4,'#e3cda5');
          for(let j=0;j<6;j++){
            const u=x+11+j*19,t=125+rand()*58;
            rect(u+6,102,2,11,'#513634');
            rect(u,111,22,t-105,['#f6cea2','#8ca8bb','#78372b','#df8c61','#f0ded1'][(j+i+k)%5]);
            rect(u,111,4,t-105,'#34292949');
          }
          shelf(x,200,139);rect(x+4,211,131,30,'#b18964');
        }else if(theme===2){
          for(let j=0;j<3;j++){
            const z=210-(j===1?27:0);
            rect(x+j*47,z,43,55,'#d2ae87');
            pot(x+21+j*47,z,.83+rand()*.68);
          }
        }else if(theme===3||theme===6){
          // Deeper glass with a pendant and a slim timber ledge.
          rect(x,76,142,148,'#263845');
          rect(x+10,86,123,129,grad(0,86,0,215,'#668391','#192334'));
          rect(x,167,142,9,'#5d4738');rect(x,167,142,3,'#e2c093');
          rect(m-1,29,2,66,'#22313c');
          oval(m,103,18,14,0,theme===3?'#f3c78b':'#e1ece5');
          if(k!==1)pot(m+12,166,.67);
          for(const xx of [x+26,x+94]){
            rect(xx,193,38,7,'#c78e56');rect(xx+6,200,4,34,'#32281e');rect(xx+28,200,4,34,'#32281e');
          }
        }else if(theme===4){
          rect(x,66,144,184,'#192833');
          rect(x+7,74,130,158,'#516374');
          for(let j=0;j<3;j++){
            const yy=126+44*j;
            rect(x+12,yy-37,120,31,'#314451');rect(x+9,yy,126,4,'#99d9fe');
            for(let t=0;t<6;t++)rect(x+15+t*19,yy-27,15,28,['#c3d7ca','#828c74','#abb2ba'][j]);
          }
        }else{
          rect(x,78,144,138,'#baae95');
          rect(x+9,88,126,115,'#697b78');
          oval(m,129,29,29,0,'#d4b472');
          rect(x+3,161,138,42,'#424f57');
          if(k===1)pot(m+3,226,1.3);
        }
      }
      // Vary the amount of display obscured by a slatted shade.
      if(i===4||i===9||i===11){
        const h=i===4?108:80;
        rect(0,0,512,h,'#dfdacc');
        for(let y=3;y<h;y+=7)rect(0,y,512,3,'#8d918b');
        rect(0,h,512,5,'#635f5a');
      }
      rect(0,0,512,256,grad(0,0,0,256,'#101d36c5','#bce5ef47','#49758a31','#152b3945'));
      for(let x=0;x<512;x+=38){
        const h=rand()*62+12;
        rect(x,150-h,38,h,'#24475d3d');rect(x+4,154-h,5,h*.7,'#eef8ff21');
      }
      c.transform(1,0,-.38,1,0,0);
      for(const x of [102,171,393,540])rect(x,0,rand()*39+12,256,'#e9f9ff22');
      c.restore();
    }
    // Woven awning stripes and anonymous round ornaments, with no lettering.
    for(let i=0;i<8;i++){
      c.save();c.translate(i%4*512,768+(i>>2)*96);
      const ink=i===4?'#795237':'#fff3cd';
      rect(0,0,512,96,fabrics[i]);
      if(i===0)for(let x=14;x<500;x+=43)rect(x,0,14,96,'#fff7dd9e');
      else if(i===1||i===4){
        for(const y of [17,77])rect(0,y,512,2,ink);
        for(const x of [189,277])rect(x,47,46,2,ink);
        oval(256,48,19,19,0,ink);oval(256,48,13,13,0,fabrics[i]);
        for(const d of [-1,1])oval(256+d*4,48,3,8,d*.66,ink);
      }else if(i===2||i===5){
        rect(0,68,512,6,ink);rect(0,77,512,2,ink);
      }else for(let x=8;x<508;x+=24)rect(x,0,1.5,96,'#23192642');
      rect(0,0,512,96,grad(0,0,0,96,'#1420325c','#ffffff15','#101a2e50'));
      c.restore();
    }
    // Separate plain fascia panels above the fabric, with the last
    // atlas row's left quarter reserved for the solid trim swatch.
    for(let i=0;i<3;i++){
      const x=(i+1)*512;
      rect(x,960,512,64,['#253945','#d3c6b2','#52483b'][i]);
      rect(x,968,512,3,'#fffbdb6b');rect(x,1009,512,4,'#060f2066');
      if(i!==1)for(let j=0;j<7;j++)rect(x+212+13*j,982,5,16,'#f7e8c8');
      else for(let u=x+4;u<x+512;u+=16)rect(u,973,3,34,'#71644f52');
    }
  });
}

function dress(kit,wall,stats){
  const {w,h,i,pt,b}=wall;
  const n=Math.max(1,Math.round(w/4)),step=w/n,seed=(h+37*i)>>>0;
  const panel=(l,r,y,Y,d,D,color,uv,shade)=>
    kit.quad(pt(l,y,d),pt(l,Y,D),pt(r,Y,D),pt(r,y,d),color,uv,shade);
  const side=(x,y,Y,d,D,color,shade)=>
    kit.quad(pt(x,y,d),pt(x,Y,d),pt(x,Y,D),pt(x,y,D),color,white,shade);
  const first=Math.min(b.height,...wall.rows.keys());
  for(let j=0;j<n;j++){
    const l=j*step+.03,r=(j+1)*step-.03;
    const style=(seed+Math.floor(j/2)*3)%8,metal=metals[style];
    // Retain the distant display and leave the glazed base uninterrupted.
    // Keep the walking-height trim shallower than the player radius.
    const art=(seed+5*j+(j>>1))%12;
    panel(l,r,.37,2.43,.108,.108,0xffffff,tile(art),[.89,.98,.98,.89]);
    for(const [u,k] of [[l+.045,.045],[l+(r-l)*(style%2?.34:.5),.023],[r-.045,.045]]){
      side(u-k,.369,2.43,.107,.161,metal,.57);
      side(u+k,.369,2.43,.161,.107,metal,.7);
      panel(u-k,u+k,.369,2.43,.161,.161,metal,white,[.72,1,1,.72]);
    }
    panel(l,r,.284,.37,.164,.164,0x67584c);
    panel(l,r,.37,.37,.164,.105,0xd3cfc7);
    panel(l,r,2.29,2.33,.17,.17,metal);
    panel(l,r,2.39,2.43,.17,.17,0x3f4a4c);
    // A sloping livery follows the old sunshade. The older canopy still
    // supplies the deep underside and hem at this and more distant LODs.
    panel(l,r,2.57,2.91,.53,.274,0xffffff,tile(style,true));
    panel(l,r,2.91,2.91,.274,.058,metal);
    for(const x of [l,r]){
      kit.quad(pt(x,2.57,.058),pt(x,2.91,.058),pt(x,2.91,.274),pt(x,2.57,.53),metal,white,.65);
    }
    if(first>=3.86&&b.height>=4.1){
      panel(l,r,2.924,3.437,.196,.196,0xffffff,fascia(style));
      panel(l,r,3.437,3.437,.196,.012,metal);
      panel(l,r,2.924,2.924,.012,.196,metal,white,.6);
      for(const x of [l,r])side(x,2.924,3.437,.012,.196,metal,.7);
      stats.headers++;
    }
    stats.displays++;
  }
}

export function districtShopfronts(B,scene,fronts){
  const blocks=new Map();
  for(const wall of fronts){
    const {b,x,z,c,s,w}=wall;
    // streetBands already excludes the landmark, surveyed fronts and
    // unsupported / shared walls. Require a matching shopfront triangle.
    if(!wall.display||b.kind!=='commercial'||b.height<=3||w<3||b.entrances)continue;
    const cell=Math.floor((x+c*w/2)/96)+','+Math.floor((z+s*w/2)/96);
    if(!blocks.has(cell))blocks.set(cell,{
      kit:batch(B,scene,'shop-windows/'+cell,white),ids:new Set(),counts:{displays:0,headers:0},
    });
    const group=blocks.get(cell);
    group.ids.add(b.id);
    dress(group.kit,wall,group.counts);
  }
  if(!blocks.size)return [];
  const material=new B.StandardMaterial('glazed-displays',scene);
  material.backFaceCulling=false;
  material.specularColor.set(.035,.035,.035);
  material.diffuseTexture=atlas(B,scene)??null;
  material.emissiveColor.set(.51,.49,.46);
  material.diffuseColor.set(.55,.55,.55);
  return [...blocks.values()].map(({kit,ids,counts})=>{
    const mesh=kit.finish({material,receive:false});
    mesh.isVisible=false;
    mesh.metadata={mapKind:'districtShopfront',facadeStatus:'schematic_not_surveyed',
      // Match the projecting trim. The underlying display spans remain at distance.
      ground:false,range:74,ids:[...ids],counts};
    return mesh;
  });
}
