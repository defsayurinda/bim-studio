// Alamat berkas tampilan yang dipakai studio.ts (hasil pipa/, disalin Vite saat build).
import modelUrl from '../../data/model.glb?url';
import mepUrl from '../../data/mep.glb?url';
import infoUrl from '../../data/model.json?url';

const berkas = import.meta.glob('../../data/studio/*.{webp,hdr,glb}', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const peta = new Map(Object.entries(berkas).map(([k, v]) => [k.split('/').pop()!, v]));
peta.set('model.glb', modelUrl).set('model.json', infoUrl).set('mep.glb', mepUrl);

export const asetStudio = (nama: string) => {
  const u = peta.get(nama);
  if (!u) throw new Error(`aset studio tidak ada: ${nama}`);
  return u;
};
