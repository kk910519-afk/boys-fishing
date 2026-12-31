"""적재한 포인트가 육지에 찍히지 않았는지 원해상도 해안선(OSM land polygons)으로 센다. python scripts/check-land.py <kr.pkl>"""
import json,pickle,sys
from pathlib import Path
from shapely.geometry import Point
from shapely.strtree import STRtree
kr=pickle.load(open(sys.argv[1],'rb')); T=STRtree(kr); P=json.loads((Path(__file__).parent.parent/'public/data/points.json').read_text('utf8'))
bad=[(p['id'],p['name']) for p in P if any(kr[k].contains(Point(p['lon'],p['lat'])) for k in T.query(Point(p['lon'],p['lat'])))]
print(f'적재 {len(P)}곳, 육지 폴리곤 {len(kr)}개와 대조: 육지에 찍힌 좌표 {len(bad)}건',bad); sys.exit(bool(bad))
