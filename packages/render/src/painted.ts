import { Geometry, Mesh, Shader, Texture, type Container, type TextureSource } from "pixi.js";
import { BANDS, bandsGone, BLADES, bladesGone, driftGone, type Drift, type Gusts } from "./gusts";
import type { Moment } from "./sway";

const vertex = `
in vec2 aPosition;
out vec2 vUv;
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
void main() {
  vec3 own = vec3(uBox.xy + aPosition * uBox.zw, 1.0);
  vUv = uFrame.xy + aPosition * uFrame.zw;
  vPlace = (uInRoom * own).xy;
  vColor = uColor * uWorldColorAlpha;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * own).xy, 0.0, 1.0);
}`;

// Everything is worked out from places in the room, so a band goes on from one picture to the next.
const fragment = `
precision highp float;
in vec2 vUv;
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
float band(float from) { return 1.0 - smoothstep(0.0, 1.0, abs(from)); }
float brightness(vec3 color) { return dot(color, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec4 color = texture(uTexture, vUv);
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
    float lit = strong * band((inside - middle) / half_), light = uStrength.x;
    if (uBladesMore.x > 0.0 && lit > 0.0) {
      float blade = cloudy(vec2(vPlace.x / uBlades.x - uBladesMore.z, vPlace.y / uBlades.y)) + (chance(floor(vPlace)) - 0.5) * uBladesMore.y;
      light += uBladesMore.x * smoothstep(uBlades.z, uBlades.z + max(uBlades.w, 0.001), blade);
    }
    more += uLightColor * light * lit;
    more *= 1.0 - uStrength.y * strong * band((inside - middle + width) / half_);
  }
  vec3 added = vec3(0.0);
  if (uDriftStrength.x + uDriftStrength.y > 0.0) {
    vec2 at = vPlace / uDrift.xy - uDrift.zw;
    added = texture(uLightImage, at).rgb * uDriftStrength.x * color.a;
    more *= 1.0 - min(1.0, uDriftStrength.y * brightness(texture(uDarkImage, at).rgb));
  }
  finalColor = vec4(min(color.rgb * more + added, vec3(color.a)), color.a) * vColor;
}`.replaceAll("half_", "halfWidth");

/** What has to be known of a picture to paint it. All sizes are its own. */
export interface PaintLook { texture: Texture; width: number; height: number; anchorX: number; anchorY: number }

let square: Geometry | undefined;

/** A picture that is drawn with light and dark going over it. It is placed like a sprite, and takes no second pass. */
export class Painted {
  readonly node: Mesh<Geometry, Shader>;
  private readonly values;
  private readonly pictures: Record<"uTexture" | "uLightImage" | "uDarkImage", TextureSource>;

  constructor(parent: Container, row: number) {
    square ??= new Geometry({ attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1] }, indexBuffer: [0, 1, 2, 0, 2, 3] });
    const four = () => ({ value: new Float32Array(4), type: "vec4<f32>" as const }), none = Texture.EMPTY.source;
    this.pictures = { uTexture: none, uLightImage: none, uDarkImage: none };
    const shader = Shader.from({
      gl: { vertex, fragment, name: "painted" },
      resources: {
        ...this.pictures,
        paint: {
          uInRoom: { value: new Float32Array(9), type: "mat3x3<f32>" }, uFrame: four(), uBox: four(), uBands: four(), uForm: four(), uOnly: four(), uBlades: four(), uDrift: four(),
          uStrength: { value: new Float32Array(2), type: "vec2<f32>" }, uDriftStrength: { value: new Float32Array(2), type: "vec2<f32>" }, uLightColor: { value: new Float32Array(3), type: "vec3<f32>" }, uBladesMore: { value: new Float32Array(3), type: "vec3<f32>" },
        },
      },
    });
    this.values = shader.resources.paint.uniforms as Record<string, Float32Array>;
    this.node = parent.addChild(new Mesh({ geometry: square, shader, zIndex: row }));
  }

  private use(name: keyof Painted["pictures"], source: TextureSource): void {
    if (this.pictures[name] === source) return;
    (this.node.shader!.resources as Record<string, unknown>)[name] = this.pictures[name] = source;
  }

  /** The node has to be in its place already. `pictureOf` may not have a picture yet, and then it goes without. Says whether it has all. */
  paint({ texture, width, height, anchorX, anchorY }: PaintLook, gusts: Gusts | undefined, drift: Drift | undefined, moment: Moment, pictureOf: (image: string) => { texture: Texture; detail: number } | undefined): boolean {
    const { values, node } = this, { source, frame } = texture;
    this.use("uTexture", source);
    values.uFrame!.set([frame.x / source.width, frame.y / source.height, frame.width / source.width, frame.height / source.height]);
    values.uBox!.set([-anchorX * width, -anchorY * height, width, height]);
    node.updateLocalTransform();
    const { a, b, c, d, tx, ty } = node.localTransform;
    values.uInRoom!.set([a, b, 0, c, d, 0, tx, ty, 1]);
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
    return (light !== undefined || drift?.lightImage === undefined) && (dark !== undefined || drift?.darkImage === undefined);
  }

  destroy(): void {
    const shader = this.node.shader;
    this.node.destroy();
    shader?.destroy();
  }

  /** Before a picture is taken away. */
  letGo(source: TextureSource): void {
    for (const name of ["uTexture", "uLightImage", "uDarkImage"] as const) if (this.pictures[name] === source) this.use(name, Texture.EMPTY.source);
  }
}
