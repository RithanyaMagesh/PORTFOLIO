(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) =>
    s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Split text into word units (keeping emojis glued to their words) ---------- */
  function words(el) {
    const groups = [];
    const items = [];

    const addToGroup = (group, node, isIcon = false) => {
      node.classList.add('w');
      group.push(node);
      items.push({ el: node, isIcon, index: items.length });
    };

    const walk = (node, activeGroup) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(part));
              return;
            }
            const span = document.createElement('span');
            span.textContent = part;
            frag.appendChild(span);
            if (activeGroup) {
              addToGroup(activeGroup, span, false);
            } else {
              const g = [];
              addToGroup(g, span, false);
              groups.push(g);
            }
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1 && child.classList.contains('nw')) {
          // Keep everything inside .nw on one line and revealed together as one step,
          // while still letting .ic float/fade independently during the dark dissolve.
          const g = [];
          walk(child, g);
          if (g.length) groups.push(g);
        } else if (child.nodeType === 1 && child.tagName === 'EM') {
          walk(child, activeGroup);
        } else if (child.nodeType === 1) {
          const isIcon = child.classList.contains('ic');
          if (activeGroup) {
            addToGroup(activeGroup, child, isIcon);
          } else {
            const g = [];
            addToGroup(g, child, isIcon);
            groups.push(g);
          }
        }
      });
    };

    walk(el, null);
    return { groups, items };
  }

  /* ---------- Section 1: Opening zoom + About bio ---------- */
  const sec = $('zoom');
  const zoomStick = sec.querySelector('.stick');
  const box = $('box');
  const bob = $('bob');
  const scr = $('scr');
  const mini = $('mini');
  const full = $('full');
  const bio = $('bio');
  const topBar = $('top');
  const intro = $('intro');
  const hint = $('hint');
  const cursor = $('cur');
  const avatar3d = $('avatar3d');

  const avatarImg = $('avatarImg');
  const bioData = words(bio);
  const bioGroups = bioData.groups;
  const bioItems = bioData.items;
  const lead = 4;
  bioGroups.forEach((group, gi) => {
    if (gi < lead) group.forEach((el) => el.classList.add('on'));
  });

  // Render the same bio preview inside the pink laptop screen
  mini.innerHTML = `<p class="bio">${bio.innerHTML}</p>`;

  let base = { W: 1, H: 1, bl: 0, bt: 0, sw: 1, sh: 1, cx: 0, cy: 0, ox: 0, oy: 0 };
  let lastZoomProgress = 0;

  function layout() {
    const W = zoomStick.clientWidth || innerWidth;
    const H = zoomStick.clientHeight || innerHeight;
    const ar = 864 / 1152;
    const h = Math.min(H * 0.9, (W / ar) * 0.98);
    const w = h * ar;
    const bl = (W - w) / 2;
    const bt = H - h;

    box.style.width = `${w}px`;
    box.style.height = `${h}px`;

    const sw = w * 0.4375;
    const sh = h * 0.1719;
    const sx = bl + w * 0.2801;
    const sy = bt + h * 0.71875;

    base = {
      W,
      H,
      bl,
      bt,
      sw,
      sh,
      cx: sx + sw / 2,
      cy: sy + sh / 2,
      ox: sx - bl + sw / 2,
      oy: sy - bt + sh / 2,
    };

    mini.style.transform = `scale(${sw / 1000})`;

    if (resize3D) resize3D(w, h);
    layoutProj();
    frame();
  }

  function zoomFrame() {
    const b = base;
    const r = sec.getBoundingClientRect();
    const vh = zoomStick.clientHeight || innerHeight;
    const total = Math.max(1, sec.offsetHeight - vh);
    const p = clamp(-r.top / total);
    lastZoomProgress = p;

    // Pause idle float while zooming so the screen stays locked in center
    bob.classList.toggle('is-zooming', p > 0.015);

    const z = ease(clamp((p - 0.04) / 0.34));
    const maxScale = Math.max(b.W / b.sw, b.H / b.sh) * 1.04;
    const sc = Math.pow(maxScale, z);
    const tx = b.cx + (b.W / 2 - b.cx) * z - b.ox * sc;
    const ty = b.cy + (b.H / 2 - b.cy) * z - b.oy * sc;

    box.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${sc})`;

    const f = clamp((p - 0.34) / 0.06);
    full.style.opacity = f;
    full.style.pointerEvents = f > 0.5 ? 'auto' : 'none';
    // Hide the heavily scaled hero layer once the full About overlay completely covers it
    box.style.visibility = f >= 1 ? 'hidden' : 'visible';

    hint.style.opacity = p > 0.02 ? '0' : '1';
    topBar.style.opacity = intro.style.opacity = p > 0.12 ? '0' : '1';
    cursor.style.opacity = p > 0.05 ? '0' : '1';

    const n = Math.round(clamp((p - 0.42) / 0.34) * (bioGroups.length - lead));
    // Dissolve smoothly into the dark projector room
    const d = clamp((p - 0.82) / 0.16);
    full.style.background = `color-mix(in srgb, #161311 ${Math.round(d * 100)}%, #f5f2ef)`;

    bioGroups.forEach((group, gi) => {
      const on = gi < lead + n;
      group.forEach((el) => el.classList.toggle('on', on));
    });

    for (let i = 0; i < bioItems.length; i++) {
      const { el, isIcon, index } = bioItems[i];
      if (d > 0) {
        if (isIcon) {
          el.style.transform = `translateY(${-d * 70}px) scale(${1 + d * 0.8}) rotate(${(index % 2 ? 1 : -1) * d * 25}deg)`;
          el.style.opacity = String(1 - clamp((d - 0.55) / 0.45));
        } else {
          el.style.opacity = String(1 - clamp(d * 1.6));
          el.style.transform = '';
        }
      } else {
        el.style.opacity = '';
        el.style.transform = '';
      }
    }
  }

  const openLaptop = () => {
    const vh = zoomStick.clientHeight || innerHeight;
    scrollTo({
      top: sec.offsetTop + (sec.offsetHeight - vh) * 0.42,
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  };

  scr.addEventListener('click', openLaptop);
  scr.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openLaptop();
    }
  });

  /* ---------- Optional Three.js 3D Avatar (activates automatically if assets/rithanya.glb exists) ---------- */
  let resize3D = null;

  async function initOptional3DModel() {
    const modelUrl = 'assets/rithanya.glb';
    try {
      const check = await fetch(modelUrl, { method: 'HEAD' });
      if (!check.ok) return;
      const contentType = check.headers.get('content-type') || '';
      if (contentType.includes('text/html')) return;
    } catch {
      return;
    }

    try {
      const [THREE, { GLTFLoader }] = await Promise.all([
        import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js'),
        import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js'),
      ]);

      const scene = new THREE.Scene();
      const width = box.clientWidth || 400;
      const height = box.clientHeight || 533;
      const camera = new THREE.PerspectiveCamera(32, width / height, 0.05, 100);
      camera.position.set(0, 0, 3.2);

      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      avatar3d.appendChild(renderer.domElement);

      // Soft cozy studio lighting with subtle blush rim
      const hemiLight = new THREE.HemisphereLight(0xfffaf6, 0xd8cec7, 1.4);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
      keyLight.position.set(2, 3, 4);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xe7b9b3, 1.1);
      rimLight.position.set(-2.5, 1.5, -2);
      scene.add(rimLight);

      const pivot = new THREE.Group();
      scene.add(pivot);

      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(modelUrl);
      const model = gltf.scene;

      const bounds = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      bounds.getSize(size);
      bounds.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const fitScale = 1.78 / maxDim;
      model.scale.setScalar(fitScale);
      model.position.set(-center.x * fitScale, -center.y * fitScale - 0.08, -center.z * fitScale);
      pivot.add(model);

      bob.classList.add('has-3d');

      resize3D = (w, h) => {
        if (!w || !h) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };

      const target = { x: 0, y: 0 };
      const current = { x: 0, y: 0 };

      if (!reduceMotion) {
        addEventListener(
          'pointermove',
          (e) => {
            if (e.pointerType === 'touch') return;
            const nx = (e.clientX / innerWidth) * 2 - 1;
            const ny = (e.clientY / innerHeight) * 2 - 1;
            target.y = nx * 0.22;
            target.x = ny * 0.1;
          },
          { passive: true }
        );
      }

      const tick = () => {
        requestAnimationFrame(tick);
        if (document.hidden || lastZoomProgress > 0.45) return;
        current.x += (target.x - current.x) * 0.08;
        current.y += (target.y - current.y) * 0.08;
        pivot.rotation.x = current.x;
        pivot.rotation.y = current.y;
        renderer.render(scene, camera);
      };
      tick();
    } catch {
      // Keep the crisp flat avatar.jpg if Three.js or the model fails to load
      bob.classList.remove('has-3d');
    }
  }

  /* ---------- Section 2: Projects projector ---------- */
  const P = [
    {
      t: 'CognixAsset',
      k: 'DRDO CABS internship',
      d: "An IT asset management platform for tracking, assigning and maintaining an organisation's hardware and software.",
    },
    {
      t: 'SignLink AI',
      k: 'Research',
      d: 'An academic paper with my team on using AI to bridge sign language and spoken language.',
    },
    {
      t: 'Hackathons',
      k: 'SIH · iQOO · Goa buildathon',
      d: 'Building fast with a team – from problem statement to working demo in a weekend.',
    },
    {
      t: 'Cloud Club',
      k: 'Jain University',
      d: 'Leading the club as president: workshops, cloud sessions and getting more students building.',
    },
  ];

  $('g1').innerHTML = '<span></span>'.repeat(18);
  const proj = $('proj');
  const projStick = proj.querySelector('.stick');
  const slide = $('slide');
  const arts = [...slide.querySelectorAll(':scope > div')];
  const lab = $('lab');
  const dots = $('dots');
  const flash = $('flash');
  const lens = $('lens');
  const poly = $('poly');

  proj.style.height = `${(P.length + 1) * 100}svh`;
  dots.innerHTML = P.map((p) => `<button type="button" aria-label="Show ${esc(p.t)}"></button>`).join('');
  const dotBtns = [...dots.children];

  dotBtns.forEach((btn, i) => {
    btn.addEventListener('click', () => {
      const vh = projStick.clientHeight || innerHeight;
      scrollTo({
        top: proj.offsetTop + ((proj.offsetHeight - vh) * (i + 0.5)) / P.length,
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    });
  });

  let curSlide = -1;

  function show(i) {
    if (i === curSlide) return;
    const isInitial = curSlide === -1;
    curSlide = i;
    arts.forEach((a, j) => a.classList.toggle('on', j === i));
    dotBtns.forEach((b, j) => {
      b.classList.toggle('on', j === i);
      b.setAttribute('aria-pressed', j === i ? 'true' : 'false');
    });

    lab.className = 'lab';
    if (!isInitial) void lab.offsetWidth;
    lab.className = isInitial ? 'lab' : 'lab sw';
    lab.innerHTML = `<span class="n">${String(i + 1).padStart(2, '0')} / ${String(P.length).padStart(2, '0')} · ${esc(P[i].k)}</span><h2>${esc(P[i].t)}</h2><p>${esc(P[i].d)}</p>`;

    if (!isInitial && !reduceMotion) {
      flash.classList.remove('go');
      void flash.offsetWidth;
      flash.classList.add('go');
    }
  }

  function layoutProj() {
    const W = projStick.clientWidth || innerWidth;
    const H = projStick.clientHeight || innerHeight;
    const mob = W < 760;
    const sw = mob ? W * 0.88 : Math.min(W * 0.56, 900);
    const sh = sw * 0.62;
    const left = mob ? (W - sw) / 2 : W * 0.38 - sw * 0.1;
    const top = mob ? Math.min(Math.max(H * 0.36, 175), H - sh - 150) : H * 0.5 - sh * 0.45;

    Object.assign(slide.style, {
      width: `${sw}px`,
      height: `${sh}px`,
      left: `${Math.max(12, Math.min(left, W - sw - 16))}px`,
      top: `${Math.max(12, top)}px`,
    });

    requestAnimationFrame(() => {
      const l = lens.getBoundingClientRect();
      const s = slide.getBoundingClientRect();
      const st = projStick.getBoundingClientRect();
      const lx = l.left + l.width / 2 - st.left;
      const ly = l.top + l.height / 2 - st.top;
      const x0 = s.left - st.left;
      const y0 = s.top - st.top;
      const x1 = x0 + s.width;
      const y1 = y0 + s.height;
      poly.setAttribute('points', `${lx},${ly - 6} ${x0},${y0} ${x1},${y0} ${x1},${y1} ${x0},${y1} ${lx},${ly + 6}`);
    });
  }

  function projFrame() {
    const r = proj.getBoundingClientRect();
    const vh = projStick.clientHeight || innerHeight;
    const total = Math.max(1, proj.offsetHeight - vh);
    const q = clamp(-r.top / total);
    show(Math.min(P.length - 1, Math.floor(q * P.length)));
  }

  show(0);

  /* ---------- Section 3: Contact ---------- */
  const con = $('contact');
  const conStick = con.querySelector('.stick');
  const sayGroups = words($('say')).groups;
  const links = $('links');
  const again = $('again');

  sayGroups[0].forEach((el) => el.classList.add('on'));

  function conFrame() {
    const r = con.getBoundingClientRect();
    const vh = conStick.clientHeight || innerHeight;
    const total = Math.max(1, con.offsetHeight - vh);
    const q = reduceMotion ? 1 : clamp(-r.top / total);
    const n = Math.round(clamp(q / 0.75) * sayGroups.length);
    sayGroups.forEach((group, gi) => {
      const on = gi < Math.max(1, n);
      group.forEach((el) => el.classList.toggle('on', on));
    });
    links.style.opacity = String(clamp((q - 0.6) / 0.25) * 0.85 + 0.15);
  }

  again.addEventListener('click', (e) => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  /* ---------- Render loop ---------- */
  function frame() {
    zoomFrame();
    projFrame();
    conFrame();
  }

  let raf = 0;
  addEventListener(
    'scroll',
    () => {
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          frame();
        });
      }
    },
    { passive: true }
  );

  const ro = new ResizeObserver(layout);
  ro.observe(document.documentElement);

  if (avatarImg.complete) {
    layout();
  } else {
    avatarImg.addEventListener('load', layout, { once: true });
    layout();
  }

  initOptional3DModel();
})();
