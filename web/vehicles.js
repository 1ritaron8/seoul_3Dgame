import {paint} from './street-kit.js';
import {streetReflection} from './daylight.js';

// Kia Korea specification sheets, dimensions in metres. Track and tyre
// sizes refer to the same wheel option. Mirrors fold within the car width.
// Surface profiles and finishes are artistic approximations.
// https://www.kia.com/kr/vehicles/{k5,sportage,sorento}/specification
export const vehicles={
  sedan:{length:4.905,width:1.86,height:1.445,axle:2.85,track:[1.618,1.625],rubber:.235,ratio:.45,rim:18},
  crossover:{length:4.685,width:1.865,height:1.66,axle:2.755,track:[1.615,1.622],rubber:.235,ratio:.60,rim:18},
  suv:{length:4.815,width:1.9,height:1.695,axle:2.815,track:[1.637,1.647],rubber:.255,ratio:.45,rim:20},
};
export function wheelRadius(spec){
  return spec.rim*.0254/2 + spec.rubber*spec.ratio;
}

// A single opaque sheet for both detail levels and all parking cells.
// Untextured paint and trim sample the white corner. Canvas Y runs down.
const uv=(x,y)=>[x/1024,1-y/512];
const rect=(x,y,X,Y)=>[...uv(x,Y),...uv(X,Y),...uv(X,y),...uv(x,y)];
export const paintUV=rect(64,64,64,64);
const white=0xffffff;
export function vehicleFinish(B,scene){
  const material=new B.StandardMaterial('parked-enamel',scene);
  // Reflect the same street as the apartment windows. Keep the effect
  // strongest at grazing angles so dark clearcoat still reads as paint.
  streetReflection(B,scene,material);
  material.reflectionFresnelParameters.leftColor.set(.31,.338,.374);
  material.reflectionFresnelParameters.rightColor.set(.016,.019,.025);
  material.reflectionFresnelParameters.power=3.35;
  material.specularColor=new B.Color3(.184,.19,.205);
  material.specularPower=84;
  material.diffuseTexture=paint(B,scene,'vehicle-details',1024,512,c=>{
    function fill(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
    function ramp(y,h,stops){
      const g=c.createLinearGradient(0,y,0,y+h);
      for(const [t,color] of stops)g.addColorStop(t,color);
      return g;
    }
    fill(0,0,1024,512,'#20252a');fill(0,0,120,120,'#fff');
    // Sky and broken apartment silhouettes in the tinted glass. The UV
    // offsets depend on the parked position; nothing is redrawn per frame.
    fill(128,0,896,192,ramp(0,192,[[0,'#31424e'],[.18,'#7694a6'],
      [.38,'#4a626f'],[.54,'#293a43'],[.72,'#17262b'],[1,'#10171c']]));
    for(let i=0;i<13;i++){
      const x=128+i*71,y=40+(i*31)%67;
      fill(x,y,63,182-y,'#131c2126');
      for(let v=y+6;v<144;v+=14)for(let j=0;j<4;j++)fill(x+4+15*j,v,9,7,'#bcd4e10a');
    }
    for(const x of [215,470,548,828]){
      c.beginPath();c.moveTo(x,0);c.lineTo(x+32,0);c.lineTo(x+130,192);
      c.lineTo(x+53,192);c.closePath();c.fillStyle='#d1ebfa09';c.fill();
    }
    fill(128,130,896,62,ramp(130,62,[[0,'#0c141900'],[1,'#0c1419d0']]));
    // Recessed head restraints and their metal supports through the tint.
    for(const x of [200,471,804]){
      fill(x+16,130,6,50,'#0c141a8a');fill(x+65,130,6,50,'#0c141a8a');
      c.beginPath();c.roundRect(x,103,84,48,10);c.fillStyle='#10191f8c';c.fill();
    }
    // Multi-lens clusters with individual projector masks and a narrow
    // running-light ring. Colours are baked into the existing opaque sheet.
    for(const x of [0,256]){
      fill(x,216,240,80,ramp(216,80,x?
        [[0,'#641221'],[.27,'#ac141e'],[.56,'#600816'],[1,'#360e14']]:
        [[0,'#455264'],[.27,'#101721'],[.56,'#33445a'],[1,'#0c161d']]));
      for(let i=0;i<4;i++){
        const cx=x+35+56*i,cy=254;
        fill(cx-24,237,48,34,x?'#bd2526':'#13202a');
        const g=c.createRadialGradient(cx-5,cy-5,1,cx,cy,17);
        g.addColorStop(0,x?'#ff9989':'#ffffff');
        g.addColorStop(.35,x?'#ef3c29':'#bfd1e1');
        g.addColorStop(.7,x?'#b3151c':'#475a70');
        g.addColorStop(.88,x?'#d23220':'#a4adba');
        g.addColorStop(1,x?'#450818':'#14212b');
        fill(cx-18,cy-18,36,36,g);
      }
      fill(x,222,240,9,x?'#ff6553':'#f5fbff');
      fill(x+12,278,218,4,x?'#ff4732':'#8194a6');
    }
    // Satin blades on one radiator panel, a recessed diamond mesh on the other.
    fill(0,316,496,196,'#101419');
    for(let x=12;x<236;x+=14){
      fill(x,319,4,192,ramp(319,192,[[0,'#242c30'],[.28,'#87959e'],[1,'#151d1f']]));
      fill(x+4,319,3,192,'#283035');
    }
    for(let y=321;y<512;y+=19)for(let x=251+(y%2)*13;x<496;x+=26){
      c.beginPath();c.moveTo(x-12,y);c.lineTo(x,y-6);c.lineTo(x+12,y);
      c.lineTo(x,y-3);c.closePath();c.fillStyle='#545d66';c.fill();
      fill(x-3,y,6,5,'#242c31');
    }
    // Anonymous, optically softened marks with no readable characters.
    fill(512,204,512,88,ramp(204,88,[[0,'#adb4b5'],[.3,'#ecf0eb'],[1,'#c5cdcc']]));
    fill(512,204,40,88,'#40567e');
    for(const [x,w,y] of [[582,31,0],[632,27,2],[675,26,-1],[726,33,4],
      [797,35,1],[843,31,-2],[892,21,0],[933,32,-1],[979,23,1]]){
      const g=c.createRadialGradient(x,248+y,1,x,248+y,31);
      g.addColorStop(0,'#212831be');g.addColorStop(.47,'#26333895');
      g.addColorStop(1,'#30363900');
      fill(x-w*.72,217+y,w*1.44,62,g);
      fill(x-w*.28,230+y,w*.61,37,'#37424730');
    }
    // Two alloy wheel inserts. Shaded radial rings and paired spokes
    // replace dozens of small, nearly coplanar faces on each hub.
    for(const cx of [640,896]){
      c.save();c.translate(cx,396);
      const disc=(r,color)=>{c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fillStyle=color;c.fill();};
      const polished=c.createLinearGradient(-105,-105,102,109);
      for(const [t,color] of [[0,'#686e79'],[.21,'#dce0e6'],[.43,'#8b939e'],[.66,'#edf1ef'],[1,'#717c86']])
        polished.addColorStop(t,color);
      disc(110,'#383f44');disc(106,polished);disc(99,'#13171b');
      disc(82,'#515960');disc(80,'#34393d');disc(79,'#44494f');
      for(let i=0;i<30;i++){
        fill(71,-2,4,4,'#25292c');c.rotate(2*Math.PI/30);
      }
      fill(-62,-58,23,107,cx===640?'#873b2d':'#606771');
      const count=cx===640?5:9;
      for(let j=0;j<count;j++){
        for(const s of [-1,1]){
          const end=cx===640?29:17;
          c.beginPath();c.moveTo(13,-7*s);c.lineTo(47,2*s);c.lineTo(99,(end-11)*s);
          c.lineTo(99,end*s);c.lineTo(35,10*s);c.lineTo(13,8*s);
          c.closePath();c.fillStyle=s>0?'#636c78':polished;c.fill();
          c.beginPath();c.moveTo(18,7*s);c.lineTo(97,end*s);c.lineTo(97,(end-3)*s);
          c.closePath();c.fillStyle='#c9d1d6';c.fill();
        }
        c.rotate(2*Math.PI/count);
      }
      disc(23,'#616b72');disc(20,polished);
      for(let i=0;i<5;i++){fill(14,-2,4,4,'#22272b');c.rotate(.4*Math.PI);}
      disc(11,'#2f393f');disc(9,'#656f79');c.restore();
    }
  });
  return material;
}

// Local X is nose to tail. All components share this frame with the collider.
// Profiles form the hood, shoulder, windows and curved roof. Leave actual
// openings in the lower side panels so that the wheels fit inside the body.
export function car(kit,solid,shade,[x,z,angle,col,model,ground],distant=false) {
  const {length,width,height:H,axle,track,rubber,rim}=vehicles[model];
  const L=length/2,W=width/2,A=axle/2,R=wheelRadius(vehicles[model]);
  const sedan=model==='sedan',large=model==='suv';
  // Body styles are illustrations inside the same measured envelope. A stable
  // seed keeps the glass, wheels and body lines consistent across both LODs.
  let seed=(Math.round(x*100)*7499 ^ Math.round(z*100)*2843 ^ col)>>>0;
  seed=Math.imul(seed^(seed>>>16),0x45d9f3b)>>>0;
  const style=seed%3, sport=style===1, touring=style===2;
  const belt=(sedan?.841:large?.971:.923)+(sport?-.02:touring?.024:0);
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const pos=(u,y,v)=>[x+cos*u-sin*v,ground+y,z+sin*u+cos*v];
  const normal=(u,y,v)=>{
    const k=1/Math.hypot(u,y,v);
    return [(cos*u-sin*v)*k,y*k,(sin*u+cos*v)*k];
  };
  const box=(u,y,v,w,h,d,color)=>kit.box(...pos(u,y,v),w,h,d,color,angle);
  const trim=0x181c21,silver=sport?0x687279:0xb2b8bc;
  const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));
  // The side bearings turn from the bumper onto each wing. Pitch increases
  // as the shell rolls towards the bonnet. Preserve the two shoulder creases.
  const bearings=[[-.1,-1],[-.72,-.69],[-1,-.14],[-1,.14],[-.72,.69],[-.1,1],
    [.1,1],[.72,.69],[1,.14],[1,-.14],[.72,-.69],[.1,-1]];
  function profile(h,f,r,w,b,pitch=0){
    const ring=[[f+b,-w],[f+.29*b,-w+.29*b],[f,-w+b],[f,w-b],[f+.29*b,w-.29*b],[f+b,w],
      [r-b,w],[r-.29*b,w-.29*b],[r,w-b],[r,-w+b],[r-.29*b,-w+.29*b],[r-b,-w]].map(([u,v])=>pos(u,h,v));
    ring.n=bearings.map(([u,v])=>normal(u,pitch,v));
    return ring;
  }
  function strip(lo,hi,color,open=false,light=1,hood=false){
    for(let i=0;i<lo.length;i++){
      if(open&&(i===5||i===11))continue;
      const j=(i+1)%lo.length;
      if(hood&&i===2){
        // Two pressed ridges disappear into the cowl and the lamp seam.
        // Keep the four perimeter edges exactly on the original body rings.
        const rib=sport?.009:large?.013:.006;
        const inset=sport?.22:.145;
        let prev;
        for(const [t,rise,slope] of [[0,0,-.112],[inset-.056,rib,-.064],[inset,rib+.002,-.012],
          [.5,.007,0],[1-inset,rib+.002,.012],[1-inset+.056,rib,.064],[1,0,.112]]){
          const a=mix(lo[i],lo[j],t),b=mix(hi[i],hi[j],t),m=mix(a,b,.53);
          m[1]+=rise;
          const u=normal(-.184,1,.152*(t-.5)),v=normal(-.101,1,slope),w=normal(-.063,1,.086*(t-.5));
          if(prev){
            kit.quad(prev.a,a,m,prev.m,color,undefined,[1.04,1.04,1,1],[prev.u,u,v,prev.v]);
            kit.quad(prev.m,m,b,prev.b,color,undefined,[1,1,.84,.84],[prev.v,v,w,prev.w]);
          }
          prev={a,b,m,u,v,w};
        }
        continue;
      }
      kit.quad(lo[i],lo[j],hi[j],hi[i],color,undefined,light,[lo.n[i],lo.n[j],hi.n[j],hi.n[i]]);
    }
    return hi;
  }
  function lid(ring,height,color){
    let prev;
    for(const [a,b] of [[2,3],[1,4],[0,5],[11,6],[10,7],[9,8]]){
      const mid=mix(ring[a],ring[b],.5);
      if(a!==2&&a!==9)mid[1]=ground+height;
      const row=[ring[a],mid,ring[b]],ns=[ring.n[a],normal(0,1,0),ring.n[b]];
      if(prev)for(let i=0;i<2;i++){
        kit.quad(prev.row[i],prev.row[i+1],row[i+1],row[i],color,undefined,1,
          [prev.ns[i],prev.ns[i+1],ns[i+1],ns[i]]);
      }
      prev={row,ns};
    }
  }
  const base=R-.09;
  const bottom=profile(base,-L+.049,L-.049,W-.024,.161,-.36);
  const bumper=strip(bottom,profile(base+.083,-L+.033,L-.033,W,.177),trim,true);
  const flank=strip(bumper,profile(belt-.19,-L+.03,L-.03,W,.18,-.1),col,true,[.45,.45,.99,.99]);
  const crease=strip(flank,profile(belt-.08,-L+.04,L-.04,W,.17,.15),col,true,[.94,.94,1.1,1.1]);
  const shoulder=strip(crease,profile(belt,-L+.14,L-.103,W-.045,.215,1),col,false,[.92,.92,1.19,1.19]);
  const nose=sedan?-1.49:large?-1.38:-1.535;
  const tail=sedan?(sport?1.95:1.746):large?2.215:2.085;
  const front=(sedan?-.69:large?-.81:-.724)+(sport?.096:touring?-.036:0);
  const rear=sedan?(sport?.706:touring?1.128:.885):large?(sport?1.476:1.934):(sport?1.196:1.729);
  const sill=belt+.068,rail=H-(sport?.135:.093);
  const bonnet=strip(shoulder,profile(belt+.035,-L+.26,L-.208,W-.062,.211,3.5),col,false,[1.09,1.09,.96,.96]);
  const deck=strip(bonnet,profile(sill,nose,tail,W-.076,.138,5),col,false,[.94,.94,.8,.8],true);
  const roof=profile(rail,front,rear,W-(large?.186:.211),.125,1.13);
  const shift=seed>>>25;
  const tint=[0xc3d0d5,0xb7cebe,0xfdfbfc,0xa8afbe][(seed>>>6)&3];
  const cap=sport&&!sedan?0x23292e:col;
  for(let i=0;i<deck.length;i++){
    const j=(i+1)%deck.length;
    const side=i===5||i===11,sign=i===2?-1:1;
    if(!side&&i!==2&&i!==8){
      const paint=i===6||i===7||i===9||i===10?cap:col;
      const ns=[i,j].map(k=>normal(bearings[k][0],.6,bearings[k][1]));
      kit.quad(deck[i],deck[j],roof[j],roof[i],paint,undefined,[.62,.62,1,1],[...ns,ns[1],ns[0]]);
      continue;
    }
    if(!side){
      // A convex screen with the same camber on the seal and the glass.
      const rake=(sign<0?front-nose:tail-rear)/(rail-sill);
      const pane=(t,h)=>{
        const bend=16*t*(1-t)*h*(1-h);
        const p=mix(mix(deck[i],deck[j],t),mix(roof[i],roof[j],t),h);
        const dx=sign*.047*bend;
        p[0]+=cos*dx;p[1]+=(.021+.017*h)*bend;p[2]+=sin*dx;
        return [p,normal(sign,rake+.32*(h-.5),sign*(.5-t)*.62),uv(148+shift+674*t,181-171*h)];
      };
      const levels=distant?[0,.065,.94,1]:[0,.065,.485,.94,1];
      const count=distant?2:4;
      for(let k=0;k<count;k++)for(let m=1;m<levels.length;m++){
        const t=k/count,T=(k+1)/count,h=levels[m-1],g=levels[m];
        const row=[pane(t,h),pane(T,h),pane(T,g),pane(t,g)];
        const glass=h>0&&g<1;
        kit.quad(...row.map(v=>v[0]),glass?tint:trim,glass?row.flatMap(v=>v[2]):undefined,
          [.84,.84,1,1],row.map(v=>v[1]));
      }
      continue;
    }
    // Position B/C pillars by distance, not by the slope of the A pillars.
    // Use the same rising waist on either side.
    const sideSign=i===5?1:-1;
    const left=i===5?i:j,right=i===5?j:i;
    const post=(u,v)=>[(u-(nose+.138))/(tail-nose-.276),(v-(front+.125))/(rear-front-.25)];
    const panes=[[0,0],post(-.045,.005),post(.085,.128)];
    if(!sedan)panes.push(post(1.13,.925),post(1.23,1.01));
    panes.push([1,1]);
    const pane=([u,v],h)=>{
      const edge=mix(deck[left],deck[right],u),top=mix(roof[left],roof[right],v);
      const lift=(.008+.12*u**4)*(sport?1.33:.79);
      const drop=Math.pow(2*v-1,4)*(sedan?.069:.048);
      const t=h<=.038||h===1?h:h<.3?h+lift:h-drop;
      const n=normal(.21*(u-.5),.12+.38*t,sideSign);
      return [mix(edge,top,t),n,uv(146+shift+724*(u*(1-t)+(.18+.64*v)*t),181-171*h)];
    };
    const levels=[0,.038,.089,.935,1];
    for(let k=1;k<panes.length;k++)for(let m=1;m<levels.length;m++){
      const h=levels[m-1],g=levels[m],a=panes[sideSign>0?k-1:k],b=panes[sideSign>0?k:k-1];
      const row=[pane(a,h),pane(b,h),pane(b,g),pane(a,g)];
      const glass=m===3&&k%2===1;
      kit.quad(...row.map(v=>v[0]),glass?tint:m===1?silver:trim,glass?row.flatMap(v=>v[2]):undefined,
        [.8,.8,1,1],row.map(v=>v[1]));
    }
  }
  const edge=strip(roof,profile(H-.032,front+.056,rear-.053,W-.259,.173,2.9),cap);
  const crown=strip(edge,profile(H-.014,front+.23,rear-.165,W-.334,.16,8.5),cap);
  lid(crown,H,sport?0x273137:cap);
  box(0,base+.047,0,length-.37,.094,width-.376,trim);
  for(let i=1;i<11;i+=2)kit.quad(bottom[0],bottom[i+2],bottom[i+1],bottom[i],trim);
  if(!sedan){
    // Shallow bevel at the tailgate, tucked into the curved crown.
    const tailPoint=(t,d,y)=>pos(rear+d,rail+y,t);
    const a=tailPoint(W-.375,.059,.011),b=tailPoint(.375-W,.059,.011);
    const c=tailPoint(.417-W,.055,.036),d=tailPoint(W-.417,.055,.036);
    kit.quad(a,b,c,d,trim);
    kit.quad(d,c,tailPoint(.415-W,-.06,.061),tailPoint(W-.415,-.06,.061),cap);
    kit.quad(tailPoint(.24,.061,.016),tailPoint(-.24,.061,.016),
      tailPoint(-.24,.058,.031),tailPoint(.24,.058,.031),0x9c3027);
  }
  // Tuck the grille under the bonnet, then wrap the lamp clusters onto
  // the two curved fenders. The light signatures vary by body and trim.
  for(const s of [-1,1]){
    const frontEnd=s<0,split=large&&!sport,blade=sport||(!large&&touring);
    const h=belt-(sedan?.142:.157);
    const plate=base+(frontEnd?(sedan?.172:.201):touring?.285:.24);
    const end=(u,y,depth)=>pos(s*(L-depth),y,-s*u);
    const band=(y,Y,r,R,d,D,c,texture,light=1)=>
      kit.quad(end(-r,y,d),end(r,y,d),end(R,Y,D),end(-R,Y,D),c,texture,light);
    band(base-.058,base+.053,W-.214,W-.135,.112,.019,trim);
    band(base+.053,base+.072,W-.135,W-.133,.019,.018,silver);
    band(base+.072,base+.108,W-.133,W-.144,.018,.034,col);
    if(frontEnd){
      const lower=base+.083,upper=h+(sport?-.091:.019);
      const mouth=sport?.635:split?.539:.48,tip=sport?.43:split?.548:.343;
      band(lower,upper,mouth+.021,tip+.016,.02,.025,sport?trim:silver,undefined,[.48,.48,1,1]);
      band(lower+.012,upper-.011,mouth,tip,.015,.022,white,
        rect(touring?12:264,331,touring?225:483,496));
      band(upper-.019,upper+.003,tip+.014,tip+.026,.013,.012,trim);
      if(blade){
        band(h+.026,h+.057,.51,.52,.009,.011,trim);
        band(h+.036,h+.051,.516,.516,.004,.006,0xdfeefa);
      }
    }else{
      band(h-.023,h+.028,W-.244,W-.225,.022,.022,sport?trim:0x601420);
      if(!touring)band(h+.006,h+.019,W-.244,W-.225,.018,.018,0xef3829);
      band(base+.075,base+.106,.498,.482,.014,.02,0x303339);
    }
    // A single plate decal on a shallow, dark recess.
    band(plate-.069,plate+.069,.259,.259,.005,.005,trim);
    band(plate-.054,plate+.054,.243,.243,0,0,white,rect(518,208,1018,287));
    for(const p of [-1,1]){
      const lamp=(a,b,c,d,color,texture)=>{
        if(p>0)kit.quad(a,b,c,d,color,texture);
        else kit.quad(b,a,d,c,color,texture);
      };
      // Roll the valance back onto the wing rather than ending the shiny
      // strip in mid-air. The lower edge disappears under the bumper.
      lamp(end(p*(W-.214),base-.058,.112),end(p*(W-.024),base,.21),
           end(p*W,base+.083,.21),end(p*(W-.135),base+.053,.019),trim);
      const point=(u,y,d)=>end(p*u,h+y,d);
      const left=frontEnd?0:256;
      const a=split?.561:blade?.431:.352,b=W-.191,lo=blade?-.019:split?-.155:-.055;
      const bezel=frontEnd?trim:0x5a161b;
      lamp(point(a,lo+.013,.008),point(b,lo-.024,.012),
           point(b,.077,.02),point(a+.03,.066,.013),bezel);
      lamp(point(a+.014,lo+.024,.005),point(b-.009,lo-.013,.009),
           point(b-.009,.069,.017),point(a+.042,.058,.009),white,rect(left+10,220,left+229,288));
      const reach=sedan?.163:.153;
      lamp(point(b,lo-.024,.012),point(W-.04,lo*.56,.076),
           point(W-.059,.073,.099),point(b,.077,.02),bezel);
      lamp(point(b,lo-.012,.009),point(W-.039,lo*.56+.01,.074),
           point(W-.058,.066,.097),point(b,.068,.017),white,rect(left+15,220,left+98,288));
      lamp(point(W-.04,lo*.56,.076),point(W-.011,.017,reach),
           point(W-.015,.062,reach+.007),point(W-.059,.073,.099),bezel);
      if(split||sport){
        const offset=split?-.171:-.082;
        lamp(point(.552,-.24,.012),point(.712,-.267,.017),
             point(.743,offset,.017),point(.61,offset-.017,.014),trim);
        lamp(point(.666,-.241,.009),point(.704,-.245,.012),
             point(.724,offset-.009,.013),point(.675,offset-.013,.009),frontEnd?0x8e9fac:0xdd2c21);
      }else{
        lamp(point(.547,-.225,.014),point(.738,-.241,.017),
             point(.682,-.104,.019),point(.496,-.117,.016),trim);
        lamp(point(.585,-.211,.01),point(.693,-.218,.013),
             point(.685,-.191,.014),point(.579,-.185,.011),frontEnd?silver:0xc94132);
      }
    }
    // Wheels and trim are mirrored about the centreline.
    const quad=(a,b,c,d,color,light=1)=>s>0?kit.quad(a,b,c,d,color,undefined,light):
      kit.quad(b,a,d,c,color,undefined,Array.isArray(light)?[light[1],light[0],light[3],light[2]]:light);
    const side=(u,y)=>pos(u,y,s*W);
    const arch=R+.032, lip=arch+.034, top=belt-.08;
    const start=-Math.asin(.09/lip), archAt=(u,r,a)=>side(u+r*Math.cos(a),R+r*Math.sin(a));
    const run=Math.sqrt(lip*lip-.09*.09);
    const k=(y)=>.54+.46*(y-ground-base)/(top-base);
    const gap=A-run;
    for(const p of [-1,1]){
      const i=p<0?(s<0?0:5):(s<0?11:6);
      const start=side(p*(A+run),base),end=side(p*(A+run),top);
      const bend=mix(start,end,.083/(top-base));
      if(p<0){
        quad(bottom[i],start,bend,bumper[i],trim,[.47,.59,.76,.73]);
        quad(bumper[i],bend,end,crease[i],col,[.49,.66,1,1]);
      }else{
        quad(start,bottom[i],bumper[i],bend,trim,[.59,.47,.73,.76]);
        quad(bend,bumper[i],crease[i],end,col,[.66,.49,1,1]);
      }
    }
    // Rolled sill, sculpted door sides and a bright shoulder. A narrow
    // horizontal return at each arch closes the gap to the inset panels.
    const bands=[[base-.066,.045,.39],[base+.012,.006,.58],[base+.088,.022,.9],
      [base+.122,.024,.62],[top-.075,.009,.89],[top-.023,.008,1.18],[top,0,1]];
    const panel=(u,[y,d],offset=0)=>pos(u,y,s*(W-d+offset));
    for(let i=1;i<bands.length;i++){
      const lo=bands[i-1],hi=bands[i];
      quad(panel(-gap,lo),panel(gap,lo),panel(gap,hi),panel(-gap,hi),i===1?trim:col,[lo[2],lo[2],hi[2],hi[2]]);
      for(const p of [-1,1]){
        const u=p*gap;
        const l=panel(u,lo),h=panel(u,hi),a=side(u,lo[0]),b=side(u,hi[0]);
        if(p>0)quad(l,a,b,h,col,.65);else quad(a,l,h,b,col,.65);
      }
    }
    for(const p of [-1,1]){
      const u=p*A;
      const segments=distant?6:14;
      for(let j=0;j<segments;j++){
        const a=start+(Math.PI-2*start)*j/segments,b=start+(Math.PI-2*start)*(j+1)/segments;
        const right=archAt(u,lip,a),left=archAt(u,lip,b);
        quad(archAt(u,arch,b),archAt(u,arch,a),right,left,sedan?col:trim,[.37,.37,.85,.85]);
        quad(left,right,side(u+lip*Math.cos(a),top),side(u+lip*Math.cos(b),top),col,[k(left[1]),k(right[1]),1,1]);
        const inner=pos(u,R,s*(W-.102));
        quad(inner,archAt(u,arch,a),archAt(u,arch,b),inner,0x14191c);
      }
      // At the tread the rounded tyre can be slightly narrower than its
      // nominal sidewall section. Keep the axle centre fixed on both sides.
      const centre=track[p===-1?0:1]/2;
      const halfTread=Math.min(rubber/2,W-centre);
      const outer=centre+halfTread;
      const hub=rim*.0254/2;
      const wheel=(r,q,offset=0)=>pos(u+r*Math.cos(q),R+r*Math.sin(q),s*(outer+offset));
      const sides=distant?12:20;
      kit.rod(wheel(0,0,-2*halfTread),wheel(0,0,0),R,0x171e23,R,sides);
      const tyreShade=t=>.8+.21*Math.sin(t);
      for(let j=0;j<sides;j++){
        const a=j*2*Math.PI/sides,b=(j+1)*2*Math.PI/sides;
        quad(wheel(hub,a,-.011),wheel(R,a),wheel(R,b),wheel(hub,b,-.011),0x272b2e,
          [.54,tyreShade(a),tyreShade(b),.54]);
      }
      const hubAt=t=>wheel(hub,t,-.011);
      const hubUV=t=>uv(((seed&2)?896:640)+108*Math.cos(t),396-108*Math.sin(t));
      for(let j=0;j<sides/2;j++){
        const a=j*2*Math.PI/sides,b=(j+1)*2*Math.PI/sides;
        const points=[a,b,-b,-a].map(t=>t*s);
        kit.quad(...points.map(hubAt),white,points.flatMap(hubUV),[1,.92,.78,.88]);
      }
      if(!distant){
        const contact=(du,dv)=>pos(u+du,.015,s*centre+dv);
        shade.quad(contact(-.34,-.24),contact(-.34,.24),contact(.34,.24),contact(.34,-.24),white);
      }
    }
    // Flattened mirror cases turn inwards at the sill. Their polished strip
    // and integrated indicator share the body batch and fit inside the bay.
    const mirror=(u,t,d)=>pos(u,sill+t,s*(W-d));
    const m=mirror(-.983,.033,.078),n=mirror(-.789,.028,.011),o=mirror(-.748,.051,.008);
    const a=mirror(-.961,.128,.071),b=mirror(-.805,.141,.013),c=mirror(-.748,.118,.009);
    quad(m,n,b,a,cap,[.51,.52,1.04,1.13]);
    quad(n,o,c,b,trim);
    const q=mirror(-.773,.113,.139),r=mirror(-.777,.046,.146);
    quad(a,b,c,q,cap);
    quad(o,r,q,c,0x83949a);
    quad(m,r,o,n,trim);
    quad(m,a,q,r,trim);
    if(!distant)quad(mirror(-.957,.067,.061),mirror(-.799,.061,.005),
      mirror(-.802,.076,.005),mirror(-.957,.08,.061),0xc4cfcc);
    if(distant)continue;
    const garnish=(u,y,d)=>pos(u,y,s*(W-d));
    quad(garnish(-gap,base+.077,.016),garnish(gap,base+.077,.016),
      garnish(gap,base+.102,.019),garnish(-gap,base+.102,.019),silver,[.48,.48,1,1]);
    const seam=0x303943;
    for(const u of [-gap+.06,.018,gap-.056]){
      for(let i=2;i<bands.length;i++){
        const lo=bands[i-1],hi=bands[i];
        const mark=(du,row)=>panel(u+du,row,Math.min(row[1],.003));
        quad(mark(-.004,lo),mark(.004,lo),mark(.004,hi),mark(-.004,hi),seam);
      }
      for(const [l,h] of [[[top,0],[belt,.045]],[[belt,.045],[belt+.035,.062]]]){
        const mark=(du,row)=>panel(u+du,row,Math.min(row[1],.002));
        quad(mark(-.004,l),mark(.004,l),mark(.004,h),mark(-.004,h),seam);
      }
    }
    for(const u of [-.143,.826]){
      const at=(du,h,d)=>garnish(u+du,top-h,d);
      quad(at(-.093,.068,.006),at(.093,.068,.006),at(.08,.028,.006),at(-.082,.028,.006),trim);
      const p=at(-.079,.05,.001),q=at(.079,.05,.001),r=at(.084,.032,0),t=at(-.085,.032,0);
      quad(p,q,r,t,sport?col:silver,[.54,.54,1.12,1.12]);
      quad(t,r,at(.082,.024,.012),at(-.08,.024,.012),col);
      quad(at(-.08,.061,.011),at(.08,.061,.011),q,p,trim);
    }
  }
  if(distant)return; // Only the full mesh owns the contact patch and collider.
  const a=L+.462,b=W+.49;
  shade.quad(pos(-a,.014,-b),pos(-a,.014,b),pos(a,.014,b),pos(a,.014,-b),0xffffff);
  solid(x,z,length,width,ground,angle,H);
}
