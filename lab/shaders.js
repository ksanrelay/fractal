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
