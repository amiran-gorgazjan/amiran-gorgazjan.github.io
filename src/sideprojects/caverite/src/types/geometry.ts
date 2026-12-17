export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface Rect extends Vec2 {
  readonly width: number;
  readonly height: number;
}
