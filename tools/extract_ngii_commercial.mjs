import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const [sourceRoot, projectionLibrary, output, mode] = process.argv.slice(2);
if (!output) throw new Error('Usage: node tools/extract_ngii_commercial.mjs ROAD_WIDTH_WORKSPACE PROJ4_JS OUTPUT_JSON [--inventory]');
const inventory=mode==='--inventory';
if (mode && !inventory) throw new Error('Unknown mode');
const plan = JSON.parse(readFileSync('docs/guro1_plan_2d.geojson','utf8'));
const roadSource = JSON.parse(readFileSync('docs/reference/guil_ngii_road_surfaces.geojson','utf8')).metadata;
const projection = createRequire(import.meta.url)(path.resolve(projectionLibrary));
const {origin_lon_lat: [lon0, lat0], meters_per_degree_lon: lonScale, meters_per_degree_lat: latScale} = plan.metadata.coordinate_system;
assert.deepEqual(plan.metadata.coordinate_system, roadSource.localCoordinateSystem);
const [west, south, east, north] = plan.metadata.bbox_wgs84;
const buildings = 'N1A_B0010000';
const encoding = new TextDecoder('euc-kr');
const allowedUses = new Set(['근린생활시설', '판매시설', '의료시설']);
const features = [], sheets = [];

function readAttributes(dbf,layer) {
  const count = dbf.readUInt32LE(4), headerLength = dbf.readUInt16LE(8), recordLength = dbf.readUInt16LE(10);
  const fields = [];
  let offset = 1;
  for (let cursor = 32; cursor < headerLength && dbf[cursor] !== 13; cursor += 32) {
    const name = encoding.decode(dbf.subarray(cursor, cursor + 11)).split('\0')[0].trim();
    const length = dbf[cursor + 16];
    fields.push({ name, offset, length });
    offset += length;
  }
  assert.equal(offset, recordLength);
  if (layer===buildings) for (const field of ['종류', '용도', '층수', 'UFID']) assert(fields.some(f => f.name === field), field);
  return Array.from({ length: count }, (_, index) => {
    const offset = headerLength + recordLength * index;
    if (dbf[offset] === 42) return null;
    return Object.fromEntries(fields.map(f => [
      f.name, encoding.decode(dbf.subarray(offset + f.offset, offset + f.offset + f.length)).trim(),
    ]));
  });
}

for (const tile of roadSource.sourceTiles) {
  const layers=inventory ? readdirSync(path.join(sourceRoot,'ngii-import',tile))
    .filter(file=>/^N1A_[A-G]\d{7}\.shp$/i.test(file)).sort().map(file=>file.slice(0,-4)) : [buildings];
  for (const layer of layers) extract(tile,layer);
}
function extract(tile,layer) {
  const read = ext => readFileSync(path.join(sourceRoot, 'ngii-import', tile, layer + '.' + ext));
  const shp = read('shp'), dbf = read('dbf'), prj = read('prj');
  const wkt = prj.toString('utf8').trim();
  assert.equal(shp.readInt32BE(0), 9994);
  assert.equal(shp.readInt32LE(32), 5);
  const project = projection(wkt, 'WGS84');
  const attributes = readAttributes(dbf,layer);
  let index = 0, accepted = 0;
  for (let cursor = 100; cursor < shp.length; index++) {
    const record = shp.readInt32BE(cursor);
    const length = shp.readInt32BE(cursor + 4) * 2;
    const body = shp.subarray(cursor += 8, cursor + length);
    cursor += length;
    assert.equal(record, index + 1);
    const values = attributes[index];
    if (!values || (!inventory && (values['종류'] !== '주택외건물' || !allowedUses.has(values['용도'])))) continue;
    if (layer==='N1A_G0010000' && !(values['구분']==='행정동' && /^구로제?1동$/.test(values['명칭'].replace(/[()\s]/g,'')))) continue;
    if (body.readInt32LE(0) === 0) continue;
    assert.equal(body.readInt32LE(0), 5);
    const parts = body.readInt32LE(36), points = body.readInt32LE(40);
    assert.equal(body.length, 44 + parts * 4 + points * 16);
    const rings = [];
    for (let part = 0; part < parts; part++) {
      const start = body.readInt32LE(44 + 4 * part);
      const end = part === parts - 1 ? points : body.readInt32LE(48 + 4 * part);
      const ring = [];
      for (let p = start; p < end; p++) {
        const offset = 44 + parts * 4 + p * 16;
        ring.push(project.forward([body.readDoubleLE(offset), body.readDoubleLE(offset + 8)]));
      }
      rings.push(ring);
    }
    const coords = rings.flat();
    if (Math.max(...coords.map(p => p[0])) < west || Math.min(...coords.map(p => p[0])) > east ||
        Math.max(...coords.map(p => p[1])) < south || Math.min(...coords.map(p => p[1])) > north) continue;

    const road = values['도로명'], number = Number(values['건물본번']), sub = Number(values['건물부번']);
    const address = road && number ? road + ' ' + number + (sub ? '-' + sub : '') : null;
    features.push({
      id: ['ngii', tile, layer, record].join('/'),
      ...(inventory ? {layer, structure:values['구조'], type:values['종류'], purpose:values['구분']} : {}),
      ufid: values.UFID, address, name: values['명칭'] || null, annotation: values['주기'] || null,
      use: values['용도'], floorCount: Number(values['층수']) || null,
      localRings: rings.map(ring => ring.map(([lon, lat]) => [
        Math.round((lon - lon0) * lonScale * 1e4) / 1e4,
        Math.round((lat - lat0) * latScale * 1e4) / 1e4,
      ])),
    });
    accepted++;
  }
  assert.equal(index, attributes.length);
  sheets.push({
    tile, ...(inventory ? {layer} : {}), records: index, accepted, wkt,
    sha256: Object.fromEntries(Object.entries({shp,dbf,prj}).map(([ext, bytes]) => [ext,createHash('sha256').update(bytes).digest('hex')])),
  });
}
writeFileSync(output, JSON.stringify({
  metadata: {source: '국토지리정보원 2025년 1:1,000 수치지도' + (inventory?' 면 레이어':' 건물'), url: 'https://map.ngii.go.kr/', layer:inventory?'N1A':buildings, sheets,
    coordinateSystem: plan.metadata.coordinate_system, scope: 'Local reference. Do not publish without reviewing source terms.'},
  features,
}));
if(inventory)console.log('NGII polygon sheets',sheets.length,'features',features.length);
else console.log(JSON.stringify({sheets: sheets.length, candidates: features.length, addresses: features.filter(f => ['구일로4길 29','구일로4길 33'].includes(f.address)).map(f => ({id:f.id,address:f.address,floors:f.floorCount,annotation:f.annotation}))}));
