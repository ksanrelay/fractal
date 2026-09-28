// The studio: a grey backdrop that curves from floor to wall, one large soft lamp above,
// and a tall lamp on each side.

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
`

const PLACE = `
uniform mat4 uCamera;
uniform vec3 uCentre;
uniform float uScale;
uniform vec2 uTurn;       // cosine and sine of the turntable angle
uniform float uRadius;

// The third axis of a system points up in the studio.
vec3 place(vec3 p) {
  p = (p - uCentre) * uScale;
  p = vec3(p.x, p.z, -p.y);
  return vec3(uTurn.x * p.x + uTurn.y * p.z, p.y, uTurn.x * p.z - uTurn.y * p.x);
}
`

export const TUBE = HEAD + PLACE + `
layout(location = 0) in vec3 aRing;    // cosine, sine, end of the segment
layout(location = 1) in vec3 aBefore;
layout(location = 2) in vec3 aFrom;
layout(location = 3) in vec3 aTo;
layout(location = 4) in vec3 aAfter;
layout(location = 5) in vec2 aSpeed;
out vec3 vPoint;
out vec3 vNormal;
out float vSpeed;
out float vIndex;

void main() {
  vec3 a = place(aFrom), b = place(aTo);
  bool end = aRing.z > 0.5;
  vec3 along = end ? place(aAfter) - a : b - place(aBefore);
  float size = length(along);
  vec3 t = size > 1e-7 ? along / size : vec3(0.0, 1.0, 0.0);
  // Build two directions across the tube. Both ends of a segment use the same sign, or the
  // ring would turn over between them and pinch the tube.
  float s = b.z >= a.z ? 1.0 : -1.0;
  float k = -1.0 / (s + t.z), m = t.x * t.y * k;
  vec3 u = vec3(1.0 + s * t.x * t.x * k, s * m, -s * t.x);
  vec3 v = vec3(m, s + t.y * t.y * k, -t.y);
  vNormal = aRing.x * u + aRing.y * v;
  vPoint = (end ? b : a) + vNormal * uRadius;
  vSpeed = end ? aSpeed.y : aSpeed.x;
  vIndex = float(gl_InstanceID) + aRing.z;
  gl_Position = uCamera * vec4(vPoint, 1.0);
}
`

export const BEAD = HEAD + PLACE + `
uniform vec3 uRight;
uniform vec3 uUp;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec3 aAt;
layout(location = 2) in float aSpeed;
out vec2 vCorner;
out vec3 vPoint;
out float vSpeed;
out float vIndex;

void main() {
  vec3 p = place(aAt);
  vCorner = aCorner;
  vPoint = p + (uRight * aCorner.x + uUp * aCorner.y) * uRadius;
  vSpeed = aSpeed;
  vIndex = float(gl_InstanceID);
  gl_Position = uCamera * vec4(vPoint, 1.0);
}
`

const LIGHT = `
uniform vec3 uGel[3];
uniform vec3 uEye;
uniform mat4 uLamp;
uniform sampler2D uDepth;
uniform float uFinish;    // 0 lacquer, 1 chrome, 2 clay
uniform float uHead;      // position of the travelling light along the orbit
uniform float uTail;
out vec4 oColor;

vec3 gel(float s) {
  s = clamp(s, 0.0, 1.0) * 2.0;
  return s < 1.0 ? mix(uGel[0], uGel[1], smoothstep(0.0, 1.0, s))
                 : mix(uGel[1], uGel[2], smoothstep(0.0, 1.0, s - 1.0));
}

float panel(vec2 p, vec2 centre, vec2 half_, float edge) {
  vec2 d = smoothstep(half_ + edge, half_ - edge, abs(p - centre));
  return d.x * d.y;
}

// What a mirror would see when looking in direction d.
vec3 room(vec3 d) {
  vec3 light = vec3(mix(0.20, 0.50, smoothstep(-0.6, 0.7, d.y)));
  light *= mix(0.55, 1.0, smoothstep(0.7, -0.5, d.z));
  if (d.y > 0.02) light += 5.2 * panel(d.xz / d.y, vec2(-0.35, 0.25), vec2(0.95, 0.55), 0.10);
  if (d.x > 0.02) light += 3.4 * panel(d.yz / d.x, vec2(0.35, 0.35), vec2(1.10, 0.16), 0.05);
  if (d.x < -0.02) light += 2.0 * panel(d.yz / -d.x, vec2(0.25, -0.45), vec2(0.90, 0.30), 0.12);
  return light;
}

float lit(vec3 p, vec3 n) {
  vec4 q = uLamp * vec4(p + n * 0.012, 1.0);
  vec3 c = q.xyz * 0.5 + 0.5;
  float turn = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) * 6.283;
  float open = 0.0;
  for (int i = 0; i < 10; i++) {
    float r = sqrt((float(i) + 0.5) / 10.0) * 0.011, a = float(i) * 2.4 + turn;
    float near = texture(uDepth, c.xy + r * vec2(cos(a), sin(a))).r;
    open += step(c.z - 0.0022, near);
  }
  return open / 10.0;
}

vec3 film(vec3 c) {
  // A gentle shoulder that keeps strong colours strong.
  c = c * (1.0 + c * 0.11) / (1.0 + c * 0.62);
  return pow(c, vec3(1.0 / 2.2));
}

vec3 shade(vec3 p, vec3 n, float speed, float index) {
  vec3 v = normalize(uEye - p);
  vec3 base = gel(speed);
  float open = lit(p, n);
  float deep = mix(0.55, 1.0, smoothstep(0.1, 1.0, length(p)));
  float facing = max(dot(n, v), 0.0);
  float key = max(dot(n, normalize(vec3(-0.35, 1.0, 0.30))) * 0.62 + 0.38, 0.0);
  float side = max(dot(n, normalize(vec3(0.9, 0.2, 0.35))), 0.0);
  float under = max(-n.y, 0.0);
  vec3 soft = vec3(1.75 * key * mix(0.22, 1.0, open) + 0.55 * side + 0.34) * deep;
  soft += base * under * 0.35;
  vec3 mirror = room(reflect(-v, n)) * mix(0.35, 1.0, open) * deep;
  float edge = pow(1.0 - facing, 5.0);
  vec3 c;
  if (uFinish < 0.5) c = base * soft + mirror * mix(0.055, 0.85, edge);
  else if (uFinish < 1.5) c = mirror * mix(base * 1.35 + 0.05, vec3(1.0), edge) * 1.15 + base * soft * 0.12;
  else c = base * soft * 1.05 + vec3(0.10) * pow(1.0 - facing, 2.5) * deep;
  // The light that runs along the orbit.
  float behind = uHead - index;
  if (behind >= 0.0 && behind < uTail) {
    float glow = pow(1.0 - behind / uTail, 2.2);
    c = mix(c, vec3(2.6) + base, glow * 0.85);
  }
  return film(c);
}
`

export const TUBE_SKIN = HEAD + LIGHT + `
in vec3 vPoint;
in vec3 vNormal;
in float vSpeed;
in float vIndex;
void main() {
  oColor = vec4(shade(vPoint, normalize(vNormal), vSpeed, vIndex), 1.0);
}
`

export const BEAD_SKIN = HEAD + LIGHT + `
uniform vec3 uRight;
uniform vec3 uUp;
in vec2 vCorner;
in vec3 vPoint;
in float vSpeed;
in float vIndex;
void main() {
  float r = dot(vCorner, vCorner);
  if (r > 1.0) discard;
  vec3 out_ = normalize(cross(uRight, uUp));
  vec3 n = normalize(uRight * vCorner.x + uUp * vCorner.y + out_ * sqrt(1.0 - r));
  oColor = vec4(shade(vPoint, n, vSpeed, vIndex), 1.0);
}
`

/** Seen from the lamp: colour for the light that bounces, depth for the shadows. */
export const CAST = HEAD + `
uniform vec3 uGel[3];
uniform float uRound;
in float vSpeed;
#ifdef BEADS
in vec2 vCorner;
#endif
out vec4 oColor;
void main() {
#ifdef BEADS
  if (dot(vCorner, vCorner) > 1.0) discard;
#endif
  oColor = vec4(mix(uGel[0], uGel[1], smoothstep(0.0, 0.5, vSpeed)), 1.0);
}
`

export const SCREEN = HEAD + `
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0;
  gl_Position = vec4(vAt * 2.0 - 1.0, 0.0, 1.0);
}
`

export const BLUR = HEAD + `
uniform sampler2D uFrom;
uniform vec2 uStep;
in vec2 vAt;
out vec4 oColor;
void main() {
  vec4 sum = vec4(0.0);
  float all = 0.0;
  for (int i = -8; i <= 8; i++) {
    float w = exp(-float(i * i) / 24.0);
    sum += texture(uFrom, vAt + uStep * float(i)) * w;
    all += w;
  }
  oColor = sum / all;
}
`

export const SET = HEAD + `
uniform mat4 uCamera;
layout(location = 0) in vec3 aPoint;
layout(location = 1) in vec3 aNormal;
out vec3 vPoint;
out vec3 vNormal;
void main() {
  vPoint = aPoint;
  vNormal = aNormal;
  gl_Position = uCamera * vec4(aPoint, 1.0);
}
`

export const SET_SKIN = HEAD + `
uniform mat4 uLamp;
uniform sampler2D uNear;
uniform sampler2D uWide;
uniform sampler2D uSign;
uniform vec4 uSignBox;    // centre x, centre y, half width, half height
uniform float uFloor;
uniform float uAngle;
uniform float uPlate;
uniform float uTone;
in vec3 vPoint;
in vec3 vNormal;
out vec4 oColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec3 p = vPoint, n = normalize(vNormal);
  // A pool of light on the floor, a wash on the wall, and corners that fall away.
  float pool = exp(-dot(p.xz - vec2(-0.3, 0.2), p.xz - vec2(-0.3, 0.2)) * 0.045);
  float wash = exp(-dot(p.xy - vec2(-1.2, 1.4), p.xy - vec2(-1.2, 1.4)) * 0.035);
  float grey = mix(0.155 + 0.36 * wash, 0.20 + 0.36 * pool, smoothstep(0.1, 0.95, n.y));
  vec3 c = grey * vec3(0.985, 1.0, 1.02);

  // Letters painted on the wall.
  vec2 s = (p.xy - uSignBox.xy) / max(uSignBox.zw, 1e-4) * 0.5 + 0.5;
  float ink = texture(uSign, vec2(s.x, 1.0 - s.y)).a;
  vec2 inside = step(vec2(0.0), s) * step(s, vec2(1.0));
  if (uSignBox.z > 0.0) c *= 1.0 - 0.24 * ink * inside.x * inside.y;

  // The turntable: a disc set into the floor, with a mark every ten degrees.
  float r = length(p.xz);
  float px = fwidth(r);
  float a = (atan(p.z, p.x) + uAngle) / 6.2831853 * 36.0;
  float pa = min(fwidth(a), 0.1);
  if (n.y > 0.99 && uPlate > 0.0) {
    float ring = smoothstep(px * 1.5, 0.0, abs(r - 1.95) - 0.004);
    float tick = abs(fract(a) - 0.5);
    float far = smoothstep(0.5 - pa - 0.012, 0.5 - 0.008, tick);
    float mark = far * step(1.84, r) * step(r, 1.95);
    c *= 1.0 + 0.05 * smoothstep(1.95 + px, 1.95 - px, r) * uPlate;
    c *= 1.0 - (0.30 * ring + 0.26 * mark) * uPlate;
  }

  vec3 q = (uLamp * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  vec4 near = texture(uNear, q.xy), wide = texture(uWide, q.xy);
  c *= 1.0 - 0.62 * near.a - 0.30 * wide.a;
  c += wide.rgb * 0.26 + near.rgb * 0.07;

  c *= uTone;
  c = c * (1.0 + c * 0.11) / (1.0 + c * 0.62);
  c = pow(c, vec3(1.0 / 2.2));
  oColor = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 110.0, 1.0);
}
`
