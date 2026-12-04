"""Okul Word yıllık planından (haftada 2 saatlik seçmeli ders) müfredat girdisi üretir.
Kütüphane olarak kullanılır: scripts/xlsx_to_json.py hem MEB Excel'ini hem bu Word planını TEK akışta işler
(mufredat.json hiçbir zaman yarım yazılmaz). Doğrudan çalıştırılmaz.
Kazanım saati = o kazanımın işlendiği hafta sayısı x haftalık saat. Word'deki elle yazılmış hafta sırası
hatalı olabileceği için kazanımlar kodlarının doğal sırasına göre dizilir."""
import sys, re, json, collections, docx

def dogal(kod): return [int(x) for x in re.findall(r'\d+', kod)]

def secmeli_girdisi(dosya, ders_adi, sinif):
    """Word planından seçmeli dersin müfredat girdisini üretir. Döner: (girdi, hafta_satiri, ayristirilamayan).
    ayristirilamayan: içerik taşıyıp da kazanım kodu/saat biçimi tanınmadığı için atlanan satırlar [(satır no, metin)]."""
    t = docx.Document(dosya).tables[0]
    kaz = collections.OrderedDict(); hafta_sayisi = 0; atlanan = []
    for no, r in enumerate(t.rows[1:], start=2):
        c = [x.text.strip() for x in r.cells]
        m = re.match(r'(\d+(?:\.\d+)+)\.\s*(.*)', c[4], re.S)
        sm = re.match(r'(\d+)\s*saat', c[1])
        if not (m and sm):
            if any(c) and not re.search(r'tatil', c[1], re.I): atlanan.append((no, ' | '.join(re.sub(r'\s+', ' ', x)[:40] for x in c if x)[:160]))
            continue
        saat = int(sm.group(1)); kod = m.group(1)
        hafta_sayisi += 1
        if kod not in kaz:
            kaz[kod] = dict(kod=kod, ad=re.sub(r'\s+', ' ', m.group(2)).strip(), unite=c[2], konu='',
                            surecBilesenleri=c[5] if c[5] != c[4] else '', olcme=c[6] if len(c) > 6 else '', saat=0)
        kaz[kod]['saat'] += saat
        if not kaz[kod]['surecBilesenleri'] and c[5] and c[5] != c[4]: kaz[kod]['surecBilesenleri'] = c[5]
    kazs = sorted(kaz.values(), key=lambda k: dogal(k['kod']))
    temalar = []
    for k in kazs:
        if k['unite'] not in temalar: temalar.append(k['unite'])
    girdi = dict(sinif=int(sinif), ders=ders_adi, grup='Seçmeli', program='Okul planı', haftalikSaat=2, otp=False,
                 surecEtiketi='Açıklama', kazanimlar=kazs, temalar=temalar, toplamSaat=sum(k['saat'] for k in kazs))
    return girdi, hafta_sayisi, atlanan
