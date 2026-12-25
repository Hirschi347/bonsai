//! Layer-Shell für Wayland (Hyprland, Sway, KDE). Die Bibliothek wird erst zur Laufzeit gesucht,
//! damit das Spiel auch ohne sie startet. Unter GNOME und X11 meldet sie "nicht unterstützt".
use gtk::{glib::{self, translate::ToGlibPtr}, prelude::*};
use libloading::Library;
use std::{cell::Cell, ffi::c_char, os::raw::c_int, rc::Rc, sync::OnceLock, time::Duration};

type Win = *mut gtk::ffi::GtkWindow;
static LIB: OnceLock<Option<Library>> = OnceLock::new();
const BOTTOM: c_int = 1;
const LEFT: c_int = 0;
const TOP: c_int = 2;

fn lib() -> Option<&'static Library> {
    // SAFETY: Die Bibliothek hat keine besonderen Anforderungen beim Laden.
    LIB.get_or_init(|| unsafe { Library::new("libgtk-layer-shell.so.0") }.ok()).as_ref()
}

pub fn supported() -> bool {
    if std::env::var_os("WAYLAND_DISPLAY").is_none() || std::env::var("GDK_BACKEND").is_ok_and(|b| b.starts_with("x11")) { return false; }
    let Some(l) = lib() else { return false };
    // SAFETY: Signatur laut gtk-layer-shell.h; GTK ist zu diesem Zeitpunkt gestartet.
    unsafe { l.get::<unsafe extern "C" fn() -> c_int>(b"gtk_layer_is_supported\0").is_ok_and(|f| f() != 0) }
}

/// Muss vor dem ersten Anzeigen des Fensters laufen.
pub fn init(w: &gtk::ApplicationWindow, x: i32, y: i32) -> bool {
    let Some(l) = lib() else { return false };
    let p: *mut gtk::ffi::GtkApplicationWindow = w.to_glib_none().0;
    let p = p as Win;
    // SAFETY: Signaturen laut gtk-layer-shell.h, p zeigt auf ein lebendes GtkWindow.
    unsafe {
        let (Ok(init), Ok(ns), Ok(layer), Ok(anchor)) = (
            l.get::<unsafe extern "C" fn(Win)>(b"gtk_layer_init_for_window\0"),
            l.get::<unsafe extern "C" fn(Win, *const c_char)>(b"gtk_layer_set_namespace\0"),
            l.get::<unsafe extern "C" fn(Win, c_int)>(b"gtk_layer_set_layer\0"),
            l.get::<unsafe extern "C" fn(Win, c_int, c_int)>(b"gtk_layer_set_anchor\0"),
        ) else { return false };
        init(p);
        ns(p, c"papas-bonsai".as_ptr());
        layer(p, BOTTOM);
        anchor(p, LEFT, 1);
        anchor(p, TOP, 1);
    }
    place(w, x, y);
    true
}

pub fn place(w: &gtk::ApplicationWindow, x: i32, y: i32) {
    let Some(l) = lib() else { return };
    let p: *mut gtk::ffi::GtkApplicationWindow = w.to_glib_none().0;
    // SAFETY: wie oben.
    unsafe {
        if let Ok(margin) = l.get::<unsafe extern "C" fn(Win, c_int, c_int)>(b"gtk_layer_set_margin\0") {
            margin(p as Win, LEFT, x);
            margin(p as Win, TOP, y);
        }
    }
}

/// GTK friert ein Layer-Fenster beim ersten Anzeigen manchmal ein, es bleibt dann unsichtbar.
/// Einmal verstecken und wieder zeigen löst das. Geprüft wird, ob wirklich gezeichnet wurde.
pub fn ensure_drawn(w: &gtk::ApplicationWindow) {
    let drawn = Rc::new(Cell::new(false));
    let d = drawn.clone();
    w.connect_draw(move |_, _| { d.set(true); glib::Propagation::Proceed });
    let (w, tries) = (w.downgrade(), Cell::new(0));
    glib::timeout_add_local(Duration::from_millis(200), move || {
        let Some(w) = w.upgrade() else { return glib::ControlFlow::Break };
        if drawn.get() || tries.get() >= 10 { return glib::ControlFlow::Break; }
        tries.set(tries.get() + 1);
        w.hide();
        w.show_all();
        glib::ControlFlow::Continue
    });
}
