"""Veri paketini TEK akışta üretir: MEB çerçeve yıllık plan Excel'i (zorunlu dersler, 9-12) + okul Word planı
(12. sınıf Matematik Uygulamaları, seçmeli) -> mufredat.json. Seçmeli ders ayrı bir adımla eklenmediği için
Excel yeniden dönüştürülünce silinemez.
Kullanım: python3 -I scripts/xlsx_to_json.py <excel> <seçmeli.docx> <cikti_dizini>
Çıktı: mufredat.json (tüm dersler) ve excel-haftalar.json (doğrulama için MEB'in haftalık dağılımı).
Yeni seçmeli ders eklemek için SECMELI listesine bir satır ekleyin."""
import sys, re, json, importlib.util, os, openpyxl

# (anahtar, ders adı, sınıf): Word dosyası komut satırından gelir; birden çok seçmeli için dosya listesi genişletilebilir.
SECMELI = [('12u', 'Matematik Uygulamaları', 12)]

def clean(v):
    if v is None: return ''
    return re.sub(r'[ \t]+\n', '\n', str(v)).strip()

def parse_sheet(ws, sinif):
    is12 = (sinif == 12)
    hdr_row = 2 if is12 else 3
    # sütun indeksleri (0 tabanlı)
    C = dict(ay=0, hafta=1, saat=2, unite=3, konu=4)
    if is12:
        C.update(oc=5, surec=6, olcme=7, yontem=8, gun=9, okuldisi=10)
    else:
        C.update(oc=5, surec=6, olcme=7, sdb=8, deger=9, okur=10, gun=11, fark=12, otp=13)
    # birleştirilmiş hücrelerde değer sol-üst hücrededir; her hücre için onu çöz
    merged = {}
    for mr in ws.merged_cells.ranges:
        v = ws.cell(mr.min_row, mr.min_col).value
        for rr in range(mr.min_row, mr.max_row + 1):
            for cc in range(mr.min_col, mr.max_col + 1):
                merged[(rr, cc)] = v
    def val(r, c):
        return merged[(r, c + 1)] if (r, c + 1) in merged else ws.cell(r, c + 1).value
    kaz = {}; kaz_order = []
    haftalar = []; cur = None; tatiller = []
    for r in range(hdr_row + 1, ws.max_row + 1):
        row = [ws.cell(r, c + 1).value for c in range(ws.max_column)]
        a = clean(row[0])
        if 'TATİL' in a.upper().replace('İ', 'İ') and ('ARA' in a or 'YARIYIL' in a):
            tatiller.append(a); continue
        hafta = clean(row[C['hafta']]); saat = clean(row[C['saat']])
        m = re.match(r'(\d+)\.\s*Hafta:?\s*(.*)', hafta.replace('\n', ' '))
        if m:
            cur = dict(no=int(m.group(1)), tarih=m.group(2).strip(), parcalar=[], belirliGun='')
            haftalar.append(cur)
        if not cur or not saat: continue
        gun = clean(row[C['gun']]) if C['gun'] < len(row) else ''
        if gun and not cur['belirliGun']: cur['belirliGun'] = gun
        if re.fullmatch(r'\d+', saat):
            s = int(saat)
            ocmetin = clean(row[C['oc']])
            mk = re.match(r'((?:MAT\.)?\d+(?:\.\d+)+)\.?\s', ocmetin + ' ')
            if not mk: continue
            kod = mk.group(1)
            cur['parcalar'].append(dict(tur='KAZANIM', kod=kod, saat=s))
            if kod not in kaz:
                k = dict(kod=kod, ad=re.sub(r'\s+', ' ', ocmetin[len(mk.group(0)):]).strip() or ocmetin,
                         unite=clean(row[C['unite']]), konu=clean(row[C['konu']]),
                         surecBilesenleri=clean(row[C['surec']]), olcme=clean(val(r, C['olcme'])), saat=0)
                if not is12:
                    k.update(sdb=clean(val(r, C['sdb'])), degerler=clean(val(r, C['deger'])), okuryazarlik=clean(val(r, C['okur'])))
                else:
                    k.update(yontem=clean(val(r, C['yontem'])))
                kaz[kod] = k; kaz_order.append(kod)
            kaz[kod]['saat'] += s
        else:
            tur = 'OTP' if 'OKUL TEMELLİ' in saat.upper() else ('SOSYAL' if 'SOSYAL' in saat.upper() else saat)
            cur['parcalar'].append(dict(tur=tur, saat=0))
    # boş satırlarda (merge) süreç bileşenleri bulunamadıysa ilk dolu değeri al
    return [kaz[k] for k in kaz_order], haftalar, tatiller

def secmeli_yukle():
    # python -I betik dizinini yola eklemez; yardımcıyı dosya yolundan yükle
    yol = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'docx_secmeli.py')
    spec = importlib.util.spec_from_file_location('docx_secmeli', yol); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    return m

def main(xlsx, docx_yolu, out):
    wb = openpyxl.load_workbook(xlsx)
    muf = {}; ex = {}
    for name in wb.sheetnames:
        sinif = int(re.match(r'(\d+)', name).group(1))
        kazs, haftalar, tatiller = parse_sheet(wb[name], sinif)
        # unite/tema sırası
        temalar = []
        for k in kazs:
            if not temalar or temalar[-1] != k['unite']: temalar.append(k['unite'])
        muf[str(sinif)] = dict(sinif=sinif, ders='Matematik', grup='Zorunlu', program='TYMM' if sinif < 12 else 'Eski',
                               surecEtiketi='Süreç Bileşenleri' if sinif < 12 else 'Kazanım Açıklaması',
                               haftalikSaat=6, otp=any(p['tur']=='OTP' for h in haftalar for p in h['parcalar']), kazanimlar=kazs, temalar=temalar,
                               toplamSaat=sum(k['saat'] for k in kazs))
        ex[str(sinif)] = dict(haftalar=haftalar, tatiller=tatiller)
    sec = secmeli_yukle()
    sorunlar = []
    for ders_no, v in muf.items():
        if not v['kazanimlar'] or v['toplamSaat'] <= 0:
            sorunlar.append(f'{ders_no}. sınıf (kaynak: {xlsx}): {len(v["kazanimlar"])} kazanım, {v["toplamSaat"]} saat okunabildi')
    for anahtar, ders, sinif in SECMELI:
        girdi, satir, atlanan = sec.secmeli_girdisi(docx_yolu, ders, sinif)
        muf[anahtar] = girdi
        print(anahtar, 'kazanım', len(girdi['kazanimlar']), 'saat', girdi['toplamSaat'], 'hafta satırı', satir)
        if not girdi['kazanimlar'] or girdi['toplamSaat'] <= 0:
            ayrinti = ''.join(f'\n    satır {n}: {m}' for n, m in atlanan[:10]) or '\n    (içerikli ayrıştırılamayan satır yok; tablo boş ya da yanlış tablo olabilir)'
            sorunlar.append(f'{sinif}. sınıf {ders} (kaynak: {docx_yolu}): {len(girdi["kazanimlar"])} kazanım, {girdi["toplamSaat"]} saat okunabildi. Ayrıştırılamayan satırlar ({len(atlanan)}):{ayrinti}')
    # hem iki dosya da okunabildi hem de beklenen dersler var: ancak o zaman yaz
    beklenen = {str(n) for n in (9, 10, 11, 12)} | {a for a, _, _ in SECMELI}
    eksik = beklenen - set(muf)
    if eksik: sorunlar.append('Eksik ders: ' + ', '.join(sorted(eksik)))
    if sorunlar:
        raise SystemExit('HATA: veri paketi yazılmadı, önceki çıktı korundu.\n  ' + '\n  '.join(sorunlar))
    # iki çıktıyı önce geçici dosyalara yaz, ikisi de tamamsa yerlerine taşı (biri yarım kalmasın)
    ciktilar = [(os.path.join(out, 'mufredat.json'), dict(surum='2026-2027', kaynak='MEB çerçeve yıllık plan taslağı ve okul planı', siniflar=muf)),
                (os.path.join(out, 'excel-haftalar.json'), ex)]
    gecici = []
    try:
        for yol, veri in ciktilar:
            with open(yol + '.tmp', 'w', encoding='utf-8') as f: json.dump(veri, f, ensure_ascii=False, indent=1)
            gecici.append(yol + '.tmp')
        for yol, _ in ciktilar: os.replace(yol + '.tmp', yol)
    finally:
        for g in gecici:
            if os.path.exists(g): os.remove(g)
    for s, v in muf.items():
        print(s, 'kazanım', len(v['kazanimlar']), 'saat', v['toplamSaat'], 'tema', len(v['temalar']), 'hafta', len(ex[s]['haftalar']) if s in ex else '-')

if __name__ == '__main__':
    if len(sys.argv) != 4: raise SystemExit(__doc__)
    main(*sys.argv[1:4])
