import { copyFile, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = fileURLToPath(new URL('../', import.meta.url));

const publicFiles = [
  'index.html', 'style.css', 'main.js', 'benchmark.js', 'citizens.js', 'experience.js',
  'follow-camera.js', 'ground-materials.js', 'hud.js', 'miniature.js', 'neighborhood.js', 'player-motion.js',
  'daylight.js', 'residential-facades.js', 'district-landscape.js', 'district-bridges.js', 'district-lots.js',
  'district-roadside.js','district-frontage.js','district-courts.js','district-pedestrians.js',
  'district-schools.js','district-rail.js','district-labels.js',
  'district-plots.js','district-traffic.js','district-horizon.js','district-verges.js',
  'district-commons.js','district-shopfronts.js',
  'rear-parking.js', 'shop-displays.js', 'shop-interiors.js', 'shop-signs.js', 'simulation-clock.js', 'street-details.js',
  'street-green.js', 'street-kit.js', 'street-runtime.js', 'street-surfaces.js',
  'vehicles.js', 'view-mode.js', 'walker.js', 'window-cut.js',
  'assets/build-report.json', 'assets/green-jacket.glb', 'assets/shinyeong.glb',
  'assets/street-plants.glb', 'assets/walk.json',
];

export function buildOptions(args) {
  if (!args.length) return { localDistrict: false };
  if (args.length === 1 && args[0] === '--local-district') return { localDistrict: true };
  throw new Error('사용 가능한 빌드 옵션은 --local-district입니다.');
}

export function buildFiles({ localDistrict = false } = {}) {
  const files = new Map(publicFiles.map(file => [file, path.join(root, 'web', file)]));
  if (localDistrict === true) {
    files.set('assets/neighborhood.json', path.join(root, 'web/assets/neighborhood.json'));
    files.set('district-routes.js', path.join(root, 'web/district-routes.js'));
  }
  for (const [pkg, file, target] of [
    ['babylonjs', 'babylon.js', 'babylon.js'],
    ['babylonjs-loaders', 'babylon.glTF2FileLoader.js', 'gltf-loader.js'],
  ]) {
    files.set(`vendor/${target}`, path.join(root, 'node_modules', pkg, file));
    files.set(`vendor/${pkg}-LICENSE.md`, path.join(root, 'node_modules', pkg, 'license.md'));
  }
  return files;
}

// Never publish a stale tree or remove files we did not create.
export async function checkOutput(dest, files) {
  if (!(await lstat(dest)).isDirectory()) throw new Error(`Invalid build directory: ${dest}`);
  for (const folder of ['', 'assets', 'vendor']) {
    const dir = path.join(dest, folder);
    if (folder) await mkdir(dir, { recursive: true });
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (!folder && entry.isDirectory() && ['assets', 'vendor'].includes(entry.name)) continue;
      const rel = path.posix.join(folder, entry.name);
      if (!entry.isFile() || (rel !== 'build.json' && !files.has(rel))) {
        throw new Error(`Unexpected build entry: ${rel}`);
      }
    }
  }
}

export async function buildWeb(options = {}) {
  const files = buildFiles(options);
  const hasNeighborhood = files.has('assets/neighborhood.json');
  // Old dist/ builds may already contain the private district, even on a later public build.
  const dest = path.join(root, hasNeighborhood ? 'dist' : 'dist-public');
  await mkdir(dest, { recursive: true });
  await checkOutput(dest, files);
  for (const [rel, source] of files) {
    if (!(await lstat(source)).isFile()) throw new Error(`Invalid build source: ${rel}`);
    await copyFile(source, path.join(dest, rel));
  }
  const report = JSON.parse(await readFile(path.join(dest, 'assets/build-report.json'), 'utf8'));
  const build={app:'guil-2026-web',modelSha256:report.glb_sha256,hasNeighborhood};
  if(hasNeighborhood){
    const {localBorders}=await import('./district-edges.mjs');
    const map=JSON.parse(await readFile(files.get('assets/neighborhood.json'),'utf8'));
    build.borderRuns=await localBorders(root,map);
  }
  await writeFile(path.join(dest,'build.json'),JSON.stringify(build));
  console.log(`${hasNeighborhood ? 'Local district only' : 'Public web build'}: ${dest}`);
  return dest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildWeb(buildOptions(process.argv.slice(2)));
}
