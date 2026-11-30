# Plan Cepte

Matematik öğretmeni için cepte yıllık plan: kazanımlar, MEB çerçeve planındaki ders saatlerine göre
okulun takvimine (açılış/kapanış, ara tatiller, yarıyıl) dağıtılır. Reklamsız, çevrimdışı çalışır (PWA).

- `docs/` : yayınlanan uygulama (GitHub Pages) ve veri paketi (`docs/data/`)
- `docs/engine.js` : dağıtım motoru (plan = dağıt(müfredat, takvim))
- `scripts/xlsx_to_json.py` : MEB çerçeve plan Excel'ini müfredat JSON'una çevirir
- `test/validate.mjs` : motor çıktısını MEB Excel'indeki haftalık dağılımla karşılaştırır (`node test/validate.mjs`)

Kaynak: MEB 2026-2027 çerçeve yıllık plan taslağı. Kişisel veri içermez; notlar ve işaretler yalnızca kullanıcının telefonunda saklanır.
