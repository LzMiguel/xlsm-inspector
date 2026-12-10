fn main() {
    // o tauri_build não observa os ícones; sem isto o exe mantém o ícone antigo
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
