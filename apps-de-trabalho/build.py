"""Gera os HTML finais nesta pasta juntando os estilos e scripts comuns em cada app.
Rode depois de mudar qualquer arquivo de src/: python3 build.py"""
import os, sys
d = os.path.dirname(os.path.abspath(__file__))
css = open(d + '/src/common.css', encoding='utf-8').read()
js = open(d + '/src/common.js', encoding='utf-8').read()
for f in sys.argv[1:] or ['precos.html', 'shopee.html', 'estudio.html', 'achadinhos.html']:
    s = open(d + '/src/' + f, encoding='utf-8').read()
    s = s.replace('/*@COMMON_CSS*/', css).replace('/*@COMMON_JS*/', js)
    open(d + '/' + f, 'w', encoding='utf-8').write(s)
    print('ok', f, len(s))
