/**
 * scene3d.js
 * Three.js 기반 3D 태양계 뷰
 * 태양, 지구, 달, 궤도선, 그림자 콘 시각화
 */

const Scene3D = (() => {

  let renderer, scene, camera, animId;
  let sunMesh, earthMesh, moonMesh, earthOrbitLine, moonOrbitLine;
  let sunGlow, earthAtmo;
  let shadowCone;          // 일식/월식 그림자 시각화
  let labelGroup;
  let isDragging = false, prevMouse = {x:0, y:0};
  let spherical = { theta: 0.3, phi: Math.PI/2.8, radius: 6 };
  let isRightDrag = false;
  let panOffset = {x: 0, y: 0};

  // 3D 씬 비례 스케일
  const SUN_SCALE    = 0.25;   // Three.js 단위
  const EARTH_SCALE  = 0.07;
  const MOON_SCALE   = 0.03;
  const ORBIT_SCALE  = 3.0;    // 지구 공전 반경 (AU→Three.js 단위)
  const MOON_SCALE3D = 0.8;    // 달 궤도 (km→Three.js 단위, 상대)

  function init(canvasId) {
    const canvas = document.getElementById(canvasId);
    const W = canvas.parentElement.clientWidth;
    const H = canvas.parentElement.clientHeight - 140; // 날짜 컨트롤 높이 제외

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(W, H);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020408);

    // ── 카메라 ──────────────────────────────────────
    camera = new THREE.PerspectiveCamera(45, W / H, 0.01, 200);
    updateCameraPosition();

    // ── 별 배경 ──────────────────────────────────────
    addStarfield();

    // ── 조명 ──────────────────────────────────────────
    const ambient = new THREE.AmbientLight(0x111122, 0.4);
    scene.add(ambient);

    const sunLight = new THREE.PointLight(0xfff5e0, 2.5, 100);
    sunLight.position.set(0, 0, 0);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    scene.add(sunLight);

    // ── 태양 ──────────────────────────────────────────
    const sunGeo = new THREE.SphereGeometry(SUN_SCALE, 32, 32);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffd700 });
    sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(0, 0, 0);
    scene.add(sunMesh);

    // 태양 코로나/글로우 효과
    addSunGlow();

    // ── 태양 좌표 라벨 헬퍼 (원형 링) ──────────────────
    const sunRing = new THREE.Mesh(
      new THREE.RingGeometry(SUN_SCALE + 0.02, SUN_SCALE + 0.04, 64),
      new THREE.MeshBasicMaterial({ color: 0xffd700, side: THREE.DoubleSide, transparent: true, opacity: 0.3 })
    );
    sunRing.rotation.x = Math.PI / 2;
    scene.add(sunRing);

    // ── 지구 공전 궤도 ──────────────────────────────────
    earthOrbitLine = createOrbitEllipse(ORBIT_SCALE, ORBIT_SCALE * (1 - 0.0167), 0x3366aa, 0, 0);
    scene.add(earthOrbitLine);

    // ── 지구 ──────────────────────────────────────────
    const earthGeo = new THREE.SphereGeometry(EARTH_SCALE, 32, 32);
    const earthMat = new THREE.MeshPhongMaterial({
      color: 0x2266cc,
      emissive: 0x001133,
      shininess: 30,
    });
    earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.castShadow = true;
    earthMesh.receiveShadow = true;
    scene.add(earthMesh);

    // 지구 대기 효과
    addEarthAtmosphere();

    // ── 달 공전 궤도 (지구 중심 상대) ──────────────────
    moonOrbitLine = createOrbitEllipse(
      MOON_SCALE3D, MOON_SCALE3D * (1 - 0.0549),
      0x667788, 0, 5.145 * Math.PI / 180
    );
    scene.add(moonOrbitLine);

    // ── 달 ──────────────────────────────────────────
    const moonGeo = new THREE.SphereGeometry(MOON_SCALE, 24, 24);
    const moonMat = new THREE.MeshPhongMaterial({
      color: 0xaaaaaa,
      emissive: 0x111111,
      shininess: 5,
    });
    moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.castShadow = true;
    moonMesh.receiveShadow = true;
    scene.add(moonMesh);

    // ── 그림자 표시 그룹 ──────────────────────────────
    shadowCone = new THREE.Group();
    scene.add(shadowCone);

    // ── 황도면 그리드 ──────────────────────────────────
    addEclipticGrid();

    // ── 라벨 그룹 ──────────────────────────────────────
    labelGroup = new THREE.Group();
    scene.add(labelGroup);

    // ── 마우스 이벤트 ──────────────────────────────────
    setupMouseEvents(canvas);

    // ── 리사이즈 ──────────────────────────────────────
    window.addEventListener('resize', onResize);

    return { renderer, scene, camera };
  }

  // ── 별 배경 ──────────────────────────────────────────
  function addStarfield() {
    const positions = new Float32Array(8000 * 3);
    for (let i = 0; i < 8000; i++) {
      positions[i*3]   = (Math.random() - 0.5) * 160;
      positions[i*3+1] = (Math.random() - 0.5) * 160;
      positions[i*3+2] = (Math.random() - 0.5) * 160;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.8 });
    scene.add(new THREE.Points(geo, mat));
  }

  // ── 태양 글로우 ──────────────────────────────────────
  function addSunGlow() {
    const layers = [
      { r: SUN_SCALE * 1.35, color: 0xffdd44, opacity: 0.25 },
      { r: SUN_SCALE * 1.65, color: 0xff8800, opacity: 0.12 },
      { r: SUN_SCALE * 2.10, color: 0xff4400, opacity: 0.06 },
    ];
    layers.forEach(({ r, color, opacity }) => {
      const g = new THREE.SphereGeometry(r, 32, 32);
      const m = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, side: THREE.BackSide, depthWrite: false
      });
      scene.add(new THREE.Mesh(g, m));
    });
  }

  // ── 지구 대기권 ──────────────────────────────────────
  function addEarthAtmosphere() {
    const atmoGeo = new THREE.SphereGeometry(EARTH_SCALE * 1.18, 32, 32);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: 0x4499ff,
      transparent: true, opacity: 0.15,
      side: THREE.BackSide, depthWrite: false
    });
    earthAtmo = new THREE.Mesh(atmoGeo, atmoMat);
    earthMesh.add(earthAtmo);
  }

  // ── 황도면 그리드 ──────────────────────────────────────
  function addEclipticGrid() {
    const geo = new THREE.CircleGeometry(ORBIT_SCALE * 1.2, 128);
    geo.vertices = undefined;  // BufferGeometry 방식
    const mat = new THREE.MeshBasicMaterial({
      color: 0x1a2a4a,
      transparent: true, opacity: 0.3,
      side: THREE.DoubleSide, depthWrite: false
    });
    const disc = new THREE.Mesh(
      new THREE.RingGeometry(0.001, ORBIT_SCALE * 1.2, 128),
      mat
    );
    disc.rotation.x = Math.PI / 2;
    scene.add(disc);

    // 방사형 선
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const pts = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(angle) * ORBIT_SCALE * 1.2, 0, Math.sin(angle) * ORBIT_SCALE * 1.2)
      ];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({ color: 0x1a2a4a, transparent: true, opacity: 0.4 });
      scene.add(new THREE.Line(lineGeo, lineMat));
    }
  }

  // ── 타원 궤도선 ──────────────────────────────────────
  function createOrbitEllipse(a, b, color, xOffset, inclination) {
    const N = 256;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const angle = (i / N) * Math.PI * 2;
      const x = a * Math.cos(angle) + xOffset;
      const z = b * Math.sin(angle);
      const y = z * Math.sin(inclination);
      const zz = z * Math.cos(inclination);
      pts.push(new THREE.Vector3(x, y, zz));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.5 });
    return new THREE.Line(geo, mat);
  }

  // ── 그림자 콘 (교육용) ──────────────────────────────
  function updateShadowCones(earthPos, moonPos3D, eclipseState) {
    // 기존 그림자 제거
    while (shadowCone.children.length > 0) {
      shadowCone.remove(shadowCone.children[0]);
    }

    // 일식 그림자 (달→지구 방향)
    if (eclipseState && eclipseState.solar > 0) {
      const dir = new THREE.Vector3().subVectors(earthPos, moonPos3D).normalize();
      const len = moonPos3D.distanceTo(earthPos);
      const coneGeo = new THREE.ConeGeometry(EARTH_SCALE * 0.5, len * 0.5, 16, 1, true);
      const coneMat = new THREE.MeshBasicMaterial({
        color: eclipseState.solar === 2 ? 0xff2200 : 0xff6600,
        transparent: true, opacity: 0.18,
        side: THREE.DoubleSide, depthWrite: false
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);

      // 위치: 달과 지구 중간
      const mid = new THREE.Vector3().addVectors(moonPos3D, earthPos).multiplyScalar(0.5);
      coneMesh.position.copy(mid);
      coneMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      shadowCone.add(coneMesh);
    }

    // 월식 그림자 (지구→달 방향)
    if (eclipseState && eclipseState.lunar > 0) {
      const dir = new THREE.Vector3().subVectors(moonPos3D, earthPos).normalize();
      const len = earthPos.distanceTo(moonPos3D);
      const coneGeo = new THREE.ConeGeometry(EARTH_SCALE * 0.8, len * 0.7, 16, 1, true);
      const colors = [0, 0xffaa00, 0xff6600, 0xcc2200];
      const coneMat = new THREE.MeshBasicMaterial({
        color: colors[eclipseState.lunar],
        transparent: true, opacity: 0.20,
        side: THREE.DoubleSide, depthWrite: false
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      const mid = new THREE.Vector3().addVectors(earthPos, moonPos3D).multiplyScalar(0.5);
      coneMesh.position.copy(mid);
      coneMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      shadowCone.add(coneMesh);
    }
  }

  // ── 씬 업데이트 ──────────────────────────────────────
  function update(astroData) {
    const e = astroData.earth;
    const m = astroData.moon;

    // 지구 위치 (Three.js 좌표: x/z = 황도면, y = 위아래)
    const ex = e.x * ORBIT_SCALE;
    const ez = e.y * ORBIT_SCALE;
    earthMesh.position.set(ex, 0, ez);

    // 달 궤도 기준점 업데이트 (지구 중심 상대)
    const moonScale3d = MOON_SCALE3D / 384400;  // km → Three.js 단위
    const mx = ex + m.x * moonScale3d;
    const my = m.z * moonScale3d;               // z(기울기)→ y(Three.js)
    const mz = ez + m.y * moonScale3d;
    moonMesh.position.set(mx, my, mz);

    // 달 궤도선 위치를 지구에 따라 이동
    moonOrbitLine.position.set(ex, 0, ez);

    // 지구 자전 (교육적 표현)
    earthMesh.rotation.y += 0.005;

    // 그림자 콘 업데이트
    const earthPos3D = new THREE.Vector3(ex, 0, ez);
    const moonPos3D  = new THREE.Vector3(mx, my, mz);
    updateShadowCones(earthPos3D, moonPos3D, astroData.eclipse);

    // 달 색상 변경 (월식)
    if (astroData.eclipse.lunar === 3) {
      moonMesh.material.color.setHex(0xcc4400);
      moonMesh.material.emissive.setHex(0x330000);
    } else if (astroData.eclipse.lunar > 0) {
      moonMesh.material.color.setHex(0x886644);
      moonMesh.material.emissive.setHex(0x221100);
    } else {
      moonMesh.material.color.setHex(0xaaaaaa);
      moonMesh.material.emissive.setHex(0x111111);
    }

    // 태양 글로우 맥동
    sunMesh.scale.setScalar(1 + 0.02 * Math.sin(Date.now() * 0.002));
  }

  // ── 렌더링 루프 ──────────────────────────────────────
  function startRender(updateCb) {
    function loop() {
      animId = requestAnimationFrame(loop);
      updateCb();
      renderer.render(scene, camera);
    }
    loop();
  }

  function stopRender() {
    if (animId) cancelAnimationFrame(animId);
  }

  // ── 카메라 위치 ──────────────────────────────────────
  function updateCameraPosition() {
    const { theta, phi, radius } = spherical;
    camera.position.set(
      radius * Math.sin(phi) * Math.sin(theta) + panOffset.x,
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.cos(theta)
    );
    camera.lookAt(panOffset.x, 0, 0);
  }

  // ── 마우스 이벤트 ──────────────────────────────────
  function setupMouseEvents(canvas) {
    canvas.addEventListener('mousedown', e => {
      isDragging = true;
      isRightDrag = (e.button === 2);
      prevMouse = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    window.addEventListener('mousemove', e => {
      if (!isDragging) return;
      const dx = e.clientX - prevMouse.x;
      const dy = e.clientY - prevMouse.y;
      prevMouse = { x: e.clientX, y: e.clientY };

      if (isRightDrag) {
        // 패닝
        panOffset.x -= dx * 0.01;
      } else {
        // 회전
        spherical.theta -= dx * 0.012;
        spherical.phi   = Math.max(0.15, Math.min(Math.PI * 0.92, spherical.phi - dy * 0.012));
      }
      updateCameraPosition();
    });

    window.addEventListener('mouseup', () => { isDragging = false; });

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      spherical.radius = Math.max(1.5, Math.min(18, spherical.radius + e.deltaY * 0.008));
      updateCameraPosition();
    }, { passive: false });

    // 터치 지원
    let lastTouchDist = 0;
    canvas.addEventListener('touchstart', e => {
      if (e.touches.length === 1) {
        isDragging = true;
        isRightDrag = false;
        prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      } else if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        lastTouchDist = Math.sqrt(dx*dx + dy*dy);
      }
    });
    canvas.addEventListener('touchmove', e => {
      e.preventDefault();
      if (e.touches.length === 1 && isDragging) {
        const dx = e.touches[0].clientX - prevMouse.x;
        const dy = e.touches[0].clientY - prevMouse.y;
        prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        spherical.theta -= dx * 0.015;
        spherical.phi = Math.max(0.15, Math.min(Math.PI * 0.92, spherical.phi - dy * 0.015));
        updateCameraPosition();
      } else if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.sqrt(dx*dx + dy*dy);
        spherical.radius = Math.max(1.5, Math.min(18, spherical.radius - (dist - lastTouchDist) * 0.01));
        lastTouchDist = dist;
        updateCameraPosition();
      }
    }, { passive: false });
    canvas.addEventListener('touchend', () => { isDragging = false; });
  }

  // ── 리사이즈 ──────────────────────────────────────
  function onResize() {
    const canvas = renderer.domElement;
    const W = canvas.parentElement.clientWidth;
    const H = canvas.parentElement.clientHeight - 140;
    if (W <= 0 || H <= 0) return;
    renderer.setSize(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }

  return { init, update, startRender, stopRender };
})();
