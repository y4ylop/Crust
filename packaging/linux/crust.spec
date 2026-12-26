Name:           crust-browser
Version:        0.4.0
Release:        1
Summary:        Compact Firefox ESR launcher and personalized home screen
License:        MIT
URL:            https://github.com/y4ylop/Crust
Source0:        crust
Source1:        crust.desktop
Source2:        crust.svg
Source3:        LICENSE
Source4:        THIRD-PARTY.txt
Source5:        Rust-library-notices.html
Source6:        HOME.md
Source7:        Fedora.txt
ExclusiveArch:  x86_64
Requires:       curl, tar, xz, gtk3, libX11, libXt, dbus-libs, zenity
Requires:       glibc >= 2.39

%description
Crust installs a verified Firefox ESR runtime in the user's home directory
on first launch. It provides separate profiles and a customizable home page
with optional uBlock Origin and Bitwarden.

%install
install -Dm755 %{SOURCE0} %{buildroot}/usr/bin/crust
install -Dm644 %{SOURCE1} %{buildroot}/usr/share/applications/crust.desktop
install -Dm644 %{SOURCE2} %{buildroot}/usr/share/icons/hicolor/scalable/apps/crust.svg
install -Dm644 %{SOURCE3} %{buildroot}/usr/share/licenses/%{name}/LICENSE
install -Dm644 %{SOURCE4} %{buildroot}/usr/share/licenses/%{name}/THIRD-PARTY.txt
install -Dm644 %{SOURCE5} %{buildroot}/usr/share/licenses/%{name}/Rust-library-notices.html
install -Dm644 %{SOURCE6} %{buildroot}/usr/share/doc/%{name}/HOME.md
install -Dm644 %{SOURCE7} %{buildroot}/usr/share/doc/%{name}/Fedora.txt

%files
/usr/bin/crust
/usr/share/applications/crust.desktop
/usr/share/icons/hicolor/scalable/apps/crust.svg
%license /usr/share/licenses/%{name}
%doc /usr/share/doc/%{name}
