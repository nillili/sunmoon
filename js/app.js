/**
 * app.js
 * 메인 애플리케이션 진입점
 * 날짜 슬라이더, 자동재생, UI 업데이트 관리
 */

(function() {
  'use strict';

  // ── 상태 ──────────────────────────────────────────
  const state = {
    dayOfYear : 0,         // 0 ~ 364
    year      : 2024,
    isPlaying : false,
    speed     : 5,         // 일/초
    lastTime  : 0,
    accumDay  : 0,
  };

  // ── DOM 참조 ──────────────────────────────────────
  const elSlider      = document.getElementById('dateSlider');
  const elDateDisplay = document.getElementById('dateDisplay');
  const elDayOfYear   = document.getElementById('dayOfYear');
  const elSpeedSlider = document.getElementById('speedSlider');
  const elSpeedValue  = document.getElementById('speedValue');
  const elBtnPlay     = document.getElementById('btnAutoPlay');
  const elBtnReset    = document.getElementById('btnReset');
  const elBtnInfo     = document.getElementById('btnInfo');
  const elModal       = document.getElementById('infoModal');
  const elModalClose  = document.getElementById('modalClose');
  const elEclipseAlert= document.getElementById('eclipseAlert');

  // 태양 정보
  const elSunDist     = document.getElementById('sunDistance');
  const elSunEcLon    = document.getElementById('sunEclipticLon');
  const elSunAngDiam  = document.getElementById('sunAngDiam');
  const elSunTag      = document.getElementById('sunEclipseTag');

  // 달 정보
  const elMoonPhase   = document.getElementById('moonPhase');
  const elMoonDist    = document.getElementById('moonDistance');
  const elMoonIllum   = document.getElementById('moonIllum');
  const elMoonTag     = document.getElementById('moonEclipseTag');

  // ── 초기화 ────────────────────────────────────────
  function init() {
    // 오늘 날짜 기준으로 시작
    const today = new Date();
    state.year = today.getFullYear();
    const start = new Date(state.year, 0, 0);
    state.dayOfYear = Math.floor((today - start) / 86400000) - 1;
    state.dayOfYear = Math.max(0, Math.min(364, state.dayOfYear));
    elSlider.value = state.dayOfYear;

    // 3D 씬 초기화
    Scene3D.init('canvas3d');

    // 초기 렌더
    tick3D();

    // 렌더 루프 시작
    Scene3D.startRender(tick3D);

    // 이벤트 바인딩
    bindEvents();
  }

  // ── 매 프레임 업데이트 (3D + 2D) ──────────────────
  function tick3D() {
    const astro = Astronomy.compute(state.dayOfYear);
    Scene3D.update(astro);
  }

  // ── 날짜 변경 시 전체 UI 갱신 ──────────────────────
  function onDayChange(day) {
    state.dayOfYear = Math.max(0, Math.min(364, day));
    elSlider.value  = state.dayOfYear;

    const date = Astronomy.dayOfYearToDate(state.year, state.dayOfYear);
    elDateDisplay.textContent = Astronomy.formatDate(date);
    elDayOfYear.textContent   = `Day ${state.dayOfYear + 1} / 365`;

    const astro = Astronomy.compute(state.dayOfYear);

    // 2D 뷰 갱신
    Views2D.drawSunView('canvasSun', astro);
    Views2D.drawMoonView('canvasMoon', astro);

    // 정보 패널 갱신
    updateInfoPanel(astro);

    // 일식/월식 알림
    updateEclipseAlert(astro);
  }

  // ── 정보 패널 업데이트 ──────────────────────────────
  function updateInfoPanel(astro) {
    // 태양
    elSunDist.textContent   = `${(astro.earth.r_AU * 149.6).toFixed(2)} 백만 km`;
    const lon = ((astro.sun.eclipticLon % 360) + 360) % 360;
    elSunEcLon.textContent  = `${lon.toFixed(1)}°`;
    elSunAngDiam.textContent= `${astro.sun.angDiam.toFixed(2)}′ (호분)`;

    // 달
    elMoonPhase.textContent = astro.phase.name;
    elMoonDist.textContent  = `${(astro.moon.r_km / 1000).toFixed(0)} 천 km`;
    elMoonIllum.textContent = `${(astro.phase.illumination * 100).toFixed(1)}%`;

    // 일식 태그
    if (astro.eclipse.solar > 0) {
      elSunTag.classList.remove('hidden');
      elSunTag.textContent = astro.eclipse.solar === 2 ? '🌑 개기일식!' : '🌒 부분일식!';
    } else {
      elSunTag.classList.add('hidden');
    }

    // 월식 태그
    if (astro.eclipse.lunar > 0) {
      elMoonTag.classList.remove('hidden');
      const lunarLabels = ['', '🌙 반영월식!', '🌗 부분월식!', '🔴 개기월식!'];
      elMoonTag.textContent = lunarLabels[astro.eclipse.lunar];
    } else {
      elMoonTag.classList.add('hidden');
    }
  }

  // ── 일식/월식 알림 배너 ──────────────────────────────
  function updateEclipseAlert(astro) {
    const { solar, lunar } = astro.eclipse;
    if (solar > 0 || lunar > 0) {
      elEclipseAlert.classList.remove('hidden');
      if (solar === 2) elEclipseAlert.textContent = '🌑 개기일식 발생!';
      else if (solar === 1) elEclipseAlert.textContent = '🌒 부분일식 발생!';
      else if (lunar === 3) elEclipseAlert.textContent = '🔴 개기월식 (블러드문)!';
      else if (lunar === 2) elEclipseAlert.textContent = '🌗 부분월식 발생!';
      else elEclipseAlert.textContent = '🌙 반영월식 발생!';
    } else {
      elEclipseAlert.classList.add('hidden');
    }
  }

  // ── 자동 재생 ──────────────────────────────────────
  function startAutoPlay() {
    state.isPlaying = true;
    state.lastTime  = performance.now();
    elBtnPlay.textContent = '⏸ 일시정지';
    elBtnPlay.classList.add('active');
    requestAnimationFrame(autoPlayLoop);
  }

  function stopAutoPlay() {
    state.isPlaying = false;
    elBtnPlay.textContent = '▶ 재생';
    elBtnPlay.classList.remove('active');
  }

  function autoPlayLoop(now) {
    if (!state.isPlaying) return;
    const dt = (now - state.lastTime) / 1000;  // 초
    state.lastTime = now;
    state.accumDay += dt * state.speed;

    if (state.accumDay >= 1) {
      const addDays = Math.floor(state.accumDay);
      state.accumDay -= addDays;
      const newDay = (state.dayOfYear + addDays) % 365;
      onDayChange(newDay);
    }
    requestAnimationFrame(autoPlayLoop);
  }

  // ── 이벤트 바인딩 ──────────────────────────────────
  function bindEvents() {
    // 날짜 슬라이더
    elSlider.addEventListener('input', () => {
      onDayChange(parseInt(elSlider.value));
    });

    // 속도 슬라이더
    elSpeedSlider.addEventListener('input', () => {
      state.speed = parseInt(elSpeedSlider.value);
      elSpeedValue.textContent = `${state.speed}일/초`;
    });

    // 재생/정지
    elBtnPlay.addEventListener('click', () => {
      if (state.isPlaying) stopAutoPlay();
      else startAutoPlay();
    });

    // 오늘로 리셋
    elBtnReset.addEventListener('click', () => {
      const today = new Date();
      state.year = today.getFullYear();
      const start = new Date(state.year, 0, 0);
      const day = Math.floor((today - start) / 86400000) - 1;
      onDayChange(Math.max(0, Math.min(364, day)));
    });

    // 정보 모달
    elBtnInfo.addEventListener('click', () => {
      elModal.classList.remove('hidden');
    });
    elModalClose.addEventListener('click', () => {
      elModal.classList.add('hidden');
    });
    elModal.addEventListener('click', e => {
      if (e.target === elModal) elModal.classList.add('hidden');
    });

    // 키보드 단축키
    document.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'd') {
        onDayChange(state.dayOfYear + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a') {
        onDayChange(state.dayOfYear - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (state.isPlaying) stopAutoPlay(); else startAutoPlay();
      } else if (e.key === 'Escape') {
        elModal.classList.add('hidden');
        stopAutoPlay();
      }
    });
  }

  // ── 앱 시작 ──────────────────────────────────────
  window.addEventListener('DOMContentLoaded', init);

})();
