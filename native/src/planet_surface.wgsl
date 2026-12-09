#import bevy_pbr::forward_io::VertexOutput

@group(2) @binding(0) var grass: texture_2d<f32>;
@group(2) @binding(1) var grass_sampler: sampler;
@group(2) @binding(2) var<uniform> sunlight: vec4<f32>;
@group(2) @binding(3) var<uniform> body_shape: vec4<f32>;

@fragment
fn fragment(mesh: VertexOutput) -> @location(0) vec4<f32> {
    // All planet meshes are in the same body-centered reference frame.
    // Evaluate the blend per fragment, not by the face's dominant axis.
    let p = mesh.world_position.xyz;
    let radial = normalize(p);
    let facet = normalize(mesh.world_normal);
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
    let shade = 0.025 + sunlight.w * day * (0.10 + 0.90 * max(dot(light_n, sun), 0.0));
    return vec4<f32>(albedo * shade, 1.0);
}
