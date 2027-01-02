import { Container, Geometry, Mesh, Shader, Texture, type TextureSource } from "pixi.js";
import { BANDS, bandsGone, BLADES, bladesGone, driftGone } from "./gusts";
import type { Effect, Own, Worn } from "./looks";
import type { Moment } from "./sway";

const vertex = `
in vec2 aPosition;
out vec2 vUv;
out vec2 vOwn;
out vec2 vPlace;
out vec4 vColor;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform mat3 uTransformMatrix;
uniform vec4 uColor;
uniform mat3 uInRoom;
uniform vec4 uFrame;
uniform vec4 uBox;
uniform float uRoom;
void main() {
  // With more room than the picture it goes below 0 and above 1.
  vOwn = (aPosition - 0.5) * uRoom + 0.5;
  vec3 own = vec3(uBox.xy + vOwn * uBox.zw, 1.0);
  vUv = uFrame.xy + vOwn * uFrame.zw;
  vPlace = (uInRoom * own).xy;
  vColor = uColor * uWorldColorAlpha;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * own).xy, 0.0, 1.0);
}`;

// Everything is worked out from places in the room, so a band goes on from one picture to the next.
const fragment = `
precision highp float;
in vec2 vUv;
in vec2 vOwn;
in vec2 vPlace;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform sampler2D uLightImage;
uniform sampler2D uDarkImage;
uniform vec4 uBands;
uniform vec4 uForm;
uniform vec2 uStrength;
uniform vec3 uLightColor;
uniform vec4 uOnly;
uniform vec4 uBlades;
uniform vec3 uBladesMore;
uniform vec4 uDrift;
uniform vec2 uDriftStrength;
uniform vec4 uFill;
uniform float uLighter;
uniform vec4 uPieces;
uniform vec4 uGlow;
uniform vec4 uRecolor;
uniform vec4 uTintTo;
uniform vec4 uHues;
uniform vec4 uFrame;
uniform float uRoom;
uniform float uSharp;
uniform float uOwnTime;
uniform float uOwnAmount;
uniform vec2 uOwnPixel;

float chance(vec2 at) {
  at = mod(at, ${BLADES}.0);
  vec3 p = fract(vec3(at.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float cloudy(vec2 at) {
  vec2 first = floor(at), part = at - first, soft = part * part * (3.0 - 2.0 * part);
  return mix(mix(chance(first), chance(first + vec2(1.0, 0.0)), soft.x), mix(chance(first + vec2(0.0, 1.0)), chance(first + 1.0), soft.x), soft.y);
}
float engineBand(float from) { return 1.0 - smoothstep(0.0, 1.0, abs(from)); }
float brightness(vec3 color) { return dot(color, vec3(0.299, 0.587, 0.114)); }

vec3 engineToHsv(vec3 color) {
  vec4 p = color.g < color.b ? vec4(color.bg, -1.0, 2.0 / 3.0) : vec4(color.gb, 0.0, -1.0 / 3.0);
  vec4 q = color.r < p.x ? vec4(p.xyw, color.r) : vec4(color.r, p.yzx);
  float range = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * range + 1e-6)), range / (q.x + 1e-6), q.x);
}
vec3 engineFromHsv(vec3 color) {
  vec3 p = abs(fract(color.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return color.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), color.y);
}
vec3 engineRecolored(vec3 before) {
  vec3 hsv = engineToHsv(before), now = before;
  if (uRecolor.x != 0.0) now = engineFromHsv(vec3(fract(hsv.x + uRecolor.x / 360.0), hsv.yz));
  now = mix(vec3(brightness(now)), now, uRecolor.y) * uRecolor.z;
  now = mix(now, vec3(1.0), uRecolor.w) * uTintTo.rgb;
  float part = uTintTo.a;
  if (uHues.y >= 0.0) {
    float away = abs(fract(hsv.x - uHues.x / 360.0 + 0.5) - 0.5) * 360.0;
    part *= 1.0 - smoothstep(uHues.y, uHues.y + max(uHues.z, 0.001), away);
    part *= smoothstep(uHues.w * 0.5, max(uHues.w, 0.001), hsv.y);
  }
  return clamp(mix(before, now, part), 0.0, 1.0);
}
/** Whether this point is still there. */
bool engineIsLeft() {
  vec2 grid = uPieces.xy, at = vOwn * grid, piece = floor(at);
  bool dots = uGlow.a < 3.0;
  float from = mod(uGlow.a, 3.0), own = chance(piece + 5.0), high = dots ? vOwn.y : (piece.y + 0.5) / grid.y;
  float late = from < 0.5 ? high : from < 1.5 ? 1.0 - high : own, far = dots ? distance(fract(at), vec2(0.5)) : chance(piece + 31.0) * 0.7;
  return uPieces.z < 1.0 && far <= 1.0 - 2.0 * uPieces.z + late;
}

//OWN

void main() {
  if (uPieces.z > 0.0 && !engineIsLeft()) discard;
  vec4 color = texture(uTexture, vUv);
  if (uRoom > 1.0) color *= step(0.0, vOwn.x) * step(vOwn.x, 1.0) * step(0.0, vOwn.y) * step(vOwn.y, 1.0);
  if (uTintTo.a > 0.0 && color.a > 0.0) color.rgb = engineRecolored(color.rgb / color.a) * color.a;
  vec3 more = vec3(1.0);
  if (uStrength.x + uStrength.y + uBladesMore.x > 0.0) {
    float width = uBands.x, every = uBands.y;
    float along = dot(vPlace, uForm.xy), across = dot(vPlace, vec2(-uForm.y, uForm.x));
    along += (cloudy(vec2(across / width, 3.0)) - 0.5) * 2.0 * uForm.z * width;
    float at = along / every - uBands.z, number = floor(at), one = mod(number, ${BANDS}.0);
    float inside = (at - number) * every, half_ = width * 0.5;
    // Each band has its own place and strength, and the dark one follows the light one.
    float spare = max(0.0, every - 2.0 * width), middle = width * 1.5 + spare * chance(vec2(one, 7.0));
    float patches = mix(1.0, smoothstep(0.3, 0.7, cloudy(vec2(inside / width + one * 17.0, across / width * 0.6))), uForm.w);
    float strong = patches * (0.6 + 0.4 * chance(vec2(one, 19.0)));
    if (uOnly.a > 0.0) {
      vec3 own = color.rgb / max(color.a, 0.001), hue = own - brightness(own), wanted = uOnly.rgb - brightness(uOnly.rgb);
      strong *= smoothstep(0.6, 0.9, dot(hue, wanted) / max(length(hue) * length(wanted), 0.0001)) * smoothstep(0.02, 0.1, length(hue));
    }
    float lit = strong * engineBand((inside - middle) / half_), light = uStrength.x;
    if (uBladesMore.x > 0.0 && lit > 0.0) {
      float blade = cloudy(vec2(vPlace.x / uBlades.x - uBladesMore.z, vPlace.y / uBlades.y)) + (chance(floor(vPlace)) - 0.5) * uBladesMore.y;
      light += uBladesMore.x * smoothstep(uBlades.z, uBlades.z + max(uBlades.w, 0.001), blade);
    }
    more += uLightColor * light * lit;
    more *= 1.0 - uStrength.y * strong * engineBand((inside - middle + width) / half_);
  }
  vec3 added = vec3(0.0);
  if (uDriftStrength.x + uDriftStrength.y > 0.0) {
    vec2 at = vPlace / uDrift.xy - uDrift.zw;
    added = texture(uLightImage, at).rgb * uDriftStrength.x * color.a;
    more *= 1.0 - min(1.0, uDriftStrength.y * brightness(texture(uDarkImage, at).rgb));
  }
  color.rgb = min(color.rgb * more + added, vec3(color.a));
  if (uPieces.z > 0.0) color.rgb = max(color.rgb, uGlow.rgb * color.a);
  color *= vColor;
  // After the picture's own tint, so that white is white.
  color.rgb = min(color.rgb * uLighter, vec3(color.a));
  finalColor = vec4(mix(color.rgb, uFill.rgb * color.a, uFill.a), color.a);
  //USE
}`.replaceAll("half_", "halfWidth");

/** What has to be known of a picture to paint it. All sizes are its own. */
export interface PaintLook { texture: Texture; width: number; height: number; anchorX: number; anchorY: number }

/** What a picture has now, at most one of each kind. */
export type Wearing = { [Kind in Effect["kind"]]?: { effect: Extract<Effect, { kind: Kind }>; amount: number } };
/** Leaves out what does nothing now, and what a sprite can do by itself. */
export function paintOf(worn: readonly Worn[]): Wearing | undefined {
  const needed = worn.filter(({ effect, amount }) => effect.kind !== "sway" && effect.kind !== "light" && amount > 0);
  return needed.length === 0 ? undefined : (Object.fromEntries(needed.map((one) => [one.effect.kind, one])) as Wearing);
}

/** The code of a game for one effect, and the names and kinds of its values. */
export interface OwnCode { name: string; text: string; values: Own["values"]; /** The names of its pictures. */ pictures: readonly string[] }
/** Where the code of the game begins, in the numbers of lines that a graphics card tells. */
const AFTER = 100000;
function fragmentWith(code: OwnCode | undefined): string {
  if (!code) return fragment.replace("//OWN", "").replace("//USE", "");
  const values = Object.entries(code.values).map(([name, value]) => `uniform ${typeof value === "number" ? "float" : `vec${value.length}`} ${name};`).join("\n");
  const pictures = code.pictures.map((name) => `uniform sampler2D ${name};`).join("\n");
  return fragment.replace("//OWN", () => `uniform float uNothing;
${values}
${pictures}
#define time uOwnTime
#define amount uOwnAmount
#define place vPlace
#define onePoint (1.0 / uSharp)
#define onePixel uOwnPixel
/** The picture at another point, from 0 to 1. There is nothing outside it. */
vec4 pictureAt(vec2 at) {
  vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
  vec4 found = texture(uTexture, uFrame.xy + at * uFrame.zw) * inside.x * inside.y;
  return found.a > 0.0 ? vec4(found.rgb / found.a, found.a) : vec4(0.0);
}
#line 1
${code.text}
#line ${AFTER}
`).replace("//USE", () => `if (vColor.a > 0.0) {
    // For the game without the multiplying, and without how much can be seen of the sprite.
    vec4 before = finalColor / vColor.a, after = effect(vec4(before.a > 0.0 ? before.rgb / before.a : vec3(0.0), before.a), vOwn);
    after = clamp(after, 0.0, 1.0);
    finalColor = vec4(after.rgb * after.a, after.a) * vColor.a + uNothing;
  }`);
}
/** What is wrong with the code of a game, in the words of the graphics card, or nothing. */
export function mistakeIn(gl: WebGLRenderingContext, code: OwnCode): string | undefined {
  const made = gl.createShader(gl.FRAGMENT_SHADER)!, painted = new Painted(new Container(), 0, code);
  gl.shaderSource(made, painted.node.shader!.glProgram.fragment!);
  painted.destroy();
  gl.compileShader(made);
  const fine = gl.getShaderParameter(made, gl.COMPILE_STATUS) as boolean, said = gl.getShaderInfoLog(made) ?? "";
  gl.deleteShader(made);
  if (fine || gl.isContextLost()) return undefined;
  return said.split("\n").map((line) => /^ERROR: \d+:(\d+): (.*)$/.exec(line.replace(/\0/g, ""))).filter((found) => found !== null).map(([, line, what]) => (Number(line) < AFTER - 1 ? `line ${line}: ${what}` : what)).join("\n") || said;
}

let square: Geometry | undefined;

/** A picture that is drawn with light and dark going over it. It is placed like a sprite, and takes no second pass. */
export class Painted {
  readonly node: Mesh<Geometry, Shader>;
  private readonly values;
  private readonly pictures: Record<string, TextureSource>;
  private readonly own: Record<string, number | Float32Array> | undefined;

  /** With code of the game it can only paint what has that code. */
  constructor(parent: Container, row: number, readonly code?: OwnCode) {
    square ??= new Geometry({ attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1] }, indexBuffer: [0, 1, 2, 0, 2, 3] });
    const four = () => ({ value: new Float32Array(4), type: "vec4<f32>" as const }), none = Texture.EMPTY.source;
    this.pictures = { uTexture: none, uLightImage: none, uDarkImage: none, ...Object.fromEntries((code?.pictures ?? []).map((name) => [name, none])) };
    const shader = Shader.from({
      gl: { vertex, fragment: fragmentWith(code), name: "painted" },
      resources: {
        ...this.pictures,
        ...(code && { own: Object.fromEntries(Object.entries<number | readonly number[]>({ ...code.values, uNothing: 0 }).map(([name, value]) => [name, typeof value === "number" ? { value, type: "f32" } : { value: new Float32Array(value), type: `vec${value.length}<f32>` }])) }),
        paint: {
          uInRoom: { value: new Float32Array(9), type: "mat3x3<f32>" }, uFrame: four(), uBox: four(), uBands: four(), uForm: four(), uOnly: four(), uBlades: four(), uDrift: four(),
          uFill: four(), uPieces: four(), uGlow: four(), uRecolor: four(), uTintTo: four(), uHues: four(), uLighter: { value: 1, type: "f32" },
          uRoom: { value: 1, type: "f32" }, uSharp: { value: 1, type: "f32" }, uOwnTime: { value: 0, type: "f32" }, uOwnAmount: { value: 0, type: "f32" }, uOwnPixel: { value: new Float32Array(2), type: "vec2<f32>" },
          uStrength: { value: new Float32Array(2), type: "vec2<f32>" }, uDriftStrength: { value: new Float32Array(2), type: "vec2<f32>" }, uLightColor: { value: new Float32Array(3), type: "vec3<f32>" }, uBladesMore: { value: new Float32Array(3), type: "vec3<f32>" },
        },
      },
    });
    this.values = shader.resources.paint.uniforms as Record<string, Float32Array> & Record<"uLighter" | "uRoom" | "uSharp" | "uOwnTime" | "uOwnAmount", number>;
    this.own = shader.resources.own?.uniforms as Record<string, number | Float32Array> | undefined;
    this.node = parent.addChild(new Mesh({ geometry: square, shader, zIndex: row }));
  }

  private use(name: string, source: TextureSource): void {
    if (this.pictures[name] === source) return;
    (this.node.shader!.resources as Record<string, unknown>)[name] = this.pictures[name] = source;
  }

  /** The node has to be in its place already. `sharp` is how many points of the screen one unit of the room has. `pictureOf` may not have a picture yet, and then it goes without. Says whether it has all. */
  paint({ texture, width, height, anchorX, anchorY }: PaintLook, wearing: Wearing, moment: Moment, sharp: number, pictureOf: (image: string) => { texture: Texture; detail: number } | undefined): boolean {
    const { values, node } = this, { source, frame } = texture, { fill, brighten, dissolve, recolor, own } = wearing, gusts = wearing.gusts?.effect, drift = wearing.drift?.effect;
    this.use("uTexture", source);
    values.uFrame!.set([frame.x / source.width, frame.y / source.height, frame.width / source.width, frame.height / source.height]);
    values.uBox!.set([-anchorX * width, -anchorY * height, width, height]);
    node.updateLocalTransform();
    const { a, b, c, d, tx, ty } = node.localTransform;
    values.uInRoom!.set([a, b, 0, c, d, 0, tx, ty, 1]);
    values.uFill!.set(fill ? [...fill.effect.color, fill.amount] : [0, 0, 0, 0]);
    values.uLighter = brighten ? 1 + (brighten.effect.light - 1) * brighten.amount : 1;
    values.uPieces!.set(dissolve ? [...dissolve.effect.grid, dissolve.amount, 0] : [1, 1, 0, 0]);
    if (dissolve) values.uGlow!.set([...dissolve.effect.glow, { top: 0, bottom: 1, all: 2 }[dissolve.effect.from] + (dissolve.effect.shape === "dots" ? 0 : 3)]);
    values.uTintTo!.set(recolor ? [...recolor.effect.tint, recolor.amount] : [1, 1, 1, 0]);
    if (recolor) {
      const { hue, saturation, brightness, pale, only } = recolor.effect;
      values.uRecolor!.set([hue, saturation, brightness, pale]);
      values.uHues!.set(only ? [only.hue, only.width, only.soft, only.saturation] : [0, -1, 0, 0]);
    }
    let whole = true;
    values.uRoom = own?.effect.room ?? 1;
    if (own) {
      const { always, values: given } = own.effect;
      values.uOwnTime = always ? moment.always : moment.game;
      values.uOwnAmount = own.amount;
      // How many points of the screen the picture is high, for soft edges that are one point wide.
      values.uOwnPixel!.set([source.width / source.pixelWidth / frame.width, source.height / source.pixelHeight / frame.height]);
      for (const [name, image] of Object.entries(own.effect.pictures)) {
        const picture = pictureOf(image);
        if (picture) picture.texture.source.style.addressMode = "repeat";
        else whole = false;
        this.use(name, (picture?.texture ?? Texture.EMPTY).source);
      }
      values.uSharp = height * Math.abs(node.scale.y) * sharp;
      for (const [name, value] of Object.entries(given)) {
        if (typeof value === "number") this.own![name] = value;
        else (this.own![name] as Float32Array).set(value);
      }
    }
    values.uStrength!.set(gusts ? [gusts.light, gusts.dark] : [0, 0]);
    const blades = gusts?.blades;
    values.uBladesMore!.set(blades ? [blades.strength, blades.grain, bladesGone(gusts!, blades, moment)] : [0, 0, 0]);
    if (blades) values.uBlades!.set([...blades.size, blades.threshold, blades.soft]);
    if (gusts) {
      const angle = (gusts.angle * Math.PI) / 180;
      values.uBands!.set([gusts.width, gusts.every, bandsGone(gusts, moment), 0]);
      values.uForm!.set([Math.cos(angle), Math.sin(angle), gusts.rough, gusts.patchy]);
      values.uLightColor!.set(gusts.color);
      values.uOnly!.set(gusts.only ? [...gusts.only, 1] : [0, 0, 0, 0]);
    }
    const found = (image: string | undefined) => (image === undefined ? undefined : pictureOf(image)), light = found(drift?.lightImage), dark = found(drift?.darkImage), first = light ?? dark;
    for (const one of [light, dark]) if (one) one.texture.source.style.addressMode = "repeat";
    this.use("uLightImage", (light?.texture ?? Texture.EMPTY).source);
    this.use("uDarkImage", (dark?.texture ?? Texture.EMPTY).source);
    values.uDriftStrength!.set([light ? drift!.light : 0, dark ? drift!.dark : 0]);
    if (drift && first) {
      const size = drift.size ?? [first.texture.width / first.detail, first.texture.height / first.detail];
      values.uDrift!.set([...size, ...driftGone(drift, size, moment)]);
    }
    return whole && (light !== undefined || drift?.lightImage === undefined) && (dark !== undefined || drift?.darkImage === undefined);
  }

  destroy(): void {
    const shader = this.node.shader;
    this.node.destroy();
    shader?.destroy();
  }

  /** Before a picture is taken away. */
  letGo(source: TextureSource): void {
    for (const name of Object.keys(this.pictures)) if (this.pictures[name] === source) this.use(name, Texture.EMPTY.source);
  }
}
