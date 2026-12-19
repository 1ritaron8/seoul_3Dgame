import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import B from 'babylonjs';
import { createWebServer } from '../tools/web-server.mjs';
import { buildFiles, buildOptions, buildWeb, checkOutput } from '../tools/build-web.mjs';
import { apartmentWalk } from '../web/neighborhood.js';
import { districtNetwork } from '../web/district-graph.js';
import { createWalker } from '../web/walker.js';

test('GLB is self-contained and source geometry/scale survive conversion', async () => {
  const data = await readFile(new URL('../web/assets/shinyeong.glb', import.meta.url));
  const report = JSON.parse(await readFile(new URL('../web/assets/build-report.json', import.meta.url)));
  assert.equal(data.toString('ascii', 0, 4), 'glTF');
  assert.equal(data.readUInt32LE(4), 2);
  assert.equal(data.readUInt32LE(8), data.length);
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
  assert(json.meshes.length >= 9);
  assert(json.images.length > 0);
  assert(json.images.every(image => image.bufferView !== undefined));
  assert(json.buffers.every(buffer => !buffer.uri));
  assert.equal(createHash('sha256').update(data).digest('hex'), report.glb_sha256);
  assert.equal(report.blender_before.triangles, report.blender_after.triangles);
  assert(report.bounds_error_m < 0.001);
  const primitives = json.meshes.flatMap(mesh => mesh.primitives);
  assert.equal(primitives.length, report.optimization.primitives_after);
  assert(primitives.length <= 50, 'render batches exceeded the single-block budget');
  assert(json.materials.length <= 20);
  assert(json.textures.length <= 12);
  assert(data.length < 3_600_000, 'single-block GLB exceeded its download budget');
  assert.equal(report.optimization.status, 'PASS_EXACT_TRIANGLES_AND_NORMALS');
  assert.equal(report.optimization.triangle_signature, 'e394d99ac5300054eb73dd33ea55e34473009f9cdd9bb329836aba71646f9aad');
  assert.equal(primitives.reduce((sum, p) => sum + json.accessors[p.indices].count / 3, 0), 15195);
  assert(primitives.every(p => p.attributes.COLOR_0 !== undefined), 'ambient shading missing');
});

test('walk coordinates preserve original lengths, height and door relationships', async () => {
  const original = JSON.parse(await readFile(new URL('../exports/guil-street-ue5/shinyeong_walk.json', import.meta.url)));
  const web = JSON.parse(await readFile(new URL('../web/assets/walk.json', import.meta.url)));
  assert.equal(web.waypoints.length, original.waypoints.length);
  original.waypoints.forEach((point, i) => {
    assert.deepEqual(web.waypoints[i].position_m, [point.position_m[0], point.position_m[2], -point.position_m[1]]);
  });
  assert.equal(web.eye_height_m, original.eye_height_m);
  assert(web.door_targets_m.front[0] < web.door_targets_m.rear[0]);
});

function fixture() {
  const engine = new B.NullEngine();
  const scene = new B.Scene(engine); scene.useRightHandedSystem = true;
  const floor = B.MeshBuilder.CreateGround('ground', { width: 12, height: 12 }, scene);
  return { engine, scene, floor };
}

test('walker collides with a wall without tunnelling over a long requested move', () => {
  const { engine, scene, floor } = fixture();
  try {
    const wall = B.MeshBuilder.CreateBox('wall', { width: .3, height: 3, depth: 10 }, scene);
    wall.position.set(2, 1.5, 0);
    const walker = createWalker(B, scene, [floor, wall], [0, 0, 0]);
    walker.move(5, 0);
    assert(walker.body.position.x > 1);
    assert(walker.body.position.x <= 2 - .15 - walker.body.ellipsoid.x + .02);
    assert(Math.abs(walker.body.position.y) < .001);
    assert(Math.abs(walker.eye().y - 1.65) < .001);
  } finally { engine.dispose(); }
});

test('walker steps up/down a 24cm curb and stops before an unsupported edge', () => {
  const { engine, scene, floor } = fixture();
  try {
    const curb = B.MeshBuilder.CreateBox('curb', { width: 3, height: .24, depth: 8 }, scene);
    curb.position.set(2.5, .12, 0);
    const walker = createWalker(B, scene, [floor, curb], [0, 0, 0]);
    walker.move(2, 0);
    assert(Math.abs(walker.body.position.x - 2) < .05);
    assert(Math.abs(walker.body.position.y - .24) < .001);
    walker.move(-2, 0);
    assert(Math.abs(walker.body.position.y) < .001);
    walker.move(-15, 0);
    assert(walker.body.position.x > -6);
    assert(Number.isFinite(walker.body.position.y));
  } finally { engine.dispose(); }
});

function request(port, url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: url, ...options }, res => {
      const chunks = []; res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject); req.end();
  });
}

test('start and build open the district by default and still support a separate shop-only build', () => {
  const asset = 'assets/neighborhood.json';
  assert(!buildFiles().has(asset));
  assert(buildFiles(buildOptions([])).has(asset));
  assert(buildFiles(buildOptions([])).has('district-routes.js'));
  assert(!buildFiles(buildOptions(['--shop-only'])).has(asset));
  assert.throws(() => buildOptions(['--shop-only','--local-district']));
  assert(!buildFiles({localDistrict:'false'}).has(asset));
  assert(buildFiles(buildOptions(['--local-district'])).has(asset));
  assert(!buildFiles().has('district-routes.js'));
  assert(buildFiles(buildOptions(['--local-district'])).has('district-routes.js'));
  assert.throws(() => buildOptions(['--local-distrct']));
});

test('static server serves portable build with compression and rejects private/traversal requests', async () => {
  const dir = await buildWeb();
  assert.equal(path.basename(dir), 'dist-public');
  const files = buildFiles();
  assert.deepEqual((await readdir(path.join(dir,'assets'))).sort(),
    ['build-report.json','green-jacket.glb','shinyeong.glb','street-plants.glb','walk.json']);
  // Simulate an obsolete output file without changing or removing anything on disk.
  files.delete('assets/walk.json');
  await assert.rejects(checkOutput(dir, files), /Unexpected build entry: assets\/walk.json/);
  const server = await createWebServer(dir);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const home = await request(port, '/');
    assert.equal(home.status, 200); assert(home.body.toString().includes('구일'));
    assert.equal(JSON.parse((await request(port,'/build.json')).body).hasNeighborhood, false);
    assert.equal((await request(port,'/assets/neighborhood.json')).status,404);
    assert.equal((await request(port,'/district-routes.js')).status,404);
    assert.equal((await request(port,'/work/district-trees.json')).status,404);
    for (const name of buildFiles().keys()) {
      if (!name.endsWith('.js') || name.startsWith('vendor/')) continue;
      const module = await request(port, '/' + name);
      assert.equal(module.status, 200, name);
      for (const [,file] of module.body.toString().matchAll(/from\s*['"]\.\/([^'"]+)['"]/g)) {
        assert(buildFiles().has(file), `${name} imports unpublished ${file}`);
      }
    }
    const legacy = await request(port, '/shinyeong/');
    assert.equal(legacy.status, 308); assert.equal(legacy.headers.location, '/');
    const model = await request(port, '/assets/shinyeong.glb', { headers: { 'Accept-Encoding': 'gzip' } });
    assert.equal(model.status, 200); assert.equal(model.headers['content-encoding'], 'gzip');
    assert.equal(gunzipSync(model.body).toString('ascii', 0, 4), 'glTF');
    for (const url of ['/../package.json', '/%2e%2e/package.json', '/.git/config', '/%5c..%5cpackage.json']) {
      assert.equal((await request(port, url)).status, 403, url);
    }
    assert.equal((await request(port, '/missing.glb')).status, 404);
    assert.equal((await request(port, '/%zz')).status, 400);
    assert.equal((await request(port, '/', { method: 'POST' })).status, 405);
    assert.equal((await request(port, '/', { method: 'HEAD' })).body.length, 0);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('the bundled map includes the district and a reversible walk without local survey inputs', async () => {
  const map = JSON.parse(await readFile(new URL('../web/assets/guro1.json',import.meta.url)));
  assert.equal(map.edition,'open');
  assert.equal(map.features.filter(f=>f.kind==='apartment').length,72);
  assert.equal(map.paths.length,244);
  assert.equal(map.features.filter(f=>f.kind==='school').length,3);
  assert.equal(map.features.find(f=>f.id==='114/shared-drive').parking.rows
    .find(row=>row.type==='accessible').slots.length,2);
  const path=apartmentWalk(map);
  const graph=districtNetwork(map,path);
  assert.deepEqual(graph.plan('home','toast').points,path);
  assert.deepEqual(graph.plan('toast','home').points,[...path].reverse());
  assert.equal(graph.plan('home','home'),null);
  assert.equal(graph.plan('toast','missing'),null);
  assert.deepEqual(new Set(map.nodes.map(n=>n.id)),new Set([
    'apartment114','station','elementary','middle','high','north','northend','south','guil4-commercial','anyang-park'
  ]));
  const floors=map.chunks.filter(c=>c.support);
  function onGround(x,y,z){
    for (const {positions:p} of floors) for(let i=0;i<p.length;i+=9){
      if(Math.abs(p[i+1]-y)>.01)continue;
      const ax=p[i+3]-p[i],az=p[i+5]-p[i+2],bx=p[i+6]-p[i],bz=p[i+8]-p[i+2];
      const X=x-p[i],Z=z-p[i+2],d=ax*bz-az*bx;
      if(Math.abs(d)<1e-8)continue;
      const u=(X*bz-Z*bx)/d,v=(Z*ax-X*az)/d;
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)return true;
    }
    return false;
  }
  for(const {id,position:[x,y,z]} of map.nodes){
    for(const [a,b] of [[0,0],[.28,0],[-.28,0],[0,.28],[0,-.28]])assert(onGround(x+a,y,z+b),id);
  }
});

test('the default server actually loads a map and a matching browser route module', async () => {
  const options=buildOptions([]);
  const dir=await buildWeb(options);
  assert.equal(path.basename(dir),'dist');
  const server=await createWebServer(dir,options);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const port=server.address().port;
    const info=JSON.parse((await request(port,'/build.json')).body);
    assert.equal(info.hasNeighborhood,true);
    const map=JSON.parse((await request(port,'/assets/neighborhood.json')).body);
    assert.ok(map.report.counts.apartment>0&&map.nodes.length>=10);
    assert.equal((await request(port,'/district-routes.js')).status,200);
    assert.equal((await request(port,'/assets/guil-local.json')).status,404);
    assert.equal((await request(port,'/work/phase2-boundaries.json')).status,404);
    if(info.edition!=='authored'){
      assert.equal(info.edition,map.edition);
      assert.ok(districtNetwork(map,apartmentWalk(map)).plan('home','toast'));
    }
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
