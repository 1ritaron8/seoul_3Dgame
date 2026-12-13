import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { renderScale } from '../web/miniature.js';
import { mapPoint } from '../web/hud.js';
test('preserves gameplay source across Git line endings and exact scene and route bytes',async()=>{
  const hashes={
    'assets/shinyeong.glb':'528de7daebdea94e5b6fc61431413ffdff45372f26a455507fd832ca36ad9752',
    'experience.js':'f09ff96d11139350b694fbdee6d047cfb7ac84c62af11e3cb5c7219c2e8cbd83',
    'assets/walk.json':'2cb15745d14546f8c61f165c91b61983c15327d9bddefebb05540a94528a6f86',
  };
  for(const [name,hash] of Object.entries(hashes)) {
    const bytes=await readFile(new URL(`../web/${name}`,import.meta.url));
    // Git may check out JS with CRLF on Windows. Keep binary and JSON checks byte-exact.
    const content=name.endsWith('.js') ? bytes.toString('utf8').replace(/\r\n/g,'\n') : bytes;
    assert.equal(createHash('sha256').update(content).digest('hex'),hash,name);
  }
});
test('standard resolution honours DPR with a two-times cap, light mode never undersamples CSS pixels',()=>{
  for(const [dpr,expected] of [[.8,1.25],[1,1],[1.5,2/3],[2,.5],[3,.5],[0,1]]) assert.equal(renderScale('standard',dpr),expected);
  for(const dpr of [1,1.5,2,3]) assert.equal(renderScale('low',dpr),1);
});
test('radar projects east to right and north to top with the same metre scale',()=>{
  const origin=mapPoint(0,0,320),east=mapPoint(10,0,320),north=mapPoint(0,-10,320);
  assert(east[0]>origin[0]);assert(north[1]<origin[1]);
  assert(Math.abs(east[0]-origin[0]-(origin[1]-north[1]))<1e-8);
});
