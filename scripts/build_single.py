"""Tek dosyalık deneme sürümü (önizleme): CSS, motor, uygulama ve veri tek HTML'e gömülür."""
import json, re, sys
r = lambda f: open('public/' + f, encoding='utf-8').read()
engine = re.sub(r'^export ', '', r('engine.js'), flags=re.M)
app = r('app.js').replace("import { dagit, tarihCoz } from './engine.js';\n", '')
muf, tak = r('data/mufredat.json'), r('data/takvim-2026-2027.json')
app = re.sub(r"\[M, T\] = await Promise\.all\(.*?\)\);", "[M, T] = [JSON.parse(MUF), JSON.parse(TAK)];", app, flags=re.S)
app = app.replace("if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});", '')
html = r('index.html')
html = re.sub(r'<link rel="(manifest|icon)"[^>]*>\n', '', html)
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>' + r('style.css') + '</style>')
js = f"const MUF = {json.dumps(muf)};\nconst TAK = {json.dumps(tak)};\n" + engine + '\n' + app
html = html.replace('<script type="module" src="app.js"></script>', '<script type="module">\n' + js.replace('</script', '<\\/script') + '\n</script>')
open(sys.argv[1], 'w', encoding='utf-8').write(html)
print(len(html) // 1024, 'KB')
