# BOYS FISHING

갯바위 찌낚시로 4대돔(감성돔, 벵에돔·긴꼬리벵에돔, 참돔, 돌돔)을 노리는 사람을 위한 포인트 앱입니다. 언제, 어느 자리에 내려, 어떤 채비로, 어디를 흘릴지 1분 안에 정하도록 만들었습니다.

- 앱: https://kk910519-afk.github.io/boys-fishing/
- 포인트 1,340곳: 제주 363, 추자도 203, 울릉도 49, 여수(거문도·금오도권) 429, 남해 116, 거제 180. 그 밖의 지역은 지도에 공공데이터 위치만 나옵니다.

## 휴대폰에 설치하기
- **안드로이드(크롬):** 앱 주소를 열고 메뉴에서 "홈 화면에 추가"를 누릅니다.
- **아이폰(사파리):** 앱 주소를 열고 공유 단추에서 "홈 화면에 추가"를 누릅니다.

한 번 열어 두면 신호가 없어도 지도, 모든 포인트, 7일치 물때가 열립니다. 처음에는 앱 7MB를 받고, 이어서 지형 15MB를 뒤에서 받으니 와이파이에서 여는 편이 좋습니다. 데이터 절약 모드에서는 본 지역의 지형만 받습니다. 조과와 비공개 포인트는 기기에만 저장되니 가끔 내보내기로 백업하세요.

바람·파도·해류는 앱을 열거나 다시 볼 때 휴대폰이 새 값을 바로 받습니다. 기상특보와 바다예보는 서버가 한 시간쯤마다 받아 두고, 더 늦어질 때도 있습니다. 앱 왼쪽 위 와펜을 누르면 자료마다 받은 시각이 나옵니다.

## 인증키 등록(조류예보와 수심 격자)
1. [공공데이터포털](https://www.data.go.kr)에서 다음 자료의 활용신청을 합니다: [15156018](https://www.data.go.kr/data/15156018/openapi.do), [15156022](https://www.data.go.kr/data/15156022/openapi.do), [15156024](https://www.data.go.kr/data/15156024/openapi.do), [15142498](https://www.data.go.kr/data/15142498/openapi.do), [15142486](https://www.data.go.kr/data/15142486/openapi.do), [기상특보 15000415](https://www.data.go.kr/data/15000415/openapi.do).
2. 저장소의 Settings → Secrets and variables → Actions에 `DATA_GO_KR_KEY` 이름으로 인증키를 넣습니다.
3. Actions 탭에서 "자료 갱신과 배포"를 실행합니다.

내 컴퓨터에서 돌릴 때는 `.env.example`을 `.env`로 복사해 키를 넣습니다. 키를 코드나 이슈에 적지 마세요.

## 개발
```
npm ci
node scripts/build-static.mjs   # 고정 자료 만들기
node scripts/fetch-daily.mjs    # 바뀌는 자료 받기
npm test && npm run build && npm run preview
node scripts/combos.mjs         # 지역 × 어종 × 가는 법 단추를 모두 눌러 자료와 대조
node scripts/shots.mjs          # 390px 화면 점검
node scripts/shots.mjs http://localhost:4173/ sweep 0/3   # 포인트 상세 전부(셋으로 나눈 첫째)
node scripts/offline.mjs        # 오프라인 시험
node scripts/fresh.mjs          # 다시 볼 때 새 날씨가 들어오는지
node scripts/verify-tides.mjs   # 조사원 값과 대조
node scripts/report.mjs --links # 채움률과 출처 링크
```
가정과 이유는 [DECISIONS.md](DECISIONS.md)에 있습니다.

## 안전
이 앱의 적합도는 참고용입니다. 출조 전에 기상청 특보와 해양경찰, 지자체 통제를 꼭 확인하세요. "현장 확인 필요"는 근거를 찾지 못했다는 뜻입니다.

## 출처와 이용 조건
- 국립해양조사원 갯바위낚시포인트, 조석, 바다낚시지수, 해양수산부 낚시금지구역과 무인도서 자료: 공공데이터포털과 각 기관이 정한 이용 조건
- 기상청 특보, 해상예보, 부이 관측: 기상청
- 해안선, 길, 지명, 주차장: © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright)
- 지형: Copernicus DEM GLO-30(© DLR, Airbus, ESA 제공)과 AWS Terrain Tiles(Mapzen). 바다 깊이: NOAA ETOPO 2022
- 포인트 기록: 디낚, 낚시춘추 등의 공개 기사를 요약하고 칸마다 원문을 연결했습니다
- 너울·바람·조류 모델: [Open-Meteo](https://open-meteo.com), CC BY 4.0
- 글꼴: IBM Plex Sans KR, 함렛(SIL Open Font License 1.1)
- 물고기 그림: `scripts/paint-fish.py`가 계산으로 그린 것
- 지도 라이브러리: MapLibre GL JS(BSD-3-Clause)
