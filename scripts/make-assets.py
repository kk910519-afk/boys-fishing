"""글꼴 서브셋과 아이콘을 만든다(글자가 늘면 다시 실행). python scripts/make-assets.py <BlackHanSans.ttf> <Bungee.ttf>"""
import json,re,subprocess,sys
from pathlib import Path
R=Path(__file__).parent.parent; txt=''.join(p.read_text('utf8') for p in [*R.glob('src/**/*.ts'),R/'index.html'])
txt+=''.join(s['displayName'] for s in json.loads((R/'public/data/spots.json').read_text('utf8')))+''.join(p['name'] for p in json.loads((R/'public/data/points.json').read_text('utf8')))
ch=''.join(sorted(set(re.findall(r'[가-힣]',txt))))+''.join(map(chr,range(32,127)))
def sub(src,out,text): subprocess.run([sys.executable,'-m','fontTools.subset',src,f'--text={text}','--flavor=woff2',f'--output-file={out}','--layout-features=*'],check=True); print(out.name,out.stat().st_size//1024,'KB',len(text),'자')
(R/'src/fonts').mkdir(exist_ok=True); sub(sys.argv[1],R/'src/fonts/head.woff2',ch); sub(sys.argv[2],R/'src/fonts/mark.woff2','BOYS FISHING')
