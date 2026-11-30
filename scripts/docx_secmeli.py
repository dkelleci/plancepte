"""Okul Word yıllık planından (haftada 2 saatlik seçmeli ders) müfredat girdisi üretir ve mufredat.json'a ekler.
Kullanım: python3 -I scripts/docx_secmeli.py <docx> <mufredat.json> <anahtar> <ders adı> <sınıf>
Kazanım saati = o kazanımın işlendiği hafta sayısı x haftalık saat. Word'deki elle yazılmış hafta sırası
hatalı olabileceği için kazanımlar kodlarının doğal sırasına göre dizilir."""
import sys, re, json, collections, docx

def dogal(kod): return [int(x) for x in re.findall(r'\d+', kod)]

def main(dosya, muf_yolu, anahtar, ders_adi, sinif):
    t = docx.Document(dosya).tables[0]
    kaz = collections.OrderedDict(); hafta_sayisi = 0
    for r in t.rows[1:]:
        c = [x.text.strip() for x in r.cells]
        m = re.match(r'(\d+(?:\.\d+)+)\.\s*(.*)', c[4], re.S)
        sm = re.match(r'(\d+)\s*saat', c[1])
        if not (m and sm): continue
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
    muf = json.load(open(muf_yolu, encoding='utf-8'))
    muf['siniflar'][anahtar] = dict(sinif=int(sinif), ders=ders_adi, grup='Seçmeli', program='Okul planı', haftalikSaat=2, otp=False,
        surecEtiketi='Açıklama', kazanimlar=kazs, temalar=temalar, toplamSaat=sum(k['saat'] for k in kazs))
    json.dump(muf, open(muf_yolu, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(anahtar, 'kazanım', len(kazs), 'saat', sum(k['saat'] for k in kazs), 'hafta satırı', hafta_sayisi)

main(*sys.argv[1:6])
