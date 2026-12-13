import {writeFile, mkdir} from 'node:fs/promises';
const targets=await (await fetch('http://127.0.0.1:9227/json/list')).json();
const target=targets.find(t=>t.type==='page'&&t.url==='http://127.0.0.1:4173/');
if(!target) throw new Error('Isolated local QA browser is not open');
const socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
let serial=0;const pending=new Map(),errors=[];
socket.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text);if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);msg.error?p.reject(new Error(JSON.stringify(msg.error))):p.resolve(msg.result);}});
function send(method,params={}){return new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});}
async function js(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
await send('Runtime.enable');await send('Page.enable');await send('Page.reload');
for(let i=0;i<80;i++){if(await js("!document.querySelector('#start').disabled"))break;await wait(250);}
console.log('title',await js("({ready:!document.querySelector('#start').disabled,loading:document.querySelector('#loading').textContent})"));
await js("document.querySelector('#start').click()");await wait(700);
await mkdir('work/map-qa',{recursive:true});
async function screen(name){const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile(`work/map-qa/${name}.png`,Buffer.from(data,'base64'));}
await screen('shinyeong-neighborhood');
await js("document.querySelector('#map-button').click()");await screen('whole-map');
const names=await js("[...document.querySelectorAll('#neighborhood-stops button')].map(b=>b.textContent)");
const report=[];
for(let i=0;i<names.length;i++){
 await js(`document.querySelectorAll('#neighborhood-stops button')[${i}].click()`);await wait(500);
 const before=await js("document.querySelector('#diagnostics').textContent");
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'w',code:'KeyW',windowsVirtualKeyCode:87});await wait(1000);await send('Input.dispatchKeyEvent',{type:'keyUp',key:'w',code:'KeyW',windowsVirtualKeyCode:87});await wait(550);
 const after=await js("document.querySelector('#diagnostics').textContent");
 await screen(`node-${i}`);report.push({name:names[i],before,after});
 await js("document.querySelector('#map-button').click()");
}
await js("document.querySelector('#shop-stop').click()");await wait(400);await js("document.querySelector('#interact').click()");await js("document.querySelector('[data-product=toast]').click()");
const receipt=await js("document.querySelector('#receipt-detail').textContent");
await js("document.querySelector('#return-street').click()");
await js("document.querySelector('#map-button').click();document.querySelector('#tour').click()");
let routeStatus='';
for(let i=0;i<50;i++){await wait(1000);routeStatus=await js("document.querySelector('#route-status').textContent");if(routeStatus.includes('도착')||routeStatus.includes('장애물'))break;}
if(!routeStatus.includes('도착'))errors.push(`Original walk route failed: ${routeStatus}`);
console.log('route',routeStatus);
await send('Page.reload');await wait(2000);
await writeFile('work/map-qa/browser-report.json',JSON.stringify({report,receipt,routeStatus,errors},null,2));
console.log(JSON.stringify({report,receipt,routeStatus,errors},null,2));socket.close();
