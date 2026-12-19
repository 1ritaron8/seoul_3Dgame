import { paint } from './street-kit.js';

// Pixel rectangles from the existing GLB UVs, independent of mesh import order.
// Naver street views and tenant register dates are in docs/신영상가_외관_기준.md.
// Empty rows cover illegible old fictional signs. A slash separates lines.
// Image index, left, bottom, width, height, lettering, background, ink, treatment.
export const signPanels = [
  [5,8,8,768,768, '뮤엠영어', '#ffca38', '#242135', 'cat'],
  [5,792,8,768,768, 'D₂O/과학', '#fffefa', '#255599'],
  [5,1576,8,256,768, 'E·M·I', '#c1204a', '#ffffff', 'v'],
  [5,1848,8,192,768, '종합부동산', '#ca1839', '#ffffff', 'v'],
  [5,8,792,768,768, '뮤엠영어', '#ffc535', '#231e2c', 'cat'],
  [5,792,792,768,768, '뮤엠영어/이지수학', '#242461', '#ffefab'],
  [5,1576,792,252,768, '킴스뮤직', '#452e71', '#ffffff', 'v'],
  [5,1844,792,192,768, '종합부동산', '#ca1839', '#ffffff', 'v'],
  [5,8,1576,768,455, '이지수학', '#153593', '#ffffff'],
  [5,792,1576,768,410, '수학', '#ffbad1', '#9e1a47'],
  [5,1576,1576,256,439, '영어교실', '#fdfcf7', '#272739', 'v'],
  [6,8,8,768,768, '뮤엠영어', '#ffce31', '#221937', 'cat'],
  [6,792,8,768,680, '삼성영어 셀레나', '#e12567', '#ffffff'],
  [6,1576,8,232,768, '김현정/이비인후과', '#174d75', '#fff2b9', 'clinic'],
  [6,1824,8,192,768, '신라부동산', '#ffe040', '#ce2529', 'v'],
  [6,792,704,768,659, '한결치과', '#fffdf6', '#175286'],
  [6,8,792,768,768, '약', '#fdf5e2', '#d51331'],
  [6,1576,792,192,768, '필라테스포미', '#fdfdfb', '#172036', 'v'],
  [6,1784,792,192,768, '기쁨충만교회', '#513885', '#fffefa', 'v'],
  [6,792,1379,768,495, '낙원떡볶이', '#fff9ec', '#b11932'],
  [6,8,1576,768,463, '모모상상/미술학원', '#fff8ec', '#27222e'],
  [6,1576,1576,256,352, '이지', '#253c9c', '#ffffff', 'v'],
  [6,792,1890,768,121, '신라공인중개사', '#ffe232', '#c32323', 'shilla'],
  [7,8,8,768,386, '', '#e2e0d9', '#272424'],
  [7,792,8,768,384, '', '#e2e0d9', '#272424'],
  [7,1576,8,192,768, '뮤엠영어', '#ffcc26', '#37231e', 'cat'],
  [7,1784,8,192,768, '연세한결치과', '#155693', '#ffffff', 'v'],
  [7,792,408,768,377, '솔잎태권도', '#ffcd26', '#ad2825'],
  [7,8,410,768,377, '', '#e2e0d9', '#272424'],
  [7,1576,792,192,768, '치과', '#2369ac', '#ffffff', 'v'],
  [7,1784,792,256,690, '한결치과', '#2d779f', '#ffffff', 'v'],
  [7,792,801,768,373, '', '#e2e0d9', '#272424'],
  [7,8,803,768,370, '솔잎태권도', '#ffcd26', '#ad2825'],
  [7,8,1189,768,368, '솔잎태권도', '#ffcd26', '#ad2825'],
  [7,792,1190,768,358, '이지수학', '#153593', '#ffffff'],
  [7,1784,1498,256,520, '낙원', '#fffef3', '#302523', 'v'],
  [7,792,1564,768,353, '솔잎태권도', '#ffcd26', '#ad2825'],
  [7,8,1573,768,366, '한결치과', '#fffdf6', '#215389'],
  [7,792,1933,768,100, '신영   피아노학원', '#fffef6', '#29447a'],
  [8,8,8,768,329, '세븐스타/코인노래연습장', '#372440', '#ffffff'],
  [8,792,8,768,310, 'E·M·I 어학원/중 · 고등부 대모집', '#c61840', '#ffffff', 'banner'],
  [8,1576,8,192,768, '약', '#e02732', '#ffffff'],
  [8,1810,8,192,768, '아이스크림', '#2575cb', '#ffffff', 'v'],
  [8,792,334,768,286, '해솔온누리약국', '#fffcf7', '#214476', 'pharmacy'],
  [8,8,353,768,275, 'Isaac', '#fff8ef', '#b81027', 'isaac'],
  [8,792,636,768,263, '', '#e2e0d9', '#272424'],
  [8,8,644,768,224, '신라공인중개사', '#ffda25', '#bb1c28', 'shilla'],
  [8,1810,792,192,768, '기쁨충만교회', '#502348', '#fff9ec', 'v'],
  [8,8,884,768,220, '솔잎태권도', '#fff8e7', '#941a2a'],
  [8,792,915,768,217, '종합부동산', '#c70a31', '#fffefd'],
  [8,8,1120,218,768, '킴스뮤직', '#302a76', '#ffffff', 'v'],
  [8,242,1148,768,211, '장호준 가정의학과', '#164738', '#fffae8'],
  [8,1026,1148,768,211, '모모상상', '#fff7e5', '#33303a'],
  [8,242,1375,768,210, '블루클럽', '#164fa3', '#ffffff', 'blue'],
  [8,1026,1375,768,199, 'JuJubar', '#66251f', '#ffffff', 'juice'],
  [8,1026,1590,768,182, '장호준가정의학과', '#104732', '#fff9e4'],
  [8,242,1601,768,209, '신영종합상가', '#fffbef', '#164587'],
  [8,1026,1788,768,181, '신영상가', '#303539', '#efd377'],
  [8,242,1826,768,204, '아이스크림 할인점', '#2287e4', '#ffffff', 'ice'],
  [9,8,8,768,179, '낙원떡볶이', '#fff8e8', '#aa1928', 'snack'],
  [9,792,8,768,179, '크린토피아', '#fefdfc', '#176596'],
  [9,1576,8,256,668, '김현정이비인후과', '#1973ac', '#ffffff', 'v'],
  [9,8,203,768,179, '이지수학', '#283586', '#fff8ee'],
  [9,792,203,768,173, '이지수학학원', '#192d84', '#ffffff'],
  [9,792,392,768,167, '신영종합상가', '#fffcf9', '#264988'],
  [9,8,398,768,146, '오늘도헤어', '#fbfafd', '#292538', 'hair'],
  [9,8,560,768,122, '구일수학  삼성영어', '#fffcff', '#19357d'],
  [9,792,575,768,113, '세븐스타 코인노래연습장', '#33273d', '#ffffff'],
  [9,1576,692,256,573, '수학학원', '#293c98', '#ffffff', 'v'],
  [9,8,698,768,111, '문구야놀자', '#ffcb18', '#324578', 'stationery'],
  [9,792,704,768,97, '신영상가', '#253433', '#f5dc9b'],
  [9,792,817,768,96, '종합부동산', '#cb1532', '#ffffff'],
  [9,8,825,768,96, 'BLUE CLUB', '#17459a', '#f7f9fe'],
  [9,792,929,768,96, '장호준가정의학과', '#174a38', '#ffffee'],
  [9,8,937,768,96, '기쁨충만교회', '#752053', '#fff9ed'],
  [9,792,1041,768,96, '세븐스타', '#352141', '#fffefd'],
  [9,8,1049,768,96, '코인노래연습장  B1', '#562858', '#ffffff'],
  [9,792,1153,768,96, '우리집앞 영어교실', '#fefdf7', '#202233', 'english'],
  [9,8,1161,768,96, '김현정 이비인후과', '#194f79', '#fff8e1'],
  [9,792,1265,768,96, '신영피아노학원', '#3c2b28', '#fff9dc'],
  [9,8,1273,768,96, '기쁨충만교회', '#dad7ce', '#35333b', 'church'],
  [9,1576,1281,256,557, '아이스크림', '#1e7ccb', '#ffffff', 'v'],
  [9,792,1377,768,96, '김현정 이비인후과', '#155782', '#ffffff'],
  [9,8,1385,256,600, '낙원', '#fffbfa', '#34292d', 'v'],
  [9,280,1385,256,576, '떡볶이', '#dc2857', '#fff9ec', 'v'],
  [9,552,1489,256,546, '이지수학', '#1f1f69', '#fffdee', 'v'],
  [9,824,1489,256,544, '이지', '#243283', '#ffffff', 'v'],
  [9,1096,1489,256,512, '', '#e2e0d9', '#272424', 'barber'],
  [9,1368,1854,512,128, '', '#e2e0d9', '#272424'],
  [10,8,8,512,128, '', '#e2e0d9', '#272424'],
  [10,536,8,512,128, '', '#e2e0d9', '#272424'],
  [10,1064,8,512,128, '신영상가', '#253433', '#f5dc9b'],
  [10,1592,8,256,267, '세븐스타', '#402149', '#fffefd', 'v'],
  [10,8,152,512,128, '오늘도헤어', '#fffcfb', '#1d1e25', 'v'],
  [10,536,152,512,128, '', '#e2e0d9', '#272424'],
  [10,1064,152,512,128, '주차장', '#484b4e', '#fffcf8'],
  [10,1592,291,256,256, '', '#e2e0d9', '#272424', 'tile'],
  [10,8,296,512,128, '기계식 주차장', '#ffca33', '#aa1b13'],
];

function drawPanel(ctx, width, height, name, bg, ink, style) {
  ctx.save();
  // Each face is drawn in normalized panel coordinates with independent type scaling.
  ctx.scale(width/1000,height/1000);
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  const disc=(x,y,rx,ry,color)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();
  };
  function text(value,x,y,w,h,color=ink,font='900 100px "Malgun Gothic", sans-serif'){
    ctx.save();ctx.font=font;ctx.fillStyle=color;ctx.textBaseline='middle';ctx.textAlign='center';
    ctx.translate(x,y);ctx.scale(w/Math.max(1,ctx.measureText(value).width),h/100);
      // Relief at the mounting edge of the letters, without an outline at a distance.
      ctx.fillStyle='rgba(20,26,32,.45)';ctx.fillText(value,.9,2.6);
      ctx.fillStyle='rgba(255,251,236,.45)';ctx.fillText(value,0,-1.4);
      ctx.fillStyle=color;ctx.fillText(value,0,0);ctx.restore();
  }
  rect(0,0,1000,1000,bg);
  if(style==='barber'){
    for(let i=-5;i<10;i++){
      ctx.fillStyle=['#1f5493','#ffffff','#ca2429','#ffffff'][(i+8)%4];
      ctx.beginPath();ctx.moveTo(0,i*150);ctx.lineTo(1000,i*150-300);
      ctx.lineTo(1000,i*150-148);ctx.lineTo(0,i*150+152);ctx.fill();
    }
  } else if(style==='tile'){
    for(let i=0;i<6;i++)for(let j=0;j<6;j++) rect(i*167,j*167,158,158,'#795043');
  } else if(style==='v'){
    const chars=[...name],step=890/chars.length;
    chars.forEach((ch,i)=>text(ch,500,55+(i+.5)*step,750,step*.89));
  } else if(style==='isaac'){
    text(name,365,503,590,620,ink,'italic bold 100px Georgia, serif');
    disc(790,474,121,182,ink);
    rect(770,302,161,52,ink);
    text('TOAST',790,445,170,90,'#fff');
    text('& COFFEE',790,543,168,68,'#fff');
    text('이삭토스트',797,835,255,96,'#433033');
  } else if(style==='pharmacy'){
    [...name].forEach((ch,i)=>text(ch,100+i*129,519,126,503,
      ['#434442','#434442','#d92d73','#1974bc','#ec6831','#40423c','#40423c'][i]));
    rect(918,262,38,475,'#1861ab');rect(855,428,164,143,'#1861ab');
  } else if(style==='blue'){
    disc(143,494,114,373,'#f9d65e');
    text('BLUE',143,496,185,222,'#124487');
    text(name,608,406,663,542);
    text("Men's Beauty Shop",625,817,568,127,'#fff');
  } else if(style==='shilla'){
    text('신라',188,428,318,638,'#19348b');text('공인중개사',658,462,593,510);
    rect(0,815,1000,185,'#211c25');
  } else if(style==='hair'){
    text('✂',152,503,142,606);
    text(name,598,499,671,470,ink,'600 100px "Malgun Gothic",sans-serif');
  } else if(style==='juice'){
    text(name,403,524,671,518,ink,'bold 100px Arial');
    text('coffee & juice',863,512,190,126);
  } else if(style==='snack'){
    rect(0,0,1000,110,'#c1203c');rect(0,890,1000,110,'#c1203c');
    text(name,500,505,834,562,'#382426');
  } else if(style==='clinic'){
    rect(420,90,160,227,ink);rect(149,171,702,68,ink);
    text('김현정',500,565,741,133);text('이비인후과',500,757,916,122);
  } else if(style==='cat'){
    text('mu:m',500,163,780,198,'#fff');
    disc(500,686,485,385,ink);
    for(const x of [300,700]){
      disc(x,624,151,129,'#fffcf4');disc(x,620,47,46,ink);
    }
    text(name,500,884,723,113,'#ffdf3b');
  } else if(style==='english'){
    rect(66,166,112,669,'#bd2544');text('YS',122,447,100,248,'#fff');
    text(name,590,514,717,555);
  } else if(style==='church'){
    rect(135,66,21,847,'#b51e42');rect(114,294,63,126,'#b51e42');
    text(name,552,500,690,709);
  } else if(style==='stationery'){
    disc(161,489,47,315,'#fffcef');
    disc(140,407,4,24,ink);disc(181,407,4,24,ink);
    rect(148,580,28,25,'#f06845');
    text(name,482,515,518,492);
    text('구로구일점',859,677,119,111,'#342d41');
  } else if(style==='ice'){
    for(let i=0;i<22;i++)disc(i*48,0,27,69,'#e3305c');
    disc(99,538,71,291,'#ed4875');disc(99,538,58,249,'#fffdf3');
    text('24',99,547,88,193,'#ef4674');
    text('아이스크림',482,530,563,589);
    text('할인점',869,628,182,353);
  } else if(style==='emi'){
    text('E',171,503,145,773);text('M',369,503,196,822,'#e6354c');
    text('I',556,503,82,777);text('어학원',789,500,322,577);
  } else if(style==='banner'){
    rect(0,0,1000,215,'#fff');text('E·M·I 어학원',500,112,792,163,'#1b458b');
    text('중 · 고등부 대모집',500,787,847,153,'#ffda51');
    for(let i=0;i<7;i++)rect(120,289+i*48,760,8,'#ffd6d6');
  } else if(name){
    const lines=name.split('/');
    lines.forEach((line,i)=>text(line,500,(i+.5)*1000/lines.length,888,658/lines.length));
  }
  // Diffuse reflection along the upper return, shaded lower aluminium lip.
  const sheen=ctx.createLinearGradient(0,0,0,1000);
  for(const [p,t] of [[0,'#10141970'],[.045,'#fffef52a'],[.27,'#fffefa0d'],[.79,'#26324113'],[.963,'#0f1b222a'],[1,'#10192589']])
    sheen.addColorStop(p,t);
  rect(0,0,1000,1000,sheen);
  rect(0,6,1000,5,'#f5f5ed90');
  rect(0,980,1000,9,'#161d2966');
  ctx.restore();
}

// The two self-service stores also have raised fascias in shop-interiors.js.
export function drawStorefront(ctx,style) {
  const panel=signPanels.find(p=>p[8]===style);
  drawPanel(ctx,512,512,...panel.slice(5));
}

// Keep the western retail frontage at native resolution. The four secondary
// sheets occupy quadrants of one page, retaining their original gutters.
const quadrants=[5,6,7,9];
export function signPage(image) {
  const index=quadrants.indexOf(image);
  if(index>=0)return {name:'upper',width:2048,height:2048,scale:.5,u:(index%2)/2,v:Math.floor(index/2)/2};
  if(image===8)return {name:'front',width:2048,height:2048,scale:1,u:0,v:0};
  if(image===10)return {name:'rear',width:1024,height:512,scale:1,u:0,v:0};
}

function paintPage(ctx,{name,width,height}){
  for(const [page,x,y,w,h,...panel] of signPanels){
    const info=signPage(page);
    if(info.name!==name)continue;
    // Canvas rows start at the top, panel coordinates at the bottom.
    const ratio=info.scale*width/2048;
    ctx.save();
    ctx.translate(width*info.u+x*ratio,height*(1-info.v)-(y+h)*ratio);
    ctx.scale(ratio,ratio);
    ctx.fillStyle=panel[1];ctx.fillRect(-7,-7,w+14,h+14);
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    drawPanel(ctx,w,h,...panel);
    ctx.restore();
  }
}

export function applyShopSigns(B,scene){
  const pages=new Map();
  for(const material of scene.materials){
    const original=material.albedoTexture;
    if(!original || !['Miniature_sign_atlas','Material_41'].includes(material.name))continue;
    const image=Number(original.url?.split('#image').at(-1));
    if(image===4){
      const texture=paint(B,scene,'roof-lettering',1024,128,ctx=>{
        drawPanel(ctx,1024,128,'E·M·I 어학원','#363434','#ffdda1','emi');
      });
      material.albedoTexture=texture;
    } else if(image>=5 && image<=10){
      const info=signPage(image);
      if(!pages.has(info.name))
        pages.set(info.name,paint(B,scene,'shinyeong-signs-'+info.name,
          info.width,info.height,ctx=>paintPage(ctx,info)));
      material.albedoTexture=pages.get(info.name);
      if(info.scale!==1){
        const updated=new Set();
        for(const mesh of scene.meshes){
          if(mesh.material!==material||!mesh.geometry||updated.has(mesh.geometry))continue;
          const uv=mesh.getVerticesData(B.VertexBuffer.UVKind);
          if(!uv)continue;
          updated.add(mesh.geometry);
          const mapped=new Float32Array(uv.length);
          for(let i=0;i<uv.length;i+=2){
            mapped[i]=uv[i]*info.scale+info.u;
            mapped[i+1]=uv[i+1]*info.scale+info.v;
          }
          mesh.setVerticesData(B.VertexBuffer.UVKind,mapped);
        }
      }
    }
    // These six original sheets and the lettering are each owned by a single material.
    if (original!==material.albedoTexture) original.dispose();
  }
}
