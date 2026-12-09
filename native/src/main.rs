use bevy::{
    app::AppExit,
    core_pipeline::tonemapping::Tonemapping,
    image::{ImageAddressMode, ImageFilterMode, ImageSampler, ImageSamplerDescriptor},
    input::mouse::MouseMotion,
    prelude::*,
    render::{
        mesh::Indices,
        render_asset::RenderAssetUsages,
        render_resource::{Extent3d, PrimitiveTopology, TextureDimension, TextureFormat},
    },
    window::PresentMode,
};
use brume_native::{
    Chunk, Flight, Stream, CHUNK_SIZE, DEFAULT_LOAD, INDICES, NORMALS, POSITIONS, RADII, UVS,
};
use std::collections::BTreeMap;

const SKY: Color = Color::srgb(0.63, 0.76, 0.86);
const GRASS: &[u8] = include_bytes!("../../dist/assets/materials/grass.jpg");

#[derive(Resource)]
struct View {
    flight: Flight,
    load: usize,
    origin: Option<Chunk>,
    auto: bool,
    auto_tick: u64,
    auto_accum: f64,
}
impl Default for View {
    fn default() -> Self {
        Self { flight: Flight::default(), load: DEFAULT_LOAD, origin: None,
               auto: false, auto_tick: 0, auto_accum: 0.0 }
    }
}

#[derive(Resource, Default)]
struct Terrain {
    plan: Stream,
    entities: BTreeMap<Chunk, Entity>,
    recycled: u64,
    spawned: u64,
    retired: u64,
    transitions: u64,
}
#[derive(Resource)]
struct Shared {
    mesh: Handle<Mesh>,
    material: Handle<StandardMaterial>,
}
#[derive(Component)]
struct Flyer;
#[derive(Component)]
struct Hud;
#[derive(Resource, Default)]
struct FrameStats { elapsed: f32, frames: u32, fps: f32 }

fn main() {
    let uncapped = std::env::args().any(|a| a == "--uncapped");
    App::new()
        .insert_resource(ClearColor(SKY))
        .init_resource::<View>()
        .init_resource::<Terrain>()
        .init_resource::<FrameStats>()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title: "Brume Rust | Etape 01 - Prairie".into(),
                resolution: (1280.0, 720.0).into(),
                present_mode: if uncapped { PresentMode::AutoNoVsync } else { PresentMode::AutoVsync },
                ..default()
            }),
            ..default()
        }))
        .add_systems(Startup, setup)
        .add_systems(Update, (fly, stream, camera, hud).chain())
        .run();
}

fn grass_texture() -> Image {
    // Same local CC0 photograph as Brume Web. Decode and generate a complete
    // mip chain once; no runtime network requests or per-chunk textures.
    let mut level = image::load_from_memory(GRASS)
        .expect("Grass004 JPEG from the Web reference must decode")
        .to_rgba8();
    let mut texture = Image::new(
        Extent3d { width: level.width(), height: level.height(), depth_or_array_layers: 1 },
        TextureDimension::D2, level.as_raw().clone(), TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::RENDER_WORLD,
    );
    while level.width() > 1 || level.height() > 1 {
        level = image::imageops::resize(&level, (level.width() / 2).max(1),
            (level.height() / 2).max(1), image::imageops::FilterType::Triangle);
        texture.data.extend_from_slice(level.as_raw());
        texture.texture_descriptor.mip_level_count += 1;
    }
    texture.sampler = ImageSampler::Descriptor(ImageSamplerDescriptor {
        address_mode_u: ImageAddressMode::Repeat,
        address_mode_v: ImageAddressMode::Repeat,
        mag_filter: ImageFilterMode::Linear,
        min_filter: ImageFilterMode::Linear,
        mipmap_filter: ImageFilterMode::Linear,
        anisotropy_clamp: 4,
        ..default()
    });
    texture
}

fn setup(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut images: ResMut<Assets<Image>>,
) {
    let mesh = Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD)
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, POSITIONS.to_vec())
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, NORMALS.to_vec())
        .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, UVS.to_vec())
        .with_inserted_indices(Indices::U32(INDICES.to_vec()));
    let grass = images.add(grass_texture());
    commands.insert_resource(Shared {
        mesh: meshes.add(mesh),
        material: materials.add(StandardMaterial {
            base_color_texture: Some(grass),
            unlit: true,
            perceptual_roughness: 0.97,
            ..default()
        }),
    });
    commands.spawn((
        Flyer, Camera3d::default(), Tonemapping::None,
        Projection::Perspective(PerspectiveProjection { near: 0.1, far: 1024.0, ..default() }),
        DistanceFog { color: SKY, falloff: FogFalloff::Linear { start: 130.0, end: 175.0 }, ..default() },
        Transform::from_xyz(0.5, 12.0, 0.5).with_rotation(Quat::from_rotation_x(-0.4)),
    ));
    commands.spawn((
        Node { position_type: PositionType::Absolute, top: Val::Px(12.0),
               left: Val::Px(12.0), padding: UiRect::all(Val::Px(10.0)), ..default() },
        BackgroundColor(Color::srgba(0.035, 0.08, 0.055, 0.87)),
    )).with_children(|parent| {
        parent.spawn((Hud, Text::new("Chargement de la prairie..."),
                      TextFont { font_size: 16.0, ..default() },
                      TextColor(Color::srgb(0.95, 0.91, 0.70))));
    });
}

fn axis(positive: bool, negative: bool) -> f64 {
    i32::from(positive) as f64 - i32::from(negative) as f64
}

fn fly(
    mut view: ResMut<View>, time: Res<Time>, keys: Res<ButtonInput<KeyCode>>,
    buttons: Res<ButtonInput<MouseButton>>, mut mouse: EventReader<MouseMotion>,
    mut exit: EventWriter<AppExit>,
) {
    let dt = time.delta_secs_f64().min(0.1);
    let delta = mouse.read().fold(Vec2::ZERO, |a, e| a + e.delta);
    if keys.just_pressed(KeyCode::Escape) { exit.send(AppExit::Success); }
    if keys.just_pressed(KeyCode::PageUp) { view.load = (view.load + 1).min(RADII.len() - 1); }
    if keys.just_pressed(KeyCode::PageDown) { view.load = view.load.saturating_sub(1); }
    if keys.just_pressed(KeyCode::F5) {
        view.flight = Flight::default();
        view.auto = false;
        view.auto_tick = 0;
        view.auto_accum = 0.0;
    }
    if keys.just_pressed(KeyCode::F6) {
        view.auto = !view.auto;
        view.auto_tick = 0;
        view.auto_accum = 0.0;
    }
    if buttons.pressed(MouseButton::Right) {
        view.flight.look(delta.x as f64 * 0.0025, delta.y as f64 * 0.0025);
    }
    let dx = axis(keys.pressed(KeyCode::ArrowRight), keys.pressed(KeyCode::ArrowLeft));
    let dy = axis(keys.pressed(KeyCode::ArrowDown), keys.pressed(KeyCode::ArrowUp));
    view.flight.look(dx * dt * 1.7, dy * dt * 1.7);
    if view.auto {
        view.auto_accum += dt * 60.0;
        let n = view.auto_accum.floor() as u64;
        view.auto_accum -= n as f64;
        view.auto_tick += n;
        let (x, z) = brume_native::stress_position(view.auto_tick);
        view.flight.x = x;
        view.flight.z = z;
        view.flight.y = 25.0;
        return;
    }
    let f = axis(keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::KeyZ), keys.pressed(KeyCode::KeyS));
    let r = axis(keys.pressed(KeyCode::KeyD), keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::KeyQ));
    let u = axis(keys.pressed(KeyCode::Space),
                 keys.pressed(KeyCode::ControlLeft) || keys.pressed(KeyCode::ControlRight));
    let fast = keys.pressed(KeyCode::ShiftLeft) || keys.pressed(KeyCode::ShiftRight);
    view.flight.advance(f, r, u, dt, fast);
}

fn tile_transform(chunk: Chunk, origin: Chunk) -> Transform {
    let [x, z] = chunk.relative_to(origin);
    Transform::from_xyz(x, 0.0, z)
}

fn stream(mut commands: Commands, mut view: ResMut<View>, mut terrain: ResMut<Terrain>, shared: Res<Shared>) {
    let center = view.flight.chunk();
    let origin = center.render_origin();
    let rebased = view.origin != Some(origin);
    if let Some(delta) = terrain.plan.update(center, RADII[view.load]) {
        terrain.transitions += 1;
        // Recycle departing entities for incoming chunks. The common mesh
        // and material are never rebuilt while crossing a chunk boundary.
        let mut pool = Vec::with_capacity(delta.leaving.len());
        for chunk in delta.leaving {
            if let Some(e) = terrain.entities.remove(&chunk) { pool.push(e); }
        }
        for chunk in delta.entering {
            let transform = tile_transform(chunk, origin);
            let e = if let Some(e) = pool.pop() {
                commands.entity(e).insert(transform);
                terrain.recycled += 1;
                e
            } else {
                terrain.spawned += 1;
                commands.spawn((Mesh3d(shared.mesh.clone()), MeshMaterial3d(shared.material.clone()), transform)).id()
            };
            terrain.entities.insert(chunk, e);
        }
        for e in pool {
            commands.entity(e).despawn();
            terrain.retired += 1;
        }
        debug_assert_eq!(terrain.entities.len(), terrain.plan.resident().len());
    }
    if rebased {
        for (&chunk, &e) in &terrain.entities {
            commands.entity(e).insert(tile_transform(chunk, origin));
        }
        view.origin = Some(origin);
    }
}

fn camera(view: Res<View>, mut cameras: Query<(&mut Transform, &mut DistanceFog), With<Flyer>>) {
    let Some(origin) = view.origin else { return; };
    for (mut transform, mut fog) in &mut cameras {
        let p = view.flight.render_position(origin);
        transform.translation = Vec3::from_array(p);
        transform.rotation = Quat::from_euler(EulerRot::YXZ, view.flight.yaw as f32,
                                             view.flight.pitch as f32, 0.0);
        let reach = f32::from(RADII[view.load]) * CHUNK_SIZE as f32;
        let altitude = view.flight.y as f32;
        fog.falloff = FogFalloff::Linear {
            start: altitude.hypot(reach * 0.68),
            end: altitude.hypot(reach * 0.94),
        };
    }
}

fn hud(time: Res<Time>, view: Res<View>, terrain: Res<Terrain>, mut stats: ResMut<FrameStats>,
       mut texts: Query<&mut Text, With<Hud>>) {
    stats.elapsed += time.delta_secs();
    stats.frames += 1;
    if stats.elapsed < 0.25 { return; }
    stats.fps = stats.frames as f32 / stats.elapsed;
    stats.elapsed = 0.0;
    stats.frames = 0;
    let c = view.flight.chunk();
    let count = terrain.entities.len();
    let message = format!(
        "BRUME RUST  |  01 PRAIRIE  |  {:.0} FPS\nPosition {:.1} / {:.1} / {:.1}  |  Chunk {}, {}\n{} chunks  |  {} triangles du terrain (residents)\nHorizon +/-{}  |  Charge {}/5  |  Crees {}  Recycles {}  Libérés {}\nZQSD/WASD : vol  |  Clic droit + souris / fleches : orienter\nEspace : monter  |  Ctrl : descendre  |  Maj : accelerer\nPageUp/Down : horizon  |  F5 : retour  |  F6 : stress {}  |  Echap : quitter",
        stats.fps, view.flight.x, view.flight.y, view.flight.z, c.x, c.z, count, count * 2,
        RADII[view.load], view.load + 1, terrain.spawned, terrain.recycled, terrain.retired,
        if view.auto { "ON" } else { "OFF" }
    );
    for mut text in &mut texts { text.0 = message.clone(); }
}
