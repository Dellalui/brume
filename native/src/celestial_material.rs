//! Local star optics and deterministic lunar reflectance. No scene lights
//! are attached to the Moon; terrain reflection uses the same phase model.
use bevy::{asset::load_internal_asset,prelude::*,reflect::TypePath,
    render::render_resource::{AsBindGroup,Shader,ShaderRef}};
const DISK_SHADER:Handle<Shader>=Handle::weak_from_u128(0x781d_90c0_5e92_439e_aaa5_27f2_9720_0081);
const HALO_SHADER:Handle<Shader>=Handle::weak_from_u128(0x781d_90c0_5e92_439e_aaa5_27f2_9720_0082);
#[derive(Asset,TypePath,AsBindGroup,Debug,Clone)]
pub(crate) struct CelestialMaterial {
    /// x=kind (0 Sun,1 Moon); y=solar intensity; z=earthshine gain.
    #[uniform(0)] pub params:Vec4,
    #[uniform(1)] pub sun_position:Vec4,
}
impl Material for CelestialMaterial {
    fn fragment_shader()->ShaderRef{ShaderRef::Handle(DISK_SHADER.clone())}
}
#[derive(Asset,TypePath,AsBindGroup,Debug,Clone)]
pub(crate) struct HaloMaterial {
    #[uniform(0)] pub intensity:Vec4,
}
impl Material for HaloMaterial {
    fn fragment_shader()->ShaderRef{ShaderRef::Handle(HALO_SHADER.clone())}
    fn alpha_mode(&self)->AlphaMode{AlphaMode::Add}
}
pub(crate) struct CelestialMaterialPlugin;
impl Plugin for CelestialMaterialPlugin{
    fn build(&self,app:&mut App){
        load_internal_asset!(app,DISK_SHADER,"celestial_disk.wgsl",Shader::from_wgsl);
        load_internal_asset!(app,HALO_SHADER,"solar_halo.wgsl",Shader::from_wgsl);
        app.add_plugins((
            MaterialPlugin::<CelestialMaterial>{prepass_enabled:false,shadows_enabled:false,..default()},
            MaterialPlugin::<HaloMaterial>{prepass_enabled:false,shadows_enabled:false,..default()},
        ));
    }
}
