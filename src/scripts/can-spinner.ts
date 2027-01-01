/**
 * Dreht die 3D-Etikette (public/models/fritz.glb) auf dem Foto der Dose. Von Cyrill, Originale in assets-src/dose-3d/.
 * GSAP liefert den Fortschritt: 0 und 1 = Logo vorne, 0.5 = Zutatenliste vorne.
 * Three.js und das Modell laden erst 500 px vor dem sichtbaren Bereich.
 */
export async function setupCanSpinner(root: HTMLElement) {
  let turn = 0;
  let paint: (() => void) | undefined;
  let release = () => {};
  let stopped = false;
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    void start().catch(error => {
      release();
      console.warn('FRITZ zeigt das Produktfoto.', error);
    });
  }, { rootMargin: '500px' });
  observer.observe(root);

  async function start() {
    const url = root.dataset.modelSrc;
    if (!url || stopped) return;
    const [T, { GLTFLoader }] = await Promise.all([
      import('three'), import('three/addons/loaders/GLTFLoader.js')
    ]);
    if (stopped) return;
    const { scene: can } = await new GLTFLoader().loadAsync(url);
    if (stopped) return;
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.pointerEvents = 'none';
    const scene = new T.Scene();
    // Foto als Grundplatte. Die GLB-Geometrie der Banderole bleibt drehbar.
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
    camera.position.z = 10;
    const resize = new ResizeObserver(draw);
    scene.add(can);
    let found = false;
    can.traverse(obj => {
      if (!(obj instanceof T.Mesh)) return;
      const m = obj.material;
      if (!m.map) {
        m.visible = false;
        return;
      }
      found = true;
      const map = m.map;
      map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      // Koordinaten im Originalfoto (800 x 1260). Die beiden Bögen
      // folgen dem Deckelrand und dem gewölbten unteren Falz.
      obj.material = new T.ShaderMaterial({
        transparent: true,
        uniforms: { label: { value: map } },
        vertexShader: `
          attribute vec2 uv1;
          varying vec2 st;
          varying vec3 surface;
          void main() {
            st = uv1;
            vec3 p = (modelMatrix * vec4(position, 1.)).xyz;
            float x = p.x / .8561663;
            float z = p.z / .8561663;
            float v = (0.7386229 - position.y) / 1.7386229;
            float y = mix(187.-14.*z,1080.+23.*z,v);
            surface = vec3(x,v,z);
            gl_Position = vec4(.8*x,1.-y/630.,-.5*z,1.);
          }`,
        fragmentShader: `
          uniform sampler2D label;
          varying vec2 st;
          varying vec3 surface;
          void main() {
            float x = surface.x, v = surface.y;
            if (surface.z < 0.) discard;
            float a = abs(x);
            vec3 c = texture2D(label,st).rgb;
            float key = exp(-pow(abs(x+.19)*1.52,2.));
            float shade = .46 + .46*key - .25*pow(a,4.);
            shade *= 1.-.46*exp(-v*32.)-.32*exp(-(1.-v)*22.);
            shade *= 1.-.14*v;
            float rim = smoothstep(.83,.985,a);
            vec3 light = vec3(.008,.006,.016) + vec3(.44,.39,.57)*rim*rim;
            float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
            vec3 result = c*shade*(1.+grain*.085)+light;
            float alpha = (1.-smoothstep(.90,.972,a))*smoothstep(0.,.005,v)*(1.-smoothstep(.994,1.,v));
            gl_FragColor = vec4(result,alpha);
            #include <colorspace_fragment>
          }`
      });
      m.dispose();
    });
    if (!found) throw new Error('Etikette fehlt');
    release = () => {
      paint = undefined;
      resize.disconnect();
      canvas.remove();
      can.traverse(obj => {
        if (!(obj instanceof T.Mesh)) return;
        obj.geometry.dispose();
        obj.material.uniforms?.label?.value.dispose();
        obj.material.dispose();
      });
      renderer.dispose();
      release = () => {};
    };
    canvas.addEventListener('webglcontextlost', () => release(), { once: true });
    function draw() {
      const w = root.clientWidth, h = root.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(w, h, false);
      paint?.();
    }
    paint = () => {
      can.rotation.y = -1.85 - turn * Math.PI * 2;
      renderer.render(scene, camera);
    };
    draw();
    root.append(canvas);
    resize.observe(root);
  }

  return Object.assign((progress: number) => {
    turn = progress;
    paint?.();
  }, { dispose() {
    stopped = true;
    observer.disconnect();
    release();
  } });
}
