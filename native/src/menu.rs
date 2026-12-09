//! Native, modal settings UI. No campaign state is touched.
use bevy::prelude::*;
use brume_native::{Setting,Settings,planet::MapChoice};
#[derive(Resource)]
pub struct Options(pub Settings);
#[derive(Resource,Default)]
pub struct Menu { pub open:bool, pub status:String, pub astronomy:bool }
#[derive(Resource,Default)]
pub struct Requests { pub save:bool, pub export:bool, pub quit:bool, pub map:Option<MapChoice> }
#[derive(Component,Clone,Copy,Debug)]
pub(crate) enum Action { Open, Adjust(Setting,i32), Reset, Save, Resume, Export, Quit, Map(MapChoice), Page(bool), Earth }
#[derive(Component)]
pub(crate) struct Overlay;
#[derive(Component)]
pub(crate) struct Launcher;
#[derive(Component)]
pub(crate) struct Value(Setting);
#[derive(Component)]
pub(crate) struct Status;
#[derive(Component)]
pub(crate) struct Page(bool);
const GOLD:Color=Color::srgb(0.91,0.79,0.44);
const BG:Color=Color::srgb(0.11,0.18,0.13);
fn text(label:&str,size:f32,color:Color)->impl Bundle {
    (Text::new(label),TextFont{font_size:size,..default()},TextColor(color))
}
fn button(parent:&mut ChildBuilder,label:&str,action:Action,width:f32) {
    parent.spawn((Button,action,
        Node{width:Val::Px(width),height:Val::Px(28.0),align_items:AlignItems::Center,
             justify_content:JustifyContent::Center,..default()},
        BackgroundColor(BG))).with_children(|p|{p.spawn(text(label,14.0,GOLD));});
}
pub fn setup(mut commands:Commands) {
    commands.spawn((Launcher,Action::Open,Button,ZIndex(5),Node {
        position_type:PositionType::Absolute,top:Val::Px(12.0),right:Val::Px(12.0),
        width:Val::Px(150.0),height:Val::Px(34.0),align_items:AlignItems::Center,
        justify_content:JustifyContent::Center,..default()
    },BackgroundColor(BG))).with_children(|p|{p.spawn(text("Parametres [F1]",16.0,GOLD));});
    commands.spawn((Overlay,ZIndex(20),Node{
        display:Display::None,position_type:PositionType::Absolute,
        width:Val::Percent(100.0),height:Val::Percent(100.0),
        align_items:AlignItems::Center,justify_content:JustifyContent::Center,..default()
    },BackgroundColor(Color::srgba(0.01,0.025,0.015,0.74)))).with_children(|root|{
        root.spawn((Node{
            width:Val::Px(560.0),max_width:Val::Percent(96.0),
            flex_direction:FlexDirection::Column,row_gap:Val::Px(3.0),
            padding:UiRect::all(Val::Px(14.0)),..default()
        },BackgroundColor(Color::srgb(0.045,0.085,0.06)))).with_children(|panel|{
            panel.spawn(text("BRUME   /   PARAMETRES",22.0,GOLD));
            panel.spawn(text("Vol et fluidite  |  Reglages appliques en direct",13.0,Color::srgb(0.77,0.83,0.78)));
            panel.spawn(text("Choisir une carte (F2 : suivante)",14.0,GOLD));
            panel.spawn(Node{column_gap:Val::Px(5.0),flex_wrap:FlexWrap::Wrap,..default()}).with_children(|row|{
                for choice in MapChoice::ALL {button(row,choice.name(),Action::Map(choice),116.0);}
            });
            panel.spawn(Node{column_gap:Val::Px(7.0),..default()}).with_children(|row|{
                button(row,"Vol / rendu",Action::Page(false),160.0);
                button(row,"Astronomie",Action::Page(true),160.0);
                button(row,"Terre 1:1",Action::Earth,125.0);
            });
            for astronomy in [false,true] {
                panel.spawn((Page(astronomy),Node{display:if astronomy{Display::None}else{Display::Flex},
                    flex_direction:FlexDirection::Column,row_gap:Val::Px(3.0),..default()})).with_children(|page|{
                    let fields:&[Setting]=if astronomy{&Setting::SKY}else{&Setting::ALL};
                    if astronomy{
                        page.spawn(text("Terre 1:1 = rotation et forme, pas le rayon. Reprise : regeneration si forme changee.",12.0,Color::srgb(0.77,0.83,0.78)));
                    }
                    for &setting in fields {
                        page.spawn(Node{width:Val::Percent(100.0),height:Val::Px(29.0),
                            align_items:AlignItems::Center,column_gap:Val::Px(5.0),..default()}).with_children(|row|{
                            row.spawn((Node{flex_grow:1.0,..default()},text(setting.name(),14.0,Color::WHITE)));
                            if !setting.toggle(){button(row,"-",Action::Adjust(setting,-1),28.0);}
                            row.spawn((Value(setting),Node{width:Val::Px(151.0),..default()},text("",14.0,GOLD)));
                            button(row,if setting.toggle(){"Changer"}else{"+"},Action::Adjust(setting,1),
                                if setting.toggle(){72.0}else{28.0});
                        });
                    }
                });
            }
            panel.spawn(Node{column_gap:Val::Px(7.0),flex_wrap:FlexWrap::Wrap,..default()}).with_children(|row|{
                button(row,"Reprendre",Action::Resume,96.0);
                button(row,"Enregistrer",Action::Save,96.0);
                button(row,"Defauts",Action::Reset,84.0);
                button(row,"Trace JSON",Action::Export,96.0);
                button(row,"Quitter",Action::Quit,76.0);
            });
            panel.spawn((Status,text("F1 / Echap : reprendre",12.0,Color::srgb(0.77,0.83,0.78))));
        });
    });
}
pub fn keys(keys:Res<ButtonInput<KeyCode>>,mut menu:ResMut<Menu>,mut requests:ResMut<Requests>) {
    if keys.just_pressed(KeyCode::F1)||keys.just_pressed(KeyCode::Escape) {menu.open=!menu.open;}
    if keys.just_pressed(KeyCode::F8) {requests.export=true;}
}
fn apply(action:Action,options:&mut Options,menu:&mut Menu,requests:&mut Requests) {
    if !menu.open {
        if matches!(action,Action::Open) { menu.open=true; }
        return;
    }
    match action {
        Action::Open|Action::Resume=>menu.open=false,
        Action::Adjust(f,d)=>options.0.adjust(f,d),
        Action::Reset=>{options.0=Settings::default();menu.status="Valeurs par defaut restaurees.".into();},
        Action::Save=>requests.save=true,
        Action::Export=>requests.export=true,
        Action::Quit=>requests.quit=true,
        Action::Map(choice)=>{requests.map=Some(choice);menu.open=false;},
        Action::Page(astronomy)=>menu.astronomy=astronomy,
        Action::Earth=>{options.0.sky=Default::default();menu.astronomy=true;menu.status="Preset Terre 1:1 applique. Rayon inchange.".into();},
    }
}
pub fn click(mut options:ResMut<Options>,mut menu:ResMut<Menu>,mut requests:ResMut<Requests>,
    mut buttons:Query<(&Interaction,&Action,&mut BackgroundColor),Changed<Interaction>>) {
    for (&interaction,&action,mut color) in &mut buttons {
        color.0=match interaction {
            Interaction::Pressed=>Color::srgb(0.35,0.40,0.23),
            Interaction::Hovered=>Color::srgb(0.19,0.29,0.19),
            Interaction::None=>BG,
        };
        if interaction==Interaction::Pressed {apply(action,&mut options,&mut menu,&mut requests);}
    }
}
pub fn sync(options:Res<Options>,menu:Res<Menu>,
    mut overlay:Query<&mut Node,(With<Overlay>,Without<Launcher>,Without<Page>)>,
    mut launcher:Query<&mut Node,(With<Launcher>,Without<Overlay>,Without<Page>)>,
    mut pages:Query<(&Page,&mut Node),(Without<Overlay>,Without<Launcher>)>,
    mut values:Query<(&Value,&mut Text),Without<Status>>,
    mut status:Query<&mut Text,(With<Status>,Without<Value>)>) {
    if menu.is_changed() {
        for (page,mut n) in &mut pages{n.display=if page.0==menu.astronomy{Display::Flex}else{Display::None};}
        for mut n in &mut overlay {n.display=if menu.open{Display::Flex}else{Display::None};}
        for mut n in &mut launcher {n.display=if menu.open{Display::None}else{Display::Flex};}
        for mut t in &mut status {t.0=if menu.status.is_empty(){"F1 / Echap : reprendre".into()}else{menu.status.clone()};}
    }
    if options.is_changed() || menu.is_changed() {
        for (value,mut t) in &mut values {
            let label=options.0.label(value.0);
            if t.0!=label {t.0=label;}
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn earth_button_preserves_flight_preferences_and_switches_tab(){
        let mut options=Options(Settings::default());options.0.speed=32;options.0.sky.spin=6;
        let mut menu=Menu{open:true,..default()};let mut requests=Requests::default();
        apply(Action::Earth,&mut options,&mut menu,&mut requests);
        assert!(menu.astronomy);assert_eq!(options.0.speed,32);
        assert_eq!(options.0.sky,brume_native::astronomy::SkySettings::default());
        apply(Action::Page(false),&mut options,&mut menu,&mut requests);
        assert!(!menu.astronomy);
    }
    #[test]
    fn map_button_requests_only_the_selected_world(){
        let mut options=Options(Settings::default());let mut menu=Menu::default();let mut requests=Requests::default();
        apply(Action::Map(MapChoice::Planet128),&mut options,&mut menu,&mut requests);
        assert!(requests.map.is_none());
        menu.open=true;
        apply(Action::Map(MapChoice::Planet64),&mut options,&mut menu,&mut requests);
        assert_eq!(requests.map,Some(MapChoice::Planet64));assert!(!menu.open);
    }
    #[test]
    fn ui_press_opens_and_changes_setting_once_only() {
        let mut app=App::new();
        app.insert_resource(Options(Settings::default())).init_resource::<Menu>().init_resource::<Requests>()
            .add_systems(Update,click);
        let open=app.world_mut().spawn((Interaction::Pressed,Action::Open,BackgroundColor(BG))).id();
        app.update();
        assert!(app.world().resource::<Menu>().open);
        app.world_mut().entity_mut(open).insert(Interaction::None);
        let speed=app.world_mut().spawn((Interaction::Pressed,Action::Adjust(Setting::Speed,1),BackgroundColor(BG))).id();
        app.update(); assert_eq!(app.world().resource::<Options>().0.speed,12);
        app.update(); assert_eq!(app.world().resource::<Options>().0.speed,12);
        app.world_mut().entity_mut(speed).insert(Interaction::None);
        app.world_mut().spawn((Interaction::Pressed,Action::Resume,BackgroundColor(BG)));
        app.update();assert!(!app.world().resource::<Menu>().open);
        app.world_mut().entity_mut(speed).insert(Interaction::Pressed);
        app.update();assert_eq!(app.world().resource::<Options>().0.speed,12);
    }
}
