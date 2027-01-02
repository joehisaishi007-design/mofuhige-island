// 太陽の影を 2 段にする: 近く（くまの毛なみまで細かく）と、町全体（遠くのビルの影まで）
import * as THREE from 'three';
{
  const C = THREE.ShaderChunk, k = 'lights_fragment_begin', src = C[k], a = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = src.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  C.common += `
#ifdef SSS
float sssK = 1.0, sssT = 0.0; vec3 sssC = vec3( 0.4, 0.2, 0.1 );
#endif
`;
  // やわらかい影: 影を落とす物までの距離を先にしらべ、遠いほど大きくぼかす（足もとはくっきり、ビルの影のふちはふんわり）
  C.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
	float ignS( vec2 p ) { return fract( 52.9829 * fract( dot( p, vec2( 0.06711, 0.00584 ) ) ) ); }
	float pcss( sampler2D m, vec2 ms, float bias, float n, float R, float mx, float slope, vec4 sc ) {
		vec3 c = sc.xyz / sc.w; if ( c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0 ) return 1.0;
		float a0 = ignS( gl_FragCoord.xy ) * 6.2832, W = 2.0 * R, tx = 1.0 / ms.x, sr = mx / W, z = c.z + bias, bs = slope / 415.0 * W, bm = 0.22 / 415.0, s = 0.0, w = 0.0;
		for ( int i = 0; i < 9; i ++ ) { float f = float( i ) / 8.0, r = sr * f * f, a = a0 + float( i ) * 2.39996, d = unpackRGBAToDepth( texture2D( m, c.xy + vec2( cos( a ), sin( a ) ) * r ) ); if ( d < z - min( bs * r, bm ) ) { s += d; w += 1.0; } }
		float pr = w < 0.5 ? tx * 1.4 : clamp( ( z - s / w ) * 415.0 * 0.022 / W, tx * 1.4, sr ); s = 0.0;
		for ( int i = 0; i < 24; i ++ ) { if ( float( i ) >= n ) break; float r = pr * sqrt( ( float( i ) + 0.5 ) / n ), a = a0 * 1.7 + float( i ) * 2.39996; s += step( z - min( bs * r, bm ), unpackRGBAToDepth( texture2D( m, c.xy + vec2( cos( a ), sin( a ) ) * r ) ) ); }
		return s / n;
	}
#endif
`;
  if (a >= 0 && b > a) C[k] = src.slice(0, a) + `#if ( NUM_DIR_LIGHTS > 1 ) && defined( RE_Direct ) && defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
	{
		getDirectionalLightInfo( directionalLights[ 0 ], directLight ); float nl_ = dot( geometryNormal, directLight.direction ), sh_ = 1.0, zo_ = 0.0;
		#ifdef SSS
			bool do_ = sssK > 0.0 || nl_ > -0.2; zo_ = - 0.045 / 415.0 * smoothstep( 0.25, -0.15, nl_ ) * step( 0.001, sssK );
		#else
			bool do_ = nl_ > -0.2;
		#endif
		if ( receiveShadow && do_ && directLight.color.g > 0.0 ) {
			vec2 e_ = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ); float k_ = smoothstep( 0.40, 0.49, max( e_.x, e_.y ) ), n_ = 1.0, f_ = 1.0, sl_ = clamp( sqrt( max( 0.0, 1.0 - nl_ * nl_ ) ) / max( nl_, 0.05 ), 0.0, 5.0 );
			if ( k_ < 1.0 ) n_ = pcss( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias + zo_, directionalLightShadows[ 0 ].shadowRadius, 15.0, 0.45, sl_, vDirectionalShadowCoord[ 0 ] );
			if ( k_ > 0.0 ) f_ = pcss( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, 150.0, 1.8, min( sl_, 2.0 ), vDirectionalShadowCoord[ 1 ] );
			sh_ = mix( n_, f_, k_ );
		}
		{ float g_ = sh_; g_ -= dFdx( g_ ) * ( mod( floor( gl_FragCoord.x ), 2.0 ) - 0.5 ); g_ -= dFdy( g_ ) * ( mod( floor( gl_FragCoord.y ), 2.0 ) - 0.5 ); if ( sh_ > 0.01 && sh_ < 0.99 ) sh_ = clamp( g_, 0.0, 1.0 ); }
		directLight.color *= sh_;
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		#ifdef SSS
		if ( sssK > 0.0 ) { // 表面の下で光が広がる: 赤い光ほど陰へ回りこみ、うすい所は裏から透ける
			vec3 p_ = clamp( ( nl_ + sssC ) / ( 1.0 + sssC ), 0.0, 1.0 ); p_ = max( p_ * p_ - max( nl_, 0.0 ), 0.0 );
			float t_ = pow( clamp( dot( geometryViewDir, - normalize( directLight.direction + geometryNormal * 0.35 ) ), 0.0, 1.0 ), 3.0 ) * sssT;
			reflectedLight.directDiffuse += directLight.color * ( p_ + t_ * ( 0.3 + sssC ) ) * sssK * BRDF_Lambert( material.diffuseColor );
		}
		#endif
	}
#else
` + src.slice(a, b) + '#endif\n' + src.slice(b);
}
const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
export class Sun {
  constructor(scene) {
    const mk = (bias, nb) => { const l = new THREE.DirectionalLight(0xfff0dd, 1); l.castShadow = true; l.shadow.bias = bias; l.shadow.normalBias = nb; l.shadow.camera.near = 5; l.shadow.camera.far = 420; scene.add(l, l.target); return l; };
    this.near = mk(-0.00006, 0.012); this.far = mk(-0.0005, 0.12); this.far.color.setHex(0); this.far.shadow.autoUpdate = false;
    this.R = [15, 150]; this.last = new THREE.Vector3(1e9, 0, 0); this.lastD = new THREE.Vector3(); this.t = 0;
    [this.near, this.far].forEach((l, i) => { const c = l.shadow.camera, R = this.R[i]; c.left = c.bottom = -R; c.right = c.top = R; c.updateProjectionMatrix(); });
  }
  get lights() { return [this.near, this.near.target, this.far, this.far.target]; }
  quality(q) {
    const on = q !== 'low'; this.near.shadow.radius = this.far.shadow.radius = q === 'high' ? 20 : 11; this.near.castShadow = this.far.castShadow = on;
    [[this.near, q === 'high' ? 2560 : 1792], [this.far, q === 'high' ? 4096 : 2560]].forEach(([l, s]) => { const h = l.shadow; if (h.mapSize.x !== s) { h.mapSize.set(s, s); if (h.map) { h.map.dispose(); h.map = null; } } }); this.t = 0;
  }
  /** dir = 太陽の向き、c = 影の中心 */
  place(dir, c, dt, now) {
    _d.copy(dir).normalize(); _r.crossVectors(Y, _d).normalize(); _u.crossVectors(_d, _r);
    const put = (l, R) => { // 影の目を世界に固定して、歩いてもふちがチラチラしないようにする
      const s = 2 * R / l.shadow.mapSize.x, a = c.dot(_r), b = c.dot(_u); _c.copy(c).addScaledVector(_r, Math.round(a / s) * s - a).addScaledVector(_u, Math.round(b / s) * s - b);
      l.target.position.copy(_c); l.position.copy(_c).addScaledVector(_d, 200); l.target.updateMatrixWorld(); l.updateMatrixWorld();
    };
    put(this.near, this.R[0]);
    this.t -= dt; if (now || this.t <= 0 || this.last.distanceTo(c) > 14 || this.lastD.distanceTo(_d) > 0.01) { this.t = 4; this.last.copy(c); this.lastD.copy(_d); put(this.far, this.R[1]); this.far.shadow.needsUpdate = true; }
  }
}
