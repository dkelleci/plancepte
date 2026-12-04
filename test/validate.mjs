// Dağıtım motoru çıktısını MEB Excel'indeki haftalık dağılımla hücre hücre karşılaştırır.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { acilisKapanisHatasi, dagit, haftalariUret, kaymaEslesir, tahminiTakvim, sezonTakvimi, takvimDogrula, yedegiDogrula, durumuTasi } from '../docs/engine.js';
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

// ---- kaydırma testi: 11. sınıf 12. hafta (pazartesi 30 Kasım) işlenmedi ----
{
  const m = muf['11'];
  const { haftalar, ozet } = dagit(m, takvim, [{ pzt: '2026-11-30', saat: 6 }]);
  const h12 = haftalar[11], h13 = haftalar[12];
  const t = (h) => h.parcalar.map((p) => `${p.kod || p.tur}:${p.saat}`).join(' + ');
  const sorun = [];
  if (t(h12) !== 'ERTELENDI:6') sorun.push('12. hafta: ' + t(h12));
  if (t(h13) !== 'MAT.11.2.3:2 + MAT.11.2.4:4') sorun.push('13. hafta: ' + t(h13));
  if (ozet.yerlesen !== 206 || ozet.tasan) sorun.push('yerleşme ' + JSON.stringify(ozet));
  if (ozet.rezervdenKarsilanan !== 6) sorun.push('rezervden karşılanan ' + ozet.rezervdenKarsilanan);
  console.log('kaydırma testi:', sorun.length ? 'HATA' : 'TAMAM', `| 12. hafta [${t(h12)}] → 13. hafta [${t(h13)}] | OTP'den ${ozet.rezervdenTur.OTP} saat karşılandı`);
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

// ======================= ek testler (inceleme bulguları) =======================
const kontrol = (ad, sorunlar) => { console.log(`${ad}: ${sorunlar.length ? 'HATA' : 'TAMAM'}`); sorunlar.forEach((x) => console.log('   -', x)); hata += sorunlar.length; };
const t = (h) => h.parcalar.map((p) => `${p.kod || p.tur}:${p.saat}`).join(' + ');
const kopya = (o) => JSON.parse(JSON.stringify(o));

// 1) kaydırma kaydı hafta SIRASINA değil TARİHE bağlı: açılış 14 Eylül -> 21 Eylül olunca aynı tarihli haftada kalmalı
{
  const sorun = [], t2 = { ...kopya(takvim), baslangic: '2026-09-21' };
  const { haftalar, ozet } = dagit(muf['11'], t2, [{ pzt: '2026-11-30', saat: 6 }]);
  const er = haftalar.filter((h) => h.parcalar.some((p) => p.tur === 'ERTELENDI'));
  if (er.length !== 1 || er[0].pazartesi !== '2026-11-30') sorun.push('ertelenen hafta: ' + er.map((h) => h.pazartesi));
  if (ozet.eslesmeyenKaymalar.length) sorun.push('eşleşmeyen olmamalı');
  // karşılığı olmayan kayıt silinmeden eşleşmeyen olarak bildirilir ve plana uygulanmaz
  const kayit = [{ pzt: '2026-09-14', saat: 6 }, { hafta: 12, saat: 6 }];
  const r = dagit(muf['11'], t2, kayit);
  if (r.ozet.eslesmeyenKaymalar.length !== 2) sorun.push('eşleşmeyen sayısı ' + r.ozet.eslesmeyenKaymalar.length);
  if (r.ozet.yerlesen !== 206 || r.haftalar.some((h) => (h.parcalar || []).some((p) => p.tur === 'ERTELENDI'))) sorun.push('eşleşmeyen kayıt uygulanmamalı');
  if (!kaymaEslesir(haftalar, { pzt: '2026-11-30' }) || kaymaEslesir(haftalar, { pzt: '2026-09-14' })) sorun.push('kaymaEslesir');
  kontrol('kaydırma tarihe bağlı', sorun);
}
// 1) eski kayıtların taşınması (hafta sırası -> pazartesi tarihi); karşılığı olmayan silinmez
{
  const sorun = [];
  const d = { v: 2, favori: null, sezon: '2026-2027', acik: {}, sezonlar: { '2026-2027': { takvim: null, tamam: {}, notlar: { 11: { 12: 'Not A', 99: 'Eski' } }, kayma: { 11: [{ hafta: 12, saat: 6 }, { hafta: 90, saat: 2 }] }, karar: {} } } };
  // açılışta olduğu gibi doğrulama aşamasından geçirilir (yukle -> yedegiDogrula); 90. hafta bütün taşımayı engellememeli
  const M0 = { siniflar: muf };
  let T;
  try { T = yedegiDogrula({ durum: JSON.parse(JSON.stringify(d)) }, M0, takvim); } catch (e) { sorun.push('v2 kaydı doğrulamadan geçmedi: ' + e.message); T = null; }
  if (T) {
    const ST = T.sezonlar['2026-2027'];
    if (T.v !== 3 || ST.notlar[11]['2026-11-30'] !== 'Not A' || ST.kayma[11][0].pzt !== '2026-11-30') sorun.push('doğrulama yolunda geçerli kayıtlar taşınmadı');
    if (ST.kayma[11][1].hafta !== 90) sorun.push('90. hafta kaydırması saklanmalı');
    // taşınmış kaydın yeniden yüklenmesi (uygulama tekrar açıldığında)
    try { const T2 = yedegiDogrula({ durum: JSON.parse(JSON.stringify(T)) }, M0, takvim); if (JSON.stringify(T2) !== JSON.stringify(T)) sorun.push('yeniden yükleme değişti'); } catch (e) { sorun.push('taşınmış kayıt yeniden yüklenemedi: ' + e.message); }
    const ds = dagit(muf[11], sezonTakvimi('2026-2027', ST, takvim), ST.kayma[11]);
    if (ds.ozet.eslesmeyenKaymalar.length !== 1 || ds.ozet.eslesmeyenKaymalar[0].hafta !== 90) sorun.push('90. hafta eşleşmeyen kayıt olarak bildirilmeli');
  }
  for (const hafta of [0, -3, 1.5]) {
    const kotuKayit = { durum: { v: 2, sezon: 'a', sezonlar: { a: { kayma: { 11: [{ hafta, saat: 2 }] } } } } };
    try { yedegiDogrula(kotuKayit, M0, takvim); sorun.push(`hafta ${hafta} reddedilmeliydi`); } catch { /* beklenen */ }
  }
  durumuTasi(d, takvim);
  const S = d.sezonlar['2026-2027'];
  if (d.v !== 3) sorun.push('sürüm');
  if (S.notlar[11]['2026-11-30'] !== 'Not A') sorun.push('not taşınmadı ' + JSON.stringify(S.notlar));
  if (S.notlar[11]['99'] !== 'Eski') sorun.push('eşleşmeyen not korunmalı');
  if (S.kayma[11][0].pzt !== '2026-11-30' || S.kayma[11][1].hafta !== 90) sorun.push('kayma taşıma ' + JSON.stringify(S.kayma));
  const once = JSON.stringify(d); durumuTasi(d, takvim);
  if (JSON.stringify(d) !== once) sorun.push('taşıma tekrar çalışınca değişti');
  kontrol('eski kayıt taşıma', sorun);
}
// 2) yedek doğrulama
{
  const sorun = [], M = { siniflar: muf };
  const iyi = () => ({ surum: 3, durum: { v: 3, favori: '11', sezon: '2026-2027', acik: { oc: true }, sezonlar: { '2026-2027': { takvim: null, tamam: {}, notlar: { 11: { '2026-11-30': 'x' } }, kayma: { 11: [{ pzt: '2026-11-30', saat: 6 }] }, karar: {} } } } });
  try { yedegiDogrula(iyi(), M, takvim); } catch (e) { sorun.push('geçerli yedek reddedildi: ' + e.message); }
  const kotu = {
    'durum yok': () => ({}), 'sezonlar dizi': () => { const j = iyi(); j.durum.sezonlar = []; return j; },
    'sezon sezonlarda yok': () => { const j = iyi(); delete j.durum.sezon; return j; },
    'takvim bozuk': () => { const j = iyi(); j.durum.sezonlar['2026-2027'].takvim = { sezon: 'x' }; return j; },
    'takvim tarihi geçersiz': () => { const j = iyi(); j.durum.sezonlar['2026-2027'].takvim = { ...kopya(takvim), baslangic: '2026-13-45' }; return j; },
    'not metin değil': () => { const j = iyi(); j.durum.sezonlar['2026-2027'].notlar[11]['2026-11-30'] = 5; return j; },
    'not anahtarı': () => { const j = iyi(); j.durum.sezonlar['2026-2027'].notlar[11].abc = 'x'; return j; },
    'kayma saat': () => { const j = iyi(); j.durum.sezonlar['2026-2027'].kayma[11][0].saat = -3; return j; },
    'kayma tarih': () => { const j = iyi(); j.durum.sezonlar['2026-2027'].kayma[11][0] = { saat: 2 }; return j; },
    'etkin sezon kaydı yok': () => { const j = iyi(); j.durum.sezon = '2027-2028'; return j; },
    'ileri sürüm': () => { const j = iyi(); j.durum.v = 99; return j; },
    '__proto__': () => JSON.parse('{"durum":{"v":3,"sezon":"a","sezonlar":{"a":{"notlar":{"__proto__":{"x":"y"}}}}}}'),
  };
  for (const [ad, f] of Object.entries(kotu)) { try { yedegiDogrula(f(), M, takvim); sorun.push(`"${ad}" reddedilmeliydi`); } catch { /* beklenen */ } }
  // eski (v2) yedek yüklenince hafta sırası tarihe çevrilir ve ders hesabı sorunsuz çalışır
  const v2 = { surum: 2, durum: { v: 2, favori: null, sezon: '2026-2027', sezonlar: { '2026-2027': { takvim: null, tamam: {}, notlar: { 11: { 12: 'n' } }, kayma: { 11: [{ hafta: 12, saat: 6 }] }, karar: {} } } } };
  try {
    const d = yedegiDogrula(v2, M, takvim);
    if (d.sezonlar['2026-2027'].kayma[11][0].pzt !== '2026-11-30') sorun.push('v2 yedek taşınmadı');
    for (const k of Object.keys(muf)) { const T = sezonTakvimi(d.sezon, d.sezonlar[d.sezon], takvim); dagit(muf[k], T, d.sezonlar[d.sezon].kayma[k] || []); }
  } catch (e) { sorun.push('v2 yedek: ' + e.message); }
  kontrol('yedek doğrulama', sorun);
}
// 3) özel takvimlerde öğretim haftası / kapasite
{
  const sorun = [], tk = (o) => ({ ...kopya(takvim), belirliGunler: [], ...o });
  let r;
  // pazartesi-çarşamba + perşembe-cuma ayrı kayıt: hafta tamamen kapalı
  let w = haftalariUret(tk({ tatiller: [{ ad: 'A', bas: '2026-11-16', bit: '2026-11-18' }, { ad: 'B', bas: '2026-11-19', bit: '2026-11-20' }] }));
  const h46 = w.find((h) => h.pazartesi === '2026-11-16');
  if (h46.tur !== 'TATIL' || h46.tatilAdi !== 'A + B') sorun.push('birleşik tatil: ' + h46.tur + ' ' + h46.tatilAdi);
  // tek günlük tatil / bayram saati düşmez (proje kararı)
  w = haftalariUret(tk({ tatiller: [{ ad: 'Tek gün', bas: '2026-10-29', bit: '2026-10-29' }, { ad: 'Bayram', bas: '2027-05-17', bit: '2027-05-19' }] }));
  for (const p of ['2026-10-26', '2027-05-17']) { const h = w.find((x) => x.pazartesi === p); if (h.tur !== 'OGRETIM') sorun.push('tek günlük tatil haftası öğretim kalmalı ' + p); }
  r = dagit(muf['11'], tk({ tatiller: [{ ad: 'Tek gün', bas: '2026-10-29', bit: '2026-10-29' }] }));
  if (r.haftalar.find((h) => h.pazartesi === '2026-10-26').parcalar.reduce((a, p) => a + p.saat, 0) !== 6) sorun.push('tek günlük tatilde saat düştü');
  // pazartesi-salı tatil, çarşamba açılış: hafta öğretim haftası, tam saat (yeni kural yok)
  w = haftalariUret(tk({ tatiller: [{ ad: 'Ps', bas: '2026-11-16', bit: '2026-11-17' }] }));
  if (w.find((h) => h.pazartesi === '2026-11-16').tur !== 'OGRETIM') sorun.push('kısmi tatil haftası öğretim kalmalı');
  kontrol('özel takvim kapasitesi', sorun);
}
// 4) "Paketle gelene dön": sezonun kendi ilk takvimi
{
  const sorun = [], t27 = tahminiTakvim(takvim, '2027-2028');
  if (t27.sezon !== '2027-2028' || t27.baslangic !== '2027-09-13') sorun.push('tahmini takvim ' + t27.baslangic);
  if (sezonTakvimi('2027-2028', { takvim: null }, takvim).baslangic !== '2027-09-13') sorun.push('sezonTakvimi tahmini döndürmeli');
  if (sezonTakvimi('2026-2027', { takvim: null }, takvim) !== takvim) sorun.push('paketin kendi sezonu');
  if (takvimDogrula(t27)) sorun.push('tahmini takvim geçerli olmalı: ' + takvimDogrula(t27));
  kontrol('sezonun ilk takvimi', sorun);
}
// 7) kaydırma özeti: kullanılan saat türü
{
  const sorun = [];
  const o11 = dagit(muf['11'], takvim, [{ pzt: '2026-11-30', saat: 6 }]).ozet, o12 = dagit(muf['12'], takvim, [{ pzt: '2026-11-30', saat: 6 }]).ozet;
  if (o11.rezervdenTur.OTP !== 6 || o11.rezervdenTur.SOSYAL !== 0) sorun.push('11: ' + JSON.stringify(o11.rezervdenTur));
  if (o12.rezervdenTur.SOSYAL !== 6 || o12.rezervdenTur.OTP !== 0 || o12.rezervdenKarsilanan !== 6) sorun.push('12: ' + JSON.stringify(o12.rezervdenTur));
  const o0 = dagit(muf['11'], takvim).ozet; if (o0.rezervdenKarsilanan !== 0) sorun.push('kaydırma yokken rezerv kullanılmamalı');
  kontrol('kaydırma özeti türleri', sorun);
}
// 8) çakışan rezervler: karşılanan saat fiilen yerleşen rezerv farkından hesaplanır
{
  const sorun = [], t2 = { ...kopya(takvim), rezerve: [...kopya(takvim).rezerve, { tur: 'SOSYAL', konum: 'son', saat: 6 }] };
  const o = dagit(muf['12'], t2, [{ pzt: '2026-11-30', saat: 6 }]).ozet;
  if (o.rezervdenTur.SOSYAL !== 6 || o.rezervdenTur.OTP !== 0 || o.rezervdenKarsilanan !== 6) sorun.push('12 (çakışan sosyal etkinlik): ' + JSON.stringify(o.rezervdenTur) + ' ' + o.rezervdenKarsilanan);
  kontrol('çakışan rezerv özeti', sorun);
}
// 9) açılış pazartesi, kapanış cuma olmalı
{
  const sorun = [];
  if (acilisKapanisHatasi(takvim)) sorun.push('paketle gelen takvim geçerli olmalı: ' + acilisKapanisHatasi(takvim));
  const bas = acilisKapanisHatasi({ ...kopya(takvim), baslangic: '2026-09-16', bitis: '2027-06-25' });
  if (!bas || !/açılış/i.test(bas) || !/Çarşamba/.test(bas)) sorun.push('çarşamba açılışı reddedilmeli: ' + bas);
  const bit = acilisKapanisHatasi({ ...kopya(takvim), bitis: '2027-06-24' });
  if (!bit || !/kapanış/i.test(bit) || !/Perşembe/.test(bit)) sorun.push('perşembe kapanışı reddedilmeli: ' + bit);
  kontrol('açılış pazartesi, kapanış cuma', sorun);
}
// 6) veri paketi: beklenen dersler (Excel'den 9-12 + okul planından seçmeli) birlikte bulunmalı
{
  const sorun = [], beklenen = { '9': ['Zorunlu', 206], '10': ['Zorunlu', 206], '11': ['Zorunlu', 206], '12': ['Zorunlu', 216], '12u': ['Seçmeli', 72] };
  for (const [k, [grup, saat]] of Object.entries(beklenen)) {
    const d = muf[k];
    if (!d) { sorun.push(`ders yok: ${k}`); continue; }
    if (d.grup !== grup || d.toplamSaat !== saat || !d.kazanimlar.length) sorun.push(`${k}: grup/saat/kazanım beklenenle uyuşmuyor`);
    if (d.kazanimlar.reduce((a, x) => a + x.saat, 0) !== d.toplamSaat) sorun.push(`${k}: toplamSaat kazanım saatlerinin toplamı değil`);
  }
  if (Object.keys(muf).length !== Object.keys(beklenen).length) sorun.push('beklenmeyen ders: ' + Object.keys(muf));
  kontrol('veri paketi dersleri', sorun);
}
// 5) servis çalışanı: başarısız yanıtlarda önbelleğe dönüş ve yalnızca kendi önbelleğini silme
{
  const sorun = [], dinleyici = {}, depolar = new Map();
  const yanit = (durumKodu, govde) => ({ ok: durumKodu < 400, status: durumKodu, govde, clone() { return this; } });
  const depo = (ad) => { if (!depolar.has(ad)) depolar.set(ad, new Map()); return depolar.get(ad); };
  const caches = {
    open: async (ad) => ({ addAll: async () => {}, put: async (r, y) => depo(ad).set(r.url, y) }),
    keys: async () => [...depolar.keys()], delete: async (ad) => depolar.delete(ad),
    match: async (r) => { for (const m of depolar.values()) if (m.has(r.url)) return m.get(r.url); },
  };
  let ag = () => yanit(200, 'ağdan');
  const ctx = { self: { addEventListener: (n, f) => { dinleyici[n] = f; }, skipWaiting() {}, clients: { claim: async () => {} } }, caches, location: { origin: 'https://x.test' },
    fetch: async () => ag(), URL, Response: { error: () => yanit(0, 'hata') } };
  vm.runInNewContext(readFileSync(new URL('../docs/sw.js', import.meta.url), 'utf8'), ctx);
  // etkinleştirme: başka uygulamanın önbelleği silinmemeli, eski Plan Cepte önbelleği silinmeli
  depo('plancepte-v1'); depo('baska-uygulama-v1'); depo('plancepte-v6');
  let bitti; dinleyici.activate({ waitUntil: (p) => { bitti = p; } }); await bitti;
  if (depolar.has('plancepte-v1')) sorun.push('eski Plan Cepte önbelleği silinmeliydi');
  if (!depolar.has('baska-uygulama-v1')) sorun.push('başka uygulamanın önbelleği silindi');
  const iste = async (url) => { let y; dinleyici.fetch({ request: { method: 'GET', url }, respondWith: (p) => { y = p; } }); return y; };
  const url = 'https://x.test/app.js';
  depo('plancepte-v6').set(url, yanit(200, 'önbellekten'));
  ag = () => yanit(503, 'sunucu hatası');
  let y = await iste(url); if (y.govde !== 'önbellekten') sorun.push('503 gelince önbelleğe dönmeli: ' + y.govde);
  ag = () => { throw new Error('ağ yok'); };
  y = await iste(url); if (y.govde !== 'önbellekten') sorun.push('ağ yokken önbelleğe dönmeli');
  ag = () => yanit(503, 'sunucu hatası'); y = await iste('https://x.test/yok.js'); if (y.govde !== 'sunucu hatası') sorun.push('önbellekte yoksa ağ yanıtı iletilmeli');
  ag = () => yanit(200, 'taze'); y = await iste(url); if (y.govde !== 'taze') sorun.push('ağ sağlıklıyken taze dosya');
  if (depo('plancepte-v6').get(url).govde !== 'taze') sorun.push('başarılı yanıt önbelleğe yazılmalı');
  ag = () => yanit(503, 'hata'); await iste(url); if (depo('plancepte-v6').get(url).govde === 'hata') sorun.push('başarısız yanıt önbelleğe yazılmamalı');
  kontrol('servis çalışanı', sorun);
}
process.exit(hata ? 1 : 0);
