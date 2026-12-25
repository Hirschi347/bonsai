//! Der persönliche Brief liegt verschlüsselt im Programm (AES-256-GCM). Der Code dazu steht nur auf dem Rechner, für den er gedacht ist.
use aes_gcm::{aead::Aead, Aes256Gcm, KeyInit};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};

/// Aufbau: 12 Byte Zufall, dann der verschlüsselte Text, alles als Base64.
pub fn open(code: &str, sealed: &str) -> Option<String> {
    let key = URL_SAFE_NO_PAD.decode(code.trim()).ok()?;
    let data = URL_SAFE_NO_PAD.decode(sealed.trim()).ok()?;
    if data.len() < 28 { return None; }
    let nonce: [u8; 12] = data[..12].try_into().ok()?;
    let text = Aes256Gcm::new_from_slice(&key).ok()?.decrypt(&nonce.into(), &data[12..]).ok()?;
    String::from_utf8(text).ok().map(|t| t.trim().to_string())
}

#[cfg(test)]
mod tests {
    use super::open;
    // Mit scripts/brief-verschliessen.mjs --probe erzeugt, nur Testtext.
    const CODE: &str = "UXTJKew-tnQrOsIEL-wGp0QIAuMnEfHAWXckSNGry2w";
    const SEALED: &str = "pvvcJcelUXCPviPUqCKVn9_RzDgZBGVhuMBXnmicyK0IsXQc4ordbMWC3FeW9CG8UHKlka08ks4dDlzMUzR92EQam7dnnQcLRSUu";
    #[test]
    fn nur_der_richtige_code_oeffnet_den_brief() {
        assert_eq!(open(CODE, SEALED).as_deref(), Some("Hallo, das ist nur eine Probe. Schöne Grüße!"));
        assert_eq!(open(&format!("  {CODE}\n"), SEALED).as_deref(), Some("Hallo, das ist nur eine Probe. Schöne Grüße!"));
        assert_eq!(open(&CODE.chars().rev().collect::<String>(), SEALED), None);
        assert_eq!(open("", SEALED), None);
        assert_eq!(open("kein code", "auch nicht"), None);
    }
}
