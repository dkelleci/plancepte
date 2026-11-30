import { dagit, tarihCoz } from './engine.js';

const $app = document.getElementById('app');
const SINIFLAR = ['9', '10', '11', '12'];
const KEY = 'plancepte.v1';
let M, T; const planlar = {};

// ---------- durum (telefonda yerel saklama) ----------
let durum = { favori: null, hafta: {}, tamam: {}, notlar: {}, acik: { oc: true } };
try { durum = { ...durum, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* özel pencere vb. */ }
const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(durum)); } catch (e) { /* yoksay */ } };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bugunMs = () => {
  const q = new URLSearchParams(location.search).get('bugun'); // test için ?bugun=2026-12-02
  if (q) return tarihCoz(q);
  const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};
const plan = (s) => (planlar[s] ??= dagit(M.siniflar[s], T));
const kazanim = (s, kod) => M.siniflar[s].kazanimlar.find((k) => k.kod === kod);
const temaNo = (s, unite) => M.siniflar[s].temalar.indexOf(unite) + 1;
const bugunHaftasi = (s) => {
  const b = bugunMs(); const hs = plan(s).haftalar;
  const h = hs.find((x) => tarihCoz(x.pazartesi) <= b && b <= tarihCoz(x.pazar));
  return h ? h.no : b < tarihCoz(hs[0].pazartesi) ? 1 : hs.length;
};
const tamamSayisi = (s) => Object.values(durum.tamam[s] || {}).filter(Boolean).length;

// ---------- yönlendirme ----------
const rota = () => location.hash.replace(/^#\/?/, '');
window.addEventListener('hashchange', cizim);
function git(r) { location.hash = r ? '#' + r : ''; }

function cizim() {
  const r = rota();
  if (r === 'ayarlar') return ayarlarEkrani();
  const m = /^s(\d+)$/.exec(r);
  if (m && SINIFLAR.includes(m[1])) return haftaEkrani(m[1]);
  return secimEkrani();
}

// ---------- sınıf seçimi ----------
function secimEkrani() {
  const sirali = [...SINIFLAR].sort((a, b) => (durum.favori === b) - (durum.favori === a));
  $app.innerHTML = `
    <div class="baslik"><h1>Plan Cepte</h1><p>${esc(T.sezon)} eğitim-öğretim yılı · Lise Matematik</p></div>
    <main>${sirali.map((s) => {
      const hn = bugunHaftasi(s), h = plan(s).haftalar[hn - 1];
      const ilk = h.parcalar.find((p) => p.tur === 'KAZANIM');
      const alt = h.tur === 'TATIL' ? h.tatilAdi : ilk ? kazanim(s, ilk.kod).konu : (h.parcalar[0]?.tur === 'SOSYAL' ? 'Sosyal Etkinlik' : 'Okul Temelli Planlama');
      return `<button class="kart sinif" data-s="${s}"><span class="no">${s}</span>
        <span class="metin"><b>${s}. Sınıf Matematik${durum.favori === s ? ' ★' : ''}</b><small>${hn}. Hafta · ${esc(alt)}</small></span><span class="git">›</span></button>`;
    }).join('')}
    <button class="altlink" id="ayar">Ayarlar ve sezon bilgisi</button></main>`;
  $app.querySelectorAll('.sinif').forEach((b) => b.onclick = () => git('s' + b.dataset.s));
  $app.querySelector('#ayar').onclick = () => git('ayarlar');
}

// ---------- haftalık ekran ----------
function haftaEkrani(s) {
  const P = plan(s);
  let no = durum.hafta[s] ?? bugunHaftasi(s);
  no = Math.min(Math.max(no, 1), P.haftalar.length);
  const bugun = bugunHaftasi(s);
  const h = P.haftalar[no - 1];
  const tamam = durum.tamam[s] || {};

  const serit = P.haftalar.map((x) => `
    <button class="hf${x.no === no ? ' secili' : ''}${x.tur === 'TATIL' ? ' tatil' : ''}${x.no === bugun ? ' bugun' : ''}" data-n="${x.no}">
      <b>${x.no}. Hafta</b><small>${esc(x.etiketTam)}</small>${tamam[x.no] ? '<span class="tik">✓</span>' : ''}</button>`).join('');

  $app.innerHTML = `
    <header class="ust">
      <button class="ikon" id="geri" aria-label="Geri">←</button>
      <h1>${s}. Sınıf • Matematik</h1>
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
      ${h.tur === 'OGRETIM' ? `<button class="islendi${tamam[no] ? ' evet' : ''}" id="islendi">${tamam[no] ? '✓ Bu hafta işlendi' : 'Bu haftayı işlendi olarak işaretle'}</button>` : ''}
      ${notKarti(s, no)}
      <div class="alt">${no} / ${P.haftalar.length} Hafta</div>
    </main>
    <button class="fab" id="not"><span>✎</span>${durum.notlar[s]?.[no] ? 'Notu Düzenle' : 'Not Ekle'}</button>`;

  const sec = $app.querySelector('.hf.secili');
  if (sec) sec.scrollIntoView({ inline: 'center', block: 'nearest' });
  const dur = (n) => { durum.hafta[s] = n; kaydet(); haftaEkrani(s); };
  $app.querySelectorAll('.hf').forEach((b) => b.onclick = () => dur(Number(b.dataset.n)));
  $app.querySelector('#onceki').onclick = () => dur(no - 1);
  $app.querySelector('#sonraki').onclick = () => dur(no + 1);
  $app.querySelector('#geri').onclick = () => git('');
  $app.querySelector('#menu').onclick = () => git('ayarlar');
  $app.querySelector('#fav').onclick = () => { durum.favori = durum.favori === s ? null : s; kaydet(); haftaEkrani(s); };
  $app.querySelectorAll('.bolum-b').forEach((b) => b.onclick = () => {
    const k = b.parentElement.dataset.k; durum.acik[k] = !durum.acik[k]; kaydet(); b.parentElement.classList.toggle('acik', !!durum.acik[k]);
  });
  const isl = $app.querySelector('#islendi');
  if (isl) isl.onclick = () => { (durum.tamam[s] ??= {})[no] = !tamam[no]; kaydet(); haftaEkrani(s); };
  $app.querySelector('#not').onclick = () => notDialogu(s, no);

  // sola/sağa kaydırarak hafta değiştirme
  let x0 = null, y0 = null;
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
    <button class="bolum-b"><span class="bolum-i">${ikon}</span><span class="bolum-t"><b>${baslik}</b><span>${esc(ozet)}</span></span><span class="ok">⌄</span></button>
    <div class="bolum-g">${govde}</div></div>`;
}

function icerik(s, h) {
  const rozet = h.rozetler.length ? `<div class="rozetler">${h.rozetler.map((r) => `<span class="rozet">${esc(r)}</span>`).join('')}</div>` : '';
  if (h.tur === 'TATIL') return `<section class="kart ozel"><div class="buyuk">🌴</div><h2>${esc(h.tatilAdi)}</h2><p>Bu hafta ders yok · ${esc(h.etiketTam)}</p></section>`;
  const kz = h.parcalar.filter((p) => p.tur === 'KAZANIM').map((p) => ({ ...p, k: kazanim(s, p.kod) }));
  const diger = h.parcalar.filter((p) => p.tur !== 'KAZANIM');
  const adi = { OTP: 'Okul Temelli Planlama', SOSYAL: 'Sosyal Etkinlik' };
  const digerHtml = diger.map((p) => `<div class="madde"><b>${adi[p.tur] || esc(p.tur)}</b><span class="saat">${p.saat} saat</span></div>`).join('');
  if (!kz.length) {
    return `<section class="kart ozel"><div class="buyuk">${diger[0]?.tur === 'SOSYAL' ? '🎭' : '🧭'}</div><h2>${adi[diger[0]?.tur] || 'Serbest hafta'}</h2>
      <p>Bu hafta kazanım işlenmiyor.</p></section>${rozet}`;
  }
  const uniq = (a) => [...new Set(a)];
  const uniteler = uniq(kz.map((x) => x.k.unite)), konular = uniq(kz.map((x) => x.k.konu));
  const tekSaat = kz.length === 1;
  const ocHtml = kz.map((x) => `<div class="madde"><b>${esc(x.k.kod)}.</b> ${esc(x.k.ad)}<span class="saat">${x.saat} saat</span></div>`).join('') + digerHtml;
  const surecHtml = kz.map((x) => {
    const satirlar = x.k.surecBilesenleri.split(/\n+/).filter(Boolean);
    return `${tekSaat ? '' : `<div class="etiket">${esc(x.k.kod)}</div>`}<div class="madde">${satirlar.map((l) => `<p>${esc(l)}</p>`).join('')}</div>`;
  }).join('');
  const temaTxt = uniteler.map((u) => `${temaNo(s, u)}. TEMA: ${u}`).join(' · ');
  return `<section class="kart">
    ${bolum('unite', '📖', 'Ünite/Tema', uniteler.join(' · '), `<div class="madde">${esc(temaTxt)}</div>`)}
    ${bolum('konu', '🎯', 'Konu/İçerik Çerçevesi', konular.join(' · '), konular.map((k) => `<div class="madde">${esc(k)}</div>`).join(''))}
    ${bolum('oc', '📋', 'Öğrenme Çıktıları', kz.map((x) => x.k.kod).join(', '), ocHtml)}
    ${bolum('surec', '⏳', 'Süreç Bileşenleri', kz[0].k.surecBilesenleri.split(/\n/)[0], surecHtml)}
  </section>${rozet}`;
}

function notKarti(s, no) {
  const n = durum.notlar[s]?.[no];
  return n ? `<section class="kart not-kart"><b>Notum</b><p>${esc(n)}</p></section>` : '';
}

function notDialogu(s, no) {
  const d = document.createElement('dialog');
  d.innerHTML = `<h2>${s}. Sınıf · ${no}. Hafta notu</h2><textarea id="nt" placeholder="Bu haftayla ilgili notunuz…">${esc(durum.notlar[s]?.[no] || '')}</textarea>
    <div class="dugmeler"><button class="btn" id="iptal">Vazgeç</button><button class="btn ana" id="kaydet">Kaydet</button></div>`;
  document.body.appendChild(d); d.showModal();
  d.querySelector('#iptal').onclick = () => { d.close(); d.remove(); };
  d.addEventListener('cancel', () => d.remove());
  d.querySelector('#kaydet').onclick = () => {
    const v = d.querySelector('#nt').value.trim(); (durum.notlar[s] ??= {});
    if (v) durum.notlar[s][no] = v; else delete durum.notlar[s][no];
    kaydet(); d.close(); d.remove(); haftaEkrani(s);
  };
}

// ---------- ayarlar ----------
function ayarlarEkrani() {
  const tr = (ms) => new Date(ms).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const ozetler = SINIFLAR.map((s) => { const o = plan(s).ozet; return `<tr><td>${s}. Sınıf</td><td>${o.yerlesen}/${o.toplam} saat yerleşti${o.tasan ? `, ${o.tasan} saat sığmadı` : ''}</td></tr>`; }).join('');
  $app.innerHTML = `
    <header class="ust"><button class="ikon" id="geri">←</button><h1>Ayarlar</h1><span class="ikon"></span></header>
    <main>
      <section class="kart ayar"><h2>Sezon: ${esc(T.sezon)}</h2>
        <table><tr><td>Okulun açılışı</td><td>${tr(tarihCoz(T.baslangic))}</td></tr>
        <tr><td>Okulun kapanışı</td><td>${tr(tarihCoz(T.bitis))}</td></tr>
        ${T.tatiller.map((t) => `<tr><td>${esc(t.ad)}</td><td>${tr(tarihCoz(t.bas))} – ${tr(tarihCoz(t.bit))}</td></tr>`).join('')}</table>
        <p>Tarihleri düzenleme ve yeni sezon ekranı bir sonraki aşamada eklenecek. Plan her açılışta bu tarihlerden yeniden hesaplanır.</p></section>
      <section class="kart ayar"><h2>Saat kontrolü</h2><table>${ozetler}</table></section>
      <section class="kart ayar"><h2>Yedek</h2>
        <p>Notlarınız ve işlendi işaretleriniz yalnızca bu telefonda saklanır.</p>
        <div class="dugmeler" style="justify-content:flex-start"><button class="btn ana" id="yedek">Yedeği indir</button><label class="btn" style="cursor:pointer">Yedekten dön<input id="don" type="file" accept="application/json" hidden></label></div></section>
      <section class="kart ayar"><p>Plan Cepte 0.1 · reklamsız, çevrimdışı çalışır. Kaynak: MEB çerçeve yıllık plan taslağı.</p></section>
    </main>`;
  $app.querySelector('#geri').onclick = () => (history.length > 1 ? history.back() : git(''));
  $app.querySelector('#yedek').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ surum: 1, sezon: T.sezon, durum }, null, 1)], { type: 'application/json' }));
    a.download = `plancepte-yedek-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  $app.querySelector('#don').onchange = async (e) => {
    try { const j = JSON.parse(await e.target.files[0].text()); if (!j.durum) throw 0; durum = { ...durum, ...j.durum }; kaydet(); alert('Yedek yüklendi.'); git(''); }
    catch { alert('Bu dosya geçerli bir Plan Cepte yedeği değil.'); }
  };
}

// ---------- başlangıç ----------
async function basla() {
  try {
    [M, T] = await Promise.all(['data/mufredat.json', 'data/takvim-2026-2027.json'].map((f) => fetch(f).then((r) => r.json())));
  } catch (e) {
    $app.innerHTML = '<main><div class="kart ozel"><h2>Veri yüklenemedi</h2><p>İnternet bağlantısını kontrol edip yeniden açın.</p></div></main>'; return;
  }
  if (!rota() && durum.favori && !sessionStorage.getItem('plancepte.acildi')) { try { sessionStorage.setItem('plancepte.acildi', '1'); } catch (e) { /* */ } location.hash = '#s' + durum.favori; }
  cizim();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
basla();
