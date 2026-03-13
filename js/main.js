/**
 * main.js  –  태양·지구·달 3D 시뮬레이터
 * Three.js ESM + Canvas 2D
 */

import * as THREE from 'three';

// ═══════════════════════════════════════════════════
//  1. 천문학 계산 모듈
// ═══════════════════════════════════════════════════
const AU            = 149597870.7;
const EARTH_ORBIT_A = 1.0;
const EARTH_ORBIT_E = 0.0167;
const EARTH_PERIOD  = 365.25;
const MOON_ORBIT_A  = 384400;   // km
const MOON_ORBIT_E  = 0.0549;
const MOON_PERIOD   = 29.53059; // synodic days
const MOON_INCL     = 5.145 * Math.PI / 180;
const SUN_R         = 695700;   // km
const MOON_R        = 1737;     // km

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 50; i++) {
    const dE = (M - E + e * Math.sin(E)) / (1 - e * Math.cos(E));
    E += dE;
    if (Math.abs(dE) < 1e-9) break;
  }
  return E;
}

function trueAnomaly(E, e) {
  return 2 * Math.atan2(
    Math.sqrt(1 + e) * Math.sin(E / 2),
    Math.sqrt(1 - e) * Math.cos(E / 2)
  );
}

function computeAstro(dayOfYear) {
  const t = dayOfYear;

  // 지구 공전
  const earthM  = 2 * Math.PI * (t / EARTH_PERIOD);
  const earthE  = solveKepler(earthM, EARTH_ORBIT_E);
  const earthν  = trueAnomaly(earthE, EARTH_ORBIT_E);
  const earthR_AU = EARTH_ORBIT_A * (1 - EARTH_ORBIT_E * Math.cos(earthE));
  const earthR_km = earthR_AU * AU;
  const ex = earthR_AU * Math.cos(earthν);
  const ey = earthR_AU * Math.sin(earthν);

  // 달 공전 (지구 중심)
  const moonSynAngle = 2 * Math.PI * (t / MOON_PERIOD);
  const moonM  = moonSynAngle;
  const moonE  = solveKepler(moonM, MOON_ORBIT_E);
  const moonν  = trueAnomaly(moonE, MOON_ORBIT_E);
  const moonR  = MOON_ORBIT_A * (1 - MOON_ORBIT_E * Math.cos(moonE));
  const mxRaw  = moonR * Math.cos(moonν);
  const myRaw  = moonR * Math.sin(moonν);
  const mx = mxRaw;
  const my = myRaw * Math.cos(MOON_INCL);
  const mz = myRaw * Math.sin(MOON_INCL);

  // 위상
  const sunDirX = -ex, sunDirY = -ey;
  const moonDist = Math.sqrt(mx*mx + my*my + mz*mz);
  const sunDist2D = Math.sqrt(sunDirX*sunDirX + sunDirY*sunDirY);
  const dot = (mx*sunDirX + my*sunDirY) / (moonDist * sunDist2D);
  const phaseAngle = Math.acos(Math.max(-1, Math.min(1, dot)));
  const illumination = (1 - Math.cos(phaseAngle)) / 2;
  const synDeg = (moonSynAngle * 180 / Math.PI) % 360;
  const phaseName = getPhaseName(synDeg);

  // 각지름
  const sunAngDiam  = 2 * Math.atan(SUN_R / earthR_km) * 180 / Math.PI * 60;
  const moonAngDiam = 2 * Math.atan(MOON_R / moonR) * 180 / Math.PI * 60;

  // 황도 경도 (태양의 겉보기 위치)
  const sunEclipticLon = ((Math.atan2(-ey, -ex) * 180 / Math.PI) + 360) % 360;

  // 일식/월식
  const eclipse = detectEclipse(moonR, mx, my, mz, illumination);

  return {
    earth : { x: ex, y: ey, z: 0, r_AU: earthR_AU, r_km: earthR_km },
    moon  : { x: mx, y: my, z: mz, r_km: moonR },
    phase : { illumination, name: phaseName, angle: phaseAngle, synDeg },
    sun   : { eclipticLon: sunEclipticLon, angDiam: sunAngDiam, r_AU: earthR_AU },
    moon2 : { angDiam: moonAngDiam },
    eclipse,
  };
}

function getPhaseName(deg) {
  const d = ((deg % 360) + 360) % 360;
  if (d < 10 || d > 350) return '🌑 신월 (삭)';
  if (d < 80)            return '🌒 초승달';
  if (d < 100)           return '🌓 상현달 (반달)';
  if (d < 170)           return '🌔 상현 볼록달';
  if (d < 190)           return '🌕 보름달 (망)';
  if (d < 260)           return '🌖 하현 볼록달';
  if (d < 280)           return '🌗 하현달 (반달)';
  return                        '🌘 그믐달';
}

function detectEclipse(moonR_km, mx, my, mz, illumination) {
  const absZ = Math.abs(mz);
  const moonAngR = MOON_R;   // km
  // ─ 일식 (신월 근처, z 작을 때)
  let solar = 0;
  if (illumination < 0.07) {
    if (absZ < moonAngR * 2.5)       solar = 2;  // 개기
    else if (absZ < moonR_km * 0.02) solar = 1;  // 부분
  }
  // ─ 월식 (망 근처, z 작을 때)
  const EARTH_R = 6371;
  let lunar = 0;
  if (illumination > 0.93) {
    if      (absZ < EARTH_R * 0.27)  lunar = 3;  // 개기
    else if (absZ < EARTH_R * 1.1)   lunar = 2;  // 부분
    else if (absZ < EARTH_R * 2.8)   lunar = 1;  // 반영
  }
  return { solar, lunar };
}

function dayOfYearToDate(year, day) {
  const d = new Date(year, 0, 1);
  d.setDate(d.getDate() + day);
  return d;
}

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth()+1).padStart(2,'0');
  const d = String(date.getDate()).padStart(2,'0');
  const w = ['일','월','화','수','목','금','토'][date.getDay()];
  return `${y}-${m}-${d} (${w})`;
}


// ═══════════════════════════════════════════════════
//  2. Three.js 3D 씬
// ═══════════════════════════════════════════════════
const SUN_3D   = 0.48;   // 기존 0.24 × 2
const EARTH_3D = 0.24;   // 기존 태양 크기
const MOON_3D  = 0.068;  // 기존 지구 크기
const ORBIT_R  = 3.0;           // Earth orbit radius in 3D units
const MOON_OR  = 0.82;          // Moon orbit radius in 3D units

let renderer3d, scene3d, camera3d;
let earthMesh, moonMesh, sunMesh;
let moonOrbitPivot;
let shadowConeGroup;
let camSpherical = { theta: 0.4, phi: 1.0, r: 8.5 };  // 커진 천체들이 한 에 담기도록 주시와 거리 조절
let panOff = { x: 0 };
let isDrag = false, isRightDrag = false, prevMouse = { x:0, y:0 };

function init3D(canvasId) {
  const canvas = document.getElementById(canvasId);
  const W = canvas.parentElement.clientWidth  || 800;
  const H = Math.max(300, (canvas.parentElement.clientHeight || 600) - 142);

  renderer3d = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer3d.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer3d.setSize(W, H);
  renderer3d.shadowMap.enabled = true;

  scene3d = new THREE.Scene();
  scene3d.background = new THREE.Color(0x030508);

  camera3d = new THREE.PerspectiveCamera(45, W/H, 0.01, 200);
  setCamPos();

  // 조명 — 명암이 잘 보이도록 앰비언트를 낮추고 포인트 라이트 강화
  scene3d.add(new THREE.AmbientLight(0x0a1428, 0.25));  // 매우 어두운 앰비언트 (명암 대비 강조)
  const ptLight = new THREE.PointLight(0xfff5e0, 4.5, 150);  // 태양 광원 강화
  ptLight.castShadow = true;
  ptLight.shadow.mapSize.width  = 2048;
  ptLight.shadow.mapSize.height = 2048;
  scene3d.add(ptLight);

  // 별
  addStarfield3D();

  // 태양
  const sunGeo = new THREE.SphereGeometry(SUN_3D, 48, 48);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffd93d });
  sunMesh = new THREE.Mesh(sunGeo, sunMat);
  scene3d.add(sunMesh);
  addSunGlow3D();

  // 황도 디스크
  addEclipticDisc();

  // 지구 공전 궤도선
  scene3d.add(makeEllipseLine(ORBIT_R, ORBIT_R*(1-EARTH_ORBIT_E), 0, 0, 0x2244aa));

  // 지구 — 밝은 파란색, 명암 선명하게
  const earthGeo = new THREE.SphereGeometry(EARTH_3D, 48, 48);
  const earthMat = new THREE.MeshPhongMaterial({
    color:     0x1e90ff,   // 도저블루 (밝은 파란색)
    emissive:  0x000e2a,   // 어두운 면 베이스 (거의 흑청)
    specular:  0x88ccff,   // 빛 반사 하이라이트
    shininess: 60,         // 선명한 스펙큘러
  });
  earthMesh = new THREE.Mesh(earthGeo, earthMat);
  earthMesh.castShadow = true; earthMesh.receiveShadow = true;
  // 대기권 후광 (더 선명하게)
  const atmoMesh = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_3D*1.15, 48, 48),
    new THREE.MeshBasicMaterial({ color:0x55aaff, transparent:true, opacity:0.22, side:THREE.BackSide, depthWrite:false })
  );
  earthMesh.add(atmoMesh);
  // 극지방 흰 캡 (시각적 표현)
  const capMat = new THREE.MeshPhongMaterial({ color:0xeef6ff, emissive:0x112244, shininess:40, transparent:true, opacity:0.7 });
  const northCap = new THREE.Mesh(new THREE.SphereGeometry(EARTH_3D*0.38, 24, 12, 0, Math.PI*2, 0, 0.52), capMat);
  northCap.position.set(0, EARTH_3D*0.88, 0);
  earthMesh.add(northCap);
  const southCap = new THREE.Mesh(new THREE.SphereGeometry(EARTH_3D*0.32, 24, 12, 0, Math.PI*2, Math.PI-0.45, 0.45), capMat);
  southCap.position.set(0, -EARTH_3D*0.88, 0);
  earthMesh.add(southCap);
  scene3d.add(earthMesh);

  // 달 궤도 피벗 (지구 중심)
  moonOrbitPivot = new THREE.Group();
  scene3d.add(moonOrbitPivot);

  // 달 궤도선 (피벗에 추가)
  const moonOrbit = makeEllipseLine(MOON_OR, MOON_OR*(1-MOON_ORBIT_E), 0, MOON_INCL, 0x445566);
  moonOrbitPivot.add(moonOrbit);

  // 달 — 밝은 회색/짙은 회색, 명암 대비
  const moonGeo = new THREE.SphereGeometry(MOON_3D, 36, 36);
  const moonMat = new THREE.MeshPhongMaterial({
    color:     0xd0d0c8,   // 밝은 회색
    emissive:  0x080808,   // 어두운 면 (매우 짙은 회색)
    specular:  0x444444,   // 약한 반사
    shininess: 8,          // 거친 암석 표면
  });
  moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.castShadow = true; moonMesh.receiveShadow = true;
  scene3d.add(moonMesh);

  // 그림자 콘 그룹
  shadowConeGroup = new THREE.Group();
  scene3d.add(shadowConeGroup);

  // 이벤트
  setupMouseEvents3D(canvas);
  window.addEventListener('resize', onResize3D);
}

function addStarfield3D() {
  const N = 8000;
  const pos = new Float32Array(N*3);
  for (let i=0; i<N; i++) {
    pos[i*3]   = (Math.random()-0.5)*180;
    pos[i*3+1] = (Math.random()-0.5)*180;
    pos[i*3+2] = (Math.random()-0.5)*180;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  const mat = new THREE.PointsMaterial({ color:0xffffff, size:0.055, transparent:true, opacity:0.75 });
  scene3d.add(new THREE.Points(geo,mat));
}

function addSunGlow3D() {
  // 태양 크기가 커졌으므로 글로우 레이어도 비례 유지 (SUN_3D 기준 배율)
  [[1.32,0xffee55,0.24],[1.65,0xff8800,0.12],[2.1,0xff4400,0.055],[2.8,0xff2200,0.025]].forEach(([r,c,o])=>{
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(SUN_3D*r,32,32),
      new THREE.MeshBasicMaterial({ color:c, transparent:true, opacity:o, side:THREE.BackSide, depthWrite:false })
    );
    scene3d.add(m);
  });
}

function addEclipticDisc() {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.001, ORBIT_R*1.22, 96),
    new THREE.MeshBasicMaterial({ color:0x182840, transparent:true, opacity:0.28, side:THREE.DoubleSide, depthWrite:false })
  );
  ring.rotation.x = Math.PI/2;
  scene3d.add(ring);
  // 방사선
  for (let i=0;i<12;i++) {
    const a = (i/12)*Math.PI*2;
    const pts = [new THREE.Vector3(0,0,0), new THREE.Vector3(Math.cos(a)*ORBIT_R*1.22,0,Math.sin(a)*ORBIT_R*1.22)];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    scene3d.add(new THREE.Line(geo, new THREE.LineBasicMaterial({color:0x1a2840,transparent:true,opacity:0.35})));
  }
}

function makeEllipseLine(a, b, xOff, incl, color) {
  const N=256, pts=[];
  for (let i=0;i<=N;i++) {
    const ang=(i/N)*Math.PI*2;
    const x=a*Math.cos(ang)+xOff, z0=b*Math.sin(ang);
    pts.push(new THREE.Vector3(x, z0*Math.sin(incl), z0*Math.cos(incl)));
  }
  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({color,transparent:true,opacity:0.5})
  );
}

function update3D(astro) {
  const e = astro.earth, m = astro.moon;

  // 지구 위치
  const ex = e.x * ORBIT_R,  ez = e.y * ORBIT_R;
  earthMesh.position.set(ex, 0, ez);
  earthMesh.rotation.y += 0.004;

  // 달 위치 (지구 중심 상대)
  const sc = MOON_OR / MOON_ORBIT_A;
  const mx = ex + m.x*sc, my = m.z*sc, mz = ez + m.y*sc;
  moonMesh.position.set(mx, my, mz);

  // 달 궤도선 피벗 이동
  moonOrbitPivot.position.set(ex, 0, ez);

  // 달 색상 (월식)
  const { solar, lunar } = astro.eclipse;
  if (lunar===3)      { moonMesh.material.color.setHex(0xcc3300); moonMesh.material.emissive.setHex(0x220000); moonMesh.material.specular.setHex(0x441100); }
  else if (lunar>0)   { moonMesh.material.color.setHex(0x997755); moonMesh.material.emissive.setHex(0x221100); moonMesh.material.specular.setHex(0x332200); }
  else                { moonMesh.material.color.setHex(0xd0d0c8); moonMesh.material.emissive.setHex(0x080808); moonMesh.material.specular.setHex(0x444444); }

  // 그림자 콘
  updateShadowCones3D(new THREE.Vector3(ex,0,ez), new THREE.Vector3(mx,my,mz), astro.eclipse);

  // 태양 맥동
  const pulse = 1 + 0.02*Math.sin(Date.now()*0.002);
  sunMesh.scale.setScalar(pulse);
}

function updateShadowCones3D(ep, mp, eclipse) {
  while(shadowConeGroup.children.length) shadowConeGroup.remove(shadowConeGroup.children[0]);

  if (eclipse.solar > 0) {
    const dir = new THREE.Vector3().subVectors(ep, mp).normalize();
    const len = mp.distanceTo(ep)*0.55;
    const cGeo = new THREE.ConeGeometry(EARTH_3D*0.55, len, 16, 1, true);
    const cMat = new THREE.MeshBasicMaterial({
      color: eclipse.solar===2 ? 0xff2200 : 0xff7700,
      transparent:true, opacity:0.18, side:THREE.DoubleSide, depthWrite:false
    });
    const cone = new THREE.Mesh(cGeo, cMat);
    cone.position.copy(mp).add(dir.clone().multiplyScalar(len*0.5));
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), dir);
    shadowConeGroup.add(cone);
  }

  if (eclipse.lunar > 0) {
    const dir = new THREE.Vector3().subVectors(mp, ep).normalize();
    const len = ep.distanceTo(mp)*0.7;
    const colors=[0,0xffaa00,0xff6600,0xcc2200];
    const cGeo = new THREE.ConeGeometry(EARTH_3D*0.85, len, 16, 1, true);
    const cMat = new THREE.MeshBasicMaterial({
      color: colors[eclipse.lunar],
      transparent:true, opacity:0.20, side:THREE.DoubleSide, depthWrite:false
    });
    const cone = new THREE.Mesh(cGeo, cMat);
    cone.position.copy(ep).add(dir.clone().multiplyScalar(len*0.5));
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), dir);
    shadowConeGroup.add(cone);
  }
}

function setCamPos() {
  const { theta, phi, r } = camSpherical;
  camera3d.position.set(
    r*Math.sin(phi)*Math.sin(theta) + panOff.x,
    r*Math.cos(phi),
    r*Math.sin(phi)*Math.cos(theta)
  );
  camera3d.lookAt(panOff.x, 0, 0);
}

function setupMouseEvents3D(canvas) {
  canvas.addEventListener('mousedown', e => {
    isDrag=true; isRightDrag=(e.button===2);
    prevMouse={x:e.clientX,y:e.clientY};
  });
  canvas.addEventListener('contextmenu', e=>e.preventDefault());
  window.addEventListener('mousemove', e => {
    if (!isDrag) return;
    const dx=e.clientX-prevMouse.x, dy=e.clientY-prevMouse.y;
    prevMouse={x:e.clientX,y:e.clientY};
    if (isRightDrag) { panOff.x -= dx*0.008; }
    else {
      camSpherical.theta -= dx*0.011;
      camSpherical.phi = Math.max(0.12, Math.min(Math.PI*0.9, camSpherical.phi - dy*0.011));
    }
    setCamPos();
  });
  window.addEventListener('mouseup', ()=>{ isDrag=false; });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    camSpherical.r = Math.max(2.0, Math.min(22, camSpherical.r + e.deltaY*0.007));
    setCamPos();
  }, {passive:false});

  // 터치
  let lastPinch=0;
  canvas.addEventListener('touchstart', e=>{
    if(e.touches.length===1){ isDrag=true; prevMouse={x:e.touches[0].clientX,y:e.touches[0].clientY}; }
    else if(e.touches.length===2){
      const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
      lastPinch=d;
    }
  },{passive:true});
  canvas.addEventListener('touchmove', e=>{
    e.preventDefault();
    if(e.touches.length===1 && isDrag){
      const dx=e.touches[0].clientX-prevMouse.x, dy=e.touches[0].clientY-prevMouse.y;
      prevMouse={x:e.touches[0].clientX,y:e.touches[0].clientY};
      camSpherical.theta-=dx*0.013;
      camSpherical.phi=Math.max(0.12,Math.min(Math.PI*0.9,camSpherical.phi-dy*0.013));
      setCamPos();
    } else if(e.touches.length===2){
      const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
      camSpherical.r=Math.max(2.0,Math.min(22,camSpherical.r-(d-lastPinch)*0.008));
      lastPinch=d; setCamPos();
    }
  },{passive:false});
  canvas.addEventListener('touchend',()=>{ isDrag=false; },{passive:true});
}

function onResize3D() {
  const canvas = renderer3d.domElement;
  const W = canvas.parentElement.clientWidth||1;
  const H = Math.max(200,(canvas.parentElement.clientHeight||400)-142);
  renderer3d.setSize(W,H);
  camera3d.aspect=W/H;
  camera3d.updateProjectionMatrix();
}

function render3D() { renderer3d.render(scene3d, camera3d); }


// ═══════════════════════════════════════════════════
//  3. 2D Canvas 뷰 (태양 / 달)
// ═══════════════════════════════════════════════════
function drawSunView(canvasId, astro) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W=canvas.width, H=canvas.height, cx=W/2, cy=H/2;
  ctx.clearRect(0,0,W,H);

  // 배경
  const bg=ctx.createRadialGradient(cx,cy,0,cx,cy,W/1.6);
  bg.addColorStop(0,'#060e1f'); bg.addColorStop(1,'#010307');
  ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);

  const eclipse=astro.eclipse;
  const sunR=H*0.275;

  // 코로나 글로우
  const glow=ctx.createRadialGradient(cx,cy,sunR*0.8,cx,cy,sunR*2.3);
  glow.addColorStop(0,'rgba(255,210,80,0.48)');
  glow.addColorStop(0.45,'rgba(255,150,20,0.18)');
  glow.addColorStop(1,'rgba(255,60,0,0)');
  ctx.beginPath(); ctx.arc(cx,cy,sunR*2.3,0,Math.PI*2);
  ctx.fillStyle=glow; ctx.fill();

  // 태양 본체
  const sg=ctx.createRadialGradient(cx-sunR*0.28,cy-sunR*0.28,sunR*0.05,cx,cy,sunR);
  sg.addColorStop(0,'#fff8e8'); sg.addColorStop(0.3,'#ffe060');
  sg.addColorStop(0.75,'#ff9b1a'); sg.addColorStop(1,'#c85000');
  ctx.beginPath(); ctx.arc(cx,cy,sunR,0,Math.PI*2);
  ctx.fillStyle=sg; ctx.fill();

  // 흑점
  [[-.25,.10,.055],[.20,-.15,.038],[.05,.28,.032],[-.15,-.22,.028],[.35,.12,.025]].forEach(([dx,dy,r])=>{
    const x=cx+dx*sunR,y=cy+dy*sunR,rd=r*sunR;
    if(Math.hypot(x-cx,y-cy)+rd>sunR) return;
    ctx.beginPath(); ctx.arc(x,y,rd,0,Math.PI*2);
    ctx.fillStyle='rgba(110,50,0,0.62)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x,y,rd*0.5,0,Math.PI*2);
    ctx.fillStyle='rgba(50,15,0,0.78)'; ctx.fill();
  });

  // ── 일식 처리 ──
  if (eclipse.solar>0) {
    const ratio = astro.moon2.angDiam / astro.sun.angDiam;
    const mR = sunR * ratio * (eclipse.solar===2 ? 1.01 : 0.65);

    // 달 원
    ctx.beginPath(); ctx.arc(cx,cy,mR,0,Math.PI*2);
    const mg=ctx.createRadialGradient(cx,cy,0,cx,cy,mR);
    mg.addColorStop(0,'#0d0d0f'); mg.addColorStop(1,'#202028');
    ctx.fillStyle=mg; ctx.fill();

    if (eclipse.solar===2) {
      // 다이아몬드 링
      ctx.beginPath(); ctx.arc(cx,cy,mR*1.07,0,Math.PI*2);
      ctx.strokeStyle='rgba(255,230,100,0.95)'; ctx.lineWidth=2.5; ctx.stroke();
      // 추가 코로나
      const ec=ctx.createRadialGradient(cx,cy,mR,cx,cy,mR*3.2);
      ec.addColorStop(0,'rgba(255,240,200,0.45)');
      ec.addColorStop(0.5,'rgba(255,180,50,0.15)');
      ec.addColorStop(1,'rgba(0,0,0,0)');
      ctx.beginPath(); ctx.arc(cx,cy,mR*3.2,0,Math.PI*2);
      ctx.fillStyle=ec; ctx.fill();
    }
    ctx.fillStyle = eclipse.solar===2 ? '#fff' : '#ffc060';
    ctx.font='bold 14px sans-serif'; ctx.textAlign='center';
    ctx.fillText(eclipse.solar===2 ? '🌑 개기일식':'🌒 부분일식', cx, H-18);
  }

  // 상단 정보바
  ctx.fillStyle='rgba(0,0,0,0.48)'; ctx.fillRect(0,0,W,22);
  ctx.fillStyle='#ffda60'; ctx.font='11px monospace'; ctx.textAlign='left';
  ctx.fillText(`지구↔태양: ${(astro.earth.r_AU*149.6).toFixed(2)} 백만km`, 8, 14);
  ctx.textAlign='right';
  ctx.fillText(`각지름: ${astro.sun.angDiam.toFixed(1)}′`, W-8, 14);
}

function drawMoonView(canvasId, astro) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W=canvas.width, H=canvas.height, cx=W/2, cy=H/2;
  ctx.clearRect(0,0,W,H);

  // 배경
  const bg=ctx.createRadialGradient(cx,cy*0.7,0,cx,cy,W/1.5);
  bg.addColorStop(0,'#06101e'); bg.addColorStop(1,'#010306');
  ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);

  // 별
  for(let i=0;i<60;i++){
    const sx=((i*137+421)%W), sy=((i*89+173)%H);
    ctx.beginPath(); ctx.arc(sx,sy,(i%5<2)?1.1:0.65,0,Math.PI*2);
    ctx.fillStyle=`rgba(255,255,255,${0.3+(i%4)*0.14})`; ctx.fill();
  }

  const moonR=H*0.275;
  const { solar, lunar }=astro.eclipse;
  const ill=astro.phase.illumination;
  const synDeg=astro.phase.synDeg;

  // 달 밝기/색상
  let c1,c2;
  if (lunar===3) { c1='#cc3300'; c2='#881100'; }
  else if (lunar>0){ c1='#aa5500'; c2='#663300'; }
  else { c1='#dcdcd5'; c2='#7a7a74'; }

  // 달 어두운 면
  ctx.beginPath(); ctx.arc(cx,cy,moonR,0,Math.PI*2);
  ctx.fillStyle='#13131a'; ctx.fill();

  // 달 밝은 면
  const mg=ctx.createRadialGradient(cx-moonR*0.15,cy-moonR*0.1,moonR*0.08,cx,cy,moonR);
  mg.addColorStop(0,c1); mg.addColorStop(0.65,c2); mg.addColorStop(1,'#2a2a30');
  ctx.beginPath(); ctx.arc(cx,cy,moonR,0,Math.PI*2);
  ctx.fillStyle=mg; ctx.fill();

  // 크레이터
  [[-.34,-.20,.09],[.29,.24,.072],[-.10,.34,.062],[.18,-.30,.052],[-.27,.17,.045],[.42,-.07,.040],[-.05,-.12,.035]].forEach(([dx,dy,r])=>{
    const x=cx+dx*moonR,y=cy+dy*moonR,rd=r*moonR;
    if(Math.hypot(x-cx,y-cy)+rd>moonR*0.94) return;
    ctx.beginPath(); ctx.arc(x,y,rd,0,Math.PI*2);
    ctx.strokeStyle='rgba(90,90,90,0.32)'; ctx.lineWidth=1; ctx.stroke();
    ctx.beginPath(); ctx.arc(x,y,rd*0.55,0,Math.PI*2);
    ctx.fillStyle='rgba(70,70,70,0.22)'; ctx.fill();
  });

  // ── 위상 terminator ──
  ctx.save();
  ctx.beginPath(); ctx.arc(cx,cy,moonR+1,0,Math.PI*2); ctx.clip();
  const isWaxing = synDeg < 180;
  // terminator X 위치: ill=0→달 완전히 어두움, ill=1→완전히 밝음
  const termX = cx + (isWaxing ? -1 : 1) * moonR * Math.cos(Math.PI * ill);
  ctx.beginPath();
  ctx.arc(cx,cy,moonR,-Math.PI/2,Math.PI/2, isWaxing);
  ctx.ellipse(termX,cy,Math.max(0.1,Math.abs(termX-cx)),moonR,0,Math.PI/2,-Math.PI/2,!isWaxing);
  ctx.closePath();
  ctx.fillStyle='rgba(4,7,14,0.88)'; ctx.fill();
  ctx.restore();

  // 월식 오버레이
  if (lunar>0) {
    const ov=ctx.createRadialGradient(cx,cy,0,cx,cy,moonR*1.3);
    ov.addColorStop(0,`rgba(170,35,0,${lunar===3?0.58:0.38})`);
    ov.addColorStop(0.75,`rgba(110,18,0,${lunar===3?0.45:0.22})`);
    ov.addColorStop(1,'rgba(70,10,0,0)');
    ctx.beginPath(); ctx.arc(cx,cy,moonR*1.3,0,Math.PI*2);
    ctx.fillStyle=ov; ctx.fill();

    const lbl=['','🌙 반영월식','🌗 부분월식','🔴 개기월식 (블러드문)'];
    ctx.fillStyle=lunar===3?'#ff7755':'#ffaa55';
    ctx.font='bold 13px sans-serif'; ctx.textAlign='center';
    ctx.fillText(lbl[lunar], cx, H-18);
  }

  // 정보바
  ctx.fillStyle='rgba(0,0,0,0.48)'; ctx.fillRect(0,0,W,22);
  ctx.fillStyle='#b8ccde'; ctx.font='11px monospace'; ctx.textAlign='left';
  ctx.fillText(`지구↔달: ${(astro.moon.r_km/1000).toFixed(0)}천km`, 8, 14);
  ctx.textAlign='right';
  ctx.fillText(`각지름: ${astro.moon2.angDiam.toFixed(1)}′`, W-8, 14);
}


// ═══════════════════════════════════════════════════
//  4. 앱 메인
// ═══════════════════════════════════════════════════
const appState = {
  dayOfYear : 0,
  year      : 2024,
  isPlaying : false,
  speed     : 5,
  lastRAF   : 0,
  accumDay  : 0,
  rafId     : null,
};

function initApp() {
  // 오늘 날짜로 초기화
  const today = new Date();
  appState.year = today.getFullYear();
  const start = new Date(appState.year, 0, 0);
  const doy = Math.floor((today-start)/86400000)-1;
  appState.dayOfYear = Math.max(0, Math.min(364, doy));

  // 3D 씬
  init3D('canvas3d');

  // 초기 날짜 업데이트
  onDayChange(appState.dayOfYear);

  // 메인 루프
  appState.rafId = requestAnimationFrame(mainLoop);

  // UI 이벤트
  bindUI();
}

let loopFrame = 0;
function mainLoop(now) {
  appState.rafId = requestAnimationFrame(mainLoop);

  // 3D 업데이트 (매프레임)
  const astro = computeAstro(appState.dayOfYear);
  update3D(astro);
  render3D();

  // 자동재생
  if (appState.isPlaying) {
    const dt = Math.min((now - appState.lastRAF)/1000, 0.1);
    appState.accumDay += dt * appState.speed;
    if (appState.accumDay >= 1) {
      const add = Math.floor(appState.accumDay);
      appState.accumDay -= add;
      const newDay = (appState.dayOfYear + add) % 365;
      onDayChange(newDay);
    }
  }
  appState.lastRAF = now;
}

function onDayChange(day) {
  appState.dayOfYear = Math.max(0, Math.min(364, day));

  // 슬라이더 동기
  const slider = document.getElementById('dateSlider');
  if (slider) slider.value = appState.dayOfYear;

  // 날짜 표시
  const date = dayOfYearToDate(appState.year, appState.dayOfYear);
  const elDate = document.getElementById('dateDisplay');
  const elDoy  = document.getElementById('dayOfYear');
  if (elDate) elDate.textContent = formatDate(date);
  if (elDoy)  elDoy.textContent  = `Day ${appState.dayOfYear+1} / 365`;

  const astro = computeAstro(appState.dayOfYear);

  // 2D 뷰
  drawSunView('canvasSun', astro);
  drawMoonView('canvasMoon', astro);

  // 정보 패널
  updateInfoUI(astro);
  updateEclipseUI(astro);
}

function updateInfoUI(a) {
  setText('sunDistance',   `${(a.earth.r_AU*149.6).toFixed(2)} 백만 km`);
  setText('sunEclipticLon',`${a.sun.eclipticLon.toFixed(1)}°`);
  setText('sunAngDiam',    `${a.sun.angDiam.toFixed(2)}′`);
  setText('moonPhase',      a.phase.name);
  setText('moonDistance',  `${(a.moon.r_km/1000).toFixed(0)} 천 km`);
  setText('moonIllum',     `${(a.phase.illumination*100).toFixed(1)}%`);

  const sunTag  = document.getElementById('sunEclipseTag');
  const moonTag = document.getElementById('moonEclipseTag');
  if (a.eclipse.solar>0) {
    sunTag.classList.remove('hidden');
    sunTag.textContent = a.eclipse.solar===2 ? '🌑 개기일식!' : '🌒 부분일식!';
  } else sunTag.classList.add('hidden');

  if (a.eclipse.lunar>0) {
    moonTag.classList.remove('hidden');
    moonTag.textContent = ['','🌙 반영월식!','🌗 부분월식!','🔴 개기월식!'][a.eclipse.lunar];
  } else moonTag.classList.add('hidden');
}

function updateEclipseUI(a) {
  const el = document.getElementById('eclipseAlert');
  if (!el) return;
  const { solar, lunar } = a.eclipse;
  if (solar>0||lunar>0) {
    el.classList.remove('hidden');
    if (solar===2)      el.textContent='🌑 개기일식 발생!';
    else if (solar===1) el.textContent='🌒 부분일식 발생!';
    else if (lunar===3) el.textContent='🔴 개기월식 (블러드문)!';
    else if (lunar===2) el.textContent='🌗 부분월식 발생!';
    else                el.textContent='🌙 반영월식 발생!';
  } else el.classList.add('hidden');
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function bindUI() {
  // 날짜 슬라이더
  const slider = document.getElementById('dateSlider');
  slider?.addEventListener('input', ()=> onDayChange(parseInt(slider.value)));

  // 속도
  const spSlider = document.getElementById('speedSlider');
  const spVal    = document.getElementById('speedValue');
  spSlider?.addEventListener('input', ()=>{
    appState.speed = parseInt(spSlider.value);
    if(spVal) spVal.textContent = `${appState.speed}일/초`;
  });

  // 재생/정지
  const btnPlay = document.getElementById('btnAutoPlay');
  btnPlay?.addEventListener('click', ()=>{
    appState.isPlaying = !appState.isPlaying;
    appState.accumDay = 0;
    appState.lastRAF  = performance.now();
    if (appState.isPlaying) {
      btnPlay.textContent='⏸ 일시정지'; btnPlay.classList.add('active');
    } else {
      btnPlay.textContent='▶ 재생'; btnPlay.classList.remove('active');
    }
  });

  // 오늘로
  document.getElementById('btnReset')?.addEventListener('click', ()=>{
    const today=new Date();
    appState.year=today.getFullYear();
    const start=new Date(appState.year,0,0);
    onDayChange(Math.max(0,Math.min(364,Math.floor((today-start)/86400000)-1)));
  });

  // 모달
  document.getElementById('btnInfo')?.addEventListener('click', ()=>{
    document.getElementById('infoModal')?.classList.remove('hidden');
  });
  document.getElementById('modalClose')?.addEventListener('click', ()=>{
    document.getElementById('infoModal')?.classList.add('hidden');
  });
  document.getElementById('infoModal')?.addEventListener('click', e=>{
    if(e.target.id==='infoModal') e.target.classList.add('hidden');
  });

  // 키보드
  document.addEventListener('keydown', e=>{
    if (e.key==='ArrowRight'||e.key==='d') onDayChange(appState.dayOfYear+1);
    else if (e.key==='ArrowLeft'||e.key==='a') onDayChange(appState.dayOfYear-1);
    else if (e.key==='ArrowUp'||e.key==='w') onDayChange(appState.dayOfYear+7);
    else if (e.key==='ArrowDown'||e.key==='s') onDayChange(appState.dayOfYear-7);
    else if (e.key===' ') {
      e.preventDefault();
      document.getElementById('btnAutoPlay')?.click();
    } else if (e.key==='Escape') {
      document.getElementById('infoModal')?.classList.add('hidden');
    }
  });
}

// 시작
window.addEventListener('DOMContentLoaded', initApp);
