import { acilisKapanisHatasi, dagit, tarihCoz, tarihYaz, haftalariUret, kaymaEslesir, sezonTakvimi, tahminiTakvim, takvimDogrula, yedegiDogrula, durumuTasi, DURUM_SURUMU } from './engine.js';

const $app = document.getElementById('app');
const KEY = 'plancepte.v2', ESKI_KEY = 'plancepte.v1';
let M, T0; // müfredat paketi, varsayılan (paketle gelen) takvim
const planlar = {};
let gezilen = {}; // yalnızca bu açılışta gezilen haftalar: ana ekrana dönünce sıfırlanır

// ---------- durum (yalnızca telefonda saklanır) ----------
const bos = () => ({ takvim: null, tamam: {}, notlar: {}, kayma: {}, karar: {} });
let durum = { v: DURUM_SURUMU, favori: null, sezon: '2026-2027', sezonlar: {}, acik: { oc: true } };
// Not ve kaydırma kayıtları haftanın pazartesi tarihine (YYYY-MM-DD) bağlıdır; takvim değişse de aynı tarihli haftada kalır.

function bildir(metin) { // kısa süreli, engellemeyen uyarı
  const el = document.createElement('div'); el.className = 'bildirim'; el.setAttribute('role', 'alert'); el.textContent = metin;
  document.body.appendChild(el); setTimeout(() => el.remove(), 9000);
}
/** Durumu yazar ve yazılanı geri okuyarak doğrular; başarısızsa false döner. */
const yaz = () => {
  try { const m = JSON.stringify(durum); localStorage.setItem(KEY, m); return localStorage.getItem(KEY) === m; } catch (e) { return false; }
};
const kaydet = () => {
  const ok = yaz();
  if (!ok) bildir('Kaydedilemedi: tarayıcı depolaması yazmaya izin vermiyor (dolu ya da kapalı olabilir). Bu değişiklik uygulama kapanınca kaybolur. Ayarlar’dan yedeği indirmeyi deneyin.');
  return ok;
};
/** Kayıtlı veriyi okur, doğrular, gerekirse yeni şemaya taşır. Bozuksa ham veriyi ayrı anahtara saklar. */
function yukle() {
  let ham = null;
  try { ham = localStorage.getItem(KEY); } catch (e) { return; }
  try {
    if (ham) { durum = yedegiDogrula({ durum: JSON.parse(ham) }, M, T0); if (JSON.parse(ham).v !== DURUM_SURUMU) yaz(); }
    else {
      const e = JSON.parse(localStorage.getItem(ESKI_KEY) || 'null'); // v1 verisini taşı
      if (e) { durum.favori = e.favori ?? null; durum.sezonlar['2026-2027'] = { ...bos(), tamam: e.tamam || {}, notlar: { } }; durum.v = 2;
        for (const [d, n] of Object.entries(e.notlar || {})) durum.sezonlar['2026-2027'].notlar[d] = n;
        durumuTasi(durum, T0); yaz(); }
    }
  } catch (err) {
    try { localStorage.setItem(KEY + '.bozuk', ham || ''); } catch (e2) { /* yoksay */ }
    bildir('Kayıtlı veri okunamadı, boş başlandı. Eski kayıt silinmedi (' + (err.message || 'bilinmeyen hata') + ').');
  }
}
const S = () => (durum.sezonlar[durum.sezon] ??= bos());
const takvim = () => sezonTakvimi(durum.sezon, S(), T0);
const tahminiMi = () => !!S().tahmini || (!S().takvim && durum.sezon !== T0.sezon);

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bugunMs = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
const dersler = () => Object.keys(M.siniflar);
const D = (s) => M.siniflar[s];
const dersAdi = (s) => (D(s).grup === 'Seçmeli' ? `${D(s).sinif}. Sınıf ${D(s).ders}` : `${D(s).sinif}. Sınıf ${D(s).ders}`);
const plan = (s) => (planlar[`${durum.sezon}|${s}`] ??= dagit(D(s), takvim(), S().kayma[s] || []));
const yenile = () => { for (const k of Object.keys(planlar)) delete planlar[k]; };
const kazanim = (s, kod) => D(s).kazanimlar.find((k) => k.kod === kod);
const temaNo = (s, unite) => D(s).temalar.indexOf(unite) + 1;
const bugunHaftasi = (s) => {
  const b = bugunMs(); const hs = plan(s).haftalar;
  const h = hs.find((x) => tarihCoz(x.pazartesi) <= b && b <= tarihCoz(x.pazar));
  return h ? h.no : b < tarihCoz(hs[0].pazartesi) ? 1 : hs.length;
};

const IKON = {
  kitap: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg>',
  hedef: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/></svg>',
  pano: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/></svg>',
  kum: '<svg viewBox="0 0 24 24"><path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/></svg>',
};

// ---------- yönlendirme ----------
const rota = () => location.hash.replace(/^#\/?/, '');
window.addEventListener('hashchange', cizim);
const git = (r) => { location.hash = r ? '#' + r : ''; };
function cizim() {
  const r = rota();
  if (r === 'ayarlar') return ayarlarEkrani();
  if (r === 'takvim') return takvimEkrani();
  const m = /^s(\w+)$/.exec(r);
  if (m && D(m[1])) return haftaEkrani(m[1]);
  return secimEkrani();
}

// ---------- ders seçimi (sade, yalnızca lise matematik) ----------
function secimEkrani() {
  gezilen = {}; // her ders ekranı açıldığında içinde bulunulan hafta gösterilir
  const sirali = [...dersler()].sort((a, b) => (durum.favori === b) - (durum.favori === a));
  const grup = (ad) => {
    const l = sirali.filter((s) => D(s).grup === ad); if (!l.length) return '';
    return `<div class="grup">${ad === 'Seçmeli' ? 'Seçmeli dersler' : 'Dersler'}</div>` + l.map((s) => {
      const hn = bugunHaftasi(s), h = plan(s).haftalar[hn - 1];
      const ilk = h.parcalar.find((p) => p.tur === 'KAZANIM');
      const alt = h.tur === 'TATIL' ? h.tatilAdi : ilk ? (kazanim(s, ilk.kod).konu || kazanim(s, ilk.kod).unite) : (h.parcalar[0]?.tur === 'SOSYAL' ? 'Sosyal Etkinlik' : h.parcalar[0]?.tur === 'ERTELENDI' ? 'İşlenemedi, kaydırıldı' : 'Okul Temelli Planlama');
      const ad2 = D(s).grup === 'Seçmeli' ? D(s).ders : 'Matematik';
      return `<button class="kart sinif c${D(s).sinif} ${D(s).grup === 'Seçmeli' ? 'secmeli' : ''}" data-s="${s}"><span class="no">${D(s).sinif}</span>
        <span class="metin"><b>${D(s).sinif}. Sınıf ${esc(ad2)}${durum.favori === s ? ' ★' : ''}</b><small>${hn}. Hafta · ${esc(alt)}</small></span><span class="git">›</span></button>`;
    }).join('');
  };
  $app.innerHTML = `
    <div class="baslik"><h1>Plan Cepte</h1><p>${esc(durum.sezon)} eğitim-öğretim yılı</p></div>
    <main>${grup('Zorunlu')}${grup('Seçmeli')}
    <button class="altlink" id="ayar">Ayarlar ve takvim</button></main>`;
  $app.querySelectorAll('.sinif').forEach((b) => b.onclick = () => git('s' + b.dataset.s));
  $app.querySelector('#ayar').onclick = () => git('ayarlar');
}

// ---------- haftalık ekran ----------
function haftaEkrani(s) {
  const P = plan(s);
  const no = Math.min(Math.max(gezilen[s] ?? bugunHaftasi(s), 1), P.haftalar.length);
  const bugun = bugunHaftasi(s);
  const h = P.haftalar[no - 1];
  const gecti = (x) => x.tur === 'OGRETIM' && tarihCoz(x.pazar) < bugunMs() && !x.parcalar.some((p) => p.tur === 'ERTELENDI');

  const serit = P.haftalar.map((x) => `
    <button class="hf${x.no === no ? ' secili' : ''}${x.tur === 'TATIL' ? ' tatil' : ''}${x.no === bugun ? ' bugun' : ''}" data-n="${x.no}">
      <b>${x.no}. Hafta</b><small>${esc(x.etiketTam)}</small>${gecti(x) ? '<span class="tik">✓</span>' : ''}</button>`).join('');

  $app.innerHTML = `
    <header class="ust">
      <button class="ikon" id="geri" aria-label="Geri">←</button>
      <h1>${D(s).sinif}. Sınıf • ${esc(D(s).ders)}</h1>
      <button class="ikon yildiz${durum.favori === s ? ' acik' : ''}" id="fav" aria-label="Favori">★</button>
      <button class="ikon" id="menu" aria-label="Ayarlar">⋮</button>
    </header>
    <main>
      <section class="kart serit">
        <div class="serit-ic">
          <button class="oklar" id="onceki" ${no === 1 ? 'disabled' : ''} aria-label="Önceki hafta">‹</button>
          <div class="haftalar" id="haftalar">${serit}</div>
          <button class="oklar" id="sonraki" ${no === P.haftalar.length ? 'disabled' : ''} aria-label="Sonraki hafta">›</button>
        </div>
        <div class="ilerleme"><i style="width:${(no / P.haftalar.length) * 100}%"></i></div>
      </section>
      ${icerik(s, h)}
      ${kaymaDugmesi(h)}
      ${notKarti(s, h)}
      <div class="alt">${no} / ${P.haftalar.length} Hafta</div>
    </main>
    <button class="fab" id="not" aria-label="${S().notlar[s]?.[h.pazartesi] ? 'Notu düzenle' : 'Not ekle'}">✎</button>`;

  $app.querySelector('.hf.secili')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const dur = (n) => { gezilen[s] = n; haftaEkrani(s); };
  $app.querySelectorAll('.hf').forEach((b) => b.onclick = () => dur(Number(b.dataset.n)));
  $app.querySelector('#onceki').onclick = () => dur(no - 1);
  $app.querySelector('#sonraki').onclick = () => dur(no + 1);
  $app.querySelector('#geri').onclick = () => git('');
  $app.querySelector('#menu').onclick = () => git('ayarlar');
  $app.querySelector('#fav').onclick = () => { durum.favori = durum.favori === s ? null : s; kaydet(); haftaEkrani(s); };
  $app.querySelectorAll('.bolum-b').forEach((b) => b.onclick = () => {
    const k = b.parentElement.dataset.k; durum.acik[k] = !durum.acik[k]; kaydet(); b.parentElement.classList.toggle('acik', !!durum.acik[k]);
  });
  const kd = $app.querySelector('#kaydir'); if (kd) kd.onclick = () => kaymaOnay(s, h);
  const kg = $app.querySelector('#kaydirGeri'); if (kg) kg.onclick = () => {
    const l = S().kayma[s] || []; const i = l.findIndex((k) => k.pzt === h.pazartesi); if (i >= 0) l.splice(i, 1); kaydet(); yenile(); haftaEkrani(s);
  };
  $app.querySelector('#not').onclick = () => notDialogu(s, h);

  let x0 = null, y0 = null; // sola/sağa kaydırarak hafta değiştirme
  const m = $app.querySelector('main');
  m.ontouchstart = (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; };
  m.ontouchend = (e) => {
    if (x0 == null || e.target.closest('.haftalar')) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) { const n = no + (dx < 0 ? 1 : -1); if (n >= 1 && n <= P.haftalar.length) dur(n); }
  };
}

function bolum(k, ikon, baslik, ozet, govde) {
  return `<div class="bolum${durum.acik[k] ? ' acik' : ''}" data-k="${k}">
    <button class="bolum-b"><span class="bolum-i">${IKON[ikon]}</span><span class="bolum-t"><b>${esc(baslik)}</b><span>${esc(ozet)}</span></span><span class="ok">⌄</span></button>
    <div class="bolum-g">${govde}</div></div>`;
}

function icerik(s, h) {
  const rozet = h.rozetler.length ? `<div class="rozetler">${h.rozetler.map((r) => `<span class="rozet">${esc(r)}</span>`).join('')}</div>` : '';
  if (h.tur === 'TATIL') return `<section class="kart ozel"><div class="buyuk">🌴</div><h2>${esc(h.tatilAdi)}</h2><p>Bu hafta ders yok · ${esc(h.etiketTam)}</p></section>`;
  const kz = h.parcalar.filter((p) => p.tur === 'KAZANIM').map((p) => ({ ...p, k: kazanim(s, p.kod) }));
  const diger = h.parcalar.filter((p) => p.tur !== 'KAZANIM' && p.tur !== 'ERTELENDI');
  const ert = h.parcalar.find((p) => p.tur === 'ERTELENDI');
  const adi = { OTP: 'Okul Temelli Planlama', SOSYAL: 'Sosyal Etkinlik' };
  const digerHtml = diger.map((p) => `<div class="madde"><b>${adi[p.tur] || esc(p.tur)}</b><span class="saat">${p.saat} saat</span></div>`).join('');
  const ertHtml = ert ? `<div class="ertelendi">Geride kalındığı için bu haftanın ${ert.saat} saati kaydırıldı, içerik sonraki haftalara geçti.</div>` : '';
  if (!kz.length) {
    if (ert && !diger.length) return `<section class="kart ozel"><div class="buyuk">⏭</div><h2>Bu hafta kaydırıldı</h2><p>${ert.saat} saatlik içerik sonraki haftalarda işlenecek.</p></section>${rozet}`;
    return `<section class="kart ozel"><div class="buyuk">${diger[0]?.tur === 'SOSYAL' ? '🎭' : '🧭'}</div><h2>${adi[diger[0]?.tur] || 'Serbest hafta'}</h2>
      <p>Bu hafta kazanım işlenmiyor.</p></section>${ertHtml}${rozet}`;
  }
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  const secmeli = D(s).grup === 'Seçmeli';
  const uniteler = uniq(kz.map((x) => x.k.unite)), konular = uniq(kz.map((x) => x.k.konu));
  const tekKz = kz.length === 1;
  const ocHtml = kz.map((x) => `<div class="madde"><b>${esc(x.k.kod)}.</b> ${esc(x.k.ad)}<span class="saat">${x.saat} saat</span></div>`).join('') + digerHtml;
  const surecHtml = kz.map((x) => {
    const satirlar = x.k.surecBilesenleri.split(/\n+/).filter(Boolean);
    const govde = satirlar.length ? satirlar.map((l) => `<p>${esc(l)}</p>`).join('') : '<p>Bu kazanım için ayrıca açıklama yok.</p>';
    return `${tekKz ? '' : `<div class="etiket">${esc(x.k.kod)}</div>`}<div class="madde${satirlar.length ? '' : ' bos'}">${govde}</div>`;
  }).join('');
  const temaTxt = uniteler.map((u) => (secmeli ? u : `${temaNo(s, u)}. TEMA: ${u}`)).join(' · ');
  const surecEt = D(s).surecEtiketi || 'Süreç Bileşenleri';
  return `<section class="kart">
    ${bolum('unite', 'kitap', 'Ünite/Tema', uniteler.join(' · '), `<div class="madde">${esc(temaTxt)}</div>`)}
    ${konular.length ? bolum('konu', 'hedef', 'Konu/İçerik Çerçevesi', konular.join(' · '), konular.map((k) => `<div class="madde">${esc(k)}</div>`).join('')) : ''}
    ${bolum('oc', 'pano', 'Öğrenme Çıktıları', kz.map((x) => x.k.kod).join(', '), ocHtml)}
    ${bolum('surec', 'kum', surecEt, kz[0].k.surecBilesenleri.split(/\n/)[0] || 'Açıklama yok', surecHtml)}
  </section>${ertHtml}${rozet}`;
}

const notKarti = (s, h) => { const n = S().notlar[s]?.[h.pazartesi]; return n ? `<section class="kart not-kart"><b>Notum</b><p>${esc(n)}</p></section>` : ''; };

function dialog(html, kur) {
  const d = document.createElement('dialog');
  d.innerHTML = html; document.body.appendChild(d); d.showModal();
  const kapat = () => { try { d.close(); } catch (e) { /* */ } d.remove(); };
  d.addEventListener('cancel', () => d.remove());
  kur(d, kapat); return d;
}

function notDialogu(s, h) {
  dialog(`<h2>${D(s).sinif}. Sınıf · ${h.no}. Hafta notu</h2><textarea id="nt" placeholder="Bu haftayla ilgili notunuz…">${esc(S().notlar[s]?.[h.pazartesi] || '')}</textarea>
    <div class="dugmeler"><button class="btn" id="iptal">Vazgeç</button><button class="btn ana" id="kaydet">Kaydet</button></div>`, (d, kapat) => {
    d.querySelector('#iptal').onclick = kapat;
    d.querySelector('#kaydet').onclick = () => {
      const v = d.querySelector('#nt').value.trim(); (S().notlar[s] ??= {});
      if (v) S().notlar[s][h.pazartesi] = v; else delete S().notlar[s][h.pazartesi];
      kaydet(); kapat(); haftaEkrani(s);
    };
  });
}

// ---------- isteğe bağlı kaydırma ----------
// Geçmiş haftalar otomatik işlenmiş sayılır. Bir hafta işlenemediyse kullanıcı o hafta ekranından planı kaydırır.
function kaymaDugmesi(h) {
  if (h.tur !== 'OGRETIM') return '';
  if (h.parcalar.some((p) => p.tur === 'ERTELENDI')) return '<button class="islendi" id="kaydirGeri">Kaydırmayı geri al</button>';
  if (h.parcalar.some((p) => p.tur === 'KAZANIM') && tarihCoz(h.pazartesi) <= bugunMs()) return '<button class="islendi" id="kaydir">Bu haftayı işleyemedim, planı kaydır</button>';
  return '';
}
function kaymaOnay(s, h) {
  const saat = h.parcalar.filter((p) => p.tur === 'KAZANIM').reduce((t, p) => t + p.saat, 0);
  dialog(`<h2>${h.no}. hafta kaydırılsın mı?</h2>
    <p>Bu haftanın ${saat} saatlik içeriği sonraki haftalara geçer ve sonraki haftaların içeriği de aynı kadar ileri kayar. Yıl sonuna taşan kısım önce okul temelli planlama, sonra sosyal etkinlik saatlerinden karşılanır. Ayarlar'dan ya da bu haftadan geri alabilirsiniz.</p>
    <div class="dugmeler"><button class="btn" id="iptal">Vazgeç</button><button class="btn ana" id="tamam">Kaydır</button></div>`, (d, kapat) => {
    d.querySelector('#iptal').onclick = kapat;
    d.querySelector('#tamam').onclick = () => { (S().kayma[s] ??= []).push({ pzt: h.pazartesi, saat }); kaydet(); yenile(); kapat(); haftaEkrani(s); };
  });
}

// ---------- ayarlar ----------
const trTarih = (ms) => new Date(ms).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const kisaTarih = (pzt) => { const ms = tarihCoz(pzt); return `${trTarih(ms)} haftası`; };
const turKaynak = { OTP: 'okul temelli planlamadan', SOSYAL: 'sosyal etkinlikten' };
function ayarlarEkrani() {
  const T = takvim();
  const ozetler = dersler().map((s) => { const o = plan(s).ozet;
    const tur = Object.entries(o.rezervdenTur || {}).filter(([, v]) => v > 0).map(([k, v]) => `${v} saat ${turKaynak[k]}`);
    const ek = tur.length ? ` (${tur.join(', ')} karşılandı)` : '';
    return `<tr><td>${esc(dersAdi(s))}</td><td>${o.yerlesen}/${o.toplam} saat${o.tasan ? `, <b>${o.tasan} saat sığmadı</b>` : ''}${ek}</td></tr>`; }).join('');
  // kayıtları takvimdeki haftalarla eşleştir; eşleşmeyenler silinmez, ayrı gösterilir
  const eslesen = [], eslesmeyen = [];
  for (const s of dersler()) {
    const hs = plan(s).haftalar;
    (S().kayma[s] || []).forEach((k, i) => (kaymaEslesir(hs, k) ? eslesen : eslesmeyen).push({ tur: 'kayma', s, k, i }));
    for (const [anahtar, metin] of Object.entries(S().notlar[s] || {})) if (!hs.some((h) => h.pazartesi === anahtar)) eslesmeyen.push({ tur: 'not', s, anahtar, metin });
  }
  const etiket = (pzt, eski) => (pzt ? kisaTarih(pzt) : `${eski}. hafta (eski kayıt, tarihi bilinmiyor)`);
  const kaymaHtml = eslesen.length ? eslesen.map(({ s, k, i }) => `<div class="liste-b"><span>${esc(dersAdi(s))} · ${esc(etiket(k.pzt))}, ${k.saat} saat</span><button class="btn kucuk tehlike" data-geri="${s}:${i}">Geri al</button></div>`).join('')
    : '<p>Kayıtlı kaydırma yok.</p>';
  const eslesmeyenHtml = eslesmeyen.length ? `<section class="kart ayar"><h2>Eşleşmeyen kayıtlar</h2>
      <p>Takvim değiştiği için bu kayıtların tarihine uyan bir hafta kalmadı; plana uygulanmıyorlar ama silinmediler. Takvimi eski haline getirirseniz yeniden eşleşirler. İstemiyorsanız silebilirsiniz.</p>
      ${eslesmeyen.map((e) => e.tur === 'kayma'
        ? `<div class="liste-b"><span>${esc(dersAdi(e.s))} · kaydırma · ${esc(etiket(e.k.pzt, e.k.hafta))}, ${e.k.saat} saat</span><button class="btn kucuk tehlike" data-geri="${e.s}:${e.i}">Sil</button></div>`
        : `<div class="liste-b"><span>${esc(dersAdi(e.s))} · not · ${esc(etiket(/^\d{4}-/.test(e.anahtar) ? e.anahtar : null, e.anahtar))}<br><small>${esc(e.metin)}</small></span><button class="btn kucuk tehlike" data-not-sil="${e.s}|${e.anahtar}">Sil</button></div>`).join('')}
    </section>` : '';
  const sezonlar = Object.keys(durum.sezonlar).includes(durum.sezon) ? Object.keys(durum.sezonlar) : [durum.sezon, ...Object.keys(durum.sezonlar)];
  $app.innerHTML = `
    <header class="ust"><button class="ikon" id="geri">←</button><h1>Ayarlar</h1><span class="ikon"></span></header>
    <main>
      <section class="kart ayar"><h2>Sezon: ${esc(durum.sezon)}</h2>
        <table><tr><td>Okulun açılışı</td><td>${trTarih(tarihCoz(T.baslangic))}</td></tr>
        <tr><td>Okulun kapanışı</td><td>${trTarih(tarihCoz(T.bitis))}</td></tr>
        ${T.tatiller.map((t) => `<tr><td>${esc(t.ad)}</td><td>${trTarih(tarihCoz(t.bas))} – ${trTarih(tarihCoz(t.bit))}</td></tr>`).join('')}</table>
        <div class="dugmeler" style="justify-content:flex-start"><button class="btn ana" id="tk">Takvimi düzenle</button><button class="btn" id="yeni">Yeni sezon başlat</button></div>
        ${sezonlar.length > 1 ? `<div class="form" style="margin-top:12px"><label>Sezon değiştir<select id="sez">${sezonlar.map((x) => `<option${x === durum.sezon ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div>` : ''}
      </section>
      <section class="kart ayar"><h2>Saat kontrolü</h2><table>${ozetler}</table></section>
      <section class="kart ayar"><h2>Geride kalınca kaydırmalar</h2>${kaymaHtml}</section>
      ${eslesmeyenHtml}
      <section class="kart ayar"><h2>Yedek</h2>
        <p>Notlarınız, işlendi işaretleriniz ve sezonlarınız yalnızca bu telefonda saklanır.</p>
        <div class="dugmeler" style="justify-content:flex-start"><button class="btn ana" id="yedek">Yedeği indir</button><label class="btn" style="cursor:pointer">Yedekten dön<input id="don" type="file" accept="application/json" hidden></label></div></section>
      <section class="kart ayar"><p>Plan Cepte 0.4 (önbellek v7) · reklamsız, çevrimdışı çalışır. Kaynak: MEB çerçeve yıllık plan taslağı ve okul planı.</p></section>
    </main>`;
  $app.querySelector('#geri').onclick = () => (history.length > 1 ? history.back() : git(''));
  $app.querySelector('#tk').onclick = () => git('takvim');
  $app.querySelector('#yeni').onclick = yeniSezon;
  const sez = $app.querySelector('#sez'); if (sez) sez.onchange = () => { durum.sezon = sez.value; kaydet(); yenile(); ayarlarEkrani(); };
  $app.querySelectorAll('[data-geri]').forEach((b) => b.onclick = () => {
    const [s, i] = b.dataset.geri.split(':'); S().kayma[s].splice(Number(i), 1);
    kaydet(); yenile(); ayarlarEkrani();
  });
  $app.querySelectorAll('[data-not-sil]').forEach((b) => b.onclick = () => {
    const [s, k] = b.dataset.notSil.split('|'); delete S().notlar[s][k]; kaydet(); ayarlarEkrani();
  });
  $app.querySelector('#yedek').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ surum: DURUM_SURUMU, durum }, null, 1)], { type: 'application/json' }));
    a.download = `plancepte-yedek-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  $app.querySelector('#don').onchange = async (e) => {
    const dosya = e.target.files[0]; e.target.value = ''; if (!dosya) return;
    let aday;
    try { aday = yedegiDogrula(JSON.parse(await dosya.text()), M, T0); }
    catch (err) { alert(err instanceof SyntaxError ? 'Bu dosya geçerli bir Plan Cepte yedeği değil (JSON okunamadı).' : (err.message || 'Bu dosya geçerli bir Plan Cepte yedeği değil.')); return; }
    try { denemeCizim(aday); } catch (err) { alert('Yedek okundu ama bu sürümle plan hesaplanamadı, yüklenmedi.'); return; }
    if (!confirm(`Bu telefondaki notlar, kaydırmalar ve sezonlar yedektekilerle DEĞİŞTİRİLECEK (${Object.keys(aday.sezonlar).length} sezon). Devam edilsin mi?`)) return;
    const eski = durum; durum = aday;
    if (!yaz()) { durum = eski; yenile(); alert('Yedek yüklenemedi: tarayıcı depolamasına yazılamadı. Mevcut verileriniz olduğu gibi duruyor.'); return; }
    yenile(); alert('Yedek yüklendi.'); git('');
  };
}

/** Yedeğin ana ekranı ve hafta ekranlarını gerçekten çizebilecek veri olduğunu dener; durumu geri bırakır. */
function denemeCizim(aday) {
  const eski = durum; durum = aday; yenile();
  try { for (const s of dersler()) { plan(s); bugunHaftasi(s); } } finally { durum = eski; yenile(); }
}

function yeniSezon() {
  const son = Number(durum.sezon.slice(5)) || 2027;
  dialog(`<h2>Yeni sezon</h2><p>Önceki sezon silinmez, arşivde kalır ve Ayarlar'dan açılabilir. Tarihleri bir sonraki ekranda MEB çalışma takvimine göre düzenlersiniz.</p>
    <div class="form"><label>Sezon adı<input id="ad" value="${son}-${son + 1}"></label></div>
    <div class="dugmeler"><button class="btn" id="iptal">Vazgeç</button><button class="btn ana" id="tamam">Başlat</button></div>`, (d, kapat) => {
    d.querySelector('#iptal').onclick = kapat;
    d.querySelector('#tamam').onclick = () => {
      const ad = d.querySelector('#ad').value.trim(); if (!ad || durum.sezonlar[ad]) { alert('Bu adla bir sezon zaten var ya da ad boş.'); return; }
      const t = JSON.parse(JSON.stringify(takvim())), ky = 364 * 86400000; // 52 hafta: pazartesiler korunur
      const kay = (s) => tarihYaz(tarihCoz(s) + ky);
      t.sezon = ad; t.baslangic = kay(t.baslangic); t.bitis = kay(t.bitis);
      t.tatiller = t.tatiller.map((x) => ({ ...x, bas: kay(x.bas), bit: kay(x.bit) })); t.belirliGunler = [];
      durum.sezonlar[ad] = { ...bos(), takvim: t, ilkTakvim: JSON.parse(JSON.stringify(t)), tahmini: true }; durum.sezon = ad; kaydet(); yenile(); kapat(); git('takvim');
    };
  });
}

// ---------- takvim düzenleme ----------
let tk = null;
function takvimEkrani() {
  tk = JSON.parse(JSON.stringify(takvim()));
  takvimCiz();
}
const pazartesi = (s) => { const ms = tarihCoz(s); return tarihYaz(ms - ((new Date(ms).getUTCDay() + 6) % 7) * 86400000); };
function takvimCiz() {
  const konumlar = { 'yariyil-oncesi': 'Yarıyıl tatilinden önceki hafta', 'son-1': 'Sondan bir önceki hafta', son: 'Son hafta' };
  const turAd = { OTP: 'Okul temelli planlama', SOSYAL: 'Sosyal etkinlik' };
  $app.innerHTML = `
    <header class="ust"><button class="ikon" id="geri">←</button><h1>Takvimi düzenle</h1><span class="ikon"></span></header>
    <main>
      ${tahminiMi() ? '<div class="uyari-kutu">Bu sezonun tarihleri geçen yıldan 52 hafta ileri alınarak tahmin edildi. Resmî tatilleri ve bayramları MEB çalışma takvimine göre düzeltin.</div>' : ''}
      <section class="kart ayar"><h2>Eğitim-öğretim yılı</h2><div class="form">
        <label>Sezon adı<input id="t-sezon" value="${esc(tk.sezon)}"></label>
        <label>Okulun açılışı<input type="date" id="t-bas" value="${tk.baslangic}"></label>
        <label>Okulun kapanışı<input type="date" id="t-bit" value="${tk.bitis}"></label></div>
        <p>Hafta sayısı bu iki tarihten hesaplanır. Tarihler yalnızca sezon başında bir kez girilir.</p></section>
      <section class="kart ayar"><h2>Tatiller</h2>
        ${tk.tatiller.map((t, i) => `<div class="satir" style="margin-bottom:8px"><label class="tam">Ad<input data-t="${i}.ad" value="${esc(t.ad)}"></label>
          <label>Başlangıç<input type="date" data-t="${i}.bas" value="${t.bas}"></label><label>Bitiş<input type="date" data-t="${i}.bit" value="${t.bit}"></label>
          <div class="tam"><button class="btn kucuk tehlike" data-sil-t="${i}">Sil</button></div></div>`).join('')}
        <button class="btn kucuk" id="t-ekle">+ Tatil ekle</button>
        <p>Ara tatil ve yarıyıl tatili için hafta tamamen tatilse plan o haftayı atlar. Tek günlük resmî tatiller aşağıda rozet olarak eklenir; MEB planı gibi ders saati düşülmez.</p></section>
      <section class="kart ayar"><h2>Kazanım dışı haftalar</h2>
        ${tk.rezerve.map((r, i) => `<div class="satir" style="margin-bottom:8px"><label>Tür<select data-r="${i}.tur"><option value="OTP"${r.tur === 'OTP' ? ' selected' : ''}>${turAd.OTP}</option><option value="SOSYAL"${r.tur === 'SOSYAL' ? ' selected' : ''}>${turAd.SOSYAL}</option></select></label>
          <label>Saat<input type="number" min="1" max="6" data-r="${i}.saat" value="${r.saat}"></label>
          <label class="tam">Konum<select data-r="${i}.konum">${Object.entries(konumlar).map(([k, v]) => `<option value="${k}"${r.konum === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
          <div class="tam"><button class="btn kucuk tehlike" data-sil-r="${i}">Sil</button></div></div>`).join('')}
        <button class="btn kucuk" id="r-ekle">+ Hafta ekle</button></section>
      <section class="kart ayar"><h2>Belirli gün ve haftalar</h2>
        ${tk.belirliGunler.map((g, i) => `<div class="satir" style="margin-bottom:8px"><label>Tarih<input type="date" data-g="${i}.hafta" value="${g.hafta}"></label>
          <label>Ad<input data-g="${i}.ad" value="${esc(g.ad)}"></label><div class="tam"><button class="btn kucuk tehlike" data-sil-g="${i}">Sil</button></div></div>`).join('') || '<p>Yok.</p>'}
        <button class="btn kucuk" id="g-ekle">+ Gün ekle</button></section>
      <section class="kart ayar" id="onizle"></section>
    </main>
    <div class="sticky-kaydet"><button class="btn" id="varsayilan">Paketle gelene dön</button><button class="btn ana" id="kaydet">Kaydet</button></div>`;
  const oku = () => {
    tk.sezon = $app.querySelector('#t-sezon').value; tk.baslangic = $app.querySelector('#t-bas').value; tk.bitis = $app.querySelector('#t-bit').value;
    $app.querySelectorAll('[data-t],[data-r],[data-g]').forEach((el) => {
      const [grup, yol] = el.dataset.t ? ['tatiller', el.dataset.t] : el.dataset.r ? ['rezerve', el.dataset.r] : ['belirliGunler', el.dataset.g];
      const [i, alan] = yol.split('.'); const v = alan === 'saat' ? Number(el.value) || 1 : el.value;
      tk[grup][Number(i)][alan] = alan === 'hafta' && v ? pazartesi(v) : v;
    });
  };
  // Hata, hatalı alanın hemen altında gösterilir; alan vurgulanır ve gerekirse görünür alana kaydırılır.
  const hataGoster = (alan, metin, kaydir) => {
    $app.querySelectorAll('.alan-hata').forEach((x) => x.remove());
    $app.querySelectorAll('.hatali').forEach((x) => { x.classList.remove('hatali'); x.removeAttribute('aria-invalid'); });
    const el = $app.querySelector('#onizle');
    if (!metin) return;
    const girdi = typeof alan === 'string' ? $app.querySelector(alan) : alan;
    if (!girdi) { el.innerHTML = `<div class="uyari-kutu" role="alert">${esc(metin)}</div>`; return; }
    const kutu = document.createElement('div'); kutu.className = 'uyari-kutu alan-hata'; kutu.setAttribute('role', 'alert'); kutu.textContent = metin;
    const yer = girdi.closest('.satir') || girdi.closest('.form') || girdi.parentElement;
    yer.insertAdjacentElement('afterend', kutu);
    girdi.classList.add('hatali'); girdi.setAttribute('aria-invalid', 'true');
    el.innerHTML = '<p>Önizleme, yukarıdaki hata düzeltilince görünür.</p>';
    if (kaydir) { kutu.scrollIntoView({ behavior: 'smooth', block: 'center' }); try { girdi.focus({ preventScroll: true }); } catch (e) { /* */ } }
  };
  const onizle = (kaydir) => {
    const el = $app.querySelector('#onizle');
    hataGoster(null, null);
    if (!tk.baslangic || !tk.bitis || tk.bitis <= tk.baslangic) { hataGoster(!tk.baslangic ? '#t-bas' : '#t-bit', 'Açılış ve kapanış tarihlerini girin (kapanış, açılıştan sonra olmalı).', kaydir); return false; }
    const akh = acilisKapanisHatasi(tk);
    if (akh) { hataGoster(akh.startsWith('Okulun açılışı') ? '#t-bas' : '#t-bit', akh, kaydir); return false; }
    const kotuTatil = tk.tatiller.findIndex((t) => !t.bas || !t.bit || t.bit < t.bas);
    if (kotuTatil >= 0) { const alan = (n) => $app.querySelector(`[data-t="${kotuTatil}.${n}"]`); const t = tk.tatiller[kotuTatil]; hataGoster(alan(!t.bas ? 'bas' : 'bit'), 'Her tatilin başlangıç ve bitiş tarihi dolu olmalı; bitiş başlangıçtan önce olamaz.', kaydir); return false; }
    const w = haftalariUret(tk); const og = w.filter((h) => h.tur === 'OGRETIM').length;
    const satirlar = dersler().map((s) => { const o = dagit(D(s), tk, S().kayma[s] || []).ozet;
      const sorun = o.tasan > 0 ? `<b>${o.tasan} saat sığmıyor</b>` : o.bosKapasite > 0 ? `${o.bosKapasite} saat boş kalıyor` : 'tam oturuyor';
      return `<tr><td>${esc(dersAdi(s))}</td><td>${o.yerlesen}/${o.toplam} saat · ${sorun}</td></tr>`; }).join('');
    const kotu = dersler().some((s) => dagit(D(s), tk, S().kayma[s] || []).ozet.tasan > 0);
    el.innerHTML = `<h2>Önizleme</h2><div class="${kotu ? 'uyari-kutu' : 'iyi-kutu'}">${w.length} takvim haftası: ${og} öğretim, ${w.length - og} tatil.${kotu ? ' Bazı dersler yıla sığmıyor.' : ''}</div><table style="margin-top:8px">${satirlar}</table>`;
    return true;
  };
  onizle();
  $app.querySelectorAll('input,select').forEach((el) => el.addEventListener('change', () => { oku(); onizle(true); }));
  const yeniden = () => { oku(); takvimCiz(); };
  $app.querySelectorAll('[data-sil-t]').forEach((b) => b.onclick = () => { oku(); tk.tatiller.splice(Number(b.dataset.silT), 1); takvimCiz(); });
  $app.querySelectorAll('[data-sil-r]').forEach((b) => b.onclick = () => { oku(); tk.rezerve.splice(Number(b.dataset.silR), 1); takvimCiz(); });
  $app.querySelectorAll('[data-sil-g]').forEach((b) => b.onclick = () => { oku(); tk.belirliGunler.splice(Number(b.dataset.silG), 1); takvimCiz(); });
  $app.querySelector('#t-ekle').onclick = () => { yeniden(); tk.tatiller.push({ ad: 'Tatil', tur: 'resmi', bas: tk.baslangic, bit: tk.baslangic }); takvimCiz(); };
  $app.querySelector('#r-ekle').onclick = () => { yeniden(); tk.rezerve.push({ tur: 'OTP', konum: 'son-1', saat: 2 }); takvimCiz(); };
  $app.querySelector('#g-ekle').onclick = () => { yeniden(); tk.belirliGunler.push({ hafta: pazartesi(tk.baslangic), ad: 'Belirli gün' }); takvimCiz(); };
  $app.querySelector('#geri').onclick = () => git('ayarlar');
  $app.querySelector('#varsayilan').onclick = () => { // seçili sezonun KENDİ ilk takvimine dön
    const ilk = S().ilkTakvim || (durum.sezon === T0.sezon ? null : tahminiTakvim(T0, durum.sezon));
    S().takvim = ilk ? { ...JSON.parse(JSON.stringify(ilk)), sezon: durum.sezon } : null;
    if (ilk && durum.sezon !== T0.sezon) S().tahmini = true; else delete S().tahmini;
    kaydet(); yenile(); git('ayarlar');
  };
  $app.querySelector('#kaydet').onclick = () => {
    oku(); if (!onizle(true)) return;
    const ek = takvimDogrula(tk); if (ek) { hataGoster('#t-sezon', 'Takvim kaydedilemedi: ' + ek + '.', true); return; }
    if (durum.sezon === T0.sezon && !S().ilkTakvim) S().ilkTakvim = JSON.parse(JSON.stringify(T0)); // yeniden adlandırılsa da paketle gelene dönülebilsin
    S().takvim = tk; delete S().tahmini;
    if (tk.sezon && tk.sezon !== durum.sezon && !durum.sezonlar[tk.sezon]) { durum.sezonlar[tk.sezon] = S(); delete durum.sezonlar[durum.sezon]; durum.sezon = tk.sezon; }
    kaydet(); yenile(); git('ayarlar');
  };
}

// ---------- başlangıç ----------
async function basla() {
  try {
    [M, T0] = await Promise.all(['data/mufredat.json', 'data/takvim-2026-2027.json'].map((f) => fetch(f).then((r) => r.json())));
  } catch (e) {
    $app.innerHTML = '<main><div class="kart ozel"><h2>Veri yüklenemedi</h2><p>İnternet bağlantısını kontrol edip yeniden açın.</p></div></main>'; return;
  }
  yukle();
  if (!rota() && durum.favori && D(durum.favori) && !sessionStorage.getItem('plancepte.acildi')) { try { sessionStorage.setItem('plancepte.acildi', '1'); } catch (e) { /* */ } location.hash = '#s' + durum.favori; }
  cizim();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const eskiVardi = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (eskiVardi) location.reload(); });
    navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
  }
}
basla();
