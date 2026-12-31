"""글꼴 서브셋을 만든다. 상용 한글 2,350자에 앱과 자료에 나오는 글자를 더한다(새 글자가 늘면 다시 실행).
python scripts/make-assets.py <글꼴 폴더> [저장 폴더]   글꼴 폴더: IBMPlexSansKR-Regular.ttf, IBMPlexSansKR-SemiBold.ttf, Hahmlet_wght.ttf (모두 SIL OFL 1.1). 필요: fonttools brotli"""
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
sys.stdout.reconfigure(encoding='utf-8')
R=Path(__file__).parent.parent; SRC=Path(sys.argv[1]); OUT=Path(sys.argv[2]) if len(sys.argv)>2 else R/'src/fonts'; OUT.mkdir(exist_ok=True)
ksx={bytes([a,b]).decode('euc-kr') for a in range(0xB0,0xC9) for b in range(0xA1,0xFF)}
txt=ksx|set(''.join(p.read_text('utf8') for p in [*R.glob('src/**/*.ts'),R/'index.html',*R.glob('public/data/*.json')]))|{chr(c) for c in range(32,127)}
for src,out,wght in [('IBMPlexSansKR-Regular.ttf','plex-regular',None),('IBMPlexSansKR-SemiBold.ttf','plex-semibold',None),('Hahmlet_wght.ttf','hahmlet-700',700)]:
    f=TTFont(SRC/src); f=instantiateVariableFont(f,{'wght':wght}) if wght else f; o=subset.Options(); o.flavor='woff2'; o.layout_features=['kern','liga','ccmp','tnum','lnum']; o.hinting=False
    s=subset.Subsetter(o); s.populate(text=''.join(txt)); s.subset(f); f.flavor='woff2'; f.save(OUT/f'{out}.woff2'); have=set(TTFont(OUT/f'{out}.woff2').getBestCmap()); print(out,(OUT/f'{out}.woff2').stat().st_size//1024,'KB',len(have),'자. 글꼴에 없는 글자:',''.join(sorted(c for c in txt if ord(c)>32 and ord(c) not in have)))
