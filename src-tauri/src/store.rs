//! Spielstand: erst in eine temporäre Datei, dann umbenennen. Drei ältere Stände bleiben als Backup.
use std::{fs, io::Write, path::Path, time::{Duration, SystemTime}};

const ROTATE_AFTER: Duration = Duration::from_secs(6 * 3600);

pub fn file(dir: &Path, n: usize) -> std::path::PathBuf {
    if n == 0 { dir.join("spielstand.json") } else { dir.join(format!("spielstand.{n}.json")) }
}

pub fn load(dir: &Path) -> Vec<Option<String>> {
    (0..=3).map(|n| fs::read(file(dir, n)).ok().map(|b| String::from_utf8_lossy(&b).into_owned())).collect()
}

fn age(p: &Path) -> Option<Duration> {
    SystemTime::now().duration_since(fs::metadata(p).ok()?.modified().ok()?).ok()
}

fn readable(p: &Path) -> bool {
    fs::read(p).ok().and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok()).is_some_and(|v| v["trees"].is_array())
}

pub fn save(dir: &Path, text: &str) -> std::io::Result<()> {
    fs::create_dir_all(dir)?;
    let (main, first) = (file(dir, 0), file(dir, 1));
    let due = !first.exists() || age(&first).is_none_or(|a| a > ROTATE_AFTER);
    // Ein kaputter Stand darf kein gutes Backup verdrängen.
    if main.exists() && due && readable(&main) {
        for n in [2, 1] {
            if file(dir, n).exists() { fs::rename(file(dir, n), file(dir, n + 1))?; }
        }
        // copy setzt eine frische Änderungszeit, ab der die nächsten sechs Stunden zählen.
        fs::copy(&main, &first)?;
        fs::File::options().write(true).open(&first)?.set_modified(SystemTime::now())?;
    }
    // Was sich nicht lesen lässt, wird beiseitegelegt statt überschrieben.
    if main.exists() && !readable(&main) { fs::copy(&main, dir.join("spielstand.defekt.json"))?; }
    let tmp = dir.join("spielstand.tmp");
    let mut f = fs::File::create(&tmp)?;
    f.write_all(text.as_bytes())?;
    f.sync_all()?;
    drop(f);
    fs::rename(tmp, main)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn dir(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("papas-bonsai-test-{}-{name}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        d
    }
    #[test]
    fn schreibt_atomar_und_behaelt_backups() {
        let d = dir("backup");
        save(&d, r#"{"trees":[],"n":1}"#).unwrap();
        save(&d, r#"{"trees":[],"n":2}"#).unwrap();
        save(&d, r#"{"trees":[],"n":3}"#).unwrap();
        let l = load(&d);
        assert!(l[0].as_ref().unwrap().contains("3"));
        assert!(l[1].as_ref().unwrap().contains("1"), "innerhalb von sechs Stunden bleibt das erste Backup");
        assert!(!d.join("spielstand.tmp").exists());
        let old = SystemTime::now() - Duration::from_secs(7 * 3600);
        fs::File::options().write(true).open(file(&d, 1)).unwrap().set_modified(old).unwrap();
        save(&d, r#"{"trees":[],"n":4}"#).unwrap();
        let l = load(&d);
        assert!(l[1].as_ref().unwrap().contains("3") && l[2].as_ref().unwrap().contains("1"));
        fs::remove_dir_all(d).unwrap();
    }
    #[test]
    fn kaputter_stand_verdraengt_kein_backup() {
        let d = dir("kaputt");
        fs::write(file(&d, 1), r#"{"trees":[],"gut":1}"#).unwrap();
        let old = SystemTime::now() - Duration::from_secs(9 * 3600);
        fs::File::options().write(true).open(file(&d, 1)).unwrap().set_modified(old).unwrap();
        fs::write(file(&d, 0), "{kaputt").unwrap();
        save(&d, r#"{"trees":[]}"#).unwrap();
        assert!(load(&d)[1].as_ref().unwrap().contains("gut"));
        assert_eq!(fs::read_to_string(d.join("spielstand.defekt.json")).unwrap(), "{kaputt");
        fs::remove_dir_all(d).unwrap();
    }
}
