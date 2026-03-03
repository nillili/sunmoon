/**
 * views2d.js
 * Canvas 2D로 "지구에서 본 태양" / "지구에서 본 달" 렌더링
 */

const Views2D = (() => {

  // ── 지구에서 본 태양 ──────────────────────────────────
  function drawSunView(canvasId, astroData) {
    const canvas = document.getElementById(canvasId);
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // 배경 (하늘)
    const bgGrad = ctx.createRadialGradient(W/2, H/2, 0, W/2, H/2, W/2);
    bgGrad.addColorStop(0,   '#040d1c');
    bgGrad.addColorStop(1,   '#000510');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 황도 좌표계 (시청자 기준)
    const cx = W / 2;
    const cy = H / 2;

    const eclipse = astroData.eclipse;
    const isSolarEclipse = eclipse.solar > 0;

    // ── 태양 ──────────────────────────────────────────
    const sunR = H * 0.28;

    // 태양 코로나 (글로우)
    const glow = ctx.createRadialGradient(cx, cy, sunR * 0.8, cx, cy, sunR * 2.2);
    glow.addColorStop(0,   'rgba(255,220,80,0.5)');
    glow.addColorStop(0.4, 'rgba(255,160,30,0.2)');
    glow.addColorStop(1,   'rgba(255,80,10,0)');
    ctx.beginPath();
    ctx.arc(cx, cy, sunR * 2.2, 0, Math.PI*2);
    ctx.fillStyle = glow;
    ctx.fill();

    // 태양 본체 그라디언트
    const sunGrad = ctx.createRadialGradient(cx - sunR*0.3, cy - sunR*0.3, sunR*0.05, cx, cy, sunR);
    sunGrad.addColorStop(0,   '#fff8e0');
    sunGrad.addColorStop(0.3, '#ffe060');
    sunGrad.addColorStop(0.7, '#ffa020');
    sunGrad.addColorStop(1,   '#cc6000');
    ctx.beginPath();
    ctx.arc(cx, cy, sunR, 0, Math.PI*2);
    ctx.fillStyle = sunGrad;
    ctx.fill();

    // 태양 흑점 (장식용)
    drawSunspots(ctx, cx, cy, sunR);

    // ── 일식: 달이 태양을 가림 ──────────────────────────
    if (isSolarEclipse) {
      const moonR_vis = sunR * (astroData.moon2.angDiam / astroData.sun.angDiam);
      const intensity = eclipse.solar === 2 ? 1.0 : 0.6;

      // 달이 태양 중앙에 위치 (간략화)
      const moonOffX = cx;
      const moonOffY = cy;

      // 달 본체 (검은 원)
      ctx.beginPath();
      ctx.arc(moonOffX, moonOffY, moonR_vis * intensity * 1.02, 0, Math.PI*2);
      const moonGrad = ctx.createRadialGradient(moonOffX, moonOffY, 0, moonOffX, moonOffY, moonR_vis * intensity);
      moonGrad.addColorStop(0,   '#111');
      moonGrad.addColorStop(0.9, '#222');
      moonGrad.addColorStop(1,   '#444');
      ctx.fillStyle = moonGrad;
      ctx.fill();

      // 다이아몬드 링 효과 (개기일식)
      if (eclipse.solar === 2) {
        ctx.beginPath();
        ctx.arc(moonOffX, moonOffY, moonR_vis * 1.06, 0, Math.PI*2);
        ctx.strokeStyle = 'rgba(255,220,80,0.9)';
        ctx.lineWidth = 3;
        ctx.stroke();

        // 코로나 강조
        const coronaGrad = ctx.createRadialGradient(moonOffX, moonOffY, moonR_vis, moonOffX, moonOffY, moonR_vis * 3);
        coronaGrad.addColorStop(0,   'rgba(255,240,200,0.4)');
        coronaGrad.addColorStop(0.4, 'rgba(255,180,50,0.15)');
        coronaGrad.addColorStop(1,   'rgba(255,100,0,0)');
        ctx.beginPath();
        ctx.arc(moonOffX, moonOffY, moonR_vis * 3, 0, Math.PI*2);
        ctx.fillStyle = coronaGrad;
        ctx.fill();

        // "개기일식" 텍스트
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🌑 개기일식', cx, H - 20);
      } else {
        ctx.fillStyle = '#ffa040';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🌒 부분일식', cx, H - 20);
      }
    }

    // ── 각지름/거리 정보 오버레이 ──────────────────────
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = '#ffd060';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`지구↔태양: ${(astroData.earth.r_AU * 149.6).toFixed(2)}백만km`, 8, 14);
    ctx.textAlign = 'right';
    ctx.fillText(`각지름: ${astroData.sun.angDiam.toFixed(1)}′`, W - 8, 14);
  }

  function drawSunspots(ctx, cx, cy, R) {
    const spots = [
      { dx: -0.25, dy: 0.10, r: 0.055 },
      { dx:  0.20, dy: -0.15, r: 0.038 },
      { dx:  0.05, dy:  0.28, r: 0.032 },
      { dx: -0.15, dy: -0.22, r: 0.028 },
      { dx:  0.35, dy:  0.12, r: 0.025 },
    ];
    spots.forEach(s => {
      const x = cx + s.dx * R;
      const y = cy + s.dy * R;
      const r = s.r * R;
      const dist = Math.sqrt((x-cx)*(x-cx) + (y-cy)*(y-cy));
      if (dist + r > R) return;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(120,60,0,0.65)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.5, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(60,20,0,0.8)';
      ctx.fill();
    });
  }

  // ── 지구에서 본 달 ──────────────────────────────────
  function drawMoonView(canvasId, astroData) {
    const canvas = document.getElementById(canvasId);
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // 배경
    const bgGrad = ctx.createRadialGradient(W/2, H*0.3, 0, W/2, H/2, W/1.5);
    bgGrad.addColorStop(0,   '#070d18');
    bgGrad.addColorStop(1,   '#020408');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 별 배경
    drawStars(ctx, W, H);

    const cx = W / 2, cy = H / 2;
    const moonR = H * 0.28;

    const phase    = astroData.phase;
    const eclipse  = astroData.eclipse;
    const isLunarEclipse = eclipse.lunar > 0;

    // ── 달 본체 ──────────────────────────────────────
    // 달 색상 (월식 시 붉게)
    let moonColor1, moonColor2;
    if (isLunarEclipse) {
      if (eclipse.lunar === 3) {
        moonColor1 = '#cc3300';  // 개기월식: 블러드문
        moonColor2 = '#881100';
      } else {
        moonColor1 = '#aa5500';  // 부분월식
        moonColor2 = '#663300';
      }
    } else {
      moonColor1 = '#e8e8e0';
      moonColor2 = '#888880';
    }

    // 달 전체 원 (어두운 면)
    ctx.beginPath();
    ctx.arc(cx, cy, moonR, 0, Math.PI*2);
    ctx.fillStyle = '#1a1a20';
    ctx.fill();

    // 달 밝은 면 그라디언트
    const moonGrad = ctx.createRadialGradient(cx - moonR*0.15, cy - moonR*0.1, moonR*0.1, cx, cy, moonR);
    moonGrad.addColorStop(0,   moonColor1);
    moonGrad.addColorStop(0.6, moonColor2);
    moonGrad.addColorStop(1,   '#333');
    ctx.beginPath();
    ctx.arc(cx, cy, moonR, 0, Math.PI*2);
    ctx.fillStyle = moonGrad;
    ctx.fill();

    // 크레이터 (장식)
    drawCraters(ctx, cx, cy, moonR);

    // ── 위상 그림자 (terminator) ──────────────────────
    drawPhaseTerminator(ctx, cx, cy, moonR, phase);

    // ── 월식 효과 ──────────────────────────────────────
    if (isLunarEclipse) {
      // 붉은 그림자 오버레이
      const lunarGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, moonR * 1.3);
      lunarGrad.addColorStop(0,   `rgba(180,40,0,${eclipse.lunar === 3 ? 0.55 : 0.35})`);
      lunarGrad.addColorStop(0.7, `rgba(120,20,0,${eclipse.lunar === 3 ? 0.45 : 0.20})`);
      lunarGrad.addColorStop(1,   'rgba(80,10,0,0)');
      ctx.beginPath();
      ctx.arc(cx, cy, moonR * 1.3, 0, Math.PI*2);
      ctx.fillStyle = lunarGrad;
      ctx.fill();

      const labels = ['', '반영월식', '부분월식', '🔴 개기월식 (블러드문)'];
      ctx.fillStyle = eclipse.lunar === 3 ? '#ff6644' : '#ff9944';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labels[eclipse.lunar], cx, H - 20);
    }

    // ── 정보 오버레이 ──────────────────────────────────
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = '#c0d0e0';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`지구↔달: ${(astroData.moon.r_km / 1000).toFixed(0)}천km`, 8, 14);
    ctx.textAlign = 'right';
    ctx.fillText(`각지름: ${astroData.moon2.angDiam.toFixed(1)}′`, W - 8, 14);
  }

  // 위상 terminator
  function drawPhaseTerminator(ctx, cx, cy, R, phase) {
    const ill  = phase.illumination;
    const ang  = phase.synodicAngle;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R + 1, 0, Math.PI*2);
    ctx.clip();

    // 어두운 면의 비율에 따라 타원 terminator
    const isWaxing = ang < Math.PI;  // 상현(밝아지는 중)
    const termX = cx + (isWaxing ? -1 : 1) * R * Math.cos(Math.PI * ill);

    ctx.beginPath();
    // 반원 path: 어두운 쪽
    ctx.arc(cx, cy, R, -Math.PI/2, Math.PI/2, isWaxing);
    ctx.ellipse(termX, cy, Math.abs(termX - cx), R, 0, Math.PI/2, -Math.PI/2, !isWaxing);
    ctx.closePath();
    ctx.fillStyle = 'rgba(5,8,15,0.87)';
    ctx.fill();

    ctx.restore();
  }

  function drawCraters(ctx, cx, cy, R) {
    const craters = [
      { dx: -0.35, dy: -0.20, r: 0.09 },
      { dx:  0.30, dy:  0.25, r: 0.07 },
      { dx: -0.10, dy:  0.35, r: 0.06 },
      { dx:  0.18, dy: -0.30, r: 0.05 },
      { dx: -0.28, dy:  0.18, r: 0.045 },
      { dx:  0.42, dy: -0.08, r: 0.04 },
      { dx: -0.05, dy: -0.12, r: 0.035 },
    ];
    craters.forEach(c => {
      const x = cx + c.dx * R;
      const y = cy + c.dy * R;
      const r = c.r * R;
      const dist = Math.sqrt((x-cx)*(x-cx) + (y-cy)*(y-cy));
      if (dist + r > R * 0.95) return;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.strokeStyle = 'rgba(100,100,100,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.6, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(80,80,80,0.25)';
      ctx.fill();
    });
  }

  function drawStars(ctx, W, H) {
    ctx.save();
    // 미리 정해진 패턴으로 별 그리기
    const starSeed = 42;
    for (let i = 0; i < 60; i++) {
      const x = ((i * 137 + starSeed * 31) % W);
      const y = ((i * 89  + starSeed * 17) % H);
      const r = (i % 5 < 2) ? 1.2 : 0.7;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.fillStyle = `rgba(255,255,255,${0.3 + (i%4)*0.15})`;
      ctx.fill();
    }
    ctx.restore();
  }

  return { drawSunView, drawMoonView };
})();
