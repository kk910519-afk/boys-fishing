# BOYS FISHING

갯바위 찌낚시로 4대돔(감성돔, 벵에돔·긴꼬리벵에돔, 참돔, 돌돔)을 노리는 사람을 위한 포인트 앱입니다. 언제, 어느 자리에 내려, 어떤 채비로, 어디를 흘릴지 1분 안에 정하도록 만들었습니다.

- 앱: https://kk910519-afk.github.io/boys-fishing/
- 상세 지역: 제주, 추자도, 울릉도, 여수(거문도·금오도권), 남해, 거제. 그 밖은 지도에 공공데이터 기본 정보만 나옵니다.

## 휴대폰에 설치하기
- **안드로이드(크롬):** 앱 주소를 열고 메뉴에서 "홈 화면에 추가"를 누릅니다.
- **아이폰(사파리):** 앱 주소를 열고 공유 단추에서 "홈 화면에 추가"를 누릅니다.

한 번 열면 신호가 없어도 저장한 포인트와 7일치 물때가 열립니다. 조과와 비공개 포인트는 기기에만 저장되니 가끔 내보내기로 백업하세요.

## 인증키 등록(조류예보와 수심 격자)
1. [공공데이터포털](https://www.data.go.kr)에서 다음 자료의 활용신청을 합니다: [15156018](https://www.data.go.kr/data/15156018/openapi.do), [15156022](https://www.data.go.kr/data/15156022/openapi.do), [15156024](https://www.data.go.kr/data/15156024/openapi.do), [15142498](https://www.data.go.kr/data/15142498/openapi.do), [15142486](https://www.data.go.kr/data/15142486/openapi.do), [기상특보 15000415](https://www.data.go.kr/data/15000415/openapi.do).
2. 저장소의 Settings → Secrets and variables → Actions에 `DATA_GO_KR_KEY` 이름으로 인증키를 넣습니다.
3. Actions 탭에서 "자료 갱신과 배포"를 실행합니다.

내 컴퓨터에서 돌릴 때는 `.env.example`을 `.env`로 복사해 키를 넣습니다. 키를 코드나 이슈에 적지 마세요.

## 개발
```
npm ci
node scripts/build-static.mjs   # 고정 자료 만들기
node scripts/fetch-daily.mjs    # 매일 자료 받기
npm test && npm run build && npm run preview
node scripts/shots.mjs          # 390px 화면 점검(ALL=1이면 41곳 모두)
node scripts/offline.mjs        # 오프라인 시험
node scripts/verify-tides.mjs   # 조사원 값과 대조
node scripts/report.mjs --links # 채움률과 출처 링크
```
가정과 이유는 [DECISIONS.md](DECISIONS.md)에 있습니다.

## 안전
이 앱의 적합도는 참고용입니다. 출조 전에 기상청 특보와 해양경찰, 지자체 통제를 꼭 확인하세요. "현장 확인 필요"는 근거를 찾지 못했다는 뜻입니다.

## 출처와 이용 조건
- 국립해양조사원 갯바위낚시포인트, 조석, 바다낚시지수, 해양수산부 낚시금지구역과 무인도서 자료: 공공데이터포털과 각 기관이 정한 이용 조건
- 기상청 특보, 해상예보, 부이 관측: 기상청
- 해안선: © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright)
- 너울·바람·조류 모델: [Open-Meteo](https://open-meteo.com), CC BY 4.0
- 글꼴: Black Han Sans, Bungee(SIL Open Font License 1.1)
- 지도 라이브러리: Leaflet(BSD-2-Clause)
