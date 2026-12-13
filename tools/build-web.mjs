import { mkdir, cp, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = fileURLToPath(new URL('../', import.meta.url));
export async function buildWeb() {
  const dest = path.join(root, 'dist');
  await mkdir(dest, { recursive: true });
  await cp(path.join(root, 'web'), dest, { recursive: true });
  await mkdir(path.join(dest, 'vendor'), { recursive: true });
  for (const [pkg, file, target] of [
    ['babylonjs', 'babylon.js', 'babylon.js'],
    ['babylonjs-loaders', 'babylon.glTF2FileLoader.js', 'gltf-loader.js'],
  ]) {
    await cp(path.join(root, 'node_modules', pkg, file), path.join(dest, 'vendor', target));
    await cp(path.join(root, 'node_modules', pkg, 'license.md'), path.join(dest, 'vendor', `${pkg}-LICENSE.md`));
  }
  const report = JSON.parse(await readFile(path.join(dest, 'assets/build-report.json'), 'utf8'));
  // Use the source list, not a previous build's potentially stale dist contents.
  const hasNeighborhood = (await readdir(path.join(root,'web','assets'))).includes('neighborhood.json');
  await writeFile(path.join(dest, 'build.json'), JSON.stringify({ app: 'guil-2026-web', modelSha256: report.glb_sha256, hasNeighborhood }));
  console.log(`Web build ready: ${dest}`);
  return dest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildWeb();
}
