import { createWalker, CITIZEN_RADIUS, PLAYER_RADIUS } from './walker.js';

import { paint, seeded } from './street-kit.js';

// A single mipmapped sheet per scene. Each garment ring unwraps once,
// starting at the side seam. Front and back occupy different half widths.
// Keep the white swatch away from the tiles for untextured eyes and trims.
const panels={
  shell:[4,4,632,374], tailored:[4,388,632,374], sleeve:[644,4,376,374],
  trouser:[644,388,376,374], apron:[4,772,368,248], rib:[380,772,242,248],
  face:[632,772,240,248], hide:[880,772,136,152]
};
const wardrobe=new WeakMap();
function textile(B,scene){
  if(!scene.getEngine().getRenderingCanvas())return null;
  if(wardrobe.has(scene))return wardrobe.get(scene);
  const tex=paint(B,scene,'citizen-fabrics',1024,1024,ctx=>{
    const rand=seeded(74619);
    ctx.fillStyle='#fff';ctx.fillRect(0,0,1024,1024);
    // A paired ridge and trough suggest a pressed edge. All folds are
    // drawn once in rest space, so even fine fibres stay on the sleeve.
    function stroke(path,color,width,y=0){
      ctx.beginPath();ctx.moveTo(path[0],path[1]+y);
      for(let j=2;j<path.length;j+=2)ctx.lineTo(path[j],path[j+1]+y);
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
    }
    function seam(points){
      stroke(points,'#161e2637',5,1);stroke(points,'#0b13236e',1.4,1);
      stroke(points,'#ffffffc0',1.35,-.6);
    }
    function tuck(x,y,dx,dy,depth){
      const bend=dy*.35+depth*.53;
      const pts=[x,y,x+dx*.26,y+bend,x+dx*.68,y+.72*dy,x+dx,y+dy];
      const g=ctx.createLinearGradient(x,y,x+dx,y+dy);
      g.addColorStop(0,'#20263600');g.addColorStop(.21,'#20263636');
      g.addColorStop(.64,'#13172b19');g.addColorStop(1,'#20263600');
      stroke(pts,g,depth,depth*.44);stroke(pts,g,depth*.44,depth*.19);
      const glow=ctx.createLinearGradient(x,y,x+dx,y+dy);
      glow.addColorStop(0,'#ffffff00');glow.addColorStop(.4,'#ffffffa0');glow.addColorStop(1,'#ffffff00');
      stroke(pts,glow,depth*.42,-depth*.23);
    }
    for(const [name,[x,y,w,h]] of Object.entries(panels)){
      ctx.save();ctx.translate(x,y);
      ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
      const face=name==='face',shell=name==='shell',coat=shell||name==='tailored';
      const woven=coat||name==='trouser'||name==='apron'||name==='sleeve';
      ctx.fillStyle=face?'#fffaf5':name==='hide'?'#e7e4e0':'#e4e5e6';
      ctx.fillRect(0,0,w,h);
      if(woven){
        // Diagonal twill with alternating thread weights. Colour noise
        // stays low enough for a stable distant mipmap.
        for(let i=-h;i<w+h;i+=3)
          stroke([i,0,i+(shell?.35:.81)*h,h],i%2?'#33394b0f':'#ffffff69',1);
        for(let i=0;i<h;i+=3)stroke([0,i,w,i],'#3740520b',.86);
        for(const u of [2,w*.5,w-2]){
          stroke([u,0,u,h],'#19253235',4);
          stroke([u+2.8,0,u+2.8,h],'#ffffffba',1.2);
        }
        for(let side=0;side<2;side++){
          const left=w*side*.5;
          for(const sign of [1,-1]){
            const x=left+(sign<0?w*.5:0);
            for(let i=0;i<8;i++){
              const high=i<3;
              const v=coat?(high?.18+.059*i:.63+.061*(i-3)):
                name==='sleeve'?(high?.12+.12*i:.45+.097*(i-3)):.13+.106*i;
              tuck(x+sign*rand()*w*.09,h*v,sign*w*(.11+.14*rand()),
                (high?-1:1)*(8+rand()*37),5+rand()*11);
            }
          }
          seam([left,h-15,left+w*.5,h-15]);seam([left,h-19,left+w*.5,h-19]);
          if(coat){
            const center=left+w*.25;
            seam([left,114,left+51,90,center,side?82:76,left+w*.5-50,89,left+w*.5,114]);
            for(const s of [-1,1]){
              seam([center+s*125,20,center+s*106,70,center+s*110,121,center+s*140,175]);
              if(side===0){
                // Slanted welt pockets bracket the front fastening.
                const p=[center+s*82,249,center+s*45,330];
                stroke(p,'#151c2b82',9);stroke(p,'#fafafaae',2,-3);
                for(let k=0;k<16;k++)stroke([p[0]-s*k*2.3,p[1]+k*5,p[0]-s*k*2.3,p[1]+k*5+2],'#d4d8dd9b',1.4);
              }
            }
            if(!side){
              stroke([center,22,center,h],'#1520298c',9);
              for(let j=42;j<h;j+=4)stroke([center-2,j,center+2,j+1],'#d9e0e49a',1.7);
            }else if(!shell)seam([center,16,center,200,center+2,h]);
          }
        }
        if(name==='apron'){
          seam([24,117,26,207,159,207,161,117,24,117]);
          seam([31,124,155,124]);seam([103,118,103,207]);
        }
      }else if(name==='rib'){
        for(let i=0;i<w;i+=4)stroke([i,0,i,h],'#252f4040',1.6);
        for(let j=18;j<h;j+=52)seam([0,j,w,j]);
      }else if(face){
        // Frontal projection centred on the nose. Low-frequency colour
        // separates cheeks, orbital shadow, philtrum and jaw from cloth.
        const blush=(u,v,r,colour)=>{
          const g=ctx.createRadialGradient(u,v,0,u,v,r);
          g.addColorStop(0,colour);g.addColorStop(1,'#d2927800');
          ctx.fillStyle=g;ctx.fillRect(u-r,v-r,2*r,2*r);
        };
        for(const s of [-1,1]){
          blush(120+s*48,153,40,'#d864531b');
          blush(120+s*37,125,27,'#623f3b32');
          blush(120+s*19,167,11,'#914e3a1e');
          blush(120+s*66,189,48,'#6454582c');
        }
        blush(120,158,16,'#cb503322');blush(120,208,23,'#84625b24');
      }
      for(let n=0;n<w*h/21;n++){
        ctx.fillStyle=n%2?(face?'#75443222':'#1c1d2c20'):'#ffffff94';
        ctx.fillRect(w*rand(),h*rand(),.55+rand()*1.5,.7+rand()*.85);
      }
      ctx.restore();
    }
  });
  wardrobe.set(scene,tex);
  return tex;
}

// Keep the seven articulated parts. Duplicate the fabric seam for UVs only
// and reunite its normals before upload, so it doesn't catch a false rim.
function tailor(B,scene,material,skin) {
  let positions=[],indices=[],colors=[],uvs=[],seams=[];
  const cheeks=[];
  function uv(tile,u,v){
    if(!tile){uvs.push(.932,.045);return;}
    const [x,y,w,h]=panels[tile];
    uvs.push((x+5+Math.max(0,Math.min(1,u))*(w-10))/1024,
      1-(y+5+Math.max(0,Math.min(1,v))*(h-10))/1024);
  }
  function form(color,rows,n=10,shape,angles,fabric){
    const base=positions.length/3,c=B.Color3.FromHexString(color);
    const stride=fabric?n+1:n;
    const low=rows[0][0],span=rows.at(-1)[0]-low;
    for(let j=0;j<rows.length;j++){
      const [y,w,d,z=0,x=0,tone=1]=rows[j];
      const start=base+j*stride;
      for(let k=0;k<stride;k++){
        const a=angles?angles[k]:(k%n)*2*Math.PI/n,cos=Math.cos(a),sin=Math.sin(a);
        const v={x:x+w*cos,y,z:z+d*sin,tone};
        if(shape)shape(v,cos,sin,j);
        if(v.soft)cheeks.push(positions.length,v.soft);
        positions.push(v.x,v.y,v.z);
        const rgb=v.rgb;
        const dye=fabric?1.075:1;
        const t=v.tone*dye;
        colors.push(c.r*t*(rgb?.[0]??1),c.g*t*(rgb?.[1]??1),c.b*t*(rgb?.[2]??1),1);
        if(fabric)uv(fabric,k/n,1-(y-low)/span);
        else if(color===skin&&low>=1.5)uv('face',.5+v.x/.2,(1.749-v.y)/.254);
        else uv(null);
        if(k===n)continue;
        const i=start+k,next=start+(fabric?k+1:(k+1)%n);
        if(j)indices.push(i-stride,next-stride,i,i,next-stride,next);
        if(!fabric&&k>0&&k<n-1){
          if(!j)indices.push(start,next,i);
          if(j===rows.length-1)indices.push(start,i,next);
        }
      }
      if(fabric)seams.push(start*3,(start+n)*3);
    }
    // Do not average the horizontal end caps into the shoulder or cuff.
    if(fabric)for(const top of [false,true]){
      const start=base+(top?rows.length-1:0)*stride,end=positions.length/3;
      for(let k=0;k<n;k++){
        const src=(start+k)*3;
        positions.push(positions[src],positions[src+1],positions[src+2]);
        const edge=top?(fabric==='sleeve'?.98:.87):.58;
        colors.push(c.r*edge,c.g*edge,c.b*edge,1);
        uv(null);
        if(k&&k<n-1){
          if(top)indices.push(end,end+k,end+k+1);
          else indices.push(end,end+k+1,end+k);
        }
      }
    }
  }
  const garment=(tile,color,rows,n,shape)=>form(color,rows,n,shape,null,tile);
  function oval(c,x,y,z,w,h,d,n=8,tilt=0){
    form(c,[[-.97,.23,.76],[-.63,.8,.92],[0,1,1],[.7,.76,1],[.97,.22,.95]]
      .map(([f,r,t])=>[y+h*f,w*r,d*r,z,x,t]),n,tilt?(v,u)=>{v.y+=u*tilt}:null);
  }
  // Contiguous, front-facing strips. Each column follows the curved skin.
  function strip(columns,rows,point){
    const width=columns.length;
    for(let row=0;row<rows;row++)for(let col=0;col<width;col++){
      const i=positions.length/3;
      const [x,y,z,color,tone=1]=point(columns[col],row,i*3);
      const c=B.Color3.FromHexString(color);
      positions.push(x,y,z);
      colors.push(c.r*tone,c.g*tone,c.b*tone,1);
      uv(null);
      if(row&&col)indices.push(i-width-1,i-1,i-width,i-width,i-1,i);
    }
  }
  function group(name,parent,x=0,y=0,z=0){
    const mesh=new B.Mesh(name,scene),data=new B.VertexData();
    data.positions=positions;data.indices=indices;data.colors=colors;data.uvs=uvs;data.normals=[];
    B.VertexData.ComputeNormals(positions,indices,data.normals);
    const normals=data.normals;
    for(let i=0;i<seams.length;i+=2){
      const a=seams[i],b=seams[i+1];
      const x=normals[a]+normals[b],y=normals[a+1]+normals[b+1],z=normals[a+2]+normals[b+2];
      const inv=1/(Math.hypot(x,y,z)||1);
      normals[a]=normals[b]=x*inv;normals[a+1]=normals[b+1]=y*inv;normals[a+2]=normals[b+2]=z*inv;
    }
    // Broaden the highlight across the cheek. The bridge, nostrils,
    // eyelids, lips and hair keep their own normals when the head moves.
    for(let j=0;j<cheeks.length;j+=2){
      const i=cheeks[j],weight=cheeks[j+1];
      const x=normals[i]+weight*positions[i]*15;
      const y=normals[i+1]+weight*(positions[i+1]-1.606)*3;
      const z=normals[i+2]+weight*positions[i+2]*10;
      const scale=1/Math.hypot(x,y,z);
      normals[i]=x*scale;normals[i+1]=y*scale;normals[i+2]=z*scale;
    }
    cheeks.length=0;
    data.applyToMesh(mesh);mesh.parent=parent;mesh.position.set(x,y,z);
    mesh.material=material;mesh.isPickable=false;mesh.receiveShadows=true;
    positions=[];indices=[];colors=[];uvs=[];seams=[];
    return mesh;
  }
  return {form,oval,strip,garment,group,offset:()=>positions.length};
}

// Estimated adult proportions. Keep the original overall width and height
// of the first walker for the close-quarters route beside the storefronts.
function portrait({form,oval},skin,hair,cap,tied,bob,variant){
  const jaw=tied ? .9 : bob ? .95 : cap ? 1.035 : variant===5 ? 1 : .975;
  const width=cap ? 1.015 : variant===5 ? .975 : 1;
  const height=cap ? .002 : bob ? .004 : variant===5 ? -.002 : 0;
  const nose=tied||bob ? .87 : cap ? 1.02 : variant===5 ? 1.07 : .96;
  // The centre of each section describes the bridge and tip. Adjacent
  // samples continue across the nostrils and into the cheeks on one skin.
  // y, half-width, depth, Z offset, centre projection, alar projection
  const profile=[
    [1.51,.021*jaw,.032,.058],[1.519,.04*jaw,.054,.047],
    [1.534,.057*jaw,.073,.029],[1.546,.064*jaw,.081,.018],
    [1.555,.069*jaw,.085,.017],[1.57,.073,.092,.011,.0015],
    [1.578,.074,.095,.009,.004,.001],[1.582,.075,.096,.008,.012,.006],
    [1.586,.076,.097,.007,.017,.008],[1.59,.077,.098,.006,.019,.007],
    [1.596,.079,.098,.006,.014,.003],[1.605,.08,.098,.005,.011],
    [1.613,.08,.096,.005,.009],[1.621,.079,.094,.005,.007],
    [1.637,.08,.1,.003,.002],[1.659,.08,.103,0],
    [1.69,.077,.094,-.006],[1.717,.064,.08,-.012],[1.738,.031,.039,-.016]
  ];
  const contour=profile.map(([y,w,d,z])=>[y,w,d,z]);
  // Most of the available samples are on the bridge, cheeks and eye sockets.
  // The back of the skull sits under the hair. Pigments are baked once in
  // head coordinates so the cheek flush stays put during a glance or nod.
  const angles=[0,28,49,59,66,72,77,82,86,90,94,98,103,108,114,121,131,152,
    180,198,216,234,252,270,288,306,324,342].map(a=>a*Math.PI/180);
  const older=variant===5,stubble=tied||bob ? 0 : older ? .85 : cap ? .64 : .32;
  form(skin,contour,angles.length,(v,u,f,j)=>{
    v.x*=width;
    const front=Math.max(0,f),side=1-front;
    if(j<5){
      // Let the lower jaw sweep up toward the ear. Avoid a hard ridge
      // where the lower lip meets the chin.
      v.y+=(height+side*(cap ? .019 : .022))*(1-j/5);
      v.tone*=[.68,.91,1,.94,.99][j];
      v.z+=front**4*[0,.0006,.002,-.0008,0][j];
      v.z-=side*[.004,.007,.007,.005,.002][j];
    }
    if(j>15)v.tone*=[.89,.81,.76][j-16];
    if(f<.15)return;
    const x=Math.abs(v.x);
    const bell=(centre,radius)=>Math.exp(-(((x-centre)/radius)**2));
    const [, , , ,bridge=0,wing=0]=profile[j];
    const ridge=bell(0,j>10 ? .013:.0105),alar=bell(.011,.0054);
    v.z+=nose*(bridge*ridge+wing*alar);
    // Small troughs either side of the nose, a philtrum above the lip
    // and a hint of the fold that descends from nostril to mouth.
    if(j===7)v.tone-=.48*alar+.19*ridge;
    if(j===6)v.tone-=.18*bell(0,.017);
    if(j===5){
      v.z+=.001*bell(.006,.004)-.0006*ridge;
      v.tone-=.12*bell(0,.005);
    }
    const fold=j>=4&&j<=8 ? bell(.018+(8-j)*.002,.005) : 0;
    v.z-=fold*(older ? .0018:.0009);
    v.tone-=fold*(older ? .13:.061);
    const socket=bell(.032,.018);
    const cheek=bell(.045,.024)*Math.exp(-(((v.y-1.592)/.018)**2));
    v.z+=cheek*(tied||bob ? .004 : .003);
    if(j===12||j===13){
      v.tone-=socket*(j===12 ? (older ? .16:.1) : .15);
      v.z-=.0027*socket;
    }
    if(j===14)v.tone-=.065*socket;
    v.soft=1.55*bell(.045,.025)*Math.exp(-(((v.y-1.602)/.037)**2));
    const warm=cheek+.72*ridge*Math.exp(-(((v.y-1.59)/.009)**2));
    const cool=socket*Math.exp(-(((v.y-1.609)/.007)**2));
    const beard=stubble*front*(j<4?1:j===4 ? 1-bell(0,.027) : j===5 ? .71*bell(0,.038) : 0);
    // Cooler jaw, rose in cheek and nose, warmer forehead under hair.
    const tan=j>13 ? front*.042 : 0;
    v.rgb=[1+.05*warm-.125*beard-.052*cool,
      1-.065*warm-.052*beard-.087*cool-tan,
      1-.045*warm+.053*beard+.025*cool-1.48*tan];
  },angles);
  for(const s of [-1,1]){
    // Roll the outer rim over the darker concha. The lobe blends into
    // the jaw instead of attaching a second disc to the side of the head.
    form(skin,[
      [1.562,.004,.006,.003,.084*s,.81],[1.569,.008,.011,.003,.085*s],
      [1.578,.009,.013,0,.085*s],[1.595,.011,.017,-.004,.085*s],
      [1.608,.012,.018,-.007,.085*s],[1.62,.01,.015,-.008,.085*s],
      [1.625,.006,.008,-.008,.084*s,.96]
    ],8,(v,u,f,j)=>{
      const hollow=j>=2&&j<=4 ? Math.max(0,s*u)**4 : 0;
      v.x-=s*.004*hollow;
      v.tone*=1-.37*hollow-.12*Math.max(0,f);
      v.rgb=[1.04,.91-.12*hollow,.92-.07*hollow];
    });
    if(!bob)form(hair,[[1.596,.003,.006,.028,s*.081,.77],[1.611,.005,.012,.029,s*.082,.96],
      [1.633,.007,.023,.033,s*.078],[1.669,.009,.035,.034,s*.073,.9]],7);
  }
  // Sweep the hairline up above the forehead and down behind each ear.
  form(hair,[[1.607,.08,.092,-.012,0,.62],[1.626,.089,.106,-.011],
    [1.677,.092,.115,-.009],[1.718,.083,.103,-.01,0,1.13],
    [1.745,.058,.077,-.012,0,1.27],[1.755,.028,.041,-.015]],22,(v,u,f,j)=>{
    const front=Math.max(0,f);
    if(j<3){
      const part=variant%2 ? -.39 : .36;
      const fringe=front**3*(.061+.011*Math.cos(5*(u-part))+.004*Math.sin(14*u+variant));
      const cut=.019*Math.abs(u)+.077*Math.min(0,f)+fringe;
      v.y+=cut*[1,.97,.29][j];v.z+=front*(cap ? -.003 : .014);
      if(j===1)v.tone*=.81;
    }
    if(cap&&j>1){v.z*=.89;v.x*=.90;}
    const sheen=Math.sin(17*u+f*4+j*.38);
    v.tone*=1.06+.18*sheen;
    if(!cap)v.x+=front*.004*sheen;
  });
  if(cap){
    const textile=variant===6?'#45404a':'#213a41';
    form(textile,[[1.649,.099,.115,-.003,0,.65],[1.67,.101,.118,-.002],
      [1.716,.092,.107,-.008],[1.753,.07,.085,-.011,0,1.12],
      [1.773,.036,.049,-.011],[1.779,.01,.014,-.01]],16,(v,u,f,j)=>{
      v.y+=.008*f;
      const seam=Math.abs(u*f)<.001;
      const fold=Math.sin(15*u-1.8*j);
      v.z+=.0018*f*fold;
      v.tone*=(seam ? .73:.96)+.21*Math.abs(u)+.054*fold;
    });
    form(textile,[[1.656,.098,.064,.109,0,.61],[1.664,.1,.066,.109,0,1.12]],16,
      (v,u,f)=>{v.y-=u*u*.013+f*.007});
    oval('#729096',0,1.699,.108,.015,.005,.003,6,.001);
  }else if(tied){
    form(hair,[[1.348,.017,.016,-.169],[1.416,.039,.035,-.175],
      [1.5,.045,.038,-.166],[1.588,.034,.044,-.153],[1.63,.026,.031,-.124]],12);
    oval('#473836',0,1.611,-.132,.032,.009,.032);
  }else if(bob){
    for(const s of [-1,1])form(hair,[[1.44,.012,.036,-.028,.083*s,.75],
      [1.49,.026,.073,-.027,.083*s],[1.595,.021,.093,-.028,.077*s],
      [1.68,.024,.089,-.021,.065*s,1.1],[1.717,.02,.064,-.02,.053*s]],10);
    oval(hair,0,1.551,-.083,.092,.116,.042);
  }else{
    // Sweep progressively narrower tips over the forehead, using the
    // same vertex budget as the old rounded tufts.
    const sweep=variant%2 ? -1 : 1;
    for(let k=0;k<6;k++){
      const x=(k-2.5)*.022*sweep,z=.109-.0043*(k-2.5)**2;
      const tip=1.658+.006*Math.sin(k*3+variant)+.003*k;
      const dx=sweep*(k<4 ? .014:-.012);
      form(hair,[
        [tip,.002,.002,z-.004,x-dx,.86],
        [tip+.014,.011,.007,z-.003,x-dx*.72,.96],
        [1.698,.018,.013,z-.008,x,1.31],
        [1.718,.019,.013,z-.026,x+dx,1.48],
        [1.733,.011,.012,z-.054,x+dx,1.14]
      ],6,(v,u,f,j)=>{v.tone*=1+.18*Math.sin(5*u+.45*j+k);});
    }
  }
}

// Keep the coloured iris inside a single continuous pair of lids. Closing
// the eye folds the visible iris into the lash line, without separate discs
// protruding through the skin. Distances and timing are artistic estimates.
function features({strip},skin,hair,slim,cap,senior,variant){
  const weights=[];
  const eyeX=slim ? .032 : .031,eyeY=1.619+(variant===3 ? .001 : 0);
  const rim=slim?'#bc826f':'#ac7866',lip=slim?'#c67d76':senior?'#a56758':'#b97162';
  const brow=senior?hair:slim?'#4c342b':'#43322b';
  const radius=slim ? .0155 : .015;
  const tilt=senior ? -.001 : slim ? .00145 : .00065;
  for(const s of [-1,1]){
    const columns=[-1,-.79,-.53,-.42,-.37,-.2,0,.2,.37,.42,.53,.79,1];
    strip(columns,10,(u,j,i)=>{
      const t=u*s,a=Math.abs(t),arc=1-t*t;
      const w=Math.sqrt(arc),x=s*eyeX+u*radius;
      const base=eyeY+tilt*t+s*.00023*arc,closed=-.0017*w;
      const lo=-(senior ? .0028 : .0036)*w,hi=(slim ? .0052 : .0044)*w;
      const pupil=a<=.2,iris=a<=.42;
      const eye=pupil?'#1d191a':iris?(a>.37?'#352321':'#734c33'):(t<-.79?'#cc9580':'#e0d8ce');
      const glint=u===-.2&&j===4;
      const h=[-.010,lo-.001,lo,lo*.63,.0017*w,hi,hi+.0009,hi+.0027,hi+.0047,.012][j];
      const y=base+h;
      const z=.096-.0071*t-.0035*t*t+
        [-.0008,.0002,.0003,.0004,.0005,.0002,.00055,.0002,0,-.002][j]+.0011*arc;
      const color=[skin,rim,eye,eye,glint?'#f6e8d2':eye,'#382627','#6e4638',skin,rim,skin][j];
      const tone=[.9,1.04,.83,1.02,.97,1.04,1,.99,senior ? .75:.85,.97][j];
      const track=j>=2&&j<=5?Math.min(1,arc*1.32):0;
      const blink=[0,closed-lo,closed-lo,closed-h,closed-h,closed-hi,
        closed-hi,closed-hi,(closed-hi)*.64,0][j];
      weights.push({i,blink,track,slope:-s*(.0071+.007*t)/radius,
        smile:(j>0&&j<9 ? .00165 : 0)*(.5+.5*t),brow:0});
      return [x,y,z,color,tone];
    });
    const sweep=[-1,-.87,-.59,-.32,0,.27,.56,.78,1];
    strip(sweep,3,(u,j,i)=>{
      const t=s*u,k=1-t*t;
      const x=s*(eyeX+.002)+.022*u;
      const thick=(slim ? .002 : .00255)*Math.sqrt(k)*(1-.32*t);
      const y=1.635+(cap ? -.001 : .0005)+.0017*t-.0046*t*t+.00056*s*k+(j-1)*thick;
      const z=.0985-.012*t-.0042*t*t+(j===1 ? .0006 : 0);
      weights.push({i,blink:-.00035*k,track:0,slope:0,smile:0,brow:(1-.37*t)*(1+s*.12)});
      return [x,y,z,brow,[1.32,.94,1.62][j]*(1+.16*t*t+.1*Math.cos(11*t))];
    });
  }
  // The lip seam follows a shallow cupid's bow. The corners move farther
  // than the middle and open the contour slightly as the cheeks rise.
  strip([-1,-.9,-.7,-.5,-.32,-.18,0,.18,.32,.5,.7,.9,1],7,(u,j,i)=>{
    const k=1-u*u,w=Math.sqrt(k),a=Math.abs(u);
    const bow=Math.exp(-((a-.29)**2)/.046);
    const x=u*(slim ? .022 : .0235);
    const y=1.555+(slim ? .0018 : senior ? -.001 : .0005)*a*a+
      w*[-.0058,-.0035,-.00085,0,.00085,.003+.0012*bow,.005+.0014*bow][j];
    const z=.1045-(slim ? .0085 : .0073)*u*u+w*[.0003,.0028,.0022,.0017,.0024,.0026,.0008][j];
    const color=[skin,lip,'#aa645c','#5b3630','#965049',lip,skin][j];
    weights.push({i,blink:0,track:0,slope:0,brow:0,
      smile:.0078*u*u+.00036*u,widen:.00195*u});
    return [x,y,z,color,[.82,1.13,.97,.96,1,.92,.97][j]*(1-.21*a*a)];
  });
  return weights;
}

function smooth(t){
  const x=Math.max(0,Math.min(1,t));
  return x*x*(3-2*x);
}

// Local time is independent of stride. A passing glance leads the head,
// settles briefly, then returns to the path, independent of the camera.
function expression(out,seconds,seed,greeting=0,look=0,nod=0){
  const t=seconds+seed*17;
  const blinkCycle=8.35+seed*2.1;
  const phase=t%blinkCycle;
  const blinkTime=phase<(3.25+seed*.93)?phase:phase-(3.25+seed*.93);
  out.blink=smooth(blinkTime/.072)*(1-smooth((blinkTime-.095)/.125));
  const interval=3.9+seed*1.6,glance=t%interval;
  const direction=Math.sin(Math.floor(t/interval)*2.17+seed*7.5);
  const shift=direction*smooth(glance/.12)*(1-smooth((glance-1.14)/.16));
  const follow=direction*smooth((glance-.055)/.37)*(1-smooth((glance-1.05)/.57));
  const ease=Math.sin(t*.92+seed*2);
  out.smile=Math.max(-.12,Math.min(.87,.12+.21*ease+.22*Math.sin(.48*t)+.65*greeting));
  out.brow=.0011*Math.cos(1.7*t)+.00155*Math.abs(follow)+.00125*greeting;
  out.gaze=.0022*Math.max(-1,Math.min(1,look+shift*(1-.8*greeting)+.095*Math.sin(4.4*t)));
  out.yaw=.19*look+(.132*follow+.019*Math.sin(t*1.43))*(1-.8*greeting);
  out.pitch=.022+.024*Math.cos(t*1.81)+.014*Math.abs(follow)+.1*nod;
  return out;
}

function faceAnimator(body,start,weights,name,variant){
  let hash=variant+1;
  for(const letter of name)hash=(hash*31+letter.charCodeAt(0))%997;
  const seed=(hash*373%997)/997,pose={};
  const engine=body.getScene().getEngine();
  let positions,normals,rest,restNormals,last=-Infinity;
  function headData(kind){
    const data=Float32Array.from(body.getVerticesData(kind));
    body.setVerticesData(kind,data,true);
    return data.subarray(start);
  }
  // Update just the tail of the two buffers. The typed arrays on the mesh
  // are kept in sync for context recovery and CPU reads of the geometry.
  function upload(kind,data){
    engine.updateDynamicVertexBuffer(body.getVertexBuffer(kind).getBuffer(),data,start*4);
  }
  return function express(seconds,distanceSquared,greeting=0,look=0,nod=0){
    if(distanceSquared>=100){
      if(last===-Infinity)return;
      last=-Infinity;
      positions.set(rest);normals.set(restNormals);
    }else{
      if(Math.abs(seconds-last)<(distanceSquared>25 ? 1/15 : 1/30)-1e-6)return;
      last=seconds;
      if(!positions){
        positions=headData('position');normals=headData('normal');
        rest=positions.slice();restNormals=normals.slice();
      }
      const {blink,smile,brow,gaze,yaw,pitch}=expression(pose,seconds,seed,greeting,look,nod);
      const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
      // Reset local features each sample, then turn the whole head around
      // the upper neck. All attached hair, hats and ears follow the pivot.
      positions.set(rest);
      for(const w of weights){
        const i=w.i-start,dx=gaze*w.track;
        positions[i]+=dx+smile*(w.widen||0);
        positions[i+1]+=blink*w.blink+brow*w.brow+smile*w.smile;
        positions[i+2]+=dx*w.slope;
      }
      for(let i=0;i<positions.length;i+=3){
        const x=positions[i],y=positions[i+1]-1.536,z=positions[i+2]+.012;
        const forward=sp*y+cp*z;
        positions[i]=cy*x+sy*forward;
        positions[i+1]=1.536+cp*y-sp*z;
        positions[i+2]=cy*forward-sy*x-.012;
        const nx=restNormals[i],ny=restNormals[i+1],nz=restNormals[i+2];
        const nf=sp*ny+cp*nz;
        normals[i]=cy*nx+sy*nf;
        normals[i+1]=cp*ny-sp*nz;
        normals[i+2]=cy*nf-sy*nx;
      }
    }
    upload('position',positions);upload('normal',normals);
    if(last!==-Infinity)return pose;
  };
}

// All people are original procedural designs. The six district variants are
// stable across pool reuse. Store employees retain a separate apron palette.
export function createCharacter(B,scene,name,skin='#d9a782',coat='#526c7d',variant=0){
  const material=new B.StandardMaterial(name+'-matte',scene);
  material.diffuseColor=B.Color3.White();material.specularColor=new B.Color3(.034,.03,.026);
  material.specularPower=12;
  material.diffuseTexture=textile(B,scene);
  const rig=tailor(B,scene,material,skin),{form,oval,garment,group}=rig;
  const root=new B.TransformNode(name,scene);
  const staff=name.startsWith('counter-'),courier=name==='citizen-1',commuter=name==='citizen-3';
  const bob=variant===4||name==='salon-guest',tied=name==='citizen-2'&&!bob;
  const cap=courier&&variant!==3||name==='counter-toast';
  const senior=variant===5,slim=tied||bob;
  const hair=senior?'#695f56':slim?'#392825':variant===1?'#302623':'#201c20';
  const pants=senior?'#464340':slim?'#493e37':variant===3?'#38373b':'#283649';
  const trim=courier?'#293e40':slim?'#69523d':'#242931';
  const jersey=courier?'#cad5cf':senior?'#b2babb':'#e5dfcf';
  const width=slim ? .864:senior ? .964:1;
  const sleeveX=.199*width,hipX=slim ? .088:.094;
  const hem=bob ? .861:courier ? .883:.899;
  const cloth=(v,u,f,j)=>{
    v.x*=width;
    const wrinkle=Math.sin(13*u+j*.84+f+variant*.63);
    v.tone*=1-.095*wrinkle*wrinkle-.13*(1-Math.abs(f));
    // The underarms and the folded waist absorb more light than the chest.
    const side=Math.abs(u);
    v.tone*=1-.19*side**4*Math.exp(-(((v.y-1.249)/.121)**2));
    const gathers=Math.sin(21*u+variant+.41*j)*Math.max(0,1-Math.abs(v.y-1.015)/.19);
    v.z+=(wrinkle*.004+gathers*.008)*f;
    v.x+=.004*u*gathers;
    if(j>4&&j<8)v.y+=.011*Math.sin(4*u+j*.6+variant);
  };
  garment('trouser',pants,[[.818,.05,.054,-.007,0,.68],[.844,.15,.094,-.011,0,.82],[.87,.173,.111,-.011,0,.88],
    [.924,.168,.114,-.01],[.988,.161,.11]],14,cloth);
  // Interleaved light/dark rings give hems and seams depth. A longer coat
  // flares at the hips, the regular windbreaker gathers at the waist.
  garment(commuter||bob||senior?'tailored':'shell',coat,[
    [hem,.188,.126,0,0,.62],[hem+.014,.196,.133,0,0,.83],
    [hem+.026,.196,.135,0,0,.78],[hem+.034,.194,.13,-.003,0,.95],
    [hem+.056,.201,.138,-.002,0,1.08],[1.006,.186,.119,-.003,0,.91],
    [1.034,.188,.13],[1.053,.184,.123,-.003,0,.93],
    [1.158,slim ? .182:.197,.135,0,0,.94],[1.265,.205,.136,.008],
    [1.323,.204,.123],[1.37,.203,.113,-.005,0,1.04],
    [1.404,.172,.102,-.011,0,1.12],[1.435,.116,.096,-.012,0,1.04],[1.437,.081,.076,-.014,0,.81]
  ],16,(v,u,f,j)=>{
    cloth(v,u,f,j);
    if(j>=10)v.y-=.019*u*u;
    if(j<5){v.x*=bob?1.23:1.055;v.z*=bob?1.18:1.11;}
  });
  form(skin,[[1.398,.069,.068,0,0,.68],[1.453,.056,.058,0,0,.86],
    [1.47,.052,.054,-.002,0,.98],[1.501,.05,.053,-.006,0,.84],
    [1.524,.054,.056,-.009,0,.64],[1.57,.05,.052,-.012,0,.6]],12,(v,u,f,j)=>{
      const tendon=Math.cos(8*u+j*.52)*Math.max(0,f);
      v.z+=.0023*tendon;v.tone*=1+tendon*.065;v.rgb=[1.012,.985,.974];
    });
  garment('rib',jersey,[[1.366,.099,.085,0,0,.68],[1.421,.089,.089,0,0,.95],
    [1.45,.086,.089,-.003,0,1.04],[1.457,.064,.074,-.002,0,.72]],14);
  // Trace the chest contour, so the zip or open front touches the fabric.
  if(!staff){
    const lapel=commuter||bob;
    form(lapel?jersey:trim,[[hem+.02,.009,.014,bob ? .152 : .144],[.97,.008,.013,.149],
      [1.05,.008,.012,.128],[1.157,.011,.014,.133],[1.266,lapel ? .031:.009,.019,.139],
      [1.342,lapel ? .051:.01,.017,.12],[1.386,lapel ? .071:.01,.017,.098],[1.429,lapel ? .052 : .01,.013,.087]],8);
    if(!lapel){
      oval('#bac1c6',0,1.327,.149,.007,.016,.005,6);
      garment('rib',coat,[[1.366,.122,.109,-.017,0,.72],[1.422,.106,.114,-.016],
        [1.46,.098,.105,-.016,0,1.11],[1.464,.083,.095,-.016,0,.82]],12);
    }
    for(const s of [-1,1]){
      form(trim,[[hem+.065,.008,.014,.133,s*.092*width,0.71],
        [1.004,.009,.011,.098,s*.114*width],[1.069,.008,.009,.088,s*.134*width]],6);
      if(lapel)form(coat,[[1.218,.009,.008,.145,s*.025,0.72],[1.337,.014,.019,.115,s*.057],
        [1.366,.034,.022,.092,s*.081,1.18],[1.429,.026,.022,.059,s*.084]],7);
    }
    if(courier){
      form(trim,[[1.251,.044,.014,.126,.106,.81],[1.3,.044,.014,.119,.106]],8,
        (v,u)=>{v.z-=u*.017});
      form('#bbc3bd',[[1.274,.027,.005,.14,.106],[1.284,.027,.005,.138,.106]],6,
        (v,u)=>{v.z-=u*.011});
    }
  }else{
    const band=name==='counter-toast'?'#702729':'#364c50';
    for(const s of [-1,1])form(band,[[1.228,.015,.012,.124,s*.084],[1.334,.017,.009,.112,s*.09],
      [1.413,.016,.018,.071,s*.113]],6);
    garment('apron',band,[[.796,.17,.043,.101,0,.69],[.923,.184,.061,.094],
      [1.064,.173,.064,.085],[1.161,.101,.043,.11],[1.261,.107,.046,.112]],14);
    form('#eee6d8',[[1.205,.04,.01,.151,.052],[1.238,.04,.01,.152,.052]],6);
  }
  if(tied||variant===1){
    const pack=variant===1?'#34373b':'#805236';
    for(const s of [-1,1]){
      form(pack,[[.976,.016,.016,.056,.17*s*width],[1.111,.021,.016,.1,.135*s*width],
        [1.279,.019,.018,.126,.123*s*width],[1.381,.021,.016,.094,.119*s*width],
        [1.42,.02,.072,-.012,.115*s*width],[1.435,.021,.032,-.013,.113*s*width]],8);
      oval('#444143',.125*s*width,1.226,.134,.022,.021,.006,6);
    }
    garment('hide',pack,[[.899,.102,.056,-.16,0,.69],[.938,.151,.094,-.17],
      [1.229,.153,.09,-.166],[1.319,.121,.071,-.149,0,1.09],[1.341,.088,.045,-.13]],12);
    form(pack,[[.948,.1,.02,-.254,0,.68],[.989,.124,.045,-.249],
      [1.084,.125,.039,-.25],[1.11,.117,.037,-.248,0,1.12]],12);
    form('#222428',[[1.084,.115,.035,-.256],[1.091,.115,.034,-.255]],12);
    oval('#ad9068',0,1.207,-.255,.035,.019,.006);
  }else if(commuter||bob){
    // A strap follows both sides of the coat and meets the satchel.
    for(const side of [-1,1]){
      form(trim,[[.932,.018,.011,side*.103,-.161],[1.068,.018,.012,side*.126,-.081],
        [1.226,.019,.013,side*.148,.006],[1.335,.019,.014,side*.122,.078],
        [1.389,.02,.016,side*.095,.121],[1.426,.019,.033,side*.043,.132],[1.43,.018,.035,0,.134]],8);
    }
    garment('hide',trim,[[.818,.065,.042,.128,-.143,.69],[.838,.099,.067,.13,-.137],
      [.975,.1,.062,.128,-.131],[1.006,.077,.041,.127,-.122,1.15]],12);
    form('#6b5040',[[.905,.083,.024,.172,-.133,0.78],[.99,.092,.033,.166,-.128]],8);
    oval('#bfa274',-.134,.912,.199,.013,.01,.004,6);
  }
  const headStart=rig.offset();
  portrait(rig,skin,hair,cap,tied,bob,variant);
  const weights=features(rig,skin,hair,slim,cap,senior,variant);
  const body=group('citizen-body',root);
  const express=faceAnimator(body,headStart,weights,name,variant);
  const arms=[-1,1].map(s=>{
    const narrow=slim ? .865:1;
    // The widest part of the relaxed stance is now a bent elbow.
    // Shoulder seams taper inwards along the line of the collarbone.
    const short=variant===3||staff;
    const forearm=short?[]:[
      [-.547,.042,.046,.034,.024*s,.7],[-.522,.052,.056,.033,.025*s,1.06],
      [-.499,.049,.052,.027,.026*s,.95],[-.45,.055,.057,.01,.026*s],
      [-.432,.051,.056,.006,.028*s,.85],[-.402,.058,.06,-.006,.03*s],
      [-.37,.055,.057,-.015,.032*s,.84],[-.346,.061,.063,-.021,.034*s]
    ];
    garment('sleeve',coat,[...forearm,[-.334,.057,.058,-.022,.034*s,.84],[-.305,.063,.064,-.028,.036*s,1.04],
      [-.273,.059,.063,-.023,.033*s,.9],[-.244,.061,.067,-.021,.029*s],
      [-.149,.064,.068,-.013,.018*s],[-.083,.069,.073,-.008,.007*s,1.01],
      [-.037,.072,.079,-.006,-.004*s,1.03],[.003,.07,.079,-.006,-.011*s,1.04],
      [.035,.059,.068,-.004,-.022*s,1.08],[.056,.048,.057,-.003,-.042*s,1.09],
      [.068,.018,.025,-.004,-.076*s,1.1]
    ],12,(v,u,f,j)=>{
      v.x*=narrow;v.tone*=.93+.07*u*s;
      const elbow=Math.exp(-(((v.y+.326)/.118)**2));
      const fold=Math.sin(6*u+f+s+j*1.96)*elbow;
      v.y+=fold*.016-.008*f*elbow;
      v.z+=.005*f*fold;
      v.tone*=1+fold*.16;
      if(j-forearm.length>5)v.y-=.018*u*s;
    });
    if(short){
      form(trim,[[-.338,.057,.056,-.025,.034*s],[-.312,.06,.063,-.026,.035*s]],10);
      form(skin,[[-.556,.029,.037,.037,.023*s],[-.482,.037,.041,.017,.023*s],
        [-.394,.048,.051,-.012,.031*s],[-.307,.05,.056,-.023,.035*s,.62]],8,(v,u,f)=>{
        v.z+=.0035*f*Math.sin(5*u);v.tone*=.94+.09*u*s;v.rgb=[1.01,.986,.961];
      });
    }else{
      garment('rib',trim,[[-.558,.043,.043,.04,.022*s,.86],[-.532,.045,.05,.034,.023*s]],10);
    }
    form(skin,[[-.648,.019,.031,.065,.016*s,.81],[-.61,.028,.042,.059,.023*s],
      [-.583,.026,.037,.051,.022*s],[-.56,.025,.033,.039,.022*s,.89],[-.547,.027,.036,.037,.022*s,.69]],9,(v,u,f,j)=>{
      v.rgb=j<2?[1.05,.966,.948]:[1.012,.985,.974];
      v.tone*=.95+.06*u*s;
    });
    oval(skin,.01*s,-.619,.098,.016,.038,.015,6,.004*s);
    for(let k=0;k<4;k++){
      const z=.038+.018*k,length=[.035,.049,.057,.048][k];
      form(skin,[[-.641-length,.009,.008,z+.012,-.004*s,.79],
        [-.635-length*.58,.013,.01,z+.005,.013*s,.9],
        [-.621,.015,.011,z,.024*s]],5);
    }
    return group('citizen-arm',root,s*sleeveX,1.333,-.008);
  });
  const legs=[-1,1].map(s=>{
    const narrow=slim ? .91:1;
    garment('trouser',pants,[[-.467,.054,.059,.002,0,.78],[-.439,.065,.07,.007,0,.97],
      [-.412,.062,.064,.007,0,.93],[-.356,.068,.074,.001],
      [-.239,.078,.087,-.004,0,1.06],[-.13,.09,.103,-.009],
      [-.05,.092,.117,-.013,0,.89],[.034,.083,.09,-.005,0,.77],
      [.067,.074,.088,0,0,.68]],10,(v,u)=>{
        v.x*=narrow;v.tone*=.92+.1*s*u;
      });
    const thigh=group('citizen-thigh',root,s*hipX,.88,0);
    garment('trouser',pants,[[-.368,.057,.059,-.01,0,.65],[-.352,.063,.067,-.012,0,.97],
      [-.317,.056,.06,-.007,0,.88],[-.282,.059,.062,-.006],
      [-.188,.065,.074,-.017],[-.118,.068,.075,-.015],[-.084,.064,.064,-.005,0,.84],
      [-.064,.067,.07,-.001,0,.94],[-.041,.061,.065,.004,0,.76],
      [.005,.064,.067,.005],[.04,.058,.055,0,0,.65]],10,(v,u)=>{
        v.x*=narrow;v.tone*=.9+.1*s*u;
      });
    const sole=senior?'#433d39':'#d6d3c9',shoe=slim?'#bbafa0':senior?'#5a4033':'#292f39';
    // Roll up the toe, pinch in the heel and keep a shallow rubber rim.
    const contour=(v,u,f)=>{
      v.x*=.94+.137*f;v.x-=s*.009*f;
      v.y+=Math.max(0,f-.63)**2*.087;
    };
    form(sole,[[-.455,.06,.13,.055,0,.62],[-.445,.061,.14,.056,0,.84],
      [-.429,.061,.139,.056,0,1.01],[-.424,.059,.137,.056]],14,contour);
    garment('hide',shoe,[[-.43,.061,.138,.056,0,.63],[-.414,.06,.135,.055],
      [-.398,.059,.124,.049],[-.386,.054,.091,.018,0,.93],[-.358,.055,.075,-.004],
      [-.344,.051,.059,-.009,0,.78]],14,contour);
    for(let i=0;i<3;i++)form(sole,[[-.395+i*.01,.03,.007,.124-i*.019],
      [-.391+i*.01,.032,.007,.123-i*.019]],6);
    const shin=group('citizen-shin',thigh,0,-.42,0);
    return {thigh,shin};
  });
  return {root,body,arms,legs,express};
}

// The legs retain two rigid pieces, including each shoe. Estimate the
// supporting heel/toe along each shin and place the lowest sole at floor
// level. Only joints move, never the collision capsule or the shadow root.
const solePoints=[-3,1,2,3].map(k=>{
  const toe=Math.sin(k*2*Math.PI/14);
  return {z:.055+.13*toe,drop:.455-.087*Math.max(0,toe-.63)**2};
});
export function stridePose(actor,phase,weight){
  const swing=Math.sin(phase)*weight,passing=Math.cos(phase)*weight;
  let lowest=Infinity;
  for(let j=0;j<2;j++){
    const sign=j===0?1:-1,step=sign*swing;
    const bend=Math.max(0,-sign*passing);
    const {thigh,shin}=actor.legs[j],arm=actor.arms[j];
    const a=step*.29-bend*.248,b=bend*.595+.048*weight;
    thigh.rotation.x=a;shin.rotation.x=b;
    const c=Math.cos(a+b),s=Math.sin(a+b),knee=.88-.42*Math.cos(a);
    for(const point of solePoints){
      const y=knee-point.drop*c-point.z*s;
      if(y<lowest)lowest=y;
    }
    arm.rotation.x=-step*.235-.081-.027*bend;
    arm.rotation.z=-sign*(.012+.018*weight);
    arm.position.z=-.008-step*.014;
  }
  const rise=.005-.003*weight-lowest;
  actor.body.position.y=rise;
  actor.body.rotation.y=-swing*.078;
  actor.body.position.x=.014*passing;
  for(let j=0;j<2;j++){
    actor.arms[j].position.y=1.333+rise;
    actor.legs[j].thigh.position.y=.88+rise;
  }
}

// Authored in +Z. The single skinned mesh shares the same route, collision
// capsule and yielding logic as the other pedestrians.
export async function loadResident(B,scene){
  const asset=await B.SceneLoader.ImportMeshAsync('','./assets/','green-jacket.glb',scene);
  const walk=asset.animationGroups.find(group=>group.name==='GuilWalk');
  const body=asset.meshes.find(mesh=>mesh.skeleton);
  const lashes=asset.transformNodes.find(n=>n.name==='Lashes');
  if(!body || !walk || !lashes)throw Error('Incomplete pedestrian rig');
  const root=new B.TransformNode('green-jacket',scene);
  asset.meshes[0].parent=root;
  body.receiveShadows=true;
  body.isPickable=false;
  body.checkCollisions=false;
  const stride=1.12;
  const identity=B.Quaternion.Identity();
  const pelvis=asset.transformNodes.find(n=>n.name==='Pelvis');
  const head=asset.transformNodes.find(n=>n.name==='Head');
  const headOffset=B.Quaternion.Identity(),cue={};
  const rotators=walk.targetedAnimations.filter(t=>t.animation.targetProperty==='rotationQuaternion').map(t=>t.target);
  // The animation clock advances with ground travel, not wall time.
  walk.stop();walk.start(true);walk.pause();
  let phase=.125,weight=0,time=0;
  function animate(distance,dt,distanceSquared=0){
    time+=dt;
    weight=B.Scalar.Clamp(weight+dt*(distance>.00001?6:-5),0,1);
    phase=(phase+distance/stride)%1;
    walk.goToFrame(walk.from+phase*(walk.to-walk.from));
    if(weight<1){
      for(const node of rotators){
        const q=node.rotationQuaternion;
        B.Quaternion.SlerpToRef(identity,q,weight,q);
      }
      pelvis.position.x*=weight;
      pelvis.position.y=.86+weight*(pelvis.position.y-.86);
    }
    // The imported model has an authored head track and lash joint only.
    // Layer a modest turn after sampling the clip, preserving its stride.
    if(distanceSquared<100){
      const {blink,yaw,pitch}=expression(cue,time,.297);
      lashes.scaling.y=1-.93*blink;
      if(head?.rotationQuaternion){
        B.Quaternion.RotationYawPitchRollToRef(yaw*.7,pitch*.64,0,headOffset);
        head.rotationQuaternion.multiplyInPlace(headOffset);
      }
    }else lashes.scaling.y=1;
  }
  return {root,body,animate};
}

// One horizontal disc per actor. Its local +X axis runs downsun, so the
// parent can turn in place while the projected body stays in world space.
const solarYaw=-Math.atan2(.39,.49);
export function footShade(B,scene,root,material,district=false){
  const disc=B.MeshBuilder.CreateDisc(district?'shoe-shade':'citizen-shadow',
    {radius:1,tessellation:district?12:16},scene);
  disc.parent=root;disc.material=material;disc.isPickable=false;
  disc.rotation.x=Math.PI/2;
  disc.position.y=.008;
  disc.scaling.y=.59;
  return (reach=1)=>{
    const angle=solarYaw-root.rotation.y;
    disc.rotation.y=angle;
    disc.scaling.x=reach;
    disc.position.x=.5*reach*Math.cos(angle);
    disc.position.z=-.5*reach*Math.sin(angle);
  };
}

export function createCitizens(B, scene, surfaces, resident=null) {
  const shadowMaterial = new B.StandardMaterial('citizen-contact-shadow', scene);
  shadowMaterial.diffuseColor = new B.Color3(.027, .043, .069);
  shadowMaterial.alpha = .34; shadowMaterial.disableLighting = true; shadowMaterial.backFaceCulling = false;
  shadowMaterial.emissiveColor = shadowMaterial.diffuseColor;
  // One shared falloff for all pedestrians, with no per-frame texture updates.
  if (scene.getEngine().getRenderingCanvas()) {
    const texture = new B.DynamicTexture('foot-shadow', 64, scene, false);
    const context = texture.getContext();
    // In metres from the feet, with separate soft masses for the stride,
    // shoulders and head. Surface contact is denser than the cast shadow.
    function lobe(x,length,width,alpha){
      context.save();context.translate(16+x*32,32);context.scale(length*32,width*32/.59);
      const fade=context.createRadialGradient(0,0,0,0,0,1);
      fade.addColorStop(0,'rgba(255,255,255,'+alpha+')');
      fade.addColorStop(.54,'rgba(255,255,255,'+alpha*.70+')');
      fade.addColorStop(1,'#ffffff00');
      context.fillStyle=fade;context.fillRect(-1,-1,2,2);context.restore();
    }
    lobe(0,.43,.41,.93);
    lobe(.33,.46,.25,.50);
    lobe(.78,.51,.34,.53);
    lobe(1.22,.24,.19,.40);
    texture.hasAlpha = true;
    texture.update();
    shadowMaterial.diffuseTexture = texture;
    shadowMaterial.useAlphaFromDiffuseTexture = true;
    shadowMaterial.alpha = .81;
    shadowMaterial.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
  }
  const citizens = [];
  const skins = ['#d9a782', '#b77d61', '#edc3a1'];
  const coats = ['#5d837a', '#b77758', '#627e9c'];
  for (let i = 0; i < 3; i++) {
    const actor=i===1 && resident ? resident : createCharacter(B, scene, `citizen-${i + 1}`, skins[i], coats[i]);
    const {root,body,arms,legs,animate,express}=actor;
    const x = [-23.25, -24.35, -22.3][i];
    const minZ = [-8.1, -7, -8.5][i], maxZ = [9, 7.8, 5.6][i];
    const start = [-5, 2, 5.6][i];
    const walker = createWalker(B, scene, surfaces, [x, .12, start], { radius: CITIZEN_RADIUS });
    root.position.copyFrom(walker.body.position);
    root.rotation.y=i===1?Math.PI:0;
    const shade=footShade(B,scene,root,shadowMaterial);
    shade();
    citizens.push({ root, body, arms, legs, animate, express, walker, shade, previous:root.position.clone(), x, minZ, maxZ, gait:0,
      direction: i === 1 ? -1 : 1, speed: animate ? 1.12 : .75 + i * .08, phase: i * 2, pause: i === 2 ? 2 : 0, walked: 0 });
  }
  let elapsed=0;
  function update(dt, player, onTour=false) {
    if(dt<=0)return;
    elapsed+=dt;
    // All three paths are on this one block.
    const nearby=Math.abs(player.x+23)<145 && Math.abs(player.z)<145;
    for (const person of citizens) {
      if(person.root.isEnabled()!==nearby)person.root.setEnabled(nearby);
      if(!nearby)continue;
      const pos = person.walker.body.position;
      person.previous.copyFrom(pos);
      const aheadZ = pos.z + person.direction * .6;
      const nearPlayer = Math.hypot(player.x - pos.x, player.z - aheadZ) < .9;
      // At a crossing the guided walker cannot steer around a waiting pedestrian.
      // Let the citizen walk away along their own path, keeping both collision checks.
      const yieldToTour = onTour && nearPlayer && Math.hypot(player.x-pos.x,player.z-pos.z)<.84;
      if (yieldToTour && (player.z-pos.z)*person.direction>0) person.direction*=-1;
      let distance = 0;
      if (person.pause > 0) person.pause -= dt;
      else if (!nearPlayer || yieldToTour) {
        const end = person.direction > 0 ? person.maxZ : person.minZ;
        const step = person.direction * Math.min(Math.abs(end - pos.z), dt * person.speed);
        distance = person.walker.move(0, step);
        if (Math.abs(pos.z - end) < .06 || (Math.abs(step)>.0001 && distance < .0001)) { person.direction *= -1; person.pause = 1.6; }
      }
      person.walked += distance;
      person.root.position.copyFrom(pos);
      const target=person.direction>0?0:Math.PI;
      const turn=B.Scalar.Clamp(target-person.root.rotation.y,-dt*3.4,dt*3.4);
      person.root.rotation.y+=turn;
      // These three lines follow the level .12 m shop apron. Contract the
      // cast part at a change of grade, without moving the shoes or walker.
      person.shade(Math.abs(pos.y-.12)<.008?1:.36);
      const distanceSquared=(player.x-pos.x)**2+(player.z-pos.z)**2;
      if(person.animate){
        person.animate(distance,dt,distanceSquared);
        continue;
      }
      person.express(elapsed,distanceSquared);
      // The visual gait follows actual displacement. Keep route and yielding
      // on the walker, easing into a neutral stance during turns and pauses.
      person.phase += distance * (2*Math.PI/1.04);
      person.gait=B.Scalar.Clamp(person.gait+dt*(distance>.0001?6:-5),0,1);
      stridePose(person,person.phase,person.gait);
    }
  }
  function present(alpha) {
    for (const {root,previous,walker} of citizens) {
      if (!root.isEnabled()) continue;
      const current = walker.body.position;
      root.position.set(previous.x+(current.x-previous.x)*alpha,
        previous.y+(current.y-previous.y)*alpha, previous.z+(current.z-previous.z)*alpha);
    }
  }
  function blocks(position, dx, dz) {
    return citizens.some(({ walker }) => {
      const p = walker.body.position;
      const before = Math.hypot(position.x - p.x, position.z - p.z);
      const after = Math.hypot(position.x + dx - p.x, position.z + dz - p.z);
      return after < PLAYER_RADIUS + CITIZEN_RADIUS && after < before;
    });
  }
  return { citizens, update, present, blocks };
}
