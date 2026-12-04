# Plan Cepte

Matematik öğretmeni için cepte yıllık plan: kazanımlar, MEB çerçeve planındaki ders saatlerine göre
okulun takvimine (açılış/kapanış, ara tatiller, yarıyıl) dağıtılır. Reklamsız, çevrimdışı çalışır (PWA).

- `docs/` : yayınlanan uygulama (GitHub Pages) ve veri paketi (`docs/data/`)
- `docs/engine.js` : dağıtım motoru (plan = dağıt(müfredat, takvim))
- `scripts/xlsx_to_json.py` : veri paketini TEK akışta üretir: MEB çerçeve plan Excel'i (9-12) + okul Word planı (12. sınıf Matematik Uygulamaları, seçmeli) -> `mufredat.json`. `python3 -I scripts/xlsx_to_json.py <excel> <seçmeli.docx> docs/data`. Seçmeli ders ayrı bir adımla eklenmez, bu yüzden Excel yeniden dönüştürülünce silinmez; beklenen dersler eksikse betik yazmadan durur.
- `scripts/docx_secmeli.py` : Word planından seçmeli ders girdisi üreten yardımcı (xlsx_to_json.py çağırır)
- `scripts/build_single.py` : deneme için tek dosyalık HTML üretir
- `test/validate.mjs` : motor çıktısını MEB Excel'indeki haftalık dağılımla karşılaştırır (`node test/validate.mjs`); ayrıca kayıt taşıma, yedek doğrulama, özel takvim kapasitesi, sezon takvimi, kaydırma özeti, veri paketindeki dersler ve servis çalışanını sınar

Kaynak: MEB 2026-2027 çerçeve yıllık plan taslağı. Kişisel veri içermez; notlar ve işaretler yalnızca kullanıcının telefonunda saklanır.

## Kayıtlı veri (telefonda, `localStorage` anahtarı `plancepte.v2`, içindeki şema sürümü 3)

- Notlar ve geride kalma (kaydırma) kayıtları haftanın **pazartesi tarihine** (`YYYY-MM-DD`) bağlıdır; takvim değişse de aynı tarihli haftada kalır. Yeni takvimde karşılığı olmayan kayıtlar silinmez, Ayarlar'da "Eşleşmeyen kayıtlar" olarak gösterilir.
- Eski (hafta sırası anahtarlı, sürüm 2) kayıtlar ve yedekler ilk açılışta bir kez tarihe çevrilir; takvimde karşılığı olmayan eski kaydırmalar Ayarlar > “Eşleşmeyen kayıtlar” altında saklanır. Etkin sezonu içermeyen (eksik) yedekler reddedilir.
- Veri paketi üretimi (`xlsx_to_json.py`) kazanımsız ya da 0 saatlik ders bulursa hata koduyla durur ve önceki çıktıları değiştirmez.
- Yedekten dönerken dosya tamamen doğrulanır, ana ekran yeni veriyle denenir, yazma başarısızsa mevcut veri korunur.
- Servis çalışanı önbelleği `plancepte-v<N>` adlıdır; yalnızca bu önekli eski önbellekler silinir. Dosya değişince `docs/sw.js` içindeki sürümü artırın.
