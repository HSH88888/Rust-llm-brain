//! 외부 크레이트 0개 약속을 지키는지 검사한다.
#[test]
fn dependencies_table_is_empty() {
    let toml = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/Cargo.toml")).unwrap();
    let start = toml.find("[dependencies]").expect("[dependencies] 표");
    let rest = &toml[start + "[dependencies]".len()..];
    let end = rest.find("\n[").unwrap_or(rest.len());
    let body: Vec<&str> = rest[..end].lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')).collect();
    assert!(body.is_empty(), "외부 크레이트가 생겼다: {body:?}");
}
