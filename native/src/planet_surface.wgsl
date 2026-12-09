#import bevy_pbr::forward_io::VertexOutput

@group(2) @binding(0) var grass: texture_2d<f32>;
@group(2) @binding(1) var grass_sampler: sampler;
@group(2) @binding(2) var<uniform> sunlight: vec4<f32>;
@group(2) @binding(3) var<uniform> body_shape: vec4<f32>;
@group(2) @binding(4) var<uniform> inverse_rotation: vec4<f32>;
@group(2) @binding(5) var<uniform> moon: vec4<f32>;
fn body_vector(v:vec3<f32>)->vec3<f32>{
    let q=inverse_rotation.xyz;
    return v+2.0*cross(q,cross(q,v)+inverse_rotation.w*v);
}

@fragment
fn fragment(mesh: VertexOutput) -> @location(0) vec4<f32> {
    // World positions rotate with the root. Transform back to body space
    // before sampling so grass is attached to matter, not to the universe.
    let p = body_vector(mesh.world_position.xyz);
    let radial = normalize(p);
    let facet = normalize(body_vector(mesh.world_normal));
    let w = pow(abs(radial), vec3<f32>(4.0));
    let weights = w / max(w.x + w.y + w.z, 0.00001);
    let uv_scale = 0.5;
    let tx = textureSample(grass, grass_sampler, p.zy * uv_scale).rgb;
    let ty = textureSample(grass, grass_sampler, p.xz * uv_scale).rgb;
    let tz = textureSample(grass, grass_sampler, p.xy * uv_scale).rgb;
    let albedo = tx * weights.x + ty * weights.y + tz * weights.z;
    // A mostly radial light avoids artificial zebra bands from discrete
    // normals, while the geometric normal retains subtle polygonal facets.
    let sun = normalize(sunlight.xyz);
    let ratio = max(body_shape.x, 0.85);
    let ellipsoid_n = normalize(vec3<f32>(p.x, p.y / (ratio * ratio), p.z));
    let light_n = normalize(mix(ellipsoid_n, facet, 0.22));
    // Day/night terminator depends on the continuous ellipsoid normal.
    // Facet lighting remains visible by day but cannot illuminate the night.
    let elevation = dot(ellipsoid_n, sun);
    let day = smoothstep(-0.02, 0.05, elevation);
    let moon_n = max(dot(ellipsoid_n, moon.xyz), 0.0);
    // Phase-dependent reflected sunlight, only above the local horizon.
    let reflected = moon.w * moon_n * (1.0-day);
    let shade = 0.025 + reflected + sunlight.w * day * (0.10 + 0.90 * max(dot(light_n, sun), 0.0));
    return vec4<f32>(albedo * shade, 1.0);
}
