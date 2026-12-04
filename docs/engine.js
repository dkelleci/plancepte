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

/**
 * Takvimden Pazartesi-Pazar haftalarını üretir; tatil haftalarını da sayar (1..N).
 * Hafta, Pzt-Cum günlerinin hepsi tatil aralıklarının BİRLEŞİMİNDE kalıyorsa TATIL sayılır; ardışık tatiller
 * ayrı kayıt girilmiş olsa da birleşir. Okul her zaman pazartesi açılıp cuma kapanır (sabit kural). Tek günlük
 * tatiller ve bayramlar ders saatinden düşülmez (proje kararı), yalnızca rozet olur.
 */
export function haftalariUret(takvim) {
  const bas = tarihCoz(takvim.baslangic);
  const bit = tarihCoz(takvim.bitis);
  const dow = (new Date(bas).getUTCDay() + 6) % 7; // Pzt=0
  let pzt = bas - dow * GUN;
  const tatiller = takvim.tatiller.map((t) => ({ ...t, b: tarihCoz(t.bas), e: tarihCoz(t.bit) }));
  const gunler = (takvim.belirliGunler || []).map((g) => ({ ...g, b: tarihCoz(g.hafta) }));
  const kapali = (d) => tatiller.some((t) => d >= t.b && d <= t.e);
  const haftalar = [];
  for (let no = 1; pzt <= bit; no++, pzt += 7 * GUN) {
    const cuma = pzt + 4 * GUN;
    const pazar = pzt + 6 * GUN;
    let acikGun = 0; // Pzt-Cum içinde tatil olmayan günler
    for (let d = pzt; d <= cuma; d += GUN) if (!kapali(d)) acikGun++;
    const tatilMi = acikGun === 0;
    // Haftaya değen tatil aralıklarının adları
    const adlar = [];
    for (const t of tatiller) {
      if (t.b > pazar || t.e < pzt) continue;
      if (!adlar.includes(t.ad)) adlar.push(t.ad);
    }
    const rozetler = [...gunler.filter((g) => g.b === pzt).map((g) => g.ad), ...(tatilMi ? [] : adlar)];
    haftalar.push({
      no,
      pazartesi: tarihYaz(pzt),
      pazar: tarihYaz(pazar),
      etiket: aralikEtiketi(pzt, cuma), // Excel biçimi (Pzt-Cum)
      etiketTam: aralikEtiketi(pzt, pazar, true), // uygulama biçimi (Pzt-Paz)
      tur: tatilMi ? 'TATIL' : 'OGRETIM',
      tatilAdi: tatilMi ? (adlar.join(' + ') || 'Okul kapalı') : null,
      rozetler,
    });
  }
  return haftalar;
}

/** Bir kaydırma kaydı (pzt: haftanın pazartesi tarihi) bu takvimde bir öğretim haftasıyla eşleşiyor mu? */
export const kaymaEslesir = (haftalar, k) => !!k && !!k.pzt && haftalar.some((h) => h.tur === 'OGRETIM' && h.pazartesi === k.pzt);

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
 * @param {object} mufredat  bir dersin müfredat girdisi
 * @param {object} takvim    sezon takvimi
 * @param {Array<{pzt:string,saat:number}>} [kaymalar]  geride kalma kayıtları: pazartesi tarihi `pzt` olan haftanın
 *   `saat` saatlik içeriği işlenemedi; o haftanın kapasitesi tüketilir, içerik sonraki haftalara kayar.
 *   Hafta numarasına değil tarihe bağlıdır; bu takvimde öğretim haftası olmayan kayıtlar uygulanmaz,
 *   `ozet.eslesmeyenKaymalar` içinde döner (silinmez).
 * Yıl sonuna taşan içerik önce okul temelli planlama, sonra sosyal etkinlik saatlerinden karşılanır.
 */
export function dagit(mufredat, takvim, kaymalar = []) {
  const haftalar = haftalariUret(takvim);
  const ogretim = haftalar.filter((h) => h.tur === 'OGRETIM');
  const hs = mufredat.haftalikSaat;
  const rezerve0 = [];
  for (const r of takvim.rezerve || []) {
    if (r.tur === 'OTP' && mufredat.otp === false) continue;
    const i = konumIndeksi(ogretim, haftalar, r.konum);
    if (i >= 0) rezerve0.push({ tur: r.tur, i, saat: Math.min(r.saat, hs) });
  }
  // kaymalar: pazartesi tarihinden öğretim haftası indeksine çevir
  const eslesmeyenKaymalar = kaymalar.filter((k) => !kaymaEslesir(haftalar, k));
  const kay = kaymalar.map((k) => ({ i: kaymaEslesir(haftalar, k) ? ogretim.findIndex((h) => h.pazartesi === k.pzt) : -1, saat: k.saat }))
    .filter((k) => k.i >= 0).sort((a, b) => a.i - b.i);

  const dene = (rezerve) => {
    const kap = ogretim.map(() => hs);
    const rz = ogretim.map(() => []);
    for (const r of rezerve) {
      const s = Math.min(r.saat, kap[r.i]);
      if (s > 0) { rz[r.i].push({ tur: r.tur, saat: s }); kap[r.i] -= s; }
    }
    const erteleme = ogretim.map(() => 0);
    for (const k of kay) {
      let kalan = k.saat;
      for (let w = k.i; w < ogretim.length && kalan > 0; w++) {
        const s = Math.min(kalan, kap[w]);
        if (s > 0) { erteleme[w] += s; kap[w] -= s; kalan -= s; }
      }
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
    return { kap, rz, erteleme, parcalar, tasan, yerlesen };
  };

  let rezerve = rezerve0.map((r) => ({ ...r }));
  let sonuc = dene(rezerve);
  const yerlesenRezerv = (rz) => { // plana fiilen yerleşen rezerv saati, türe göre (kapasiteye sığmayan kısım sayılmaz)
    const t = { OTP: 0, SOSYAL: 0 };
    for (const hafta of rz) for (const p of hafta) t[p.tur] += p.saat;
    return t;
  };
  const once = yerlesenRezerv(sonuc.rz);
  // taşan saatleri OTP (sonra sosyal etkinlik) saatlerinden karşıla
  for (const tur of ['OTP', 'SOSYAL']) {
    for (const r of rezerve.filter((x) => x.tur === tur).sort((a, b) => a.i - b.i)) {
      if (sonuc.tasan <= 0) break;
      r.saat -= Math.min(r.saat, sonuc.tasan);
      sonuc = dene(rezerve);
    }
  }
  // karşılanan saat = azaltma öncesi ve sonrası fiilen yerleşen rezerv saatlerinin türe göre farkı
  const sonra = yerlesenRezerv(sonuc.rz);
  const fedaTur = { OTP: once.OTP - sonra.OTP, SOSYAL: once.SOSYAL - sonra.SOSYAL };
  const feda = fedaTur.OTP + fedaTur.SOSYAL;
  const { kap, rz, erteleme, parcalar, tasan, yerlesen } = sonuc;
  let bos = 0;
  ogretim.forEach((h, i) => {
    h.ogretimNo = i + 1;
    h.parcalar = [...parcalar[i], ...rz[i]];
    if (erteleme[i]) h.parcalar.push({ tur: 'ERTELENDI', saat: erteleme[i] });
    h.bosSaat = kap[i];
    bos += kap[i];
  });
  haftalar.filter((h) => h.tur === 'TATIL').forEach((h) => { h.parcalar = []; });
  return { haftalar, ozet: { toplam: mufredat.toplamSaat, yerlesen, tasan, bosKapasite: bos, rezervdenKarsilanan: feda, rezervdenTur: fedaTur, eslesmeyenKaymalar } };
}

// ---------------------------------------------------------------------------------------------
// Durum (kayıtlı veri) yardımcıları: takvim tahmini, şema doğrulama, eski kayıtların taşınması.
// ---------------------------------------------------------------------------------------------

export const DURUM_SURUMU = 3; // 3: not ve kaydırma kayıtları haftanın pazartesi tarihine bağlı (önceden hafta sırası)

export const tarihGecerli = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && tarihYaz(tarihCoz(s)) === s;

/** Paketle gelen takvimden, sezon adına göre 52 haftalık adımlarla tahmini ilk takvim üretir (pazartesiler korunur). */
export function tahminiTakvim(T0, ad) {
  const yil = Number(String(ad).slice(0, 4));
  const n = Number.isFinite(yil) && yil > 0 ? yil - Number(T0.sezon.slice(0, 4)) : 0;
  const t = JSON.parse(JSON.stringify(T0));
  const kay = (s) => tarihYaz(tarihCoz(s) + n * 364 * GUN);
  t.sezon = ad; t.baslangic = kay(t.baslangic); t.bitis = kay(t.bitis);
  t.tatiller = t.tatiller.map((x) => ({ ...x, bas: kay(x.bas), bit: kay(x.bit) }));
  t.belirliGunler = n === 0 ? t.belirliGunler : [];
  return t;
}

/** Sezonun geçerli takvimi: düzenlenmişse o, değilse paketle geleni (yalnızca paketin kendi sezonu) ya da tahmini takvim. */
export function sezonTakvimi(ad, kayit, T0) {
  if (kayit && kayit.takvim) return kayit.takvim;
  return ad === T0.sezon ? T0 : tahminiTakvim(T0, ad);
}

const duz = (o) => o !== null && typeof o === 'object' && !Array.isArray(o) && !Object.keys(o).some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype');
const tamSayi = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

/** Takvim şemasını denetler; sorun varsa Türkçe açıklama, yoksa null döner. */
export function takvimDogrula(t) {
  if (!duz(t)) return 'takvim bir nesne değil';
  if (typeof t.sezon !== 'string' || !t.sezon.trim()) return 'sezon adı yok';
  if (!tarihGecerli(t.baslangic) || !tarihGecerli(t.bitis)) return 'açılış/kapanış tarihi geçersiz';
  const gun = (tarihCoz(t.bitis) - tarihCoz(t.baslangic)) / GUN;
  if (gun <= 0) return 'kapanış tarihi açılıştan sonra olmalı';
  if (gun > 400) return 'eğitim yılı bir yıldan uzun olamaz';
  if (!Array.isArray(t.tatiller) || t.tatiller.length > 60) return 'tatil listesi geçersiz';
  for (const x of t.tatiller) {
    if (!duz(x) || typeof x.ad !== 'string' || !tarihGecerli(x.bas) || !tarihGecerli(x.bit) || x.bit < x.bas) return 'bir tatil kaydı geçersiz';
  }
  if (!Array.isArray(t.rezerve) || t.rezerve.length > 20) return 'kazanım dışı hafta listesi geçersiz';
  for (const r of t.rezerve) {
    if (!duz(r) || !['OTP', 'SOSYAL'].includes(r.tur) || !/^(son|son-\d+|yariyil-oncesi)$/.test(r.konum) || !tamSayi(r.saat, 1, 6)) return 'bir kazanım dışı hafta kaydı geçersiz';
  }
  if (!Array.isArray(t.belirliGunler) || t.belirliGunler.length > 100) return 'belirli gün listesi geçersiz';
  for (const g of t.belirliGunler) if (!duz(g) || typeof g.ad !== 'string' || !tarihGecerli(g.hafta)) return 'bir belirli gün kaydı geçersiz';
  return null;
}

/** Okul pazartesi açılıp cuma kapanır (sabit kural). Kurala aykırıysa hatalı alanı açıklayan mesaj, değilse null döner. */
export function acilisKapanisHatasi(t) {
  const gunAdi = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const gunu = (s) => new Date(tarihCoz(s)).getUTCDay();
  if (tarihGecerli(t.baslangic) && gunu(t.baslangic) !== 1) return `Okulun açılışı pazartesi olmalı; girilen tarih ${gunAdi[gunu(t.baslangic)]}.`;
  if (tarihGecerli(t.bitis) && gunu(t.bitis) !== 5) return `Okulun kapanışı cuma olmalı; girilen tarih ${gunAdi[gunu(t.bitis)]}.`;
  return null;
}

const pazartesiOf = (s) => { const ms = tarihCoz(s); return tarihYaz(ms - ((new Date(ms).getUTCDay() + 6) % 7) * GUN); };

/**
 * Sürüm 2 (hafta sırası anahtarlı) kayıtları sürüm 3'e (pazartesi tarihi anahtarlı) taşır. Yerinde değiştirir.
 * Eski hafta numarası, o sezonun kayıtlı takvimindeki sıraya göre tarihe çevrilir. Takvimde karşılığı olmayan
 * kayıt silinmez; eski anahtarıyla kalır ve "eşleşmeyen kayıt" olarak gösterilir.
 */
export function durumuTasi(durum, T0) {
  if ((durum.v || 0) >= DURUM_SURUMU) return durum;
  for (const [ad, S] of Object.entries(durum.sezonlar)) {
    const haftalar = haftalariUret(sezonTakvimi(ad, S, T0));
    const pzt = (no) => haftalar[Number(no) - 1]?.pazartesi;
    for (const [ders, notlar] of Object.entries(S.notlar || {})) {
      const yeni = {};
      for (const [k, v] of Object.entries(notlar)) {
        const anahtar = /^\d+$/.test(k) ? (pzt(k) || k) : k;
        yeni[anahtar] = yeni[anahtar] && yeni[anahtar] !== v ? `${yeni[anahtar]}\n${v}` : v;
      }
      S.notlar[ders] = yeni;
    }
    for (const liste of Object.values(S.kayma || {})) {
      liste.forEach((k, i) => { if (!k.pzt && k.hafta != null) { const p = pzt(k.hafta); liste[i] = p ? { pzt: p, saat: k.saat } : { hafta: k.hafta, saat: k.saat }; } });
    }
  }
  durum.v = DURUM_SURUMU;
  return durum;
}

/**
 * Yedek/kayıt dosyasını tamamen doğrular ve temiz bir durum nesnesi döndürür; geçersizse Error fırlatır (Türkçe mesaj).
 * @param {object} j     {surum, durum} biçiminde yedek dosyası
 * @param {object} M     müfredat paketi (ders anahtarları için)
 * @param {object} T0    paketle gelen takvim
 */
export function yedegiDogrula(j, M, T0) {
  const hata = (m) => { throw new Error(m); };
  if (!duz(j) || !duz(j.durum)) hata('Dosya bir Plan Cepte yedeği değil.');
  const d = j.durum;
  if (d.v !== undefined && !tamSayi(d.v, 1, DURUM_SURUMU)) hata(`Yedeğin sürümü (${d.v}) bu uygulamaya uygun değil.`);
  if (!duz(d.sezonlar) || Object.keys(d.sezonlar).length > 30) hata('Yedekte sezon kaydı yok ya da geçersiz.');
  const cikti = { v: d.v || 2, favori: null, sezon: '', sezonlar: {}, acik: { oc: true } };
  const hts = (x, ne) => { if (!duz(x)) hata(`Yedekte “${ne}” alanı geçersiz.`); return x; };
  for (const [ad, S] of Object.entries(d.sezonlar)) {
    if (!ad.trim() || !duz(S)) hata(`“${ad}” sezonu geçersiz.`);
    for (const alan of ['takvim', 'ilkTakvim']) {
      if (S[alan] != null) { const e = takvimDogrula(S[alan]); if (e) hata(`“${ad}” sezonunun takvimi geçersiz: ${e}.`); }
    }
    const notlar = {}, kayma = {};
    for (const [ders, n] of Object.entries(hts(S.notlar ?? {}, 'notlar'))) {
      if (!duz(n)) hata(`“${ad}” sezonunda ${ders} notları geçersiz.`);
      notlar[ders] = {};
      for (const [k, v] of Object.entries(n)) {
        if (typeof v !== 'string' || !(/^\d+$/.test(k) || tarihGecerli(k))) hata(`“${ad}” sezonunda ${ders} dersinin bir notu geçersiz.`);
        notlar[ders][k] = v;
      }
    }
    for (const [ders, l] of Object.entries(hts(S.kayma ?? {}, 'kayma'))) {
      if (!Array.isArray(l)) hata(`“${ad}” sezonunda ${ders} kaydırmaları geçersiz.`);
      kayma[ders] = l.map((k) => {
        const tamam = duz(k) && tamSayi(k.saat, 1, 60) && (tarihGecerli(k.pzt) || tamSayi(k.hafta, 1, 9999));
        if (!tamam) hata(`“${ad}” sezonunda ${ders} dersinin bir kaydırma kaydı geçersiz.`);
        return k.pzt ? { pzt: k.pzt, saat: k.saat } : { hafta: k.hafta, saat: k.saat };
      });
    }
    cikti.sezonlar[ad] = { takvim: S.takvim || null, tamam: hts(S.tamam ?? {}, 'tamam'), notlar, kayma, karar: hts(S.karar ?? {}, 'karar') };
    if (S.ilkTakvim) cikti.sezonlar[ad].ilkTakvim = S.ilkTakvim;
    if (S.tahmini === true) cikti.sezonlar[ad].tahmini = true;
  }
  if (typeof d.sezon !== 'string' || !d.sezon.trim()) hata('Yedekte etkin sezon adı yok.');
  cikti.sezon = d.sezon;
  if (!cikti.sezonlar[d.sezon]) hata(`Yedekte etkin sezon (“${d.sezon}”) için kayıt yok; yedek eksik görünüyor, yüklenmedi.`);
  if (typeof d.favori === 'string' && M.siniflar[d.favori]) cikti.favori = d.favori;
  if (duz(d.acik)) for (const [k, v] of Object.entries(d.acik)) if (typeof v === 'boolean') cikti.acik[k] = v;
  return durumuTasi(cikti, T0);
}
