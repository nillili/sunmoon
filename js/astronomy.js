/**
 * astronomy.js
 * 천문학 계산 모듈
 * 지구-태양 거리, 달 위치, 위상, 일식/월식 판별
 */

const Astronomy = (() => {

  // ── 상수 ──────────────────────────────────────────
  const AU      = 149597870.7;  // km
  const EARTH_R = 6371;         // km
  const MOON_R  = 1737;         // km
  const SUN_R   = 695700;       // km

  const EARTH_ORBIT_A   = 1.0;         // AU (장반경)
  const EARTH_ORBIT_E   = 0.0167;      // 이심률
  const EARTH_PERIOD    = 365.25;      // days

  const MOON_ORBIT_A    = 384400;      // km
  const MOON_ORBIT_E    = 0.0549;
  const MOON_PERIOD     = 29.53059;    // synodic (days)
  const MOON_INCL       = 5.145 * Math.PI / 180;  // rad

  // 황도 경사
  const ECLIPTIC_INCL   = 23.439 * Math.PI / 180;

  // ── 케플러 방정식 풀기 (E - e*sin(E) = M) ──────────
  function solveKepler(M, e, tol = 1e-9) {
    let E = M;
    for (let i = 0; i < 100; i++) {
      const dE = (M - E + e * Math.sin(E)) / (1 - e * Math.cos(E));
      E += dE;
      if (Math.abs(dE) < tol) break;
    }
    return E;
  }

  /**
   * 주어진 날(dayOfYear, 0-based)에 대한 천체 위치 계산
   * @param {number} dayOfYear  0 ~ 364
   * @param {number} year       연도 (기준 표시용)
   * @returns {object}          모든 위치/상태 정보
   */
  function compute(dayOfYear) {
    const t = dayOfYear;  // 경과 일수

    // ── 지구 공전 (태양 중심) ──────────────────────────
    const earthM = 2 * Math.PI * (t / EARTH_PERIOD);      // 평균 근점이각
    const earthE = solveKepler(earthM, EARTH_ORBIT_E);
    const earthTrueAnom = 2 * Math.atan2(
      Math.sqrt(1 + EARTH_ORBIT_E) * Math.sin(earthE / 2),
      Math.sqrt(1 - EARTH_ORBIT_E) * Math.cos(earthE / 2)
    );
    const earthR_AU = EARTH_ORBIT_A * (1 - EARTH_ORBIT_E * Math.cos(earthE));
    const earthR_km = earthR_AU * AU;

    // 황도면 기준 지구 위치 (태양 = 원점)
    const earthX = earthR_AU * Math.cos(earthTrueAnom);
    const earthY = earthR_AU * Math.sin(earthTrueAnom);

    // ── 달 공전 (지구 중심) ──────────────────────────────
    // 삭망월 기준 위상각
    const moonSynodicAngle = 2 * Math.PI * (t / MOON_PERIOD);
    const moonM  = moonSynodicAngle;
    const moonE  = solveKepler(moonM, MOON_ORBIT_E);
    const moonTrueAnom = 2 * Math.atan2(
      Math.sqrt(1 + MOON_ORBIT_E) * Math.sin(moonE / 2),
      Math.sqrt(1 - MOON_ORBIT_E) * Math.cos(moonE / 2)
    );
    const moonR = MOON_ORBIT_A * (1 - MOON_ORBIT_E * Math.cos(moonE));  // km

    // 달의 궤도 기울기를 반영한 3D 위치 (지구 중심)
    // 승교점 경도는 천천히 변하지만 교육용이므로 단순화
    const moonOrbitalAngle = moonTrueAnom;
    const moonX_ec = moonR * Math.cos(moonOrbitalAngle);
    const moonY_ec = moonR * Math.sin(moonOrbitalAngle);
    const moonZ_ec = 0;  // 황도면 기준

    // 궤도 기울기 적용 (x축 중심 회전)
    const moonX = moonX_ec;
    const moonY = moonY_ec * Math.cos(MOON_INCL);
    const moonZ = moonY_ec * Math.sin(MOON_INCL);

    // ── 위상각 계산 ──────────────────────────────────────
    // 태양-달-지구 각도 (지구 중심에서 본 태양과 달 사이 각도)
    // 태양 방향 = -지구 방향 (태양이 원점이므로 지구-태양 벡터 = (−earthX, −earthY))
    const sunDirX = -earthX;  // 지구에서 본 태양 방향 (정규화 전)
    const sunDirY = -earthY;

    const moonDist = Math.sqrt(moonX*moonX + moonY*moonY + moonZ*moonZ);
    const sunDist3D = Math.sqrt(sunDirX*sunDirX + sunDirY*sunDirY);

    // 위상각 (태양-지구-달 각도)
    const dotProduct = (moonX * sunDirX + moonY * sunDirY) / (moonDist * sunDist3D);
    const phaseAngle = Math.acos(Math.max(-1, Math.min(1, dotProduct)));

    // 조명 비율 (0~1, 0=신월, 1=보름)
    const illumination = (1 - Math.cos(phaseAngle)) / 2;

    // 위상 이름
    const phaseName = getPhaseName(illumination, moonSynodicAngle % (2*Math.PI));

    // ── 황도 경도 (태양의 시황경) ────────────────────────
    // 지구에서 본 태양의 황도 경도
    const sunEclipticLon = Math.atan2(-earthY, -earthX) * 180 / Math.PI;

    // ── 일식/월식 판별 ──────────────────────────────────
    const eclipseState = detectEclipse(
      earthR_km,
      moonR,
      moonX, moonY, moonZ,
      illumination
    );

    // ── 각지름 ──────────────────────────────────────────
    const sunAngDiam   = 2 * Math.atan(SUN_R / earthR_km) * 180 / Math.PI * 60;   // arcmin
    const moonAngDiam  = 2 * Math.atan(MOON_R / moonR) * 180 / Math.PI * 60;      // arcmin

    return {
      // 지구 위치 (태양 원점, AU)
      earth: { x: earthX, y: earthY, z: 0, r_AU: earthR_AU, r_km: earthR_km },
      // 달 위치 (지구 원점, km)
      moon:  { x: moonX, y: moonY, z: moonZ, r_km: moonR },
      // 위상
      phase: { illumination, name: phaseName, angle: phaseAngle, synodicAngle: moonSynodicAngle % (2*Math.PI) },
      // 황도
      sun: { eclipticLon: sunEclipticLon, angDiam: sunAngDiam, r_AU: earthR_AU },
      moon2: { angDiam: moonAngDiam },
      // 일식/월식
      eclipse: eclipseState,
    };
  }

  /**
   * 일식/월식 감지
   * eclipse.solar  = 0(없음) 1(부분일식) 2(개기/금환일식)
   * eclipse.lunar  = 0(없음) 1(반영월식) 2(부분월식) 3(개기월식)
   */
  function detectEclipse(earthR_km, moonR_km, mx, my, mz, illumination) {
    // 달의 지구 중심 벡터
    const moonDist = Math.sqrt(mx*mx + my*my + mz*mz);

    // 지구-달 궤도면 z 성분 (황도면 이탈)
    // 일식: 달이 태양-지구 선상에 가까울 때 (신월 근처) + z 작을 때
    // 월식: 달이 태양-지구 반대쪽일 때 (망 근처) + z 작을 때

    const absZ = Math.abs(mz);

    // 일식: 신월 근처 (illumination < 0.05) + z < threshold
    const solarThreshold = moonR_km * 3;   // km
    let solarEclipse = 0;
    if (illumination < 0.08 && absZ < solarThreshold * 2) {
      // 지구에서 본 달과 태양의 겹침 정도 계산
      // 달 중심이 태양 방향(x>0 또는 어떤 방향)에 얼마나 가까운가
      // 단순화: 위상각으로 판별
      solarEclipse = (absZ < solarThreshold) ? 2 : 1;
    }

    // 월식: 망 근처 (illumination > 0.92) + z < threshold
    const lunarThreshold = EARTH_R * 2.5;  // km, 지구 반경의 2.5배
    const EARTH_R_local = 6371;
    let lunarEclipse = 0;
    if (illumination > 0.92 && absZ < lunarThreshold * 2) {
      if (absZ < EARTH_R_local * 0.27) {
        lunarEclipse = 3; // 개기월식
      } else if (absZ < lunarThreshold) {
        lunarEclipse = 2; // 부분월식
      } else {
        lunarEclipse = 1; // 반영월식
      }
    }

    return { solar: solarEclipse, lunar: lunarEclipse };
  }

  function getPhaseName(illumination, synodicAngle) {
    const deg = synodicAngle * 180 / Math.PI;
    if (deg < 10 || deg > 350)   return '🌑 신월 (삭)';
    if (deg < 80)                 return '🌒 초승달';
    if (deg < 100)                return '🌓 상현달 (반달)';
    if (deg < 170)                return '🌔 상현 볼록달';
    if (deg < 190)                return '🌕 보름달 (망)';
    if (deg < 260)                return '🌖 하현 볼록달';
    if (deg < 280)                return '🌗 하현달 (반달)';
    return                               '🌘 그믐달';
  }

  // ── 날짜 유틸 ──────────────────────────────────────
  function dayOfYearToDate(year, dayOfYear) {
    const d = new Date(year, 0, 1);
    d.setDate(d.getDate() + dayOfYear);
    return d;
  }

  function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const weekNames = ['일','월','화','수','목','금','토'];
    const w = weekNames[date.getDay()];
    return `${y}-${m}-${d} (${w})`;
  }

  return { compute, dayOfYearToDate, formatDate, AU, MOON_ORBIT_A };
})();
