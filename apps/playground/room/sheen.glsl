// A stripe of light goes over the picture, again and again. `tone`, `wide` and `every` are values in project.json.
vec4 effect(vec4 color, vec2 at) {
  float stripe = fract(time / every) * 3.0 - 1.0, away = abs(at.x + at.y * 0.4 - stripe);
  color.rgb += tone * amount * (1.0 - smoothstep(0.0, wide, away));
  return color;
}
