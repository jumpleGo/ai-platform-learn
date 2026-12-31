import * as THREE from 'three';

// Холсты написаны скриптом scripts/marionette-paint.ts и лежат готовыми картинками
export type Art = { sky: THREE.Texture; socket: THREE.Texture; ball: THREE.Texture; iris: THREE.Texture };

export async function loadArt(lite: boolean): Promise<Art> {
  const loader = new THREE.TextureLoader();
  const load = async (name: string) => {
    const texture = await loader.loadAsync(`/marionette/${name}${lite ? '-lite' : ''}.webp`);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  const [sky, socket, ball, iris] = await Promise.all(['sky', 'socket', 'ball', 'iris'].map(load));
  return { sky, socket, ball, iris };
}

export type Gaze = {
  root: THREE.Group;
  place: (narrow: boolean) => void;
  /** x, y — куда смотреть (−1…1); wake — насколько проснулся; rage — красный акт */
  update: (time: number, dt: number, x: number, y: number, wake: number, rage: number) => void;
};

export function createGaze(art: Art): Gaze {
  const root = new THREE.Group();
  const uniforms = {
    socket: { value: art.socket }, ball: { value: art.ball }, iris: { value: art.iris },
    open: { value: 0 }, rage: { value: 0 }, time: { value: 0 }, wake: { value: 0 },
  };
  const geometry = new THREE.PlaneGeometry(2, 2);
  const eyes = [1, -1].map((side) => {
    const look = { value: new THREE.Vector2() };
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...uniforms, look },
      vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `
        uniform sampler2D socket, ball, iris; uniform vec2 look; uniform float open, rage, time, wake; varying vec2 p;
        void main(){
          vec4 skin=texture2D(socket,p*.5+.5);
          // край века дрожит, как линия от руки; внутренний угол (x=+1) опущен
          float shake=sin(p.x*31.+floor(time*5.)*1.7)*.007+sin(p.x*13.)*.012;
          float x=p.x/.74, body=pow(max(0.,1.-x*x),.72);
          float slope=-.17*p.x, up=slope+body*mix(-.2,.36,open)+shake, down=slope-body*.25+shake;
          float inside=smoothstep(0.,.016,min(up-p.y,p.y-down))*step(abs(x),1.);
          vec3 eye=texture2D(ball,p*.5+.5).rgb;
          vec2 q=(p-look*vec2(.27,.12)-vec2(0.,.03))/.31;
          vec4 disc=texture2D(iris,clamp(q*.5+.5,0.,1.));
          float hot=step(length(q),1.)*disc.a;
          eye=mix(eye*(.62+.2*rage),disc.rgb*(1.12+rage*.75),hot);
          eye*=mix(.28,1.,smoothstep(0.,.17,up-p.y));
          float line=1.-smoothstep(.012,.05,abs(p.y-up)), rim=1.-smoothstep(.006,.024,abs(p.y-down));
          float ink=max(line,rim*.85)*step(abs(x),1.);
          vec3 color=mix(skin.rgb*(1.-.35*rage),eye,inside);
          color=mix(color,vec3(.018,.006,.035),ink);
          float alpha=max(skin.a,max(inside,ink));
          gl_FragColor=vec4(color*color*mix(.12,1.,wake),alpha*mix(.4,1.,wake));
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = -3;
    root.add(mesh);
    return { mesh, look, side };
  });

  let lids = 0, blink = 3;
  return {
    root,
    place: (narrow) => eyes.forEach(({ mesh, side }) => {
      const size = narrow ? 2.15 : 4.1;
      mesh.position.set(-side * (narrow ? 2.3 : 6.1), narrow ? 10.4 : 8.35, -8.7);
      mesh.scale.set(side * size, size, 1);
    }),
    update: (time, dt, x, y, wake, rage) => {
      blink -= dt;
      if (blink < -0.16) blink = 2.6 + (Math.sin(time * 7.3) * 0.5 + 0.5) * 4;
      const wanted = blink < 0 ? 0 : wake * (0.8 + rage * 0.35);
      lids += (wanted - lids) * (1 - Math.exp(-dt * (blink < 0 ? 26 : 7)));
      uniforms.open.value = lids;
      uniforms.rage.value = rage;
      uniforms.time.value = time;
      uniforms.wake.value = wake;
      eyes.forEach(({ look, side }) => {
        // взгляд прыгает рывками, как у живого глаза, и чуть сходится к переносице
        const tx = Math.max(-1, Math.min(1, x + side * 0.16)) * side, ty = Math.max(-1, Math.min(1, y));
        look.value.x += (tx - look.value.x) * (1 - Math.exp(-dt * 9));
        look.value.y += (ty - look.value.y) * (1 - Math.exp(-dt * 9));
      });
    },
  };
}
