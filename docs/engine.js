// Plan Cepte dağıtım motoru: plan = dağıt(müfredat, takvim). Saklanmaz, her seferinde hesaplanır.
// Tarayıcıda ve Node'da (ES module) çalışır, bağımlılığı yoktur.

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUN = 86400000;

export function tarihCoz(s) { // 'YYYY-MM-DD' -> UTC gün sayısı (ms)
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
export function tarihYaz(ms) { return new Date(ms).toISOString().slice(0, 10); }
const gun = (ms) => new Date(ms).getUTCDate();
const ay = (ms) => AYLAR[new Date(ms).getUTCMonth()];

export function aralikEtiketi(bas, bit, ikiHane = false) {
  const g = (ms) => (ikiHane ? String(gun(ms)).padStart(2, '0') : String(gun(ms)));
  if (ay(bas) === ay(bit)) return `${g(bas)}-${g(bit)} ${ay(bit)}`;
  return `${g(bas)} ${ay(bas)}-${g(bit)} ${ay(bit)}`;
}

/** Takvimden Pazartesi-Pazar haftalarını üretir; tatil haftalarını da sayar (1..N). */
export function haftalariUret(takvim) {
  const bas = tarihCoz(takvim.baslangic);
  const bit = tarihCoz(takvim.bitis);
  const dow = (new Date(bas).getUTCDay() + 6) % 7; // Pzt=0
  let pzt = bas - dow * GUN;
  const tatiller = takvim.tatiller.map((t) => ({ ...t, b: tarihCoz(t.bas), e: tarihCoz(t.bit) }));
  const gunler = (takvim.belirliGunler || []).map((g) => ({ ...g, b: tarihCoz(g.hafta) }));
  const haftalar = [];
  for (let no = 1; pzt <= bit; no++, pzt += 7 * GUN) {
    const cuma = pzt + 4 * GUN;
    const pazar = pzt + 6 * GUN;
    // Pzt-Cum günlerinin hepsi bir tatil aralığında mı?
    let tatilAdi = null;
    for (const t of tatiller) {
      let hepsi = true;
      for (let d = pzt; d <= cuma; d += GUN) if (!(d >= t.b && d <= t.e)) { hepsi = false; break; }
      if (hepsi) { tatilAdi = t.ad; break; }
    }
    // Haftanın kısmen tatil günleri (tek günlük tatiller) rozet olarak
    const tatilGunleri = [];
    for (const t of tatiller) {
      if (t.b > pazar || t.e < pzt) continue;
      if (tatilAdi && t.ad === tatilAdi) continue;
      tatilGunleri.push(t.ad);
    }
    haftalar.push({
      no,
      pazartesi: tarihYaz(pzt),
      pazar: tarihYaz(pazar),
      etiket: aralikEtiketi(pzt, cuma), // Excel biçimi (Pzt-Cum)
      etiketTam: aralikEtiketi(pzt, pazar, true), // uygulama biçimi (Pzt-Paz)
      tur: tatilAdi ? 'TATIL' : 'OGRETIM',
      tatilAdi,
      rozetler: [...gunler.filter((g) => g.b === pzt).map((g) => g.ad), ...tatilGunleri],
    });
  }
  return haftalar;
}

function konumIndeksi(ogretim, haftalar, konum) {
  const n = ogretim.length;
  if (konum === 'son') return n - 1;
  const m = /^son-(\d+)$/.exec(konum);
  if (m) return n - 1 - Number(m[1]);
  if (konum === 'yariyil-oncesi') {
    const t = haftalar.find((h) => h.tur === 'TATIL' && /yarıyıl/i.test(h.tatilAdi || ''));
    if (!t) return -1;
    let idx = -1;
    ogretim.forEach((h, i) => { if (h.no < t.no) idx = i; });
    return idx;
  }
  return -1;
}

/**
 * Kazanımları öğretim haftalarına akıtır.
 * @returns {{haftalar:Array, ozet:{toplam:number, yerlesen:number, tasan:number, bosKapasite:number}}}
 */
export function dagit(mufredat, takvim) {
  const haftalar = haftalariUret(takvim);
  const ogretim = haftalar.filter((h) => h.tur === 'OGRETIM');
  const hs = mufredat.haftalikSaat;
  const kap = ogretim.map(() => hs);
  const rezerve = ogretim.map(() => []);
  for (const r of takvim.rezerve || []) {
    if (r.tur === 'OTP' && mufredat.otp === false) continue;
    const i = konumIndeksi(ogretim, haftalar, r.konum);
    if (i < 0) continue;
    const s = Math.min(r.saat, kap[i]);
    rezerve[i].push({ tur: r.tur, saat: s });
    kap[i] -= s;
  }
  const parcalar = ogretim.map(() => []);
  let w = 0, tasan = 0, yerlesen = 0;
  for (const k of mufredat.kazanimlar) {
    let kalan = k.saat;
    while (kalan > 0) {
      while (w < ogretim.length && kap[w] === 0) w++;
      if (w >= ogretim.length) { tasan += kalan; break; }
      const s = Math.min(kalan, kap[w]);
      parcalar[w].push({ tur: 'KAZANIM', kod: k.kod, saat: s });
      kap[w] -= s; kalan -= s; yerlesen += s;
    }
  }
  let bos = 0;
  ogretim.forEach((h, i) => {
    h.ogretimNo = i + 1;
    h.parcalar = [...parcalar[i], ...rezerve[i]];
    h.bosSaat = kap[i];
    bos += kap[i];
  });
  haftalar.filter((h) => h.tur === 'TATIL').forEach((h) => { h.parcalar = []; });
  return { haftalar, ozet: { toplam: mufredat.toplamSaat, yerlesen, tasan, bosKapasite: bos } };
}
