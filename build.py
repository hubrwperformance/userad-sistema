"""Monta public/index.html a partir de src/, shell.html e app.js."""
import base64, shutil, os
S = 'src/'
js = open('app.js').read().replace('/*__ICONS__*/', open(S + 'icons.js').read()).replace('/*__DASH__*/', open(S + 'dash.js').read())
css = open(S + 'style.css').read() + open(S + 'extra.css').read()
logo = 'data:image/png;base64,' + base64.b64encode(open(S + 'logo_white.png', 'rb').read()).decode()
out = (open('shell.html').read().replace('/*__CSS__*/', css).replace('/*__POLITICA__*/', open(S + 'politica.html').read())
       .replace('/*__JS__*/', js).replace('__LOGO__', logo).replace('__REF__', 'Out/26'))
os.makedirs('public', exist_ok=True)
open('public/index.html', 'w').write(out)
shutil.copy('adapter.js', 'public/adapter.js')
shutil.copy('carteira.js', 'public/carteira.js')
shutil.copy(S + 'favicon.png', 'public/favicon.png')
print('public/index.html', len(out))
