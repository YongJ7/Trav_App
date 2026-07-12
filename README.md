# 여행 공유 웹 앱

React + TypeScript 기반 여행 공유 웹 앱 초기 스캐폴드입니다.

## 주요 기능

- 여행별 방문 장소 기록
- 비용 항목별 기록 및 카테고리 집계
- 공동 지출 / 개인 지출 구분
- 자동 정산 요약
- 로컬 개발 환경에서 먼저 실행

## 로컬 실행

```bash
cd "여행 APP"
npm install
npm run dev
```

브라우저에서 `http://localhost:5173`을 열어 초기 화면을 확인하세요.

## 구조

- `src/App.tsx`: 여행 요약 화면과 비용/장소 리스트
- `src/types.ts`: 도메인 타입 정의
- `src/styles.css`: 간단한 다크 모드 스타일

## 다음 단계

- 여행 목록, 추가/편집 UI 확장
- 백엔드 서버 (Express / Fastify 등) + DB 연결
- WebSocket 또는 Firebase를 사용한 실시간 동기화
- 개인 PC에서 서버 운영 시 로컬 네트워크 배포
