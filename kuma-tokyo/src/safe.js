// 計算できない値（NaN）や無限大が 1 点でも出ると、にじみや照り返しで画面全体が真っ白になる。それをどこでも止める。
import * as THREE from 'three';
/** ビットで見分ける。isnan は、環境によって最適化で消されることがある */
export const SAFE = `
#ifndef SAFE_
#define SAFE_
float safe1(float x, float m){ return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u ? 0.0 : clamp(x, 0.0, m); }
vec3 safe3(vec3 c, float m){ return vec3(safe1(c.r, m), safe1(c.g, m), safe1(c.b, m)); }
#endif
`;
// 標準の材質すべての出口に入れる（main.js のどの材質よりも先に読みこむ）
const C = THREE.ShaderChunk;
C.common += SAFE;
C.opaque_fragment += '\n gl_FragColor.rgb = safe3(gl_FragColor.rgb, 30.0);\n';
