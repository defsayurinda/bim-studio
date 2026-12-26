// Fungsi murni alat BIM (tanpa DOM), diuji di test/bim.test.ts.
export interface Sudut {
  p: number[]; t: number[]; /** lantai */ l?: number | null; /** kategori mati */ o?: string[]; /** MEP dimuat, sistem mati */ m?: string[]; x?: 1; u?: number; w?: string;
  b?: [number, number][];
}

/** Keadaan penampil -> teks aman untuk alamat (base64url). */
export function sandi(s: Sudut): string {
  const r = (a: number[]) => a.map((n) => Math.round(n * 10) / 10);
  return btoa(JSON.stringify({ ...s, p: r(s.p), t: r(s.t) })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function urai(teks: string): Sudut | null {
  try {
    const s = JSON.parse(atob(teks.replace(/-/g, '+').replace(/_/g, '/'))) as Sudut;
    const angka = (a: unknown) => Array.isArray(a) && a.length === 3 && a.every((n) => Number.isFinite(n));
    return angka(s.p) && angka(s.t) ? s : null;
  } catch {
    return null;
  }
}

const sel = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[";\n]/.test(s) || /^[=+@]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** CSV pemisah titik koma dengan BOM supaya langsung terbaca Excel Indonesia. */
export const csv = (kepala: string[], baris: unknown[][]) => `\ufeff${[kepala, ...baris].map((b) => b.map(sel).join(';')).join('\r\n')}`;

const TABEL = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
export function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (const x of b) c = TABEL[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** ZIP tanpa kompresi (cukup untuk BCF yang isinya kecil). */
export function zip(berkas: [string, string][]): Uint8Array<ArrayBuffer> {
  const te = new TextEncoder(), lokal: number[][] = [], pusat: number[][] = [];
  const u16 = (n: number) => [n & 255, (n >> 8) & 255], u32 = (n: number) => [...u16(n & 0xffff), ...u16(n >>> 16)];
  let letak = 0;
  for (const [nama, isi] of berkas) {
    const n = te.encode(nama), d = te.encode(isi);
    const kepala = [...u16(20), ...u16(0x800), ...u16(0), ...u16(0), ...u16(0x5d9a), ...u32(crc32(d)), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0)];
    lokal.push([...u32(0x04034b50), ...kepala, ...n, ...d]);
    pusat.push([...u32(0x02014b50), ...u16(20), ...kepala, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(letak), ...n]);
    letak += lokal.at(-1)!.length;
  }
  const besar = pusat.reduce((a, p) => a + p.length, 0);
  return new Uint8Array([...lokal.flat(), ...pusat.flat(), ...u32(0x06054b50), 0, 0, 0, 0, ...u16(berkas.length), ...u16(berkas.length), ...u32(besar), ...u32(letak), 0, 0]);
}

export interface IsuBcf { guid: string; judul: string; uraian: string; status: string; prioritas: string; petugas: string; titik?: [number, number, number]; komponen: string[] }
const x = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Isu -> berkas BCF 2.1. Kamera memandang titik isu (koordinat IFC, m) dari barat daya atas. */
export function bcf(isu: IsuBcf[], tanggal: string): [string, string][] {
  const kepala = '<?xml version="1.0" encoding="UTF-8"?>\n';
  const vek = (n: string, v: number[]) => `<${n}><X>${v[0].toFixed(4)}</X><Y>${v[1].toFixed(4)}</Y><Z>${v[2].toFixed(4)}</Z></${n}>`;
  return [['bcf.version', `${kepala}<Version VersionId="2.1"><DetailedVersion>2.1</DetailedVersion></Version>`], ...isu.flatMap((i): [string, string][] => {
    const vp = i.guid.replace(/^.{8}/, 'a11ce000');
    const markup = `${kepala}<Markup><Topic Guid="${i.guid}" TopicType="Clash" TopicStatus="${x(i.status)}"><Title>${x(i.judul)}</Title><Priority>${x(i.prioritas)}</Priority><CreationDate>${tanggal}</CreationDate><CreationAuthor>BIM Studio</CreationAuthor>${i.petugas ? `<AssignedTo>${x(i.petugas)}</AssignedTo>` : ''}<Description>${x(i.uraian)}</Description></Topic>${i.titik ? `<Viewpoints Guid="${vp}"><Viewpoint>viewpoint.bcfv</Viewpoint></Viewpoints>` : ''}</Markup>`;
    const hasil: [string, string][] = [[`${i.guid}/markup.bcf`, markup]];
    if (i.titik) {
      const arah = [0.55, 0.6, -0.581], kiri = Math.hypot(0.55, 0.6), atas = [(0.55 * 0.581) / kiri, (0.6 * 0.581) / kiri, kiri];
      hasil.push([`${i.guid}/viewpoint.bcfv`, `${kepala}<VisualizationInfo Guid="${vp}"><Components>${i.komponen.length ? `<Selection>${i.komponen.map((k) => `<Component IfcGuid="${x(k)}"/>`).join('')}</Selection>` : ''}<Visibility DefaultVisibility="true"/></Components><PerspectiveCamera>${vek('CameraViewPoint', i.titik.map((n, k) => n - arah[k] * 9))}${vek('CameraDirection', arah)}${vek('CameraUpVector', atas)}<FieldOfView>60</FieldOfView></PerspectiveCamera></VisualizationInfo>`]);
    }
    return hasil;
  })];
}
/** GUID tetap dari sebuah kunci (isu yang sama selalu ber-GUID sama). */
export function guidDari(kunci: string) {
  const te = new TextEncoder(), h = [0, 1, 2, 3].map((k) => crc32(te.encode(`${k}|bim-studio|${kunci}`)).toString(16).padStart(8, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
/** Unduh dari peramban. */
export function unduh(nama: string, isi: BlobPart, jenis: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(isi instanceof Blob ? isi : new Blob([isi], { type: jenis }));
  a.download = nama;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
