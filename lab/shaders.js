// The room is pure black or pure white. Orbits are lit by one large lamp above and a tall
// lamp on each side, which also show up as reflections.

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
uniform float uMirror;    // height of the floor, for the reflection. Zero turns it off.

vec3 flip(vec3 p) {
  return uMirror < 0.0 ? vec3(p.x, 2.0 * uMirror - p.y, p.z) : p;
}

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
  gl_Position = uCamera * vec4(flip(vPoint), 1.0);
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
  gl_Position = uCamera * vec4(flip(vPoint), 1.0);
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
uniform float uDay;       // 0 in the black room, 1 in the white one
uniform float uMirror;
uniform float uGlow;
uniform float uDim;       // how strongly this orbit stands out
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
  vec3 night = vec3(0.012);
  if (d.y > 0.02) night += 4.6 * panel(d.xz / d.y, vec2(-0.35, 0.25), vec2(0.95, 0.42), 0.10);
  if (d.x > 0.02) night += 3.2 * panel(d.yz / d.x, vec2(0.35, 0.35), vec2(1.10, 0.13), 0.04);
  if (d.x < -0.02) night += vec3(0.55, 0.60, 3.4) * panel(d.yz / -d.x, vec2(0.25, -0.45), vec2(0.90, 0.34), 0.14);
  vec3 day = vec3(mix(0.62, 1.7, smoothstep(-0.7, 0.8, d.y)));
  if (abs(d.x) > 0.02) day *= 1.0 - 0.86 * panel(d.yz / abs(d.x), vec2(0.15, 0.2), vec2(1.2, 0.20), 0.08);
  return mix(night, day, uDay);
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
  float deep = mix(0.5, 1.0, smoothstep(0.1, 1.0, length(p)));
  float facing = max(dot(n, v), 0.0);
  float edge = pow(1.0 - facing, 5.0);
  float key = max(dot(n, normalize(vec3(-0.35, 1.0, 0.30))) * 0.62 + 0.38, 0.0);
  float side = max(dot(n, normalize(vec3(0.9, 0.2, 0.35))), 0.0);
  vec3 soft = vec3(1.35 * key * mix(0.18, 1.0, open) + 0.45 * side + 0.16) * deep;
  soft = mix(soft, soft * 0.85 + 0.45, uDay);
  vec3 mirror = room(reflect(-v, n)) * mix(0.3, 1.0, open) * deep;
  vec3 c;
  if (uFinish < 0.5) {
    c = base * soft + mirror * mix(0.05, 0.8, edge);
  } else if (uFinish < 1.5) {
    c = mirror * mix(base * 1.5 + 0.04, vec3(1.0), edge) * 1.1 + base * soft * 0.10;
  } else {
    // Glass: each colour bends by a slightly different amount on its way through.
    vec3 through = vec3(room(refract(-v, n, 1.0 / 1.44)).r,
                        room(refract(-v, n, 1.0 / 1.50)).g,
                        room(refract(-v, n, 1.0 / 1.57)).b);
    vec3 stain = mix(vec3(1.0), base * 1.5 + 0.08, 0.72);
    c = through * stain * 1.5 * mix(0.45, 1.0, deep) + mirror * mix(0.10, 1.2, edge) + base * (0.34 + 0.9 * pow(1.0 - facing, 2.0));
  }
  // The light that runs along the orbit.
  float behind = uHead - index;
  if (behind >= 0.0 && behind < uTail) {
    float glow = pow(1.0 - behind / uTail, 2.2);
    c = mix(c, mix(vec3(2.4) + base * 2.0, base * 0.2, uDay), glow * 0.85);
  }
  if (uGlow > 0.5) c = mix(vec3(3.0), vec3(0.02, 0.02, 0.9), uDay);
  c = film(c);
  c = mix(vec3(uDay), c, uDim);
  // The reflection in the floor fades with depth.
  if (uMirror < 0.0) c = mix(vec3(uDay), c, 0.30 * exp(-(p.y - uMirror) * 1.7));
  return c;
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

/** The floor: a ring with a mark every ten degrees, and in the white room a shadow. */
export const FLOOR = HEAD + `
uniform mat4 uCamera;
uniform float uFloor;
layout(location = 0) in vec2 aCorner;
out vec3 vPoint;
void main() {
  vPoint = vec3(aCorner.x * 4.0, uFloor, aCorner.y * 4.0);
  gl_Position = uCamera * vec4(vPoint, 1.0);
}
`

export const FLOOR_SKIN = HEAD + `
uniform mat4 uLamp;
uniform sampler2D uNear;
uniform sampler2D uWide;
uniform float uAngle;
uniform float uDay;
uniform float uRing;
in vec3 vPoint;
out vec4 oColor;
void main() {
  float r = length(vPoint.xz);
  float px = fwidth(r);
  float ring = smoothstep(px * 1.4, 0.0, abs(r - 1.95) - 0.002);
  float a = (atan(vPoint.z, vPoint.x) + uAngle) / 6.2831853 * 36.0;
  float pa = min(fwidth(a), 0.1);
  float mark = smoothstep(0.5 - pa - 0.008, 0.5 - 0.006, abs(fract(a) - 0.5));
  mark *= step(1.87, r) * step(r, 1.95);
  float line = max(ring, mark) * uRing;
  vec3 q = (uLamp * vec4(vPoint, 1.0)).xyz * 0.5 + 0.5;
  vec4 near = texture(uNear, q.xy), wide = texture(uWide, q.xy);
  float shade = (0.30 * near.a + 0.22 * wide.a) * uDay;
  // Dark lines and shadows on white, faint light lines on black.
  float alpha = max(shade, line * mix(0.24, 0.20, uDay));
  vec3 tint = mix(vec3(0.0), wide.a > 0.0 ? wide.rgb / wide.a * 0.35 : vec3(0.0), 0.6);
  oColor = vec4(mix(vec3(0.75, 0.77, 1.0), tint, uDay), 1.0) * alpha;
}
`

/** A flat sheet that cuts the orbit. */
export const SHEET_SKIN = HEAD + `
uniform float uDay;
uniform float uShow;
in vec3 vPoint;
out vec4 oColor;
void main() {
  vec2 d = 1.3 - abs(vPoint.xz);
  float inside = min(d.x, d.y);
  float line = smoothstep(fwidth(inside) * 1.5, 0.0, abs(inside) - 0.002);
  float a = (inside > 0.0 ? 0.10 : 0.0) + line * 0.75;
  oColor = vec4(mix(vec3(0.62, 0.66, 1.0), vec3(0.10, 0.09, 0.85), uDay), 1.0) * a * uShow;
}
`

// Liquid glass. Everything below works in device pixels, measured from the top left.

const PLANE = HEAD + `
uniform vec2 uView;
uniform vec4 uBox;        // centre x, centre y, half width, half height
uniform float uSpread;    // extra room around the box
layout(location = 0) in vec2 aCorner;
out vec2 vAt;
void main() {
  vAt = uBox.xy + aCorner * (uBox.zw + uSpread);
  gl_Position = vec4(vAt.x / uView.x * 2.0 - 1.0, 1.0 - vAt.y / uView.y * 2.0, 0.0, 1.0);
}
`
export const FLAT = PLANE

const SHAPE = `
uniform vec2 uView;
uniform vec4 uBox;
uniform float uRound;

/** Distance to the edge of a rounded box. Negative inside. */
float edge(vec2 p) {
  vec2 q = abs(p) - uBox.zw + uRound;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - uRound;
}
`

/**
 * A slowly folding field of indigo light. Noise displaces noise, which is what gives a
 * liquid its long curled shapes.
 */
const LIQUID = `
float grain(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
float wave(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x),
             mix(grain(i + vec2(0, 1)), grain(i + vec2(1, 1)), f.x), f.y);
}
float swell(vec2 p) {
  return wave(p) * 0.62 + wave(p * 2.03 + 17.1) * 0.28 + wave(p * 4.1 + 5.3) * 0.10;
}
vec3 liquid(vec2 p, float t) {
  vec2 a = vec2(swell(p + vec2(0.0, t * 0.11)), swell(p + vec2(5.2, 1.3 - t * 0.09)));
  vec2 b = vec2(swell(p + 2.6 * a + vec2(1.7 + t * 0.07, 9.2)), swell(p + 2.6 * a + vec2(8.3, 2.8 - t * 0.06)));
  float f = swell(p + 2.8 * b);
  vec3 c = mix(vec3(0.0), vec3(0.055, 0.045, 0.42), smoothstep(0.26, 0.50, f));
  c = mix(c, vec3(0.20, 0.19, 1.0), smoothstep(0.44, 0.64, f + (b.x - 0.5) * 0.35));
  c = mix(c, vec3(0.80, 0.84, 1.0), smoothstep(0.72, 0.96, f + (a.y - 0.42) * 0.55));
  return c;
}
`

export const GLASS = HEAD + SHAPE + `
uniform sampler2D uBack;
uniform float uBevel;     // width of the curved rim
uniform float uDepth;     // thickness of the slab
uniform float uBlur;      // frosting, as a texture level
uniform float uZoom;      // magnification
uniform vec4 uTint;
uniform float uLift;      // light under a pointer
uniform float uShade;     // shadow, for white rooms
uniform float uRim;
in vec2 vAt;
out vec4 oColor;

vec3 back(vec2 p) {
  vec2 uv = vec2(p.x, uView.y - p.y) / uView;
  // Clear glass squeezes the picture near the rim, so let the hardware pick a level there.
  if (uBlur < 0.05) return texture(uBack, uv).rgb;
  float turn = fract(52.98 * fract(dot(vAt, vec2(0.0671, 0.00584)))) * 6.283;
  float reach = exp2(uBlur);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float r = sqrt((float(i) + 0.5) / 12.0) * reach * 1.6, a = float(i) * 2.4 + turn;
    sum += textureLod(uBack, uv + r * vec2(cos(a), sin(a)) / uView, uBlur).rgb;
  }
  return sum / 12.0;
}

void main() {
  vec2 p = vAt - uBox.xy;
  float d = edge(p);
  float cover = clamp(0.5 - d, 0.0, 1.0);
  float below = edge(p - vec2(0.0, uBevel * 0.5));
  // The shadow reaches zero before the drawn area ends, so no box shows around it.
  float far = clamp(1.0 - max(below, 0.0) / (uBevel * 2.2), 0.0, 1.0);
  float shadow = uShade * far * far * far;
  if (cover <= 0.0) {
    oColor = vec4(0.0, 0.0, 0.0, shadow);
    return;
  }
  // Which way the nearest edge lies.
  vec2 h = vec2(0.75, 0.0);
  vec2 g = vec2(edge(p + h.xy) - edge(p - h.xy), edge(p + h.yx) - edge(p - h.yx));
  g /= max(length(g), 1e-4);

  // The rim rises like a lens: steep at the edge and flat where it meets the top.
  float x = clamp(-d / uBevel, 0.004, 1.0);
  float u = 1.0 - x, u4 = u * u * u * u;
  float height = pow(1.0 - u4, 0.25);
  float slope = u * u * u * pow(1.0 - u4, -0.75);
  float tilt = atan(slope);

  // Snell's law, once for each colour, because blue bends more than red.
  vec3 index = vec3(1.46, 1.50, 1.55);
  vec3 bent = asin(sin(tilt) / index);
  vec3 shift = tan(tilt - bent) * (height * uBevel + uDepth);
  vec2 centre = uBox.xy + p / uZoom;
  vec3 c = vec3(back(centre - g * shift.r).r, back(centre - g * shift.g).g, back(centre - g * shift.b).b);
  c = mix(c, uTint.rgb, uTint.a);

  // Reflections: the room at a glancing angle, and two lamps that catch the rim.
  float glance = pow(1.0 - cos(tilt), 3.0);
  vec3 around = textureLod(uBack, vec2(vAt.x + g.x * uBevel * 3.0, uView.y - vAt.y - g.y * uBevel * 3.0) / uView, 4.0).rgb;
  c += around * glance * 0.55;
  float lamp = dot(g, normalize(vec2(-0.55, -0.84)));
  float line = smoothstep(uBevel * 0.02 + 2.4, 0.3, -d);
  float catch_ = pow(max(lamp, 0.0), 2.0) + 0.55 * pow(max(-lamp, 0.0), 3.0) + 0.10;
  c += uRim * (line * catch_ * 0.75 + glance * catch_ * 0.30);
  // Light gathers inside the rim on the side away from the lamp.
  c += min(uRim * uRim, 1.4) * 0.42 * pow(u, 1.6) * max(-lamp, 0.0) * (1.0 - glance);
  c += uLift * (0.02 + 0.06 * height);
  oColor = vec4(c * cover, cover + shadow * (1.0 - cover));
}
`

/** A groove, filled with liquid up to a point. */
export const TRACK_SKIN = HEAD + SHAPE + LIQUID + `
uniform float uFill;      // in pixels from the left
uniform float uTime;
uniform float uScale;
uniform vec4 uTint;
in vec2 vAt;
out vec4 oColor;
void main() {
  vec2 p = vAt - uBox.xy;
  float cover = clamp(0.5 - edge(p), 0.0, 1.0);
  float from = p.x + uBox.z;
  // The liquid ends in a rounded front, which the thumb then magnifies.
  float half_ = uFill * 0.5;
  vec2 q = abs(vec2(from - half_, p.y)) - vec2(half_, uBox.w) + uRound;
  float front = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - uRound;
  float full = clamp(0.5 - front, 0.0, 1.0);
  vec3 wet = liquid(vAt / (150.0 * uScale), uTime * 2.2) * 0.8 + vec3(0.13, 0.12, 0.72);
  oColor = mix(vec4(uTint.rgb, 1.0) * uTint.a, vec4(wet, 1.0), full) * cover;
}
`

export const LIQUID_SKIN = HEAD + SHAPE + LIQUID + `
uniform float uTime;
uniform float uScale;
uniform vec2 uPointer;
uniform float uFade;      // 1 melts the top and bottom into black, 2 keeps only the lower corners
uniform float uPower;
in vec2 vAt;
out vec4 oColor;
void main() {
  vec2 p = vAt - uBox.xy;
  float cover = clamp(0.5 - edge(p), 0.0, 1.0);
  vec2 q = p / (430.0 * uScale);
  // The surface gives way around the pointer.
  vec2 away = (vAt - uPointer) / (260.0 * uScale);
  q += away * exp(-dot(away, away)) * 0.35;
  vec3 c = liquid(q + 3.0, uTime);
  float rim = min(p.y + uBox.w, uBox.w - p.y) / (uBox.w * 0.9);
  if (uFade > 1.5) {
    vec2 k = p / uBox.zw;
    c = mix(c, vec3(0.16, 0.15, 0.95) * c.b, 0.8);
    // Black stays black: only the two lower corners carry light.
    float corner = length((abs(k) - vec2(1.05, 0.0)) * vec2(1.0, 0.0) + vec2(0.0, k.y - 1.05) * 0.8);
    c *= pow(smoothstep(0.85, 0.0, corner), 1.4);
  } else {
    c *= mix(1.0, smoothstep(0.0, 1.0, rim), uFade);
  }
  c *= uPower;
  oColor = vec4(c + (grain(vAt) - 0.5) / 128.0, 1.0) * cover;
}
`

export const FILL_SKIN = HEAD + `
uniform vec4 uTint;
in vec2 vAt;
out vec4 oColor;
void main() {
  oColor = vec4(uTint.rgb, 1.0) * uTint.a;
}
`

/** A picture or a block of words, placed exactly on the pixel grid. */
export const INK_SKIN = HEAD + `
uniform sampler2D uInk;
uniform vec4 uBox;
in vec2 vAt;
out vec4 oColor;
void main() {
  oColor = texture(uInk, (vAt - uBox.xy) / uBox.zw * 0.5 + 0.5);
}
`

/** Copies a picture to the target, unchanged. */
export const COPY = HEAD + `
uniform sampler2D uFrom;
in vec2 vAt;
out vec4 oColor;
void main() {
  oColor = vec4(texture(uFrom, vAt).rgb, 1.0);
}
`
