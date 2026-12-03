---
title: "Beona Unity 클라이언트 분석"
type: synthesis
created: "2026-12-02"
updated: "2026-12-02"
status: review
sources:
  - "06_Client/Beona/ProjectSettings 및 Packages/manifest.json"
  - "06_Client/Beona/Assets/Scenes/KioskScene.unity 및 Assets/Beona/beona.fbx.meta"
  - "06_Client/Beona/Assets/Scripts/Kiosk/*.cs 및 Assets/StreamingAssets/kiosk-settings.json"
  - "06_Client/Beona/Assets/Editor/KioskSceneBuilder.cs 및 OpenVrNativeBuildProcessor.cs"
  - "06_Client/Beona/KIOSK_SETUP.md 및 Docs/VIVE_TRACKER_INTEGRATION.md"
  - "06_Client/Beona/Logs/toss-drift-validate.log 및 toss-drift-final-build.log"
---

# 1 분석 결과

- 현재 Beona는 실제 막대에 부착한 VIVE Tracker의 위치와 회전을 읽어, 화면에서 버나 한 개를 돌리고 띄우고 받아내는 Windows 세로형 키오스크 프로젝트임. 장비 보정, 회전과 균형, 공중 물리, 자동 복귀가 한 장면에 연결됨. 근거는 `Assets/Scenes/KioskScene.unity`의 `KioskSystem` 및 `Beona`와 `Assets/Scripts/Kiosk`의 실행 스크립트임.
- 현재 화면에는 트래커와 보정 상태, 버나 상태와 분당 회전수(RPM, Revolutions Per Minute), 보정과 다시 올리기 버튼이 있음. 빌드 장면과 연결된 스크립트 검토 범위에서 사위 선택, 단계 진행, 점수, 보상은 확인되지 않음. `ProjectSettings/EditorBuildSettings.asset`, `KioskController.cs`의 `OnGUI`, `BeonaDiscController.cs`의 상태 목록과 갱신 함수.
- 분석 대상은 사용자 지정 원본 `D:\Sangyeon\02_Task\2026\03_KOCCA\30_무형문화유산\06_Client\Beona`임. 아래 경로는 해당 폴더 기준이며, 각 스크립트의 파일명은 표에 기재한 디렉터리를 기준으로 찾을 수 있음.

# 2 프로젝트 구성과 입력 흐름

## 2.1 장면과 핵심 파일

| 위치 | 확인 내용 |
|---|---|
| `ProjectSettings/ProjectVersion.txt`, `ProjectSettings/EditorBuildSettings.asset` | Unity `2022.3.62f3`. 활성 빌드 장면은 `Assets/Scenes/KioskScene.unity` 한 개. `SampleScene.unity`는 빌드 목록에 없음. |
| `Packages/manifest.json`, `Assets/XR/XRGeneralSettingsPerBuildTarget.asset` | Unity XR Management `4.7.0`, 로컬 OpenVR `1.2.1`. 빌드 설정이 가리키는 XR 설정 자산의 플랫폼 목록은 비어 있으며, 장면의 카메라 `Target Eye`는 `None`으로 설정됨. |
| `Assets/Scenes/KioskScene.unity`, `Assets/Beona/beona.fbx.meta` | 기본 화면은 1080 × 1920. 보정 거치대, 가상 막대와 막대 끝, 바닥, 카메라와 조명으로 구성. 버나의 `beonaGFX`가 FBX 모델의 메시를 참조하며, 상위 `Beona` 오브젝트에 강체와 충돌체를 두고 상위 메시 렌더러는 비활성화됨. |
| `Assets/Scripts/Kiosk` | `OpenVrTrackerSource.cs`는 장비 연결 및 포즈 입력, `TrackerCalibration.cs`는 기준 자세 보정 및 가상 막대 갱신, `BeonaDiscController.cs`는 버나 판정 및 물리 처리, `KioskController.cs`는 화면과 운영 입력, `KioskSettingsFile.cs`는 설정 읽기 담당. |
| `Assets/Editor`, `Assets/StreamingAssets/kiosk-settings.json` | 에디터에서 장면 생성 및 참조 검증 가능. Windows 64비트 빌드 후 OpenVR 네이티브 라이브러리를 복사하며, 추적 배율과 자동 복귀 시간은 게임 실행 중에도 다시 읽을 수 있음. |

## 2.2 트래커와 보정

1. 설치 문서의 현장 구성은 VIVE Tracker 2.0과 전용 USB 동글, 베이스 스테이션, 세로형 모니터, SteamVR가 설치된 Windows PC임. 짧은 실제 막대의 손잡이에 트래커를 고정하고 SteamVR부터 실행하도록 안내함. 헤드셋 없이 런타임이 유지되지 않을 때의 설정도 안내함. `KIOSK_SETUP.md`의 장비와 실행 순서.
2. 앱은 OpenVR을 `VRApplication_Background`로 열어 `GenericTracker`의 위치와 회전을 읽음. 저장 장면의 시리얼 입력란은 비어 있어 코드가 처음 발견한 `GenericTracker`를 선택함. 값을 입력한 경우 시리얼을 대조함. 런타임 연결 실패 시 2초 간격으로 재시도하며 F5로 수동 재연결 가능. `OpenVrTrackerSource.cs`의 `TryInitialize`, `FindTracker`, `Reconnect`와 `KioskScene.unity`의 트래커 컴포넌트.
3. 실제 막대를 거치대 기준 자세에 두고 보정하면 원시 위치, 장면 기준 위치와 회전 오프셋을 트래커 시리얼별로 Unity `PlayerPrefs`에 저장함. 유효한 포즈와 저장된 보정이 있으면 가상 막대를 표시하고 움직임을 보간함. 추적이 끊기면 가상 막대를 숨김. `TrackerCalibration.cs`의 `Calibrate`, `LoadCalibration`, `SaveCalibration`, `LateUpdate`.
4. 현재 JSON의 위치 배율은 좌우 2배, 상하 2배, 앞뒤 1배이며 좌우 위치, 좌우 기울기, 앞뒤 기울기 반전이 켜져 있음. 게임 중 F9로 추적 설정과 자동 복귀 설정을 함께 다시 읽음. `kiosk-settings.json`의 `tracking`과 `gameplay`, `TrackerCalibration.cs`의 `MapPositionForViewer`, `MirrorRotationForViewer`, `KioskController.cs`의 `ReloadSettings`.

# 3 버나 동작과 운영

## 3.1 회전과 공중 판정

| 동작 | 현재 구현 | 근거 `BeonaDiscController.cs` |
|---|---|---|
| 막대 위에서 시작 | 초기 90 RPM, 최대 240 RPM. 버나 면에 평행한 막대 끝의 움직임이 회전 속도를 높이고 감속량은 계속 적용됨. 빠른 회전에서는 수평을 유지하는 효과가 커지고, 느려지면 흔들림이 커짐. | `ResetDisc`, `LateUpdate`, `UpdateGyroscopicNormal`, `GetRenderedDiscNormal` |
| 막대에서 이탈 | 회전이 15 RPM 미만인 상태가 1.2초를 넘거나, 막대 축과 버나 면의 수직 방향 사이 각도가 62도를 초과한 상태가 0.18초를 넘으면 이탈. 위로 빠르게 올렸다 감속하거나 막대를 급하게 내리는 동작도 이탈을 유발함. | `LateUpdate`, `ShouldReleaseFromVerticalMotion` |
| 공중 이동과 받기 | 이탈하면 Unity 강체 물리로 전환. 위로 띄울 때 앞뒤 속도는 12%, 좌우 속도는 55%를 전달함. 이탈 후 0.2초부터 버나 밑면 중심과 막대 끝의 거리 0.28 Unity 단위 이내, 상대 수직 이동, 기울기와 상대 속도를 함께 검사해 받기를 판정함. | `ReleaseDisc`, `TryCatchDisc` |
| 낙하와 자동 복귀 | 바닥 `Floor`와 충돌하거나 버나 높이가 장면 좌표 Y=-0.8 이하이면 즉시 초기화함. 공중에 5초간 머물러도 복귀하며, JSON에서 시간을 0으로 설정하면 공중 시간 제한만 꺼짐. | `FixedUpdate`, `OnCollisionEnter`, `ReloadExternalSettings`와 `kiosk-settings.json` |

## 3.2 운영 입력과 빌드

- 운영 패널의 `막대 위치 보정` 또는 C로 보정하며, 보정에 성공하면 버나 초기화가 함께 호출됨. `버나 다시 올리기` 또는 R로 수동 초기화, F5로 실제 트래커 재연결, F9로 설정 재적용, Esc로 앱 종료. `KioskController.cs`의 `Update`, `OnGUI`, `Calibrate`.
- 저장 장면에서 에디터 시뮬레이션은 기본 활성화됨. 방향키는 좌우 및 상하 이동, Page Up과 Page Down은 앞뒤 이동, Q와 E는 좌우 기울기, Z와 X는 앞뒤 기울기임. `OpenVrTrackerSource.cs`의 `UpdateEditorSimulation`과 `KioskScene.unity`의 `simulateInEditor`.
- Windows 64비트 빌드 후처리는 OpenVR 패키지에서 `openvr_api.dll`을 가져와 `<앱 이름>_Data/Plugins/x86_64`에 복사함. 설정 파일은 `<앱 이름>_Data/StreamingAssets/kiosk-settings.json`에 위치함. `OpenVrNativeBuildProcessor.cs`의 `CopyNativeLibrary`, `KioskSettingsFile.cs`의 `GetSettingsPath`, `Docs/VIVE_TRACKER_INTEGRATION.md`의 Windows 빌드 절.

# 4 발견 사항과 확인 범위

## 4.1 발견 사항

- 장면 재생성 시 모델 연결이 사라질 수 있음. 저장 장면은 `beonaGFX`에 FBX 메시를 연결하지만, `CaveSampler/Build Kiosk Scene`은 빈 장면에서 기본 원기둥과 회전 표식으로 버나를 새로 만들고 같은 장면 경로에 저장함. 현재 FBX 연결을 재생성 코드에서 찾을 수 없음. `KioskScene.unity`의 `Beona`, `beonaGFX`와 `KioskSceneBuilder.cs`의 `Build`.
- 위로 띄우는 판정에 이전 움직임이 남을 가능성 있음. 코드에서 막대 끝의 최고 상향 속도는 막대 위에 있는 동안 누적되며 버나를 초기화하거나 받아낼 때 0으로 돌아감. 앞선 동작이 속도 기준을 넘긴 뒤 다른 동작에서 감속 조건을 충족하는 경우의 오판정 가능성은 실기기 확인 대상임. `BeonaDiscController.cs`의 `LateUpdate`, `ShouldReleaseFromVerticalMotion`, `ResetDisc`, `TryCatchDisc`.
- 설치 문서의 위치 배율 예시에는 공중 자동 복귀 시간이 빠져 있음. 실제 JSON의 `gameplay.autoResetDelaySeconds` 및 F9의 적용 범위까지 함께 열람해야 현장 설정 전체를 파악할 수 있음. `KIOSK_SETUP.md`의 현장 위치 배율 설정, `kiosk-settings.json`, `KioskController.cs`의 `ReloadSettings`.

## 4.2 검증 범위

- 이번 검토는 소스 코드, 장면의 직렬화된 참조, 빌드 및 XR 설정, JSON, 설치 문서와 기존 빌드 로그의 정적 대조임. 트래커 입력에서 가상 막대와 버나로 이어지는 참조, 시리얼 기본값, 장면 모델 연결, 자동 복귀 설정의 사용 위치를 확인함.
- 2026-11-24 기존 로그에서 장면 검증 통과, Windows 빌드 성공 및 후처리 시 OpenVR 라이브러리가 이미 최신 상태라는 기록을 확인함. 로그의 빌드 출력 경로는 제공 프로젝트 폴더 밖이며, 이번 검토에서 배포 실행 파일 실물과 현재 소스의 일치 여부는 미확인. `Logs/toss-drift-validate.log`의 `Kiosk scene validation passed`, `Logs/toss-drift-final-build.log`의 `Build Finished, Result: Success`.
- Unity 재빌드와 플레이 모드 실행, 실제 트래커 연결 및 끊김 복구, 현장 보정 정확도, 화면 표시와 띄우기 및 받기 체감은 이번 검토에서 미확인.
- 관련 검토 자료는 [프로토타입 실행과 검증](<프로토타입 - 버나잡이 한 판/프로토타입 실행과 검증.md>)에서 확인 가능함. 해당 기록은 위키의 로컬 HTML 구현에 관한 자료임.
