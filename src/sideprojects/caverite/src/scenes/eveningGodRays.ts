import Phaser from "phaser";

import { EVENING_PARALLAX_DISPLAY_KEY } from "@/scenes/eveningParallax";

export const EVENING_GOD_RAYS_PIPELINE_KEY = "evening-god-rays";

const LIGHT_X = 0.5;
// Post-FX texture coordinates start at the bottom, so a negative Y places the
// sunset just below the visible horizon.
const LIGHT_Y = -0.15;
const EXPOSURE = 0.3;
const SAMPLE_DENSITY = 0.92;
const OCCLUSION_STRENGTH = 2.2;
const RAY_COLOR = { r: 1, g: 0.9, b: 0.68 } as const;
/** Bloom spread in screen pixels; a tile is 32 px wide at the play-camera zoom. */
const BACKDROP_BLOOM_RADIUS = 0;
const BACKDROP_BLOOM_STRENGTH = 0.6;
const BACKDROP_BLOOM_Y_OFFSET = 2;

const FRAGMENT_SHADER = `
#define SHADER_NAME EVENING_GOD_RAYS

precision mediump float;

uniform sampler2D uMainSampler;
uniform sampler2D uBackdropSampler;
uniform vec2 uLightPosition;
uniform vec3 uRayColor;
uniform float uExposure;
uniform float uDensity;
uniform float uOcclusionStrength;
uniform float uTime;
uniform vec2 uTexelSize;
uniform float uBackdropBloomRadius;
uniform float uBackdropBloomStrength;
uniform float uBackdropBloomYOffset;

varying vec2 outTexCoord;

const int SAMPLE_COUNT = 64;

float beamPattern(vec2 ray, float time) {
  float angle = atan(ray.x, ray.y);
  float drift = sin(time * 0.055) * 0.08;
  float broad = sin(angle * 10.0 + drift);
  float detail = sin(angle * 23.0 - time * 0.025);
  float variation = 0.58 + broad * 0.27 + detail * 0.15;
  return mix(0.08, 1.0, smoothstep(0.43, 0.76, variation));
}

vec3 backdropAt(vec2 uv) {
  return texture2D(
    uBackdropSampler,
    vec2(uv.x, 1.0 - uv.y)
  ).rgb;
}

float occlusionFor(vec3 sceneColor, vec3 backdropColor) {
  float difference = length(sceneColor - backdropColor);
  return smoothstep(0.025, 0.11, difference);
}

float occlusionAt(vec2 uv) {
  vec3 sceneColor = texture2D(uMainSampler, uv).rgb;
  return occlusionFor(sceneColor, backdropAt(uv));
}

void addBackdropBloomSample(
  vec2 uv,
  float weight,
  inout vec3 bloomColor
) {
  vec2 sampleUv = clamp(uv, 0.0, 1.0);
  vec3 backdropColor = backdropAt(sampleUv);
  vec3 sceneColor = texture2D(uMainSampler, sampleUv).rgb;
  float backdropVisibility = 1.0
    - occlusionFor(sceneColor, backdropColor);
  bloomColor += backdropColor * backdropVisibility * weight;
}

vec3 backdropBloomAt(vec2 uv) {
  vec2 radius = uTexelSize * uBackdropBloomRadius;
  vec2 halfRadius = radius * 0.5;
  vec3 bloomColor = vec3(0.0);

  // Normalized 5x5 binomial kernel: the separable weights [1, 4, 6, 4, 1]
  // closely approximate a Gaussian while remaining in this single pass.
  addBackdropBloomSample(uv + vec2(-radius.x, -radius.y), 0.00390625, bloomColor);
  addBackdropBloomSample(uv + vec2(-halfRadius.x, -radius.y), 0.015625, bloomColor);
  addBackdropBloomSample(uv + vec2(0.0, -radius.y), 0.0234375, bloomColor);
  addBackdropBloomSample(uv + vec2(halfRadius.x, -radius.y), 0.015625, bloomColor);
  addBackdropBloomSample(uv + vec2(radius.x, -radius.y), 0.00390625, bloomColor);

  addBackdropBloomSample(uv + vec2(-radius.x, -halfRadius.y), 0.015625, bloomColor);
  addBackdropBloomSample(uv - halfRadius, 0.0625, bloomColor);
  addBackdropBloomSample(uv + vec2(0.0, -halfRadius.y), 0.09375, bloomColor);
  addBackdropBloomSample(uv + vec2(halfRadius.x, -halfRadius.y), 0.0625, bloomColor);
  addBackdropBloomSample(uv + vec2(radius.x, -halfRadius.y), 0.015625, bloomColor);

  addBackdropBloomSample(uv + vec2(-radius.x, 0.0), 0.0234375, bloomColor);
  addBackdropBloomSample(uv + vec2(-halfRadius.x, 0.0), 0.09375, bloomColor);
  addBackdropBloomSample(uv, 0.140625, bloomColor);
  addBackdropBloomSample(uv + vec2(halfRadius.x, 0.0), 0.09375, bloomColor);
  addBackdropBloomSample(uv + vec2(radius.x, 0.0), 0.0234375, bloomColor);

  addBackdropBloomSample(uv + vec2(-radius.x, halfRadius.y), 0.015625, bloomColor);
  addBackdropBloomSample(uv + vec2(-halfRadius.x, halfRadius.y), 0.0625, bloomColor);
  addBackdropBloomSample(uv + vec2(0.0, halfRadius.y), 0.09375, bloomColor);
  addBackdropBloomSample(uv + halfRadius, 0.0625, bloomColor);
  addBackdropBloomSample(uv + vec2(radius.x, halfRadius.y), 0.015625, bloomColor);

  addBackdropBloomSample(uv + vec2(-radius.x, radius.y), 0.00390625, bloomColor);
  addBackdropBloomSample(uv + vec2(-halfRadius.x, radius.y), 0.015625, bloomColor);
  addBackdropBloomSample(uv + vec2(0.0, radius.y), 0.0234375, bloomColor);
  addBackdropBloomSample(uv + vec2(halfRadius.x, radius.y), 0.015625, bloomColor);
  addBackdropBloomSample(uv + radius, 0.00390625, bloomColor);

  return bloomColor;
}

void main() {
  vec2 uv = outTexCoord;
  vec4 scene = texture2D(uMainSampler, uv);
  vec2 ray = uv - uLightPosition;
  vec2 sampleStep = -ray * (uDensity / float(SAMPLE_COUNT));
  vec2 sampleUv = uv;
  float accumulatedOcclusion = 0.0;

  for (int index = 0; index < SAMPLE_COUNT; index++) {
    sampleUv += sampleStep;
    // The post-FX texture only contains the viewport. Extend its edge pixels
    // so off-screen samples inherit the boundary occlusion instead of being
    // treated as empty space.
    accumulatedOcclusion += occlusionAt(clamp(sampleUv, 0.0, 1.0));
  }

  float averageTransmission = 1.0
    - accumulatedOcclusion / float(SAMPLE_COUNT);
  float visibility = pow(
    clamp(averageTransmission, 0.0, 1.0),
    uOcclusionStrength * 2.5
  );
  float distanceFromSource = length(ray);
  float sourceFade = smoothstep(0.08, 0.7, distanceFromSource);
  // Keep the shafts visible through the upper viewport while retaining a
  // gradual distance falloff beyond it.
  float distanceFade = 1.0 - smoothstep(0.9, 1.85, distanceFromSource);
  float verticalProgress = clamp(
    (uv.y - uLightPosition.y) / (1.0 - uLightPosition.y),
    0.0,
    1.0
  );
  float upperFade = mix(1.0, 0.8, smoothstep(0.78, 1.0, verticalProgress));
  float rayAlpha = uExposure
    * visibility
    * beamPattern(ray, uTime)
    * sourceFade
    * distanceFade
    * upperFade;

  vec3 rayLitColor = scene.rgb
    + uRayColor * rayAlpha * (1.0 - scene.rgb);

  // Blur only backdrop pixels that remain visible in the composed scene, then
  // let their actual color spill onto tiles and every other occluder.
  float bloomReceiver = occlusionFor(scene.rgb, backdropAt(uv));
  vec2 bloomUv = uv - vec2(0.0, uTexelSize.y * uBackdropBloomYOffset);
  vec3 bloomLayer = clamp(
    backdropBloomAt(bloomUv) * uBackdropBloomStrength * bloomReceiver,
    0.0,
    1.0
  );
  vec3 resultColor = 1.0
    - (1.0 - rayLitColor) * (1.0 - bloomLayer);
  gl_FragColor = vec4(resultColor, scene.a);
}
`;

const registeredGames = new WeakSet<Phaser.Game>();

export class EveningGodRaysPipeline extends Phaser.Renderer.WebGL.Pipelines
  .PostFXPipeline {
  public constructor(game: Phaser.Game) {
    super({
      game,
      renderTarget: true,
      fragShader: FRAGMENT_SHADER,
    });
  }

  public override onDraw(
    renderTarget: Phaser.Renderer.WebGL.RenderTarget,
  ): void {
    const backdropTexture = this.game.textures.getFrame(
      EVENING_PARALLAX_DISPLAY_KEY,
    )?.glTexture;
    if (backdropTexture !== null && backdropTexture !== undefined) {
      this.bind();
      this.set1i("uBackdropSampler", 1);
      this.bindTexture(backdropTexture, 1);
    }
    this.bindAndDraw(renderTarget);
  }

  public override onPreRender(): void {
    this.set2f("uLightPosition", LIGHT_X, LIGHT_Y);
    this.set3f("uRayColor", RAY_COLOR.r, RAY_COLOR.g, RAY_COLOR.b);
    this.set1f("uExposure", EXPOSURE);
    this.set1f("uDensity", SAMPLE_DENSITY);
    this.set1f("uOcclusionStrength", OCCLUSION_STRENGTH);
    this.set1f("uTime", this.game.loop.time / 1000);
    this.set2f("uTexelSize", 1 / this.renderer.width, 1 / this.renderer.height);
    this.set1f("uBackdropBloomRadius", BACKDROP_BLOOM_RADIUS);
    this.set1f("uBackdropBloomStrength", BACKDROP_BLOOM_STRENGTH);
    this.set1f("uBackdropBloomYOffset", BACKDROP_BLOOM_Y_OFFSET);
  }
}

/**
 * Post-processes the world camera after every world object has rendered. The
 * untouched evening image is sampled as a reference: anything that differs
 * from it becomes an occluder, including foreground tiles and moving actors.
 * Visible backdrop colors bloom onto those occluders before the final image
 * is composed.
 */
export function addEveningGodRays(
  scene: Phaser.Scene,
  camera: Phaser.Cameras.Scene2D.Camera,
): boolean {
  const renderer = scene.game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) {
    return false;
  }

  if (!registeredGames.has(scene.game)) {
    renderer.pipelines.addPostPipeline(
      EVENING_GOD_RAYS_PIPELINE_KEY,
      EveningGodRaysPipeline,
    );
    registeredGames.add(scene.game);
  }

  camera.setPostPipeline(EVENING_GOD_RAYS_PIPELINE_KEY);
  return true;
}
