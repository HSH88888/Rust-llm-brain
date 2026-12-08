//! `assets/seed.bin`(새 뇌)·`assets/base.bin`(옛 뇌)이 있으면 그대로 품고, 없으면 런타임에 짧게 배운다.
fn main() {
    println!("cargo:rerun-if-changed=assets/seed.bin");
    println!("cargo:rerun-if-changed=assets/base.bin");
    println!("cargo:rustc-check-cfg=cfg(has_seed)");
    println!("cargo:rustc-check-cfg=cfg(has_base)");
    let size = |p: &str| std::fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    if size("assets/seed.bin") > 1024 {
        println!("cargo:rustc-cfg=has_seed");
    }
    if size("assets/base.bin") > 1024 {
        println!("cargo:rustc-cfg=has_base");
    }
}
