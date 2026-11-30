// Dağıtım motoru çıktısını MEB Excel'indeki haftalık dağılımla hücre hücre karşılaştırır.
import { readFileSync } from 'node:fs';
import { dagit } from '../docs/engine.js';
const oku = (f) => JSON.parse(readFileSync(new URL('../docs/data/' + f, import.meta.url)));
const muf = oku('mufredat.json').siniflar, ex = oku('excel-haftalar.json'), takvim = oku('takvim-2026-2027.json');
let hata = 0;
for (const sinif of Object.keys(muf)) {
  const { haftalar, ozet } = dagit(muf[sinif], takvim);
  const og = haftalar.filter((h) => h.tur === 'OGRETIM');
  const exH = ex[sinif]?.haftalar ?? null;
  const say = { tum: haftalar.length, ogretim: og.length, tatil: haftalar.length - og.length };
  const sorun = [];
  if (exH && og.length !== exH.length) sorun.push(`öğretim haftası: motor ${og.length}, Excel ${exH.length}`);
  if (ozet.tasan || ozet.bosKapasite) sorun.push(`taşan ${ozet.tasan}, boş kapasite ${ozet.bosKapasite}`);
  (exH || []).forEach((e, i) => {
    const m = og[i]; if (!m) return;
    const norm = (p) => p.filter((x) => x.tur !== 'KAZANIM' || x.saat > 0).map((x) => x.tur === 'KAZANIM' ? `${x.kod}:${x.saat}` : x.tur).join(' + ');
    const a = norm(e.parcalar), b = norm(m.parcalar);
    if (a !== b) sorun.push(`hafta ${e.no}: Excel [${a}] ≠ motor [${b}]`);
    const eb = e.tarih.replace(/\s+/g, ' ').replace(/\s*-\s*/, '-').trim();
    if (eb !== m.etiket) sorun.push(`hafta ${e.no} tarih: Excel "${eb}" ≠ motor "${m.etiket}"`);
  });
  const durum = sorun.length ? 'HATA' : 'TAMAM';
  console.log(`${sinif} ${exH ? '' : '(Excel yok, yalnız yerleşim)'}: ${durum} | ${say.tum} hafta (${say.ogretim} öğretim + ${say.tatil} tatil) | ${ozet.yerlesen}/${ozet.toplam} saat`);
  sorun.slice(0, 8).forEach((s) => console.log('   -', s));
  hata += sorun.length;
}

// ---- kaydırma testi: 11. sınıf 12. hafta (30 Kasım) işlenmedi ----
{
  const m = muf['11'];
  const { haftalar, ozet } = dagit(m, takvim, [{ hafta: 12, saat: 6 }]);
  const h12 = haftalar[11], h13 = haftalar[12];
  const t = (h) => h.parcalar.map((p) => `${p.kod || p.tur}:${p.saat}`).join(' + ');
  const sorun = [];
  if (t(h12) !== 'ERTELENDI:6') sorun.push('12. hafta: ' + t(h12));
  if (t(h13) !== 'MAT.11.2.3:2 + MAT.11.2.4:4') sorun.push('13. hafta: ' + t(h13));
  if (ozet.yerlesen !== 206 || ozet.tasan) sorun.push('yerleşme ' + JSON.stringify(ozet));
  if (ozet.rezervdenKarsilanan !== 6) sorun.push('rezervden karşılanan ' + ozet.rezervdenKarsilanan);
  console.log('kaydırma testi:', sorun.length ? 'HATA' : 'TAMAM', `| 12. hafta [${t(h12)}] → 13. hafta [${t(h13)}] | OTP'den ${ozet.rezervdenKarsilanan} saat karşılandı`);
  sorun.forEach((x) => console.log('   -', x)); hata += sorun.length;
}
// ---- yeni sezon testi: farklı bir takvimle de tüm saatler yerleşmeli ----
{
  const t2 = { ...takvim, sezon: '2027-2028', baslangic: '2027-09-13', bitis: '2028-06-23', belirliGunler: [],
    tatiller: [{ ad: '1. Dönem Ara Tatili', bas: '2027-11-15', bit: '2027-11-19' }, { ad: 'Yarıyıl Tatili', bas: '2028-01-24', bit: '2028-02-04' }, { ad: '2. Dönem Ara Tatili', bas: '2028-04-03', bit: '2028-04-07' }] };
  for (const k of Object.keys(muf)) {
    const { haftalar, ozet } = dagit(muf[k], t2);
    const og = haftalar.filter((h) => h.tur === 'OGRETIM').length;
    const iyi = !ozet.tasan;
    console.log(`yeni sezon ${k}: ${iyi ? 'TAMAM' : 'UYARI'} | ${haftalar.length} hafta (${og} öğretim) | ${ozet.yerlesen}/${ozet.toplam} saat, boş kapasite ${ozet.bosKapasite}, taşan ${ozet.tasan}`);
    if (!iyi) hata++;
  }
}
process.exit(hata ? 1 : 0);
