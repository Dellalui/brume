#import bevy_pbr::forward_io::VertexOutput
#import bevy_pbr::mesh_view_bindings::view

@group(2) @binding(0) var<uniform> params:vec4<f32>;
@group(2) @binding(1) var<uniform> sun_position:vec4<f32>;

@fragment
fn fragment(mesh:VertexOutput)->@location(0) vec4<f32>{
    let n=normalize(mesh.world_normal);
    let p=mesh.world_position.xyz;
    let observer=normalize(view.world_position-p);
    if params.x<0.5 {
        // Emission above 1.0 enters the HDR bloom pass. Apparent disk
        // radius remains geometric, with subtle solar limb darkening.
        let mu=max(dot(n,observer),0.0);
        let limb=0.56+0.44*sqrt(mu);
        return vec4<f32>(vec3<f32>(9.0,7.7,5.2)*limb*params.y,1.0);
    }
    let sunlight=normalize(sun_position.xyz-p);
    let incidence=max(dot(n,sunlight),0.0);
    let earthward=normalize(-p);
    // Diffuse reflected sunlight. Very faint Earth-reflected contribution
    // on the Earth-facing side is strongest near new moon, not an emitter.
    let earthshine=params.z*max(dot(n,earthward),0.0);
    let reflected=0.70*incidence*params.y+earthshine;
    return vec4<f32>(vec3<f32>(0.91,0.93,0.96)*reflected,1.0);
}
