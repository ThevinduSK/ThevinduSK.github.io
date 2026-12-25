// The relief: a surface whose height is data. Plain WebGL2, three passes.
//   1 height  polar layers (bearing x range) -> a square height map, mixed behind a turning beam
//   2 light   soft shadows and occlusion, worked out on the height map
//   3 view    the surface, coloured by level. Level zero is exactly the page colour, so there is no edge.
const QUAD = `#version 300 es
out vec2 u; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); u=p*.5+.5; gl_Position=vec4(p,0,1); }`;
const COMMON = `
const float TAU=6.28318530718, EXT=1.06;
float bearing(vec2 p){ return fract(atan(p.x,p.y)/TAU+1.); }`;
const HEIGHT = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec2 u; out vec4 o;
uniform sampler2DArray layers; uniform float a,b,turn,zero; uniform vec2 gain;
${COMMON}
float at(float l,float t,float r){ return texture(layers,vec3(r,t,l)).r; }
float cubic(float l,float t,float r){
  float n=float(textureSize(layers,0).y),x=t*n-.5,f=fract(x),i=floor(x)+.5,g=1.-f;
  return (at(l,(i-1.)/n,r)*g*g*g+at(l,i/n,r)*(4.-6.*f*f+3.*f*f*f)+at(l,(i+1.)/n,r)*(4.-6.*g*g+3.*g*g*g)+at(l,(i+2.)/n,r)*f*f*f)/6.; }
void main(){ vec2 p=(u*2.-1.)*EXT; float r=length(p),t=bearing(p),soft=.2;
  float m=smoothstep(0.,soft,turn*(1.+soft)-t);
  float ha=gain.x>0.?(cubic(a,t,r)-zero)*gain.x:0.,hb=gain.y>0.?(cubic(b,t,r)-zero)*gain.y:0.;
  float h=mix(ha,hb,m); h=sign(h)*pow(abs(h),1.2); o=vec4(h*(1.-smoothstep(.93,1.,r)),0.,0.,1.); }`;
const LIGHT = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D hm; uniform vec3 sun; uniform float scale,steps;
${COMMON}
void main(){ float h=texture(hm,u).r*scale,s=1.; vec2 d=normalize(sun.xy)/(2.*EXT); float rise=sun.z/length(sun.xy);
  for(float i=0.;i<steps;i++){ float t=(i+.6)*.62/steps; t*=t/.62*.9+.35;
    float c=h+.0045+t*rise-textureLod(hm,u+d*t,clamp(log2(t*26.),0.,2.5)).r*scale; s=min(s,.5+.5*c/(t*.11+.004)); if(s<=0.)break; }
  s=clamp(s,0.,1.); s=s*s*(3.-2.*s);
  float ao=max(0.,textureLod(hm,u,3.).r*scale-h)*7.+max(0.,textureLod(hm,u,5.).r*scale-h)*9.;
  o=vec4(s,exp(-ao),0.,1.); }`;
const VIEW_V = `#version 300 es
precision highp float; layout(location=0) in vec2 g; uniform sampler2D hm; uniform mat4 pv; uniform float scale; out vec2 q;
${COMMON}
void main(){ float t=g.x*TAU; vec2 p=vec2(sin(t),cos(t))*g.y; q=p; gl_Position=pv*vec4(p.x,textureLod(hm,p/EXT*.5+.5,0.).r*scale,-p.y,1); }`;
const VIEW_F = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D hm,lm; uniform vec3 sun,ramp[5]; uniform float scale,beam,beamOn,rings,ringOn;
${COMMON}
vec3 colour(float l){ l=clamp(l,0.,1.)*4.; int i=int(min(floor(l),3.)); return mix(ramp[i],ramp[i+1],smoothstep(0.,1.,l-float(i))); }
void main(){ vec2 c=q/EXT*.5+.5; float e=1./float(textureSize(hm,0).x),r=length(q),h=texture(hm,c).r;
  float hx=texture(hm,c+vec2(e,0)).r-texture(hm,c-vec2(e,0)).r,hy=texture(hm,c+vec2(0,e)).r-texture(hm,c-vec2(0,e)).r,k=scale/(4.*EXT*e);
  vec3 n=normalize(vec3(-hx*k,1.,hy*k)),l=normalize(vec3(sun.x,sun.z,-sun.y));
  vec2 li=vec2(0.); for(int i=0;i<9;i++) li+=texture(lm,c+vec2(i%3-1,i/3-1)*e*1.3).rg; li/=9.; li.r=mix(li.r,1.,smoothstep(.8,.99,r)); // shadows fade out before the rim, where the surface ends
  float flat_=l.y,amb=.42; float lit=(amb*mix(.6,1.,.5+.5*n.y)*li.g+max(dot(n,l),0.)*li.r*mix(.8,1.,li.g))/(amb+flat_);
  lit=lit<1.?mix(.2,1.,lit):1.+(1.-exp(-(lit-1.)*.9))*.75;
  float f=fwidth(r)+.0004,ring=0.; for(float i=1.;i<rings;i++) ring=max(ring,1.-smoothstep(f*.5,f*1.5,abs(r-i/rings)));
  lit*=1.-.13*ringOn*ring*(1.-smoothstep(.01,.08,abs(h)));
  float t=bearing(q),away=abs(fract(t-beam+.5)-.5)*TAU*r; lit*=1.+beamOn*(1.-smoothstep(.95,1.,r))*(.55*exp(-away*away/(.00002+f*f))+.12*exp(-fract(beam-t)*10.));
  o=vec4(pow(colour(abs(h)*1.05)*lit,vec3(1./2.2)),1.); }`;

export const linear = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const SUN = [-.7, -.7, .42];

export class Relief {
  constructor(canvas, { map = 1024, spokes = 640, hoops = 340, steps = 64 } = {}) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('WebGL2 with float targets is not available');
    this.canvas = canvas; this.size = map; this.steps = steps; this.sets = {}; this.key = '';
    this.height = this.program(QUAD, HEIGHT); this.light = this.program(QUAD, LIGHT); this.view = this.program(VIEW_V, VIEW_F);
    this.hm = this.target(gl.RGBA16F, true); this.lm = this.target(gl.RGBA8, false);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('render target refused');
    const v = [], ix = [], n = hoops + 1; for (let i = 0; i <= spokes; i++) for (let j = 0; j <= hoops; j++) v.push(i / spokes, j / hoops);
    for (let i = 0; i < spokes; i++) for (let j = 0; j < hoops; j++) { const a = i * n + j; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), gl.STATIC_DRAW); this.count = ix.length; this.empty = gl.createVertexArray();
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    p.at = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); p.at[name] = gl.getUniformLocation(p, name); } return p;
  }
  target(format, mips) {
    const gl = this.gl, texture = gl.createTexture(), s = this.size; gl.bindTexture(gl.TEXTURE_2D, texture); gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.log2(s) + 1 : 1, format, s, s);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    const buffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0); return { texture, buffer };
  }
  load(name, url, layers) { return (this.jobs ||= {})[name] ||= this.fetchSet(name, url, layers).catch(e => { delete this.jobs[name]; throw e; }); } // once each, however often it is asked for
  async fetchSet(name, url, layers) {
    const r = await fetch(url); if (!r.ok) throw new Error(url);
    const img = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), w = img.width, h = img.height / layers;
    // read back once: the pointer label needs the levels too
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: img.height }), cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, w, img.height).data, one = new Uint8Array(w * img.height); for (let i = 0; i < one.length; i++) one[i] = px[i * 4];
    const gl = this.gl, texture = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, w, h, layers); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, w, h, layers, gl.RED, gl.UNSIGNED_BYTE, one);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT); this.sets[name] = { texture, one, w, h }; this.key = '';
  }
  camera({ yaw, pitch, dist, fov, x: sx = 0, y: sy = 0 }) {
    const c = Math.cos(pitch), eye = [Math.sin(yaw) * c * dist, Math.sin(pitch) * dist, Math.cos(yaw) * c * dist], z = unit(eye), x = unit(cross([0, 1, 0], z)), y = cross(z, x), f = 1 / Math.tan(fov / 2), asp = this.canvas.width / this.canvas.height, n = .05, fr = 30;
    const view = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1], proj = [f / asp, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0];
    Object.assign(this, { eye, axes: [x, y, z], lens: { f, asp, sx, sy }, pv: mul(proj, view) });
  }
  project(east, up, north) { const p = this.pv, v = [east, up, -north, 1], o = [0, 1, 3].map(r => p[r] * v[0] + p[4 + r] * v[1] + p[8 + r] * v[2] + p[12 + r]); return [o[0] / o[2] * .5 + .5, .5 - o[1] / o[2] * .5]; }
  ground(u, v) { const { f, asp, sx, sy } = this.lens, [x, y, z] = this.axes, a = (u * 2 - 1 - sx) * asp / f, b = (1 - v * 2 - sy) / f, d = [0, 1, 2].map(i => x[i] * a + y[i] * b - z[i]); if (d[1] >= 0) return null; const t = -this.eye[1] / d[1], e = this.eye[0] + d[0] * t, n = -(this.eye[2] + d[2] * t); return { r: Math.hypot(e, n), t: (Math.atan2(e, n) / 6.283185307 + 1) % 1 }; }
  level(set, layer, t, r) { const s = this.sets[set]; return s ? s.one[(layer * s.h + Math.floor(t * s.h) % s.h) * s.w + Math.min(s.w - 1, Math.floor(r * s.w))] / 255 : 0; }
  // s: set, a, b, turn, gain [a, b], zero, scale, ramp (five linear colours), camera, beam, beamOn, rings
  draw(s) {
    const { gl, size } = this, set = this.sets[s.set], up = Math.max(...s.gain) > .001 && set, c = s.ramp;
    if (up) {
      const key = [s.set, s.a, s.b, s.turn.toFixed(4), s.gain.map(v => v.toFixed(4)), s.scale].join();
      if (key !== this.key) {
        this.key = key; gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty); gl.viewport(0, 0, size, size); gl.activeTexture(gl.TEXTURE0);
        let u = this.height.at; gl.useProgram(this.height); gl.bindFramebuffer(gl.FRAMEBUFFER, this.hm.buffer); gl.bindTexture(gl.TEXTURE_2D_ARRAY, set.texture); gl.uniform1i(u.layers, 0); gl.uniform1f(u.a, s.a); gl.uniform1f(u.b, s.b); gl.uniform1f(u.turn, s.turn); gl.uniform1f(u.zero, s.zero); gl.uniform2f(u.gain, ...s.gain); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindTexture(gl.TEXTURE_2D, this.hm.texture); gl.generateMipmap(gl.TEXTURE_2D);
        u = this.light.at; gl.useProgram(this.light); gl.bindFramebuffer(gl.FRAMEBUFFER, this.lm.buffer); gl.uniform1i(u.hm, 0); gl.uniform3f(u.sun, ...SUN); gl.uniform1f(u.scale, s.scale); gl.uniform1f(u.steps, this.steps); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(...c[0].map(v => Math.pow(v, 1 / 2.2)), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.camera(s.camera); if (!up) return;
    const u = this.view.at; gl.enable(gl.DEPTH_TEST); gl.useProgram(this.view); gl.bindVertexArray(this.vao); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.lm.texture); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.hm.texture); gl.uniform1i(u.hm, 0); gl.uniform1i(u.lm, 1);
    gl.uniformMatrix4fv(u.pv, false, this.pv); gl.uniform3f(u.sun, ...SUN); gl.uniform3fv(u['ramp[0]'], c.flat()); gl.uniform1f(u.scale, s.scale); gl.uniform1f(u.beam, s.beam); gl.uniform1f(u.beamOn, s.beamOn); gl.uniform1f(u.rings, s.rings); gl.uniform1f(u.ringOn, Math.max(...s.gain)); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
  }
}
