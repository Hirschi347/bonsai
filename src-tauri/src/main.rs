#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod letter;
mod store;
#[cfg(target_os = "linux")]
mod layer;

use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf, sync::{atomic::{AtomicBool, Ordering::Relaxed}, Mutex}, time::Duration};
use tauri::{
    menu::{Menu, MenuItem}, tray::TrayIconBuilder, AppHandle, Emitter, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;

const SIZE: (f64, f64) = (220.0, 276.0);

#[derive(Default)]
struct Shared { widget_on: AtomicBool, background: AtomicBool, layered: AtomicBool, lock: Mutex<()>, pos: Mutex<Option<Pos>>, drag: Mutex<Option<(f64, f64)>> }
#[derive(Clone, Copy, Serialize, Deserialize)]
struct Pos { x: i32, y: i32 }
#[derive(Clone, Serialize)]
struct Command { cmd: String, tree: i64 }

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> { app.path().app_data_dir().map_err(|e| e.to_string()) }
fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show(); let _ = w.unminimize(); let _ = w.set_focus();
        let _ = app.emit_to("main", "main-visible", true);
    }
}

#[tauri::command]
fn load_state(app: AppHandle) -> Result<Vec<Option<String>>, String> { Ok(store::load(&data_dir(&app)?)) }

#[tauri::command]
fn open_letter(app: AppHandle, sealed: String) -> Option<String> { letter::open(&fs::read_to_string(data_dir(&app).ok()?.join("brief-code.txt")).ok()?, &sealed) }

/// Nur das Hauptfenster darf schreiben. Das Widget schickt Befehle.
#[tauri::command]
fn save_state(app: AppHandle, window: WebviewWindow, shared: State<Shared>, text: String) -> Result<(), String> {
    if window.label() != "main" { return Err("Nur das Spiel selbst speichert.".into()); }
    let _guard = shared.lock.lock().unwrap_or_else(|e| e.into_inner());
    store::save(&data_dir(&app)?, &text).map_err(|e| e.to_string())?;
    let _ = app.emit_to("widget", "state-changed", ());
    Ok(())
}

#[tauri::command]
fn export_state(app: AppHandle, name: String, text: String) -> Result<String, String> {
    let safe: String = name.chars().filter(|c| c.is_alphanumeric() || "-_.".contains(*c)).collect();
    let dir = app.path().document_dir().or_else(|_| app.path().home_dir()).map_err(|e| e.to_string())?;
    let stem = safe.trim_end_matches(".json");
    let path = (0..).map(|i| dir.join(if i == 0 { format!("{stem}.json") } else { format!("{stem}-{i}.json") })).find(|p| !p.exists()).unwrap();
    fs::write(&path, text).map_err(|e| e.to_string())?;
    Ok(format!("Gespeichert unter {}", path.display()))
}

fn load_pos(app: &AppHandle) -> Option<Pos> { serde_json::from_slice(&fs::read(data_dir(app).ok()?.join("widget.json")).ok()?).ok() }
fn save_pos(app: &AppHandle, p: Pos) { if let (Ok(d), Ok(t)) = (data_dir(app), serde_json::to_string(&p)) { let _ = fs::create_dir_all(&d); let _ = fs::write(d.join("widget.json"), t); } }
fn default_pos(app: &AppHandle) -> Pos {
    // Wayland kennt keinen Hauptbildschirm, dann gilt der erste.
    let m = app.primary_monitor().ok().flatten().or_else(|| app.available_monitors().ok()?.into_iter().next());
    m.map_or(Pos { x: 40, y: 60 }, |m| Pos { x: (m.size().width as f64 / m.scale_factor() - SIZE.0 - 28.0) as i32, y: 52 })
}

/// Fenster dürfen unter Linux nur im Hauptthread entstehen.
fn open_widget(app: &AppHandle) -> tauri::Result<()> {
    if app.get_webview_window("widget").is_some() { return Ok(()); }
    let shared = app.state::<Shared>();
    let pos = load_pos(app).unwrap_or_else(|| default_pos(app));
    *shared.pos.lock().unwrap_or_else(|e| e.into_inner()) = Some(pos);
    let w = WebviewWindowBuilder::new(app, "widget", WebviewUrl::App("widget.html".into()))
        .title("Bonsai Widget").inner_size(SIZE.0, SIZE.1).resizable(false).decorations(false).transparent(true).shadow(false)
        .skip_taskbar(true).always_on_bottom(true).visible_on_all_workspaces(true).focused(false).position(pos.x as f64, pos.y as f64).visible(false).build()?;
    #[cfg(target_os = "linux")]
    if layer::supported() { if let Ok(gw) = w.gtk_window() {
        let ok = layer::init(&gw, pos.x, pos.y); shared.layered.store(ok, Relaxed);
        if ok { layer::ensure_drawn(&gw); }
    } }
    w.show()
}

#[tauri::command]
async fn set_widget(app: AppHandle, on: bool) -> Result<(), String> {
    app.state::<Shared>().widget_on.store(on, Relaxed);
    let (tx, rx) = std::sync::mpsc::channel(); let a = app.clone();
    app.run_on_main_thread(move || {
        let r = if on { open_widget(&a) } else { a.get_webview_window("widget").map_or(Ok(()), |w| w.destroy()) };
        let _ = tx.send(r.map_err(|e| format!("Das Widget ließ sich nicht öffnen: {e}")));
    }).map_err(|e| e.to_string())?;
    rx.recv_timeout(Duration::from_secs(10)).map_err(|e| e.to_string())?
}

fn place(app: &AppHandle, p: Pos) {
    let Some(w) = app.get_webview_window("widget") else { return };
    #[cfg(target_os = "linux")]
    if app.state::<Shared>().layered.load(Relaxed) { let _ = app.run_on_main_thread(move || { if let Ok(g) = w.gtk_window() { layer::place(&g, p.x, p.y); } }); return; }
    let _ = w.set_position(tauri::LogicalPosition::new(p.x, p.y));
}
#[tauri::command]
fn reset_widget(app: AppHandle, shared: State<Shared>) { let p = default_pos(&app); *shared.pos.lock().unwrap_or_else(|e| e.into_inner()) = Some(p); save_pos(&app, p); place(&app, p); }
/// Wer das Widget beim Ziehen bewegt: "layer" (Layer-Shell), "selbst" (X11) oder "system" (der Fenstermanager).
#[tauri::command]
fn widget_mode(_app: AppHandle, shared: State<Shared>) -> &'static str {
    if shared.layered.load(Relaxed) { return "layer"; }
    #[cfg(target_os = "linux")]
    {
        use gtk::glib::prelude::ObjectExt;
        if gtk::gdk::Display::default().is_some_and(|d| d.type_().name() == "GdkX11Display") { return "selbst"; }
    }
    "system"
}
/// Unter X11 folgt das Fenster selbst dem Zeiger. So hängt das Ziehen nicht vom Fenstermanager ab.
#[tauri::command]
fn drag_widget(app: AppHandle, shared: State<Shared>, end: bool) -> Result<(), String> {
    let Some(w) = app.get_webview_window("widget") else { return Ok(()) };
    let c = app.cursor_position().map_err(|e| e.to_string())?; let mut d = shared.drag.lock().unwrap_or_else(|e| e.into_inner());
    let (ox, oy) = match *d { Some(o) => o, None => { let p = w.outer_position().map_err(|e| e.to_string())?; (c.x - p.x as f64, c.y - p.y as f64) } };
    let (x, y) = (c.x - ox, c.y - oy); *d = if end { None } else { Some((ox, oy)) };
    w.set_position(PhysicalPosition::new(x, y)).map_err(|e| e.to_string())?;
    if end { let f = w.scale_factor().unwrap_or(1.0); let p = Pos { x: (x / f) as i32, y: (y / f) as i32 }; *shared.pos.lock().unwrap_or_else(|e| e.into_inner()) = Some(p); save_pos(&app, p); }
    Ok(())
}
/// Verschieben unter Layer-Shell: Dort bewegt sich das Fenster mit dem Zeiger mit, dx und dy gelten also relativ zum letzten Stand.
#[tauri::command]
fn move_widget(app: AppHandle, shared: State<Shared>, dx: i32, dy: i32, end: bool) {
    let mut g = shared.pos.lock().unwrap_or_else(|e| e.into_inner()); let Some(p) = g.as_mut() else { return };
    let n = Pos { x: (p.x + dx).max(0), y: (p.y + dy).max(0) };
    if end { *p = n; save_pos(&app, n); }
    place(&app, n);
}
#[tauri::command]
fn widget_command(app: AppHandle, cmd: String, tree: i64) {
    if cmd == "open" { show_main(&app); }
    if cmd == "open" || cmd == "water" { let _ = app.emit_to("main", "widget-command", Command { cmd, tree }); }
}
#[tauri::command]
fn set_autostart(app: AppHandle, on: bool) -> Result<(), String> {
    let a = app.autolaunch();
    if a.is_enabled().unwrap_or(false) != on { (if on { a.enable() } else { a.disable() }).map_err(|e| format!("Autostart: {e}"))?; }
    app.state::<Shared>().background.store(on, Relaxed);
    Ok(())
}
#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) -> Result<(), String> { app.notification().builder().title(title).body(body).show().map_err(|e| e.to_string()) }

fn tray(app: &tauri::App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Spiel öffnen", true, None::<&str>)?;
    let widget = MenuItem::with_id(app, "widget", "Widget ein oder aus", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Beenden", true, None::<&str>)?;
    let mut b = TrayIconBuilder::with_id("tray").tooltip("Bonsai").menu(&Menu::with_items(app, &[&open, &widget, &quit])?).on_menu_event(|app, e| match e.id.as_ref() {
        "open" => show_main(app),
        "widget" => { let _ = app.emit_to("main", "widget-command", Command { cmd: "toggle".into(), tree: 0 }); }
        "quit" => quit_soon(app),
        _ => {}
    });
    if let Some(i) = app.default_window_icon() { b = b.icon(i.clone()); }
    b.build(app).map(|_| ())
}
/// Lässt dem Spiel einen Moment zum Speichern.
fn quit_soon(app: &AppHandle) {
    let _ = app.emit_to("main", "main-visible", false); let app = app.clone();
    std::thread::spawn(move || { std::thread::sleep(Duration::from_millis(700)); app.exit(0); });
}

#[cfg(target_os = "linux")]
fn gnome_wayland(get: impl Fn(&str) -> Option<String>) -> bool {
    let set = |k| get(k).is_some_and(|v| !v.is_empty());
    get("XDG_CURRENT_DESKTOP").is_some_and(|d| d.split(':').any(|x| x.eq_ignore_ascii_case("gnome"))) && set("WAYLAND_DISPLAY") && set("DISPLAY") && !set("GDK_BACKEND")
}

fn main() {
    // Antwortet der Barrierefreiheits-Dienst beim Anmelden noch nicht, stürzt libatk-bridge manchmal ab und reißt das Spiel mit.
    // Wer einen Bildschirmleser nutzt, startet mit PAPAS_BONSAI_A11Y=1.
    #[cfg(target_os = "linux")]
    if std::env::var_os("PAPAS_BONSAI_A11Y").is_none() { std::env::set_var("NO_AT_BRIDGE", "1"); }
    // GNOME gibt Programmen unter Wayland keinen festen Fensterplatz und zählt das Widget als offenes Fenster.
    // Über X11 geht beides. Wer das nicht will, setzt GDK_BACKEND selbst.
    #[cfg(target_os = "linux")]
    if gnome_wayland(|k| std::env::var(k).ok()) { std::env::set_var("GDK_BACKEND", "x11"); }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_main(app)))
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .plugin(tauri_plugin_notification::init())
        .manage(Shared::default())
        .invoke_handler(tauri::generate_handler![open_letter, load_state, save_state, export_state, set_widget, reset_widget, widget_mode, drag_widget, move_widget, widget_command, set_autostart, notify])
        .setup(|app| {
            // Fehlt die AppIndicator-Bibliothek, bricht das Tray-Symbol sonst den Start ab.
            if std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| tray(app))).map_or(true, |r| r.is_err()) { eprintln!("Kein Tray-Symbol verfügbar, das Spiel läuft trotzdem."); }
            let h = app.handle();
            h.state::<Shared>().background.store(h.autolaunch().is_enabled().unwrap_or(false), Relaxed);
            if !std::env::args().any(|a| a == "--hidden") { show_main(h); }
            Ok(())
        })
        .on_window_event(|w, e| {
            let app = w.app_handle(); let shared = app.state::<Shared>();
            match (w.label(), e) {
                ("main", WindowEvent::CloseRequested { api, .. }) => {
                    api.prevent_close(); let _ = w.hide();
                    if shared.widget_on.load(Relaxed) || shared.background.load(Relaxed) { let _ = app.emit_to("main", "main-visible", false); } else { quit_soon(app); }
                }
                ("widget", WindowEvent::Moved(PhysicalPosition { x, y })) if !shared.layered.load(Relaxed) => {
                    let f = w.scale_factor().unwrap_or(1.0); let p = Pos { x: (*x as f64 / f) as i32, y: (*y as f64 / f) as i32 };
                    // Unter Wayland kennt niemand die echte Lage, dann kommt immer 0/0.
                    if (p.x != 0 || p.y != 0) && shared.drag.lock().unwrap_or_else(|e| e.into_inner()).is_none() { *shared.pos.lock().unwrap_or_else(|e| e.into_inner()) = Some(p); save_pos(app, p); }
                }
                _ => {}
            }
        })
        .build(tauri::generate_context!())
        .expect("Das Spiel konnte nicht starten")
        .run(|_app, _event| {
            // Auf dem Mac holt ein Klick auf das Symbol im Dock das versteckte Fenster zurück.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event { show_main(_app); }
        });
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::gnome_wayland;
    fn env(l: &'static [(&str, &str)]) -> bool { gnome_wayland(|k| l.iter().find(|x| x.0 == k).map(|x| x.1.to_string())) }
    #[test]
    fn nur_gnome_unter_wayland_bekommt_x11() {
        assert!(env(&[("XDG_CURRENT_DESKTOP", "ubuntu:GNOME"), ("WAYLAND_DISPLAY", "wayland-0"), ("DISPLAY", ":0")]));
        assert!(!env(&[("XDG_CURRENT_DESKTOP", "Hyprland"), ("WAYLAND_DISPLAY", "wayland-1"), ("DISPLAY", ":0")]));
        assert!(!env(&[("XDG_CURRENT_DESKTOP", "GNOME"), ("WAYLAND_DISPLAY", "wayland-0")]), "ohne XWayland bleibt es bei Wayland");
        assert!(!env(&[("XDG_CURRENT_DESKTOP", "GNOME"), ("WAYLAND_DISPLAY", "wayland-0"), ("DISPLAY", ":0"), ("GDK_BACKEND", "wayland")]), "eigene Wahl gilt");
    }
}
