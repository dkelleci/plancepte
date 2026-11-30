// Dağıtım motoru çıktısını MEB Excel'indeki haftalık dağılımla hücre hücre karşılaştırır.
import { readFileSync } from 'node:fs';
import { dagit } from '../public/engine.js';
const oku = (f) => JSON.parse(readFileSync(new URL('../public/data/' + f, import.meta.url)));
const muf = oku('mufredat.json').siniflar, ex = oku('excel-haftalar.json'), takvim = oku('takvim-2026-2027.json');
let hata = 0;
for (const sinif of Object.keys(muf)) {
  const { haftalar, ozet } = dagit(muf[sinif], takvim);
  const og = haftalar.filter((h) => h.tur === 'OGRETIM');
  const exH = ex[sinif].haftalar;
  const say = { tum: haftalar.length, ogretim: og.length, tatil: haftalar.length - og.length };
  const sorun = [];
  if (og.length !== exH.length) sorun.push(`öğretim haftası: motor ${og.length}, Excel ${exH.length}`);
  if (ozet.tasan || ozet.bosKapasite) sorun.push(`taşan ${ozet.tasan}, boş kapasite ${ozet.bosKapasite}`);
  exH.forEach((e, i) => {
    const m = og[i]; if (!m) return;
    const norm = (p) => p.filter((x) => x.tur !== 'KAZANIM' || x.saat > 0).map((x) => x.tur === 'KAZANIM' ? `${x.kod}:${x.saat}` : x.tur).join(' + ');
    const a = norm(e.parcalar), b = norm(m.parcalar);
    if (a !== b) sorun.push(`hafta ${e.no}: Excel [${a}] ≠ motor [${b}]`);
    const eb = e.tarih.replace(/\s+/g, ' ').replace(/\s*-\s*/, '-').trim();
    if (eb !== m.etiket) sorun.push(`hafta ${e.no} tarih: Excel "${eb}" ≠ motor "${m.etiket}"`);
  });
  const durum = sorun.length ? 'HATA' : 'TAMAM';
  console.log(`${sinif}. sınıf: ${durum} | ${say.tum} hafta (${say.ogretim} öğretim + ${say.tatil} tatil) | ${ozet.yerlesen}/${ozet.toplam} saat`);
  sorun.slice(0, 8).forEach((s) => console.log('   -', s));
  hata += sorun.length;
}
process.exit(hata ? 1 : 0);
