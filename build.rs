fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        for asset in ["crust.rc", "ui/crust.ico", "ui/crust.manifest"] {
            println!("cargo:rerun-if-changed={asset}");
        }
        embed_resource::compile("crust.rc", embed_resource::NONE)
            .manifest_required()
            .expect("Windows resources require the Windows SDK or MinGW windres");
    }
}
