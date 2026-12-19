import {batch,paint,seeded} from './street-kit.js';

// Every strip below is an estimate of finishes on a generated wall, never
// evidence of a particular entrance, dwelling, occupant or business.
// The first 512 px accommodate eight rows of eight apartment windows.
// Other buildings and shops retain their original strips.
const W=1024,H=2048;
const white=Array(4).fill([.395,.095]).flat();
const apronUV=[.44,.096,.44,.123,.69,.123,.69,.096];
// Sample one bay per 128 texels. Recessed and projecting runs have
// independent finishes but share the same horizontal joints across levels.
function spandrel(bank,start,length) {
  const a=start/8,b=a+length/8,t=(126-bank*32)/H,v=t-28/H;
  return [a,v,a,t,b,t,b,v];
}
const stoneUV=[.713,.073,.713,.119,.987,.119,.987,.073];
const pierUV=[.427,.067,.427,.087,.703,.087,.703,.067];
function strip(row,index,count) {
  const a=index/4,b=a+count/4,t=1-(row*256+9)/H,v=t-238/H;
  return [a,v,a,t,b,t,b,v];
}
// Shift and, when appropriate, reverse a whole run of glazing together.
// The integer bay pitch, aperture centre and every joint stay put. This
// variation uses a pair of triangles per run of up to eight bays.
function glazingUV(row,phase,level,count) {
  let n=Math.imul(phase^(level+1)*40503,0x85ebca6b);
  n=Math.imul(n^(n>>>16),0xc2b2ae35);
  const a=((n>>>9)&7)/8,b=a+((n&128)?-count:count)/8;
  const t=1-(row*256+((n>>>13)&1)*128+5)/H,v=t-118/H;
  return [a,v,a,t,b,t,b,v];
}
function shuffled(count,seed) {
  const deck=Array.from({length:count},(_,i)=>i);
  const rand=seeded(Math.imul(seed,0x9e3779b1));
  for(let i=deck.length-1;i>0;i--){
    const j=Math.floor(rand()*(i+1));
    [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  return deck;
}
// A stack keeps the aperture widths aligned across floors. Draw from a
// shuffled deck of offsets, directions and fabrics, so even a 25-storey
// block has no duplicate upper-floor run. No extra quads or materials.
// Rows 0–1 are inset sashes, 2–4 enclosed balconies, 5–7 alternating widths.
function apartmentStack(bank,seed) {
  const mixed=bank===5,perRow=mixed?8:16;
  const deck=shuffled((bank?3:2)*perRow,seed);
  return (level,count)=>{
    const pick=deck[level%deck.length],flip=pick&1;
    // Reversed runs start on the previous bay, so adjust the parity.
    const start=mixed?(pick&6)|((seed^flip)&1):(pick>>1)&7;
    const row=bank+Math.floor(pick/perRow);
    const a=start/8,b=a+(flip?-count:count)/8;
    const t=1-(row*64+4)/H,v=t-56/H;
    return [a,v,a,t,b,t,b,v];
  };
}

// The material covers glass, coloured plaster and metal in a single draw.
// Keep a second, half-resolution map of the sky visible in the panes. A
// Fresnel term varies this contribution as the eye moves past the façade.
// Black gutters leave the sills, stone and opaque displays unlit by it.
const sashLeft=(row,i)=>row>=2&&(row<5||i%2===0)?10:32;
const officeJamb=[0,0,34,13,59,51,1];
function skyPanes(B,scene){
  return paint(B,scene,'district-pane-sky',W/2,H/2,ctx=>{
    ctx.scale(.5,.5);
    ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
    const random=seeded(4360);
    function reflect(l,r,t,b,splits,bar){
      // A dark header casts onto the glass. Reflected sky gives way to
      // nearby roofs in the lower pane. Fixed casements vary slightly.
      const g=ctx.createLinearGradient(0,t,0,b);
      g.addColorStop(0,'#263950');g.addColorStop(.18,'#bbcfd9');
      g.addColorStop(.63,'#67889c');g.addColorStop(1,'#293339');
      let a=l;
      for(const x of [...splits,r]){
        ctx.globalAlpha=.4+.6*random();
        ctx.fillStyle=g;ctx.fillRect(a+1,t,x-a-2,b-t);
        a=x;
      }
      ctx.globalAlpha=1;
      ctx.fillStyle='#000';ctx.fillRect(l,bar,r-l,2);
    }
    for(let row=0;row<8;row++)for(let i=0;i<8;i++){
      ctx.save();ctx.translate(i*128,row*64);
      const l=sashLeft(row,i),splits=l===10?[32,53,75,96]:[53,75];
      reflect(l,128-l,12,39,splits,row===0||row>=5?19:39);
      ctx.restore();
    }
    for(let row=2;row<=5;row++)for(let i=0;i<16;i++){
      ctx.save();ctx.translate((i%8)*128,row*256+(i>>3)*128);
      const left=officeJamb[row]/2;
      reflect(left,128-left,21,102,[53,75],42);
      ctx.restore();
    }
  });
}

function finishes(B,scene) {
  if(!scene.getEngine().getRenderingCanvas())return;
  return paint(B,scene,'district-elevations',W,H,ctx=>{
    // Resume the original random stream at the first education strip.
    const glazingRandom=seeded(450116914);
    // Preserve the original shop atlas random stream at row 6, including
    // the displayed products and plinth stones, as window designs change.
    const shopRandom=seeded(2999455764);
    function rect(x,y,w,h,color){
      ctx.fillStyle=color;
      ctx.fillRect(x,y,w,h);
    }
    function fade(y,h,colors){
      const g=ctx.createLinearGradient(0,y,0,y+h);
      colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
      return g;
    }
    function along(x,w,colors){
      const g=ctx.createLinearGradient(x,0,x+w,0);
      colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
      return g;
    }
    // The middle 64 pixels coincide with the physical sash. Fixed side
    // panels, reflected silhouettes and fabrics are illustrative finishes.
    const homes=seeded(2724);
    function apartment(row,i){
      const l=sashLeft(row,i),wide=l===10,r=128-l,w=r-l;
      const kind=(i*3+row*5)%8;
      const unit=seeded(3417+row*621+i*271);
      const clear=['#9bbdce','#668a9c','#b8c8cb','#7e9faa'][Math.floor(homes()*4)];
      ctx.save();ctx.translate(i*128,row*64);
      rect(0,0,128,64,'#f2f2ed');
      // Irregular mineral flecks and faint wash on the reveal. Keep the
      // central walls clean so the apartment colours survive mipmapping.
      const wash=seeded(842+row*567+i*31);
      for(let n=0;n<50;n++){
        const x=n%2?wash()*l:r+wash()*l;
        rect(x,2+wash()*57,.6+wash()*1.7,.9+wash()*3,n%3?'#73654c0e':'#ffffff66');
      }
      // Soft weathering follows the sill and the edge of the return.
      // Keep it local to each bay so floors don't read as long dark bands.
      for(const x of [l-5,r+1]){
        rect(x,9,4,52,along(x,4,['#584d3d00','#61584823','#594b3400']));
        for(let j=0;j<3;j++)rect(x+unit()*4,54,1+unit()*2,4+unit()*6,'#57453414');
      }
      rect(l-5,7,w+10,50,'#6866602c');
      rect(l-4,8,w+8,48,'#939795');
      rect(l-3,9,w+6,46,'#fbfbf7');
      rect(l-1,10,w+2,44,'#3b484d');
      rect(l,11,w,42,fade(11,42,['#4b6373',clear,'#536876','#2c414c']));
      // Reflected rooftops and staggered bays on the opposite block.
      for(let x=l;x<r;){
        const span=Math.min(9+Math.floor(homes()*18),r-x);
        const h=10+Math.floor(homes()*21);
        rect(x,53-h,span,h,'#1b35475e');
        rect(x,53-h,span*.26,h,'#bad6df44');
        for(let y=55-h;y<53;y+=5)rect(x+1,y,span-1,1,'#e9f3ff26');
        x+=span;
      }
      if(kind===1||kind===5){
        const drop=Math.floor((kind===1?25:10)+homes()*15);
        rect(l,11,w,drop,kind===1?'#e2d8c5eb':'#d1dddfd2');
        for(let y=12;y<11+drop;y+=3)rect(l,y,w,1,'#43536449');
        rect(l,11+drop,w,2,'#17283a9e');
      }else if(kind===3){
        // Folded linen behind the glazing, below the upper sash channel.
        rect(l+5,25,w-10,1,'#43515e');
        for(let x=l+8;x<r-12;x+=16){
          const h=9+Math.floor(homes()*11);
          rect(x,25,12,h,['#ede5d3','#a3bdd1','#b3a89e'][Math.floor(homes()*3)]);
          rect(x+2,25,2,h,'#ffffff40');rect(x+9,25,2,h,'#4b586037');
        }
      }else if(kind!==0){
        const gap=kind===2?.05:kind===6?.36:.65;
        const edge=l+w*(1-gap)*homes();
        const fabric=['#e5ddd0','#b8cad4','#dfd4b9','#d0d5ce'][(i+row)%4];
        for(let x=l;x<r;x+=2){
          if(x>=edge&&x<edge+gap*w)continue;
          rect(x,11,2,42,fabric);
          rect(x,11,2,42,'rgba(29,47,63,'+(.19+.14*Math.sin(x*.83+Math.sin(x*.26)))+')');
        }
      }
      rect(l,11,w,42,along(l,w,['#20334285','#3184ac10','#ddf4ff32','#27456436']));
      // One partly open or deeply shaded panel; preserve the centre joints.
      if(kind===4||kind===7)rect(i%2?32:75,11,21,42,'#142637a3');
      if(row>=5)rect(l,11,w,42,'#1d39442a');
      if((kind===0||kind===6)&&unit()<.74){
        const middle=(i+row)%2?l+11:r-23;
        for(let plant=0;plant<3;plant++){
          const u=middle+plant*7,b=37-unit()*5;
          rect(u-2,38,6,5,plant===0?'#b1825e':'#ddd6bd');
          rect(u,b-6,1,44-b,'#4f6343');
          for(let j=0;j<7;j++)
            rect(u+unit()*7-4,b+unit()*7-8,2+unit()*2,3,j%2?'#324a38':'#719058');
        }
      }
      // Fit a little depth behind the glass. Fixed-width curtains and
      // dark sliding screens should break up the highlights between flats.
      const side=i%2?l:r-21;
      if(kind===0||kind===4||kind===7){
        const opening=kind===0?Math.round(w*.52):21;
        const screen=side===l?l:r-opening;
        rect(screen,11,opening,42,fade(11,42,['#0d1d2ae8','#20303ccb','#181e22ce']));
        rect(screen+1,14,opening-2,1,'#d9d6bc70');
        rect(screen+2,15,1.25,36,'#b7bcbaab');
        if(kind===7)for(let y=17;y<40;y+=2)rect(screen+2,y,opening-3,1,'#c4dad738');
      }
      if(kind===2||kind===5){
        const shade=kind===5?'#e2e1d5e6':'#fff2dbd0';
        const edge=i%2===0?l:r-(wide?42:22);
        rect(edge,11,wide?42:22,41,shade);
        for(let j=1;j<(wide?40:21);j+=4)rect(edge+j,11,2,41,'#74777059');
      }
      // A few enclosed balconies show a slim drying rack and the lighter
      // unpainted ends of the frame behind the outer handrail.
      if(wide&&kind===3){
        rect(13,23,58,1,'#243334');rect(14,24,1,16,'#d0cbb9');
        for(let j=0;j<5;j++){
          const x=17+j*11;
          rect(x,24,9,11+unit()*7,['#b7c6ce','#d3c6ab','#626a7c','#ebe3d5','#735d56'][j]);
          rect(x+2,24,1,11,'#ffffff63');
        }
      }
      if(!wide&&(kind===1||kind===6)){
        // Keep the outdoor unit on opaque plaster beside an inset sash.
        const x=(i+row)%2?4:99;
        rect(x-2,34,27,18,fade(34,18,['#262e3370','#262e33a0','#262e3300']));
        rect(x,33,24,14,'#d6d6cd');rect(x,32,24,1.5,'#fafaf7');
        rect(x+1,34,13,12,'#6a6f70');
        for(let y=0;y<10;y++){
          const dx=Math.sqrt(25-(y-5)**2);
          rect(x+7-dx,35+y,2*dx,1,y%2?'#222f33':'#92999a');
        }
        for(let j=0;j<3;j++)rect(x+16,35+j*2,6,1,'#717a7a');
        rect(x+16,43,4,1.5,'#58717c');
      }
      // The top of the glass picks up cooler sky light above the rooms.
      rect(l,11,w,25,fade(11,25,['#c8eaff55','#d7f3ff1c','#d7f3ff00']));
      rect(l,11,w,42,along(l,w,['#16222c66','#16222c00','#16222c00','#16222c00','#16222c42']));
      for(const x of (wide?[32,53,75,96]:[53,75])){
        rect(x,11,3.3,42,along(x,3.3,['#15283db0','#15283d00']));
        rect(x-1,11,3,42,'#22333b9c');rect(x-1,11,1.25,42,'#eff1eb');
      }
      if(row===0||row>=5){
        rect(l,19,w,2,'#24394599');rect(l,19,w,1,'#e5e9e7');
      }
      // Rail shadows and a raised sill. Keep slab edges understated so
      // they don't merge into a high-contrast stripe across the building.
      rect(l,11,w,9,fade(11,9,['#0c1627a1','#18324200']));
      rect(l,40,w,13,row>=2&&row<5?'#526f7ba8':'#07172859');
      for(let x=l;x<r-1;x+=4.5){
        rect(x+.9,40,.9,13,'#28323a9c');rect(x,40,.9,13,'#c4cfce');
      }
      rect(l-1,39,w+2,2.4,'#344653');rect(l-1,39,w+2,1,'#f2f4f0');
      rect(l-4,55,w+8,6,fade(55,6,['#16202dac','#272b363c','#1c283400']));
      rect(l-4,53,w+8,1.5,'#f9faf4');
      rect(l-4,54.5,w+8,1,'#6f7577');
      ctx.restore();
    }
    // A painted reveal sits behind the existing near-field sash. Each
    // treatment depicts reflected light and fabric only, never activity.
    function behindGlass(l,r,top,bottom,row,i) {
      const w=r-l,h=bottom-top;
      const cool=['#8ba8b9','#a2b7c0','#627d8c','#b1b9ba'][(i+row)%4];
      const light=['#455563','#24333d','#364249','#475965'][(i*7+row)%4];
      rect(l,top,w,h,fade(top,h,['#121f29',cool,light,'#1e2a32']));
      // Reflections at different heights, interrupted by the panel joints.
      for(let x=l;x<r;){
        const width=Math.min(12+glazingRandom()*37,r-x),rise=28+glazingRandom()*45;
        rect(x,bottom-rise,width,rise,'#19283080');
        rect(x,bottom-rise,width*.3,rise,'#98bdcc28');
        x+=width;
      }
      const shade=(i+row*3)%16;
      if(row===5){
        const cloth=['220,207,180','186,199,201','204,194,181','235,229,206'][i%4];
        const left=[.02,.15,.49,.09,.04,.95,.23,.34,.12,.04,.28,.04,.3,.04,.01,.1][shade];
        const right=[.01,.55,.43,.14,.1,.05,.13,.23,.5,.11,.03,.87,.47,.18,.02,.32][shade];
        for(let x=l;x<r;x+=2){
          if(x>l+w*left&&x<r-w*right)continue;
          const alpha=.76+Math.sin(x*.29+.6*Math.sin(x*.11))*.15+glazingRandom()*.08;
          rect(x,top,2,h,'rgba('+cloth+','+alpha+')');
        }
      }
      if(row===4||shade===4||shade===9||shade===12||row===2&&i%3!==0){
        const drop=16+glazingRandom()*(row===2?112:147);
        rect(l,top,w,drop,'#cec6b8e6');
        for(let y=top;y<top+drop-3;y+=6)rect(l,y,w,2,'#34424c60');
        rect(l,top+drop,w,4,'#26354199');
      }
      // More sky on some glass, deeper shade behind others. Keep this
      // variation on the glass, not on the adjoining walls or railings.
      if(row===5){
        const glaze=['#2e5a805c','#dec79d40','#d8edf765','#01142565','#aacbd520','#081b3161'];
        rect(l,top,w,h,glaze[shade%glaze.length]);
      }
      // Raised bottom channel, shadow on the window reveals and a soft
      // reflection across the upper pane to retain the depth at distance.
      rect(l,top,w,h,along(l,w,['#0f1d278a','#394b5400','#c0ddeb14','#11212b26']));
      rect(l,top,w,h*.55,fade(top,h*.55,['#28435533','#c2dfeb38','#8aa8bb00']));
      rect(l,bottom-7,w,7,'#25354091');
      rect(l-15,top-12,w+30,8,'#303b4554');
      rect(l-9,top-5,7,h+11,'#4050598a');
      rect(r+3,top-5,7,h+11,'#ffffff66');
    }
    rect(0,0,W,H,'#fff');
    for(let row=0;row<8;row++)for(let i=0;i<8;i++)apartment(row,i);
    for(let row=2;row<=6;row++)for(let i=0;i<(row===6?4:16);i++) {
      ctx.save();
      const school=row===2, transit=row===3, shop=row===6;
      const random=shop?shopRandom:glazingRandom;
      if(shop)ctx.translate(i*256,row*256);
      else {
        ctx.translate((i%8)*128,row*256+(i>>3)*128);
        ctx.scale(.5,.5);
      }
      const trim=school?'#e0d8c6':transit?'#94aaaf':'#c4c8c8';
      const surround=['#efece4','#e8ebea','#a6634a','#586971','#adb5b9','#cec9c1','#6b7579'][row];
      rect(0,0,256,256,surround);
      if(school) {
        for(let y=0;y<256;y+=9)for(let x=-(y%2)*12;x<256;x+=24){
          rect(x,y,23,8,random()<.55?'#873d2e':'#9a5038');
        }
      } else {
        const spacing=row===4?12:64;
        for(let x=0;x<256;x+=spacing) {
          rect(x,0,1.5,256,'#14212c35');
          rect(x+1.5,0,1,256,'#ffffff88');
        }
      }
      // The central half of each bay lines up with the generated glazing.
      // The side sections on the wider balconies are fixed tinted returns.
      const l=officeJamb[row],r=256-l;
      const top=shop?7:39,bottom=shop?247:213;
      rect(l-8,top-8,r-l+16,bottom-top+16,'#18262a66');
      rect(l-6,top-5,r-l+12,bottom-top+10,trim);
      rect(l-2,top-2,r-l+4,bottom-top+4,'#233038');
      if(shop) {
        rect(l,top,r-l,bottom-top,fade(top,bottom-top,
          ['#293947',i===2?'#aab5ba':'#819cae','#4d697a','#253946']));
        for(let x=l;x<r;x+=18) {
          const h=16+random()*35;
          rect(x,bottom-h,Math.min(18,r-x),h,'#17232d59');
        }
        // Reflected skyline, ceiling lights, backlit anonymous display racks
        // and low opaque kicks. No sign text, door cuts or interactive bays.
        rect(7,41,242,202,fade(41,202,['#34404a','#1e303b','#564d40']));
        for(let x=17;x<235;x+=77) {
          rect(x,57,56,10,'#fff4c522');rect(x+4,59,48,3,'#fff6d3');
          if(i===0){
            rect(x+2,86,61,136,'#161d24aa');
            for(let y=107;y<=217;y+=27) {
              for(let a=0;a<6;a++) {
                const h=Math.floor(random()*14+6);
                const colors=['#aba99d','#c9854f','#8198a2','#737550','#a64638','#d5bb7b'];
                rect(x+5+a*9,y-h,7,h,colors[Math.floor(random()*6)]);
              }
              rect(x+2,y,60,4,'#9e9381');
              rect(x+3,y+4,59,3,'#141a1e88');
            }
          }else if(i===2){
            // Frosted panels and open timber shelving, no lettering.
            rect(x+5,91,53,68,'#acb6b0');rect(x+8,94,47,62,'#7c9395');
            rect(x+8,160,51,3,'#dbbf92');
            rect(x+11,170,44,33,'#755947');
            rect(x+5,169,55,4,'#e3cda4');
          }else if(i===3){
            const h=21+random()*26;
            rect(x+30,56,2,h,'#171b1c');
            rect(x+21,56+h,20,10,'#c29151');
            rect(x+16,66+h,30,6,'#fff1b5');
            rect(x+4,h+72,56,45,fade(h+72,45,['#ffe1a233','#ffe1a200']));
            rect(x+4,162,60,53,'#7b6153');rect(x,158,67,5,'#e0b481');
          }
        }
        if(i===1){
          rect(7,30,242,129,'#a7a39d');
          for(let y=38;y<160;y+=6) {
            rect(7,y,242,2,'#6c787e');rect(7,y+2,242,1,'#ece7d8');
          }
          rect(7,160,242,5,'#465360');
        }
        rect(0,64,256,137,fade(64,137,['#a3d4e482','#7c9aaa37','#65819022']));
        for(const x of [35,121,184])rect(x,19,24,215,'#eff7ff15');
        rect(0,229,256,27,'#35414a');
      }else behindGlass(l,r,top,bottom,row,i);
      const bars=shop?[64,128,192]:[106,150];
      for(const x of bars){
        rect(x-2,top,6,bottom-top,'#253036ae');
        rect(x-2,top,3,bottom-top,shop?'#637175':trim);
      }
      const y=shop?31:84;
      rect(l,y,r-l,7,'#28373c');rect(l,y,r-l,4,trim);
      rect(l,top,r-l,32,fade(top,32,['#0d1822a5','#0d182200']));
      rect(0,0,256,30,fade(0,30,['#1f2a3690','#1f2a3600']));
      if(!shop) {
        rect(l-8,220,r-l+16,29,fade(220,29,['#1927359c','#1f2a3600']));
        rect(l-7,217,r-l+14,3,'#eff0e7');
      }
      ctx.restore();
    }
    // Pack the trim into the top half of the last atlas row. Its lower
    // half runs the full texture width, so slab seams can follow the real
    // bay pitch even when an elevation wraps through the end of the atlas.
    ctx.save();ctx.translate(0,1792);
    ctx.save();ctx.scale(.99,.5);
    rect(0,0,384,256,'#d0d0c8');
    rect(12,17,229,222,'#9ba3a6');
    for(let y=0;y<205;y++){
      const dx=Math.sqrt(Math.max(0,102*102-(y-102)**2));
      rect(125-dx,26+y,dx*2,1,y%5?'#36434b':'#c2c5bd');
    }
    for(let x=28;x<228;x+=12)rect(x,26,1.5,204,'#bbc1bb');
    for(let y=37;y<157;y+=8)rect(264,y,98,3,'#738184');
    rect(261,175,69,16,'#648098');rect(261,199,47,5,'#888c85');
    ctx.restore();
    // The west end numbers share two small unused patches, clear of the
    // untextured white sample at (404,61) and the condenser on the left.
    if(ctx.fillText){
      ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold 21px Arial, sans-serif';
      for(const [number,y] of [['117',5],['205',94]]){
        rect(381,y-3,47,32,number==='117'?'#65758b':'#637287');
        ctx.fillStyle='#f8f8f6';ctx.fillText(number,404.5,y+13);
      }
      ctx.restore();
    }
    rect(430,0,300,64,fade(0,64,['#73777a','#e4e5e3','#ffffff','#a4a9ab']));
    rect(430,5,300,2,'#f6f7f5');rect(430,7,300,1,'#787d7f');
    rect(430,28,300,1,'#757a7d');rect(430,29,300,1,'#e8eae8');
    const weather=seeded(2107);
    // Bake twice as many ground joints per strip to free faces for upper returns.
    ctx.save();ctx.translate(730,0);ctx.scale(.5,1);
    for(let j=0;j<12;j++)for(let k=0;k<2;k++){
      const u=j*47,y=12+k*47;
      rect(u,y,47,47,'#636769');
      rect(u+1,y+1,45,45,shopRandom()>.45?'#c7c7c3':'#d9dada');
      rect(u+1,y+1,45,1.5,'#fcfaf5');
      rect(u+1,y+32,45,14,fade(y+32,14,['#58452600','#56412824']));
      for(let n=0;n<180;n++){
        const x=u+1+weather()*43,t=y+2+weather()*42;
        rect(x,t,.6+weather()*1.3,.6+weather(),n%3?'#3b38302b':'#fffbec6e');
      }
    }
    ctx.restore();
    rect(430,73,296,51,along(430,296,['#696d72','#e1e2e1','#ffffff','#f9f9f8','#9b9fa4']));
    for(const x of [471,490,667,686]){
      rect(x,73,6,51,'#242c365d');rect(x+6,73,4,51,'#ffffffe0');
    }
    // Four painted slab sections. The leading edge reads as a narrow
    // lip when seen from the pavement, with a falloff under the frame.
    // No new openings or collision surfaces. Vents and wear are illustrative.
    for(let bank=0;bank<4;bank++)for(let i=0;i<8;i++){
      const t=128+bank*32,x=i*128;
      const sill=bank===2||bank===3?7:29;
      rect(x,t,128,32,fade(t,32,['#a1a29e','#efefeb','#fafaf6','#f3f4f1','#eaeae7']));
      if(bank===1||bank===2){
        const start=x+(bank===2?10:30),width=bank===2?108:68;
        rect(start-1,t+1,width+2,15,'#babab8');
        rect(start,t+1,width,14,fade(t+1,14,bank===2?
          ['#344c5b','#6d8891','#7b9096']:['#889493','#d7d6ce','#dfded5']));
        for(let v=start+width/4;v<start+width;v+=width/4){
          rect(v-1,t+1,2,14,'#39444996');rect(v,t+1,1,14,'#fffdf1da');
        }
        rect(start-1,t+15,width+2,1,'#ffffff');
        rect(start-1,t+16,width+2,3,fade(t+16,3,['#3637397a','#31394b00']));
      }
      if(bank!==0){
        const y=t+(bank===1?24:bank===2?21:8);
        rect(x,y,128,1,'#ffffff');rect(x,y+1,128,1.5,'#5e635fc5');
        rect(x,y+2.5,128,4,fade(y+2.5,4,['#23333955','#48555b00']));
      }
      for(const dx of [0,123]){
        rect(x+dx,t,5,32,along(x+dx,5,['#615b5327','#ffffff3b','#3d474f17']));
      }
      for(let j=0;j<22;j++){
        const u=x+4+weather()*116,h=3+weather()*(sill-2);
        rect(u,t,.4+weather()*2.7,h,fade(t,h,['#4e4e4429','#4e4e4400']));
      }
      if((bank===3&&i===5)||(bank===0&&i===3)){
        const v=x+91;
        rect(v,t+13,16,10,'#898f90');rect(v+1,t+14,14,9,'#bec1bc');
        for(let j=0;j<4;j++)rect(v+1,t+14+j*2,14,1,'#686e70');
        rect(v,t+23,16,1,'#f4f3ed');
      }
    }
    ctx.restore();
  });
}

function category(b) {
  if(b.kind==='apartment')return 'apartment';
  if(b.kind==='commercial')return 'retail';
  if(b.use==='교육연구시설'||b.campusFinish)return 'education';
  if(b.use==='train_station')return 'station';
  if(['industrial','garage','공장','창고시설','자동차관련시설','운수시설'].includes(b.use))return 'industrial';
  return 'general';
}
const profiles={
  apartment:[0x49657a,0x976954,0x446761,0x894f41,0x435874,0x997953],
  retail:[0x596570,0x866254,0x435866,0x4d6260],
  education:[0x824937,0x925542],station:[0x215771],
  industrial:[0x5d7385,0x567b77,0x66707c],general:[0x81766e,0x777e85,0x80695c,0x687879],
};
const rowStyle={apartment:0,education:2,station:3,industrial:4,general:5,retail:5};
const plaster=[0xf0ede4,0xe4eaeb,0xe9e0d0,0xe6e7e4,0xcedbdc,0xe9dbca];
// Pair with the same building's pier colour. The high bits of adjacent
// building IDs alone would give entire streets the same wall finish.
const towerPlaster=[0xe6eef0,0xffefd9,0xdce8df,0xf4e8df,0xd2deec,0xf3e8ce];
const lintels=[0xc5d0d8,0xd4c5b6,0xc3cfc5,0xcfb9ad,0xb1c0ca,0xd9ccb9];

// A complete row is required. Sparse geometry cannot justify filling the
// missing bays, and shared or clipped wall fragments get no guessed glass.
function completeRow({x,z,c,s,w},windows){
  const n=windows.length,step=w/n;
  if(step<2.99||step>6.41)return false;
  windows.sort((a,b)=>(a.mx-b.mx)*c+(a.mz-b.mz)*s);
  return windows.every((o,i)=>Math.abs((o.mx-x)*c+(o.mz-z)*s-(i+.5)*step)<.003&&
    Math.abs(o.w-step*.5)<.003&&Math.abs(o.h-1.35)<.003&&o.dx*c+o.dz*s>0);
}

// A break in the slab has to land on a common solid jamb. Group whole
// stacks, keeping every strip inside the eight-bay glazing atlas. Mirror
// the returns or project the middle according to the building, not floor.
function balconyRuns(count,phase,design,depth) {
  const size=Math.max(2,Math.ceil(count/8));
  const cut=[0];
  for(let n=1;n<size;n++){
    const drift=(phase%3-1)*(n*2>size?-1:1);
    const target=Math.round(n*count/size)+drift;
    cut.push(Math.max(count-8*(size-n),Math.min(cut[n-1]+8,target)));
  }
  cut.push(count);
  return cut.slice(1).map((end,index)=>{
    const inset=(index+design)%2===0;
    return {start:cut[index],end,depth:inset?.084:depth};
  });
}

// A simple long slab has two short ends. Only classify generic, unmeasured
// four-sided shells. Compound footprints and observed buildings keep their
// own surveyed breaks. Use the same rule for the address plates.
export function isSlabEnd(b,w) {
  if(b.facadeStatus!=='schematic_not_surveyed'||b.kind!=='apartment'||b.height<24||
     b.rings?.length!==1||b.rings[0].length!==5||w<8||w>22)return false;
  const ring=b.rings[0];
  return ring.slice(1).some(([x,z],i)=>Math.hypot(x-ring[i][0],z-ring[i][1])>w*2.4);
}

function slabEnd(wall,rows,quad,cheek,stone,core,design,stats) {
  const {w,h,b}=wall,top=b.height;
  const side=(h&4)?1:-1,offset=side*w*.27;
  const l=w/2+offset-w*.086,r=w/2+offset+w*.086;
  const rib=design===1||design===2;
  const outer=[0x657a8c,0x8c796b,0x778988,0x748096][design];
  const all=design===0?core:stone;
  const y0=rows[1][0]-.9,end=top-.26;
  for(const [j,[y,line]] of rows.entries()){
    for(const o of line)o.covered=true;
    const a=j?y-.9:.69,z=j+1<rows.length?rows[j+1][0]-.9:end;
    const color=j<(design===1?3:2)?outer:all;
    quad(0,w,a,z,.083,.083,color,[.916,.949,.993,.968]);
    if(j)quad(0,w,a,a+.048,.113,.113,color,[.68,.95,.95,.68]);
  }
  // Return the strip above the base and leave the centre clear of the
  // number plate. A subset of blocks has one stack of small side lights.
  cheek(l,y0,end,.083,.26,core,.69);
  cheek(r,y0,end,.26,.083,core,.56);
  quad(l,r,y0,y0,.083,.26,0x67717a);
  quad(l,r,end,end,.26,.083,stone);
  quad(l,r,y0,end,.26,.26,outer,[.69,1,1,.69],pierUV);
  if(rib){
    const glass=apartmentStack(0,h);
    for(let j=1;j<rows.length;j++){
      const y=rows[j][0];
      // Crop the plaster margins of an inset pane on a narrow stair bay.
      const uv=glass(j,1),inset=(uv[4]-uv[0])*.185;
      uv[0]+=inset;uv[2]+=inset;uv[4]-=inset;uv[6]-=inset;
      quad(l+.2,r-.2,y+.22,y+1.49,.3,.3,core,[.86,1,1,.86],uv);
      stats.glassRuns++;
    }
  }
  const a=side<0?w-.65:.15;
  quad(a,a+.5,.69,end,.123,.123,outer,.98);
  quad(a+.04,a+.09,.69,end,.147,.147,core);
  quad(0,w,end,top-.08,.27,.27,outer);
  quad(0,w,end,end,.083,.27,0x59646e);
}

// docs/reference/guil_legacy_scene_v13.json, neighborhoodExteriors
// 117 and 205. Match compass directions instead of the old four edge IDs:
// the newer NGII ring splits the same elevation at every change of plane.
// The proportions below are visual estimates. The shell and walkable ground
// always come from the current map. No door, stair or access is inferred.
function observedElevation(wall,rows,quad,cheek,stats) {
  const {b,c,s,w,h,i}=wall,top=b.height;
  const jugong=b.id==='way/252997591'&&top===36;
  const hyundai=b.id==='way/252997598'&&top===45;
  // Two short north-facing returns in the current footprint line up
  // with the stair cores. Keep their ground floor entirely untouched.
  if(jugong&&c>.97&&w>1.9&&w<2.2&&!wall.rows.size&&
     (Math.abs(wall.x+.86)<.12||Math.abs(wall.x-32.97)<.12)){
    const open=wall.x<1;
    const glass=apartmentStack(0,h);
    quad(0,w,2.86,top-.16,.058,.058,0xe7e8e7);
    for(let j=1;j<12;j++){
      const y=1+j*3;
      if(open){
        quad(.18,w-.18,y,y+1.45,.083,.083,0x2b353f,[1,.46,.46,1]);
        quad(.18,w-.18,y-.1,y,.17,.17,0xb5bec0);
        quad(.18,w-.18,y+1.45,y+1.5,.085,.18,0x56606c);
      }else{
        quad(.04,w-.04,y+.1,y+1.54,.087,.087,0xf0f1ee,1,glass(j,1));
        stats.glassRuns++;
      }
    }
    return true;
  }
  if(!(jugong||hyundai)||rows.length!==top/3||rows.some(([y],k)=>y!==1+k*3))return false;
  const west=s<-.97&&w>8&&w<12;
  const north=c>.97&&w>4.8;
  const south=c<-.97&&(jugong?w>4.8:w>59&&w<61);
  if(!west&&!north&&!south)return false;
  const slate=jugong?0x65758b:0x637287,whiteWall=0xe6e7e5;
  const panel=(l,r,y,Y,d,col,light)=>quad(l,r,y,Y,d,d,col,light);
  const first=hyundai&&!west?1:0;
  const bottom=first?2.81:.69;
  for(const [,line] of rows.slice(first))for(const o of line)o.covered=true;
  panel(0,w,bottom,top-.16,.068,west||hyundai?slate:whiteWall,[.74,1,1,.74]);
  const ledge=(l,r,y,d,col)=>{
    quad(l,r,y,y+.05,.069,d,0x515d67,.78);
    panel(l,r,y+.05,y+.145,d,col,[.79,1,1,.79]);
    quad(l,r,y+.145,y+.145,d,.069,whiteWall);
  };
  if(west){
    for(let y=3;y<top;y+=3){
      panel(0,w,y-.046,y,.103,0x4e5e71);
      panel(0,w,y,y+.042,.103,0x8292a5);
    }
    if(jugong){
      for(const l of [0,w-1.04])panel(l,l+1.04,10.5,top-.16,.133,whiteWall);
      for(let n=1;n<22;n++){
        const u=w*n/22;
        panel(u-.04,u+.04,.7,top-.16,.098,0x55667b);
      }
    }else panel(w-2.26,w-.02,.7,top-.16,.104,whiteWall);
    const y=jugong?30.8:37.8,v=jugong?5:94;
    quad(w*.47-1.93,w*.47+1.93,y-.88,y+.88,.126,.126,0xffffff,1,
      [426/W,(256-v-26)/H,426/W,(256-v)/H,383/W,(256-v)/H,383/W,(256-v-26)/H]);
    return true;
  }
  // Project a stack of matching glazed panels. The returns are continuous
  // across floors, with one ledge under each enclosed balcony.
  function stack(l,r,balcony,finish=whiteWall) {
    const d=balcony?(jugong?.28:.30):.108;
    const glass=apartmentStack(balcony?2:0,(h+i+Math.round(l*100))>>>0);
    const end=top-.19;
    cheek(l,bottom,end,.068,d,finish,.79);
    cheek(r,bottom,end,d,.068,finish,.63);
    for(let j=first;j<rows.length;j++){
      const y=rows[j][0],low=j===first?bottom:y-1,high=j===rows.length-1?end:y+2;
      const sill=y-(balcony?.31:.13),head=y+(balcony?1.74:1.48);
      if(sill>low)panel(l,r,low,sill,d,finish,[.69,1,1,.69]);
      quad(l,r,Math.max(sill,low),head,d,d,finish,[.94,.81,.81,.94],glass(j,1));
      panel(l,r,head,high,d,finish,[.96,.78,.78,.96]);
      if(balcony&&j)ledge(l,r,y-1,d+.066,finish);
      stats.glassRuns++;
    }
    quad(l,r,bottom,bottom,.068,d,0x676f73);
    quad(l,r,end,end,d,.068,whiteWall);
  }
  if(south){
    if(hyundai){
      // In wall coordinates the southern face runs east to west.
      for(const t of [.235,.78]){
        const x=w*(1-t),l=x-3.5,r=x+3.5;
        panel(l,r,bottom,top-.18,.104,0xe5e7e6,[.72,1,1,.72]);
        for(let j=6;j<top;j+=3)panel(l,r,j-.05,j,.137,0xb6bdc1);
      }
      for(const [t,width,balcony] of [[.045,3.56,0],[.12,5.25,1],[.35,6.05,1],[.44,4.15,0],
        [.58,4.15,0],[.67,6.05,1],[.88,5.65,1],[.965,3.46,0]]){
        const center=w*(1-t);
        stack(center-width/2,center+width/2,balcony);
      }
      panel(w*.475,w*.505,bottom,top-.18,.083,0x414b59);
    }else if(w>15){
      const widths=wall.x>40?[.39,.30,.31]:[.31,.30,.39];
      let u=0;
      for(const width of widths){
        stack(u+.23,u+w*width-.23,true);
        u+=w*width;
      }
    }else if(w>6)stack(.38,w-.38,true);
    else panel(.08,w-.08,bottom,top-.18,.087,0x737d81);
    stats.balconies++;
  }else if(jugong){
    // Open corridors follow the stepped footprint on the north. Alternate
    // parapet colours across the sections and retain a shaded rear plane.
    const split=w*(w>10?.53:.44);
    for(const [j,[y,line]] of rows.entries()){
      const d=j?.336:.136;
      quad(0,w,y+.044,y+1.74,.096,.096,0x71828b,[.62,.43,.43,.62],
        glazingUV(5,h+i,j,line.length));
      for(const [l,r,phase] of [[0,split,0],[split,w,1]]){
        const blue=j<3||j>3&&(j+phase+i)%3===0;
        panel(l,r,Math.max(.69,y-1),y+.05,d,blue?0x748599:whiteWall,[.78,.97,.97,.78]);
      }
      if(j)ledge(0,w,y-1,d+.015,whiteWall);
      quad(0,w,y+.05,y+.065,d,.078,whiteWall);
      quad(0,w,y+1.74,y+1.92,.083,.34,0x505866);
      stats.glassRuns++;
    }
    for(const u of [0,w-.16])panel(u,u+.16,2.9,top-.16,.347,whiteWall);
    stats.balconies++;
  }else{
    // The north face of 205 alternates narrow service bays and pairs
    // of wider sashes on the stepped wall sections.
    const inset=w<7,glass=apartmentStack(0,h+i);
    for(let j=1;j<rows.length;j++){
      const y=rows[j][0];
      quad(0,w,y+.14,y+(inset?1.34:1.62),.094,.094,inset?0xb6bfc5:whiteWall,1,
        glass(j,rows[j][1].length));
      panel(0,w,y-1,y+.14,.094,inset?0xb6bfc5:whiteWall,[.8,1,1,.8]);
      panel(0,w,y+(inset?1.34:1.62),Math.min(top-.16,y+2),.094,inset?0xb6bfc5:whiteWall);
      stats.glassRuns++;
    }
  }
  return true;
}

function dress(kit,wall,type,stats){
  const {b,w,pt,h,i,display}=wall;
  // Resolve the afternoon light into local coordinates. Positive tangent
  // means light reaches the left return and casts to the right.
  const tangent=.49*wall.c+.39*wall.s;
  const incidence=Math.max(0,.39*wall.c-.49*wall.s);
  const leftLight=.76+.19*tangent,rightLight=.76-.19*tangent;
  const tone=profiles[type][h%profiles[type].length],top=b.height;
  const home=type==='apartment',school=type==='education',station=type==='station';
  const phase=(h+i*7)>>>0;
  const style=(h>>>7)%6,stone=home?towerPlaster[h%6]:plaster[style],trim=lintels[style];
  const step=school||station?2:2+h%3;
  const tower=home&&top>=24,lightAt=wall.lightAt;
  const daylight=(l,r,y,Y,light)=>{
    if(!lightAt)return light;
    const a=Array.isArray(light)?light:[light,light,light,light];
    return [a[0]*lightAt(l,y),a[1]*lightAt(l,Y),a[2]*lightAt(r,Y),a[3]*lightAt(r,y)];
  };
  const quad=(l,r,y,Y,d,D,color,light=1,uv=white)=>
    kit.quad(pt(l,y,d),pt(l,Y,D),pt(r,Y,D),pt(r,y,d),color,uv,daylight(l,r,y,Y,light));
  const cheek=(u,y,Y,d,D,color,light)=>
    kit.quad(pt(u,y,d),pt(u,Y,d),pt(u,Y,D),pt(u,y,D),color,white,daylight(u,u,y,Y,light));
  function condenser(u,y,d){
    // Limit the estimated penumbra to the opaque margin of the existing
    // condenser. On a wall turned away from the sun only contact remains.
    const lean=tangent*Math.min(1,incidence*4)*.22;
    const drop=.055+Math.min(1,incidence*4)*.21;
    quad(Math.max(.005,u-.035+Math.min(0,lean)),Math.min(w-.005,u+.815+Math.max(0,lean)),y-drop,y+.48,
      d+.006,d+.006,0x626975,[.93,.42,.42,.93]);
    const front=Math.min(.54,d+.28);
    quad(u,u+.78,y,y+.51,front,front,0xfefef8,1,[.004,.064,.004,.123,.368,.123,.368,.064]);
    quad(u,u+.78,y,y,d,front,0xb6bbba,.48);
    quad(u,u+.78,y+.51,y+.51,front,d,0xb6bbba);
    cheek(u,y,y+.51,d,front,0xb6bbba,leftLight);
    cheek(u+.78,y,y+.51,front,d,0xb6bbba,rightLight);
    stats.condensers++;
  }
  const rows=[...wall.rows].filter(([,row])=>completeRow(wall,row)).sort((a,b)=>a[0]-b[0]);
  if(home&&observedElevation(wall,rows,quad,cheek,stats))return;
  if(tower&&isSlabEnd(b,w)&&rows.length===wall.rows.size&&rows.length>2&&rows[0][0]<1.6&&
     rows.every(([y],j)=>y+1.7<top&&(!j||Math.abs(y-rows[j-1][0]-3)<.1))){
    slabEnd(wall,rows,quad,cheek,stone,lintels[h%6],(h^(h>>>7))&3,stats);
    return;
  }
  const upper=rows.filter(([y])=>y>3.3);
  const balcony=home&&w>=9&&upper.length>1&&(phase%5!==0||w>20)&&
    upper.every(([y],j)=>!j||y-upper[j-1][0]<4.3);
  const bays=upper[0]?.[1].length;
  const design=(h^(h>>>7))&3;
  const split=tower&&balcony&&bays>=9&&rows.length===wall.rows.size&&
    rows.every(([,row])=>row.length===bays);
  const body=split?.338:balcony?.265:.078;
  const runs=split?balconyRuns(bays,phase,design,body):null;
  const at=index=>runs?.find(run=>index<run.end)?.depth??body;
  const core=lintels[h%6];
  // A long face may be enclosed, paired or recessed. Side walls retain
  // their narrower windows and a distinct cladding finish.
  const cladding=(h^(h>>>12))>>>0;
  const infill=cladding%2?0:3;
  const glazing=1+(cladding>>>4)%2;
  const offsets=home?shuffled(8,phase):null;
  const capColor=tower&&design===0?trim:tone;
  // Add opaque cheeks and a soffit to the enclosed upper balcony stack.
  // Each projection stops at the last verified bay and stays over 2.5m high.
  if(balcony) {
    const lower=upper[0][0]-.72,cap=upper.at(-1)[0]+1.59;
    // Close each wing at its own depth. A dark return and a deep edge
    // under the first enclosed floor make the break visible from below.
    const sections=runs??[{start:0,end:bays,depth:body}];
    let prev=0;
    for(const {start,end,depth} of sections){
      const l=w*start/bays,r=w*end/bays;
      const inset=depth<body,edge=depth+(inset?.046:.136);
      cheek(l,lower,cap,prev,depth,core,prev<depth?leftLight:rightLight);
      quad(l,r,lower-.13,lower,.018,edge,0x717b80,[.86,.48,.48,.86]);
      quad(l,r,lower,lower+.12,edge,edge,inset?core:stone,[.73,1,1,.73]);
      quad(l,r,lower+.12,lower+.12,edge,depth,stone);
      quad(l,r,cap,cap,depth,0,0xd2d4ce);
      if(split&&!inset){
        const head=cap-.075;
        quad(l,r,head-.04,head,depth,edge,0x525e67);
        quad(l,r,head,cap,edge,depth,stone);
      }
      prev=depth;
    }
    cheek(w,lower,cap,prev,0,core,rightLight);
    stats.balconies++;
  }
  const stacks=home?new Map():null;
  // End walls keep inset glazing. On longer walls choose a consistent
  // enclosure type per group of flats, with the same pitch on all floors.
  for(const [j,[y,windows]] of rows.entries()){
    const high=y>3.3,d=high?body:.078;
    const gallery=high&&balcony;
    const count=windows.length;
    const base=y-.24,head=y+1.59;
    const shade=high?Math.min(.99,home?.9+.1*y/top:.85+.15*y/top):.88;
    const color=home?stone:school?0xfff4eb:station?0xebf7ff:plaster[h%6];
    // Re-phase very long elevations along existing window boundaries,
    // never in the middle of an opening or from a new guessed floor count.
    for(let k=0,part=0;k<count;part++){
      const run=gallery?runs?.[part]:null;
      const end=run?.end??Math.min(count,k+8);
      let uv,bank;
      if(home){
        const mixed=design===0||design===2&&k===0||design===3&&k>0;
        bank=!gallery||w<19?0:mixed?5:2;
        const key=k*8+bank;
        if(!stacks.has(key))stacks.set(key,apartmentStack(bank,phase+k*501));
        uv=stacks.get(key)(j,end-k);
      }else uv=glazingUV(rowStyle[type],phase+k*501,j,end-k);
      const face=run?.depth??d;
      for(let n=k;n<end;n++){
        const o=windows[n];
        o.lift=face-.035;
        // Decode the atlas column in either direction. The near relief
        // frames the same 64 or 108 px pane as the distant wall below.
        if(tower){
          const column=Math.floor(uv[0]*8+Math.sign(uv[4]-uv[0])*(n-k+.5));
          const wide=bank===2||bank===5&&column%2===0;
          o.frameScale=wide?108/64:1;
        }
      }
      const recessed=face<body&&gallery;
      const lit=recessed?shade*.86:shade;
      quad(w*k/count,w*end/count,base,head,face,face,recessed?core:color,[lit*.90,lit,lit,lit*.90],uv);
      k=end;
      stats.glassRuns++;
    }
    stats.rows++;stats.bays+=count;
    if(high){
      const below=rows[j-1]?.[0];
      const lower=below&&y-below<4.3&&(!gallery||below>3.3)?below+1.59:y-.72;
      // Give each block a continuous base, body and contrasting crown.
      // Omit extra solids above the roof or over the display fascia.
      const accent=tower?j<=1+(design===2?1:0)||j===rows.length-1&&design>=2:
        j<=1+style%2||j>=rows.length-1-(style===3?1:0);
      const apron=home?(accent&&(!split||design===0)?tone:accent?trim:stone):
        school?(j===1?tone:0xd7c6aa):station||accent?tone:trim;
      const finish=(start,length,depth)=>{
        if(!home||accent||base-lower<.75)return apronUV;
        const inset=!gallery||w<19||depth<body;
        const bank=inset?infill:design===0?1:glazing;
        // Wash and vent positions shift between floors. The reveal and
        // sill still start exactly on a known opening boundary.
        const cycle=Math.max(0,j-3)>>3;
        return spandrel(bank,(start+offsets[j&7]+3*cycle)&7,length);
      };
      if(split){
        for(const {start,end,depth} of runs){
          const inset=depth<body;
          const fill=inset?(accent?capColor:core):apron;
          quad(w*start/count,w*end/count,lower,base,depth,depth,fill,
            inset?[.69,.92,.92,.69]:[.91,1,1,.91],finish(start,end-start,depth));
        }
      }else quad(0,w,lower,base,d,d,apron,[.86,1,1,.86],finish(0,count,d));
      // Keep visible equipment above pedestrians, away from lower glass.
      if(w>=7&&j<5&&(phase+j*3)%4===0&&!school&&!station){
        let index=1+(phase+j*3)%(count-1);
        if(index%step===0)index--;
        condenser(index*w/count-.39,y-.12,Math.max(at(index-1),at(index)));
      }
    }else{
      quad(0,w,.686,base,.024,d,0x9fa59f,[.66,.93,.93,.66]);
      const n=Math.ceil(w/6.4);
      for(let k=0;k<n;k++)quad(k*w/n,(k+1)*w/n,.02,.636,.043,.043,
        school?0xb3a191:0xa1aaae,[.56,.99,.99,.56],stoneUV);
    }
  }
  if(rows.length) {
    const [first,windows]=rows[0],count=windows.length;
    const last=rows.at(-1)[0];
    if((school||station)&&w>=5&&first<1.5&&top>=5){
      // Narrow masonry lintel at the first storey, not an entrance canopy.
      const lip=station?.51:.32;
      quad(.01,w-.01,2.66,2.66,.011,lip,0x535d62);
      quad(.01,w-.01,2.66,2.79,lip,lip,station?0x367e98:0xd1cbbf,[.72,1,1,.72]);
      quad(.01,w-.01,2.79,2.83,lip,.011,0xb0bab9);
    }
    // Separate neighbouring stacks into runs of two to four bays. Columns
    // stand over solid mullions, never through the near sash geometry.
    const start=balcony?upper[0][0]-.72:Math.max(.69,first-.3);
    const end=last+1.59;
    for(let n=step;n<count;n+=step){
      const strong=(n/step+style)%2===0;
      const u=w*n/count;
      // Keep the deep vertical piers in the solid gap between sashes, above
      // head height and away from the central building number plaque.
      const spine=tower&&balcony&&strong&&Math.abs(u-w*.5)>2;
      const flank=tower&&balcony&&w<19&&count>=3;
      const service=flank&&n===step&&((cladding>>>3)%3!==1);
      const r=service?Math.min(w/count*.18,.77):spine?Math.min(w/count*.065,.38):
        Math.min(w/count*(tower&&balcony&&w>=19?.066:.095),school?.272:home?(strong?.3:.148):.114);
      const col=service?((cladding&1)?tone:trim):
        spine?(design===1||design===3?tone:stone):home||school?(strong?tone:stone):tone;
      // Where a paired run adjoins an inset pane, the solid return
      // can be wider on that side. Never cover the window or its frame.
      const jamb=colIndex=>tower&&balcony&&w>=19&&upper.every(([,row])=>
        row.length===count&&row[colIndex].frameScale===1);
      const L=u-(jamb(n-1)?w/count*.174:r),R=u+(jamb(n)?w/count*.174:r);
      const a=at(n-1),b=at(n);
      const depth=(spine||service)?.49:Math.min(.35,Math.max(a,b)+(strong?.094:.064));
      quad(L,R,start,end,depth,depth,col,[.77,1,1,.77],pierUV);
      cheek(L,start,end,a,depth,col,leftLight);
      cheek(R,start,end,depth,b,col,rightLight);
      if(spine||service){
        quad(L,R,start,start,Math.min(a,b),depth,0x596268);
        quad(L,R,end,end,depth,Math.min(a,b),stone);
        const offset=design%2?-r*.65:r*.65;
        quad(u+offset-.061,u+offset+.061,start,end,depth+.01,depth+.01,design%2?stone:tone);
      }else if((school||home)&&strong){
        // Narrow bevels in the opaque margins deepen the division. Stay
        // behind the existing apartment number and school name plates.
        const offset=.09*tangent*Math.min(1,incidence*3);
        quad(L-.07+offset,L,start,end,a+.009,a+.009,trim,[.74,.95,leftLight*.7,leftLight*.53]);
        quad(R,R+.07+offset,start,end,b+.009,b+.009,trim,[rightLight*.53,rightLight*.7,.95,.74]);
      }
      stats.piers++;
    }
    if(w>5){
      const equipment=type==='industrial'||type==='general'||type==='retail';
      if(equipment&&first>3.3&&phase%2===0)condenser(.11,first-.12,body);
      // Drain stack and collars in the solid margin of a wall.
      if(!display&&!station&&phase%2===0) {
        const u=.14;
        const stop=balcony?start-.08:top-.42;
        quad(u-.028,u+.13,.15,stop,.087,.087,0x586065,.87);
        kit.quad(pt(u,.15,.103),pt(u,stop,.103),pt(u+.058,stop,.151),pt(u+.058,.15,.151),0xbec3bf,white,.8);
        kit.quad(pt(u+.058,.15,.151),pt(u+.058,stop,.151),pt(u+.109,stop,.103),pt(u+.109,.15,.103),0xb3babb,white);
        for(let y=.55;y<Math.min(stop-.08,6);y+=2.5)quad(u-.018,u+.13,y,y+.047,.16,.16,0x6b7578);
      }
    }
  }
  if(display){
    const n=Math.max(1,Math.round(w/4));
    quad(.018,w-.018,.367,2.465,.057,.057,0xfffdfa,[.81,.97,.97,.81],strip(6,phase%4,n));
    stats.displays+=n;
    // Project a deeper sunshade on alternating paired runs; keep the dark
    // channel underneath, and avoid introducing signage or a fictive door.
    for(let j=0;j<n;j+=2) {
      if((j/2+phase)%3===1)continue;
      const l=j*w/n+.032,r=Math.min(j+2,n)*w/n-.032;
      const fabric=[0x33546d,0x8e433a,0x8d6d4c,0x2f6158,0x555f6d][(j+phase)%5];
      quad(l,r,2.51,2.91,.53,.071,fabric,[.76,1,1,.76]);
      quad(l,r,2.44,2.51,.53,.53,fabric,.85);
      quad(l,r,2.44,2.465,.532,.532,0xe0d7bd);
      quad(l,r,2.441,2.43,.53,.09,0x41494d);
      stats.canopies++;
    }
  }
  if(w<3&&home){
    // Narrow service returns get a fluted band with both edges turned
    // back to the source face, with no inferred opening or access.
    const a=Math.min(.16,w*.125),b=w-a;
    quad(a,b,.698,top-.22,.089,.089,phase%3?tone:trim,[.59,1,1,.59],pierUV);
    cheek(a,.698,top-.22,.016,.089,stone,.78);
    cheek(b,.698,top-.22,.089,.016,stone,.57);
    quad(.018,a,.698,top-.22,.016,.016,stone,[.49,.82,.54,.34]);
    stats.returns++;
  }
  if(w>=3){
    const lip=tower?Math.max(.19,Math.min(.54+.13*design,top-(upper.at(-1)?.[0]??0)-1.72)):Math.min(.43,top*.054);
    const d=balcony?(tower?.41:.33):station?.31:.19;
    quad(0,w,top-lip-.13,top-.13,d,d,capColor,[.79,1,1,.79]);
    quad(0,w,top-lip-.13,top-lip-.13,.009,d,0x505a60);
    quad(0,w,top-.13,top,d+.015,d+.015,0xc5cbc9);
    quad(0,w,top,top,d+.015,0,0x949f9f);
  }
}

export function districtFrontage(B,scene,fronts){
  const blocks=new Map();
  for(const wall of fronts) {
    const {b,w,x,z,c,s}=wall;
    if(b.height<3||(!wall.rows.size&&!wall.display&&(w>=3||b.kind!=='apartment')))continue;
    const cell=Math.floor((x+c*w/2)/112)+','+Math.floor((z+s*w/2)/112);
    if(!blocks.has(cell))blocks.set(cell,{
      kit:batch(B,scene,'district-frontage/'+cell,white),
      features:new Map(),counts:{rows:0,bays:0,balconies:0,condensers:0,displays:0,canopies:0,glassRuns:0,piers:0,returns:0},
    });
    const block=blocks.get(cell),type=category(b);
    block.features.set(b.id,type);
    dress(block.kit,wall,type,block.counts);
  }
  if(!blocks.size)return [];
  const material=new B.StandardMaterial('district-frontage',scene);
  material.backFaceCulling=false;
  material.specularColor.set(.014,.015,.017);
  material.diffuseTexture=finishes(B,scene)??null;
  if(material.diffuseTexture){
    const fresnel=new B.FresnelParameters();
    fresnel.leftColor.set(.38,.45,.51);
    fresnel.rightColor.set(.048,.066,.086);
    fresnel.power=.94;
    material.emissiveTexture=skyPanes(B,scene);
    material.useEmissiveAsIllumination=true;
    material.emissiveFresnelParameters=fresnel;
  }
  return [...blocks.values()].map(({kit,features,counts})=>{
    const mesh=kit.finish({material});
    mesh.metadata={mapKind:'districtFrontage',range:154,facadeStatus:'schematic_not_surveyed',
      features:Object.fromEntries(features),counts};
    mesh.isVisible=false;
    return mesh;
  });
}
