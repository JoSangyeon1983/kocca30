---
title: "IMU 센서"
type: reference
created: "2026-11-17"
updated: "2026-11-17"
status: review
source_check: partial
sources:
  - "https://developer.android.com/develop/sensors-and-location/sensors/sensors_motion"
  - "https://www.analog.com/en/resources/app-notes/an-1057.html"
  - "https://arxiv.org/abs/1704.06053"
  - "https://www.usens.co.kr/kb/84/"
  - "https://www.broadsens.com/sensors/wireless-imu/"
  - "https://www.broadsens.com/products/datasheet/Wireless%20IMU%20sensor%20datasheet.pdf"
  - "https://www.broadsens.com/wireless-gateway/"
  - "https://www.broadsens.com/docs/gateway/manual/"
  - "https://www.broadsens.com/news/wireless-imu-sag200-released/"
  - "https://www.digikey.com/en/products/detail/broadsens-corporation/SAG200/22205997"
  - "https://energizer.com/apac/australia/wp-content/uploads/sites/3/2024/05/e91_max_na_AA.pdf"
  - "https://www.bok.or.kr/eng/main/contents.do?menuNo=400113"
  - "https://witmotion-sensor.com/collections/wireless-iot/products/wt9011dcl-bluetooth5-0-compact-size-accelerometer-inclinometer-sensor"
  - "https://wit-motion.com/index.php/WirelessInclinometer/17.html"
  - "https://github.com/WITMOTION/WitBluetooth_BWT901BLE5_0"
  - "https://www.xsens.com/wearables/xsens-dot"
  - "https://www.adafruit.com/product/4754"
  - "https://learn.adafruit.com/adafruit-9-dof-orientation-imu-fusion-breakout-bno085/pinouts"
---

# 1 자료 개요

- 목적: 실물 막대에 부착할 IMU 제품의 측정 항목, 크기와 무게, 장착 및 데이터 연결 조건 조사.
- 대상: BROADSENS SAG200, WitMotion WT9011DCL-BT50, Xsens DOT, Adafruit BNO085 보드.
- 조사 기준일: 2026-11-17. 제품 선정과 구매 및 기획 적용은 미정.

## 1.1 출처와 작성 방식

- 제조사 제품 페이지와 개발 문서, 유센스 국내 소개 및 판매처의 공개 정보를 요약한 참고 자료.
- 본문의 사양은 공개 문서의 표기값이며 실물 측정값과 구분. 관련 출처의 사양표, 연결 안내와 개발 예제 위치를 각 절에 표시.
- 제품별 헤더 구성은 사용자가 지정한 정리 방식. 장착 가능성에 관한 해석과 실물 확인이 필요한 사항을 별도 구분.
- 가격은 조사 기준일의 표시 가격. 배송비와 세금, 추가 부품 및 국내 공급 견적은 별도.

# 2 공통 측정 항목과 한계

IMU(Inertial Measurement Unit, 관성 측정 장치)의 기본 측정값은 가속도와 각속도. 6축 구성은 3축 가속도계와 3축 자이로이며, 9축 구성에는 3축 자력계 추가. 아래 4종은 모두 자력계를 포함한 제품.

| 항목 | 측정 또는 계산 방식 | 구분 |
|---|---|---|
| 가속도 | 센서 각 축의 가속도 측정. 원시 값에는 중력 성분 포함 | 직접 측정 |
| 회전 속도와 방향 | 자이로로 각 축의 각속도 측정 | 직접 측정 |
| 기울기와 자세 | 가속도, 각속도와 필요 시 자기장 정보를 결합해 추정 | 센서 융합 계산 |
| 흔들림의 강도, 횟수와 리듬 | 가속도와 각속도의 크기, 변화량 및 반복 주기로 계산 | 소프트웨어 판별 |
| 자세 유지와 급격한 동작 | 일정 시간의 자세 변동과 가속도 및 각속도 변화로 판별 | 소프트웨어 판별 |

근거: [Android Developers: Motion sensors의 센서별 출력 설명](https://developer.android.com/develop/sensors-and-location/sensors/sensors_motion). 소프트웨어 판별 항목은 원시 측정값을 활용할 수 있는 범위에 대한 해석이며, 제품마다 내장 기능과 구현 범위 상이.

- 이동 속도와 위치: 가속도를 적분해 추정할 수 있으나 시간이 지나면서 오차 누적. 자유롭게 움직이는 막대의 정확한 위치, 이동 거리와 지속적인 이동 속도는 IMU 단독으로 보장되지 않음. [관성 센서의 위치 및 자세 추정 논문 초록](https://arxiv.org/abs/1704.06053)
- 동작 중 기울기: 가속도계만 사용하면 손의 움직임에 따른 가속도가 중력에 섞여 기울기 오차 발생 가능. 자이로를 결합한 보정과 실제 동작 검증 필요. [Analog Devices AN-1057: Introduction](https://www.analog.com/en/resources/app-notes/an-1057.html)
- 출력 주기와 반응 지연: 50Hz는 초당 50회 출력, 출력 간격은 20ms. 무선 전송, 수신 프로그램과 화면 처리까지 포함한 전체 지연은 별도.

# 3 제품 비교

| 제품 | 형태 | 크기 | 무게 | 데이터 연결 | 출력 주기 |
|---|---|---|---|---|---|
| [BROADSENS SAG200](https://www.broadsens.com/sensors/wireless-imu/) | 산업용 무선 완제품 | 지름 37 × 높이 71mm | 배터리 포함 117g | 전용 무선 게이트웨이 | 50Hz |
| [WitMotion WT9011DCL-BT50](https://witmotion-sensor.com/collections/wireless-iot/products/wt9011dcl-bluetooth5-0-compact-size-accelerometer-inclinometer-sensor) | 소형 무선 완제품 | 32.5 × 23.5 × 11.6mm | 9g | Bluetooth 5.0 Low Energy | 설정 범위 0.2~200Hz |
| [Xsens DOT](https://www.xsens.com/wearables/xsens-dot) | 소형 무선 완제품 | 36.3 × 30.35 × 10.8mm | 11.2g | Bluetooth 5.0 이상 | 실시간 최대 60Hz, 기록 최대 120Hz |
| [Adafruit BNO085](https://www.adafruit.com/product/4754) | 센서 보드 | 25.6 × 22.7 × 4.6mm | 보드 2.5g | I²C, SPI, UART | 출력 모드별 확인 필요 |

- 크기와 무게는 제품 페이지 표기 기준. Adafruit의 2.5g에는 외부 제어 보드, 배터리와 하우징 무게 미포함.
- 출력 주기의 최대값을 PC에서 항상 수신하는 주기나 전체 반응 속도로 간주하지 않음.

# 4 BROADSENS SAG200

## 4.1 제품 개요와 사양

산업용 9축 무선 IMU. 원시 가속도, 각속도와 자기장 및 센서 내부에서 계산한 자세 각도인 피치, 요와 롤을 게이트웨이로 전송.

| 항목        | 공개 사양                                       |
| --------- | ------------------------------------------- |
| 가속도 범위    | ±2g, ±4g, ±8g, ±16g 선택                      |
| 각속도 범위    | 초당 ±250°, ±500°, ±1,000°, ±2,000° 선택        |
| 자세 각도 정확도 | 피치와 롤 ±0.2°, 요 ±1°. 보정 후 2g 및 초당 250° 범위 조건 |
| 전원        | 교체형 ER18505 배터리, 4,000mAh                   |
| 보호 등급     | IP68, IP69K 선택 사양                           |

근거: [BROADSENS 제품 페이지: Specifications](https://www.broadsens.com/sensors/wireless-imu/). 국내 소개: [유센스 SAG200 기술자료](https://www.usens.co.kr/kb/84/).

## 4.2 장착 방식과 무게

- 제조사 장착 방식: M6 나사, 장착 패드, 자석과 에폭시 접착. [제조사 장착 사양](https://www.broadsens.com/sensors/wireless-imu/)
- 해석: 밑면 나사 구멍과 결합하는 M6 수나사를 막대에 고정하는 구조 검토 가능. 막대 재질과 지름, 나사 피치, 체결 깊이와 반복 조작 시 고정 상태는 미확인.
- 무게 비교: 117g은 Energizer E91 AA 건전지 5개의 약 115g, 500원 동전 15개의 115.5g과 비슷한 무게. [건전지 1개 23g의 제조사 자료](https://energizer.com/apac/australia/wp-content/uploads/sites/3/2024/05/e91_max_na_AA.pdf), [500원 동전 1개 7.70g의 한국은행 규격](https://www.bok.or.kr/eng/main/contents.do?menuNo=400113)
- 해석: 같은 무게라도 손에서 멀리 고정할수록 휘두르거나 멈출 때의 부담 증가. 무게만으로 막대 조작에 적합하거나 부적합하다고 확정하지 않음.

## 4.3 통신과 공급 조건

- 2.4GHz 독자 무선 통신 사용. 제조사는 BROADSENS 무선 게이트웨이와 함께 사용하도록 명시. [제조사 데이터시트: 게이트웨이 사용 조건](https://www.broadsens.com/products/datasheet/Wireless%20IMU%20sensor%20datasheet.pdf)
- GU300 계열 게이트웨이는 SAG200 지원 및 MQTT(Message Queuing Telemetry Transport, 메시지 송수신 프로토콜) 전송 기능 제공. 상세 통신 안내는 구매 고객 대상이며, SAG200의 게임용 수신 예제와 실제 수신 주기 및 지연은 미확인. [게이트웨이 사양](https://www.broadsens.com/wireless-gateway/), [제조사 통신 문서 안내](https://www.broadsens.com/docs/gateway/manual/)
- 배터리 최대 10년 표기는 하루 최대 약 10분 측정 조건. 상시 동작 수명으로 적용하지 않음. [제조사 출시 안내의 배터리 조건](https://www.broadsens.com/news/wireless-imu-sag200-released/)
- DigiKey Marketplace 표시 가격: 센서 1개 US$399. 게이트웨이, 부속품과 국내 공급 가격 별도 확인 필요. [판매 페이지](https://www.digikey.com/en/products/detail/broadsens-corporation/SAG200/22205997)

# 5 WitMotion WT9011DCL-BT50

## 5.1 제품 개요와 사양

배터리와 케이스를 갖춘 소형 9축 무선 IMU. 공식 스토어의 WT9011DCL-BT50 사양표 기준.

| 항목 | 공개 사양 |
|---|---|
| 출력 데이터 | 가속도, 각속도, 자세 각도와 자기장. 자기장은 기본 출력에서 제외 |
| 측정 범위 | 가속도 ±16g, 각속도 초당 ±2,000° |
| 통신 | Bluetooth 5.0 Low Energy, BLE |
| 전원 | 배터리 내장. 스토어 사양표의 용량 100mAh |
| 표시 가격 | 센서 단품 US$23. BLE 어댑터는 별도 선택 상품 |

근거: [공식 스토어: WT9011DCL 선택 가격 및 WT9011DCL-BT50 사양표](https://witmotion-sensor.com/collections/wireless-iot/products/wt9011dcl-bluetooth5-0-compact-size-accelerometer-inclinometer-sensor). 출력 범위 대조: [제조사 모델별 사양](https://wit-motion.com/index.php/WirelessInclinometer/17.html).

## 5.2 장착과 개발 자료

- 제품 크기와 무게를 기준으로 막대 외부 고정부에 결합할 수 있는 형태로 해석. SAG200과 같은 M6 직접 체결 규격은 이번 조사에서 미확인.
- 제조사 공식 저장소에 Unity C#, Windows C#과 Python 예제 제공. 예제의 존재와 해당 게임에서의 실행 검증을 구분. [공식 BLE 개발 예제](https://github.com/WITMOTION/WitBluetooth_BWT901BLE5_0)
- PC의 BLE 연결 방식과 어댑터 필요 여부, 선택한 데이터 항목에서의 실제 수신 주기 및 재연결 동작 확인 필요.

## 5.3 사양 차이와 미확인 사항

- 공식 스토어 제목은 배터리 40시간, 사양표는 24시간으로 표기. 실제 연속 스트리밍 시간은 미확인.
- USB Type-C 연결의 데이터 전송 지원 여부와 배터리 사양은 공급 리비전별 확인 필요. 이 문서의 무선 연결 기준은 BLE.
- 최대 200Hz 설정에서 모든 데이터가 동일 주기로 수신되는지는 미검증.

# 6 Xsens DOT

## 6.1 제품 개요와 사양

배터리와 케이스를 갖춘 9축 무선 센서. 제조사는 운동 데이터 수집 및 애플리케이션 개발 플랫폼으로 안내.

| 항목 | 공개 사양 |
|---|---|
| 센서 구성과 범위 | 3축 가속도 ±16g, 3축 각속도 초당 ±2,000°, 3축 자기장 ±8Gauss |
| 통신 | Bluetooth 5.0 이상 |
| 전원 | 배터리 70mAh, 제조사 표기 연속 사용 최대 8시간 |
| 보호 등급 | IP68 |
| 공급 구성 | 공식 페이지는 센서 5개와 충전 케이스 등을 포함한 세트 안내. 단품 공급과 가격 미확인 |

근거: [제조사 제품 페이지: Sensing components, System specifications 및 세트 구성](https://www.xsens.com/wearables/xsens-dot).

## 6.2 장착과 개발 자료

- 막대 장착용 고정부의 규격과 체결 방식은 미확인. 크기와 무게를 기준으로 별도 고정부 사용 가능성을 검토할 수 있는 형태로 해석.
- SDK(Software Development Kit, 소프트웨어 개발 도구)에서 C++, C#, Python 등 지원. 운영체제는 Windows, Linux, Android와 iOS 지원. [제조사 SDK 안내](https://www.xsens.com/wearables/xsens-dot)
- 실시간 스트리밍 최대 60Hz와 내부 기록 최대 120Hz를 구분. 기록 모드의 최대값을 게임 입력 주기로 적용하지 않음.
- PC에서 필요한 데이터 항목을 동시에 받는 구성, 지연과 재연결 및 충전 중 운용은 실물 확인 필요.

# 7 Adafruit BNO085

## 7.1 제품 개요와 사양

BNO085를 탑재한 9축 IMU 센서 보드. 가속도계, 자이로와 자력계 및 센서 융합 연산부를 포함하며, 배터리와 무선 통신을 갖춘 완제품과 구분.

| 항목 | 공개 사양 |
|---|---|
| 출력 데이터 | 가속도, 각속도, 자기장, 중력, 중력을 제외한 선형 가속도와 자세 회전 정보 |
| 추가 기능 | 안정 상태, 탭과 흔들기 등의 감지 보고 지원 |
| 연결 | I²C, SPI, UART. 모드에 따라 출력 항목 상이 |
| 가격 | 보드 1~9개 구간의 단가 US$29.50 |

근거: [제품 페이지: Description, Technical Details 및 수량별 단가](https://www.adafruit.com/product/4754), [핀과 연결 모드 안내](https://learn.adafruit.com/adafruit-9-dof-orientation-imu-fusion-breakout-bno085/pinouts).

## 7.2 장착과 개발 자료

- 무선 막대 구성에는 외부 제어 보드, 배터리와 통신 부품 및 하우징 추가 필요. 보드 무게 2.5g을 최종 조작 장치의 무게로 간주하지 않음.
- 제조사에서 Arduino와 CircuitPython용 라이브러리 및 배선 예제 제공. [제품 페이지의 개발 자료 안내](https://www.adafruit.com/product/4754)
- UART-RVC 모드는 자세 각도와 가속도 중심의 간단한 출력 모드. 필요한 모든 데이터를 같은 모드에서 제공하는지 별도 확인 필요.
- 막대 내부 공간, 전원과 충전 방식, 최종 무게 및 모드별 출력 주기는 미정 또는 미확인.

# 8 확인 범위와 미확인 사항

- 확인 범위: 공개 제품 페이지의 주요 사양, 공급 형태, 연결 조건과 개발 자료의 존재 및 조사 시점 표시 가격 대조.
- 출처 대조 한계: WT9011DCL의 배터리 지속시간 표기 차이, 공급 리비전과 모드별 세부 출력 조건 미확인. 이에 따라 원자료 대조 상태는 부분 확인으로 기록.
- 실물 미검증: 막대 체결, 조작감, 동작 중 자세 정확도, 무선 수신 지연과 누락, 게임 연동 및 장시간 운용.
- 제품별 적합성 순위와 적용 제품은 미정. 본 문서는 참고 자료이며 제품의 구매나 기획 적용 결정 기록으로 사용하지 않음.
