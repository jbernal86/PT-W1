// The close-up layer of the athlete's surface, as GLSL: what skin, a rash guard and spats have on them that is too fine for
// the mesh. Everything is placed analytically in the rest pose, from the same landmarks the body was sculpted from.
import { HAND, TOES } from './bodySdf';
import { buildRig, thumbDir } from './skeleton';

const f = (n: number) => n.toFixed(5);
const list = (a: number[]) => `float[${a.length}](${a.map(f).join(', ')})`;
const rest = buildRig({ sex: 'm', height: 1.8, build: 0 }).rest;
const wrist = rest.handL, thumb = rest.thumbAL, elbow = rest.forearmL, knee = rest.shinL;
const td = thumbDir('L');
const c = Math.SQRT1_2;

export const SKIN_GLSL = `
const float H_Z[4] = ${list(HAND.z)};
const float H_BASE[4] = ${list(HAND.base)};
const float H_LEN[4] = ${list(HAND.len)};
const float H_FAN[4] = ${list(HAND.fan)};
const float H_R[4] = ${list(HAND.r)};
const float T_X[5] = ${list(TOES.x)};
const float T_LEN[5] = ${list(TOES.len)};
const float T_R[5] = ${list(TOES.r)};

// a nail: pinker and smoother than the skin around it, with a fine edge
void rfNail(vec2 q, vec2 half_, float px, inout vec3 col) {
  float d = (length(q / half_) - 1.0) * min(half_.x, half_.y);          // about the distance to the rim, meters
  float inside = 1.0 - smoothstep(-px, px, d);
  float fade = rfFade(0.006, px);
  vec3 nail = col * vec3(1.05, 0.93, 0.93) + vec3(0.025, 0.012, 0.012);
  nail = mix(nail, col * 1.12 + 0.05, smoothstep(0.45, 0.85, q.x / half_.x));      // the free edge is pale
  col = mix(col, nail, inside * 0.85 * fade);
  col *= 1.0 - 0.3 * rfLine(d, 0.0004, px) * fade;
  rfSkinRough = mix(rfSkinRough, 0.3, inside * fade);
  rfGloss = max(rfGloss, inside * 0.4 * fade);
  rfBump += inside * 0.00025 * fade;
}

void rfSkinDetail(vec3 p, float ax, float px, inout vec3 col) {
  float skin = 1.0 - rfHair;
  float onSkin = skin * uInk;                                            // the painted athletes keep even colour
  // uneven colour: broad patches and a fine speckle
  float broad = rfNoise3(p * 38.0) - 0.5, fine = rfNoise3(p * 210.0) - 0.5;
  col *= 1.0 + onSkin * (broad * vec3(0.11, -0.005, -0.035) + fine * 0.07 * rfFade(0.0048, px) * vec3(1.0));
  float pore = rfNoise3(p * 880.0) - 0.5;
  float poreFade = rfFade(0.0022, px);
  rfBump += skin * (pore * 0.00012 * poreFade + fine * 0.00018 * rfFade(0.0048, px));
  rfSkinRough = 0.56 + 0.2 * (rfNoise3(p * 120.0 + 9.0) - 0.5) + pore * 0.12 * poreFade;

  float red = 0.0;
  // elbows, knees, heels, the tip of the nose, the rims of the ears
  red += exp(-dot(vec3(ax, p.y, p.z) - vec3(${f(elbow[0])}, ${f(elbow[1])}, ${f(elbow[2] - 0.03)}), vec3(ax, p.y, p.z) - vec3(${f(elbow[0])}, ${f(elbow[1])}, ${f(elbow[2] - 0.03)})) / 0.0007);
  red += exp(-dot(vec3(ax, p.y, p.z) - vec3(${f(knee[0])}, ${f(knee[1])}, 0.05), vec3(ax, p.y, p.z) - vec3(${f(knee[0])}, ${f(knee[1])}, 0.05)) / 0.0011);
  red += (1.0 - smoothstep(0.02, 0.06, p.y)) * (1.0 - smoothstep(-0.04, -0.02, p.z));
  vec3 nose = vec3(p.x, p.y - 1.652, p.z - 0.115);
  red += 0.6 * exp(-dot(nose, nose) / 0.00018);
  red += 0.7 * smoothstep(0.076, 0.086, ax) * smoothstep(1.62, 1.65, p.y) * (1.0 - smoothstep(1.71, 1.73, p.y));

  // ---- hands ----
  if (ax > ${f(wrist[0] - 0.04)} && p.y < ${f(wrist[1] + 0.03)} && p.y > 0.85) {
    vec3 q = vec3(ax, p.y, p.z) - vec3(${f(wrist[0])}, ${f(wrist[1])}, ${f(wrist[2])});
    float along = (q.x - q.y) * ${f(c)}, dorsal = (q.x + q.y) * ${f(c)}, lat = q.z;
    for (int i = 0; i < 4; i++) {
      vec2 dir = vec2(cos(H_FAN[i]), sin(H_FAN[i]));
      vec2 r = vec2(along - H_BASE[i], lat - H_Z[i]);
      float t = dot(r, dir), v = dot(r, vec2(-dir.y, dir.x)), rad = H_R[i];
      if (abs(v) > rad * 1.15 || t < -0.02) continue;
      float u = t / H_LEN[i];
      // creases over the two joints, deeper on the palm side
      float crease = rfLine(t - ${f(HAND.joint[0])} * H_LEN[i], 0.0006, px) + rfLine(t - ${f(HAND.joint[1])} * H_LEN[i], 0.0005, px)
        + 0.6 * rfLine(t - ${f(HAND.joint[0])} * H_LEN[i] - 0.0028, 0.0004, px);
      col = mix(col, col * vec3(0.72, 0.56, 0.52), min(crease, 1.0) * (dorsal < 0.0 ? 0.75 : 0.5) * onSkin);
      rfBump -= crease * 0.00018;
      if (dorsal > 0.0) {
        red += exp(-(t * t + v * v) / 0.00008) + 0.6 * exp(-pow(t - ${f(HAND.joint[0])} * H_LEN[i], 2.0) / 0.00003);
        if (dorsal > rad * 0.35 && u > 0.7) rfNail(vec2(t - 0.885 * H_LEN[i], v), vec2(0.105 * H_LEN[i], rad * 0.62), px, col);
      }
    }
    // the lines of the palm
    if (dorsal < -0.004 && along < 0.095) {
      float l1 = along - 0.074 + 0.55 * lat * lat / 0.04 - 0.18 * lat;
      float l2 = along - 0.058 - 0.55 * lat;
      float thenar = length(vec2(along - 0.036, (lat - 0.036) * 1.1)) - 0.034;
      float lines = rfLine(l1, 0.0005, px) * step(-0.035, lat) * step(lat, 0.022) + rfLine(l2, 0.0005, px) * step(-0.022, lat) * step(lat, 0.026)
        + rfLine(thenar, 0.0005, px) * step(0.012, along) * step(along, 0.072);
      col = mix(col, col * vec3(0.72, 0.55, 0.5), min(lines, 1.0) * 0.6 * onSkin);
      rfBump -= lines * 0.00016;
    }
    // thumb nail
    vec3 td = vec3(${td.map(f).join(', ')});
    vec3 tq = vec3(ax, p.y, p.z) - vec3(${f(thumb[0])}, ${f(thumb[1])}, ${f(thumb[2])});
    float tt = dot(tq, td);
    vec3 off = tq - td * tt;
    vec3 up = normalize(vec3(${f(c)}, ${f(c)}, 0.0) - td * dot(vec3(${f(c)}, ${f(c)}, 0.0), td));
    if (tt > 0.045 && tt < 0.085 && length(off) < 0.016 && dot(off, up) > 0.0035) rfNail(vec2(tt - 0.063, dot(off, cross(up, td))), vec2(0.009, 0.0068), px, col);
  }

  // ---- feet: the mesh only resolves the toes as a scalloped edge, so the creases between them and the nails are drawn ----
  if (p.y < 0.062 && p.z > 0.09) {
    float tx = ax - uFootX;
    for (int i = 0; i < 5; i++) {
      if (i < 4) {
        float mid = 0.5 * (T_X[i] + T_R[i] * 0.95 + T_X[i + 1] - T_R[i + 1] * 0.95);
        float crease = rfLine(tx - mid, 0.0006, px) * smoothstep(0.112, 0.126, p.z);
        col = mix(col, col * mix(vec3(0.5), vec3(0.55, 0.38, 0.34), uInk), min(crease, 1.0) * 0.65);
        rfBump -= crease * 0.0003;
      }
      if (p.y > T_R[i] * 1.15 && abs(tx - T_X[i]) < T_R[i])
        rfNail(vec2(p.z - (${f(TOES.z)} + T_LEN[i] - 0.0085), tx - T_X[i]), vec2(0.0085, T_R[i] * 0.66), px, col);
    }
  }
  col *= mix(vec3(1.0), vec3(1.05, 0.875, 0.85), clamp(red, 0.0, 1.0) * onSkin * 0.75);

  // ---- the scalp of a shaved head: a faint shadow with a grain to it, inside the hairline ----
  if (uHairStyle < 0.5 && p.y > 1.6) {
    float hl = smoothstep(-0.002, 0.007, rfHairline(p, 0.0));
    float grain = rfNoise3(p * 1500.0) - 0.5;
    float gf = rfFade(0.0016, px);
    col = mix(col, col * mix(vec3(0.6, 0.62, 0.66), uBrow * 1.4 + 0.12, 0.35), hl * onSkin * (0.2 + grain * 0.5 * gf));
    rfBump += hl * grain * 0.00016 * gf;
    rfSkinRough = mix(rfSkinRough, 0.47 + grain * 0.2 * gf, hl * smoothstep(1.69, 1.74, p.y));
  }
}

// ---- the rash guard and spats: panels, seams and ribbing ------------------------------------------------------
float rfSeg(vec2 q, vec2 a, vec2 b) {
  vec2 ab = b - a;
  return length(q - a - ab * clamp(dot(q - a, ab) / dot(ab, ab), 0.0, 1.0));
}
void rfKit(vec3 p, float ax, float px, float aa, float inTop, float inBottom, inout vec3 cloth, inout float seam) {
  if (inTop > 0.0) {
    // raglan sleeves: a seam from the collar down into the armpit, front and back
    float rag = rfSeg(vec2(ax, p.y), vec2(0.064, 1.545), vec2(uRigA.x - 0.05, 1.37));
    seam = max(seam, (rfLine(rag, 0.0008, px) * 0.75 + rfLine(rag - 0.0038, 0.0003, px) * 0.3) * inTop);
    // the ribbed collar
    float band = (1.0 - smoothstep(0.011 * uScale - aa, 0.011 * uScale + aa, vG.x)) * step(1.45, p.y) * step(ax, 0.11) * inTop;
    cloth = mix(cloth, cloth * 0.72 + 0.006, band);
    seam = max(seam, rfLine(vG.x - 0.012 * uScale, 0.0006 * uScale, aa) * step(1.45, p.y) * step(ax, 0.11));
    rfBump += band * sin(atan(p.x, p.z + 0.012) * 130.0) * 0.00018 * rfFade(0.0033, px);
    // side panels down the ribs
    float panel = abs(p.z + 0.014) - 0.036 - 0.1 * clamp(p.y - 1.15, 0.0, 0.2);
    float flank = step(0.09, ax) * (1.0 - smoothstep(0.185, 0.2, ax)) * (1.0 - smoothstep(1.34, 1.36, p.y)) * inTop;
    cloth = mix(cloth, cloth * 0.8 + 0.008, (1.0 - smoothstep(-px, px, panel)) * flank);
    seam = max(seam, rfLine(panel, 0.0006, px) * flank);
  }
  float leg = inBottom * (1.0 - inTop);
  if (leg > 0.0) {
    // a seam sweeping from the hip to the inside of the knee, a panel over each knee, a band at the ankle
    float sweep = rfSeg(vec2(ax, p.y), vec2(0.17, 0.985), vec2(0.06, 0.66));
    seam = max(seam, rfLine(sweep, 0.0008, px) * step(0.0, p.z) * leg);
    float yk = p.y - 0.505 - 1.6 * (ax - 0.102) * (ax - 0.102) / 0.1;
    seam = max(seam, (rfLine(yk - 0.072, 0.0007, px) + rfLine(yk + 0.072, 0.0007, px)) * step(0.0, p.z) * leg);
    float seat = rfSeg(vec2(ax, p.y), vec2(0.0, 0.9), vec2(0.165, 0.99));
    seam = max(seam, rfLine(seat, 0.0008, px) * step(p.z, -0.03) * leg);
    seam = max(seam, rfLine(p.x, 0.0007, px) * step(0.8, p.y) * step(p.y, 1.01) * leg * 0.8);
  }
}

// ---- the technical view: one hue per athlete, the trunk darker, the ends of the limbs paler, bands at the joints ----
vec3 rfTechnical(vec3 p, float ax, float px, vec3 bare) {
  vec3 id = uIdent, white = vec3(1.0);
  float along = (ax - uRigA.x) * ${f(c)} - (p.y - uRigA.y) * ${f(c)};
  vec3 aq = vec3(ax - uRigA.x - along * ${f(c)}, p.y - uRigA.y + along * ${f(c)}, p.z + 0.014);
  float arm = step(-0.015, along) * (1.0 - smoothstep(0.078 + uGi * 0.01, 0.086 + uGi * 0.01, length(aq))) * step(0.15, ax);
  arm = max(arm, step(0.45, ax) * step(0.5, p.y));                          // a spread thumb is still the hand
  float head = smoothstep(1.535, 1.555, p.y);
  float leg = (1.0 - arm) * (1.0 - smoothstep(-0.008, 0.008, p.y - 0.93 - 0.45 * (ax - 0.09)));
  vec3 c = id * 0.5;                                                                   // the trunk
  c = mix(c, id, leg);
  c = mix(c, mix(id, white, 0.22), leg * (1.0 - smoothstep(0.5, 0.51, p.y)));          // shins
  c = mix(c, mix(id, white, 0.6), leg * (1.0 - smoothstep(0.082, 0.09, p.y)));         // feet
  c = mix(c, id, arm);
  c = mix(c, mix(id, white, 0.22), arm * smoothstep(0.296, 0.304, along));             // forearms
  c = mix(c, mix(id, white, 0.6), arm * smoothstep(0.556, 0.566, along));              // hands
  // the face keeps its features, so it is clear which way a head is turned
  float lum = dot(bare, vec3(0.3, 0.6, 0.1)) / max(dot(uSkin, vec3(0.3, 0.6, 0.1)), 0.001);
  vec3 hc = mix(id, white, 0.42) * mix(1.0, clamp(lum, 0.2, 1.0), smoothstep(0.02, 0.045, p.z));
  hc = mix(hc, id * 0.62, rfHair);
  c = mix(c, hc, head * (1.0 - arm));
  // bands round the elbow, wrist, knee and ankle
  float band = arm * (rfLine(along - 0.3, 0.007, px) + rfLine(along - 0.562, 0.006, px))
    + leg * (rfLine(p.y - 0.505, 0.008, px) + rfLine(p.y - 0.088, 0.006, px));
  // front and back of the trunk: a pale V on the chest, a dark line down the spine
  float trunk = (1.0 - arm) * (1.0 - head) * (1.0 - leg);
  float vee = rfLine(p.y - 1.29 - 0.75 * ax, 0.012, px) * step(ax, 0.11) * step(0.03, p.z) * trunk;
  c = mix(c, mix(id, white, 0.75), vee);
  band += rfLine(p.x, 0.008, px) * step(p.z, -0.04) * trunk * step(1.05, p.y);
  // what can be gripped on a gi: the lapel and collar, the ends of sleeves and trousers
  float grip = 0.0;
  if (uGi > 0.5) {
    grip = (1.0 - smoothstep(0.019, 0.022, vX.w)) * step(0.0, vG.x);
    grip = max(grip, arm * step(0.462, along) * step(along, 0.5) * step(0.0, vG.x));
    grip = max(grip, leg * rfLine(p.y - uRigA.z - 0.018, 0.016, px) * step(0.0, vG.y));
  }
  c = mix(c, id * 0.28, grip);
  return mix(c, id * 0.16, min(band, 1.0));
}
`;
