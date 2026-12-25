//! Native Windows dialogs. No webview, HTTP server or background service.
use crate::bundle::Bundle;
use anyhow::{Result, ensure};
use std::{
    ffi::OsString,
    os::windows::ffi::OsStringExt,
    path::{Path, PathBuf},
    ptr::null_mut,
    sync::{
        Mutex,
        atomic::{AtomicBool, Ordering},
    },
    thread,
};
use windows_sys::{
    Win32::{
        Foundation::HWND,
        System::{LibraryLoader::GetModuleHandleW, SystemInformation::GetSystemDirectoryW},
        UI::{
            Controls::*,
            Input::KeyboardAndMouse::{GetAsyncKeyState, VK_SHIFT},
            WindowsAndMessaging::*,
        },
    },
    core::w,
};

pub fn system_curl() -> Result<PathBuf> {
    let mut path = [0u16; 512];
    // SAFETY: The provided buffer length is in UTF-16 units, as required by Win32.
    let length = unsafe { GetSystemDirectoryW(path.as_mut_ptr(), path.len() as u32) } as usize;
    ensure!(
        length > 0 && length < path.len(),
        "Cannot find the Windows system directory"
    );
    Ok(PathBuf::from(OsString::from_wide(&path[..length])).join("curl.exe"))
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

pub fn show(message: &str, error: bool) {
    let icon = if error {
        MB_ICONERROR
    } else {
        MB_ICONINFORMATION
    };
    // SAFETY: Both strings remain valid throughout this synchronous call.
    unsafe {
        MessageBoxW(
            null_mut(),
            wide(message).as_ptr(),
            w!("Crust"),
            MB_OK | icon,
        );
    }
}

fn config() -> TASKDIALOGCONFIG {
    // SAFETY: NULL selects the current executable, which contains icon 101.
    let module = unsafe { GetModuleHandleW(std::ptr::null()) };
    TASKDIALOGCONFIG {
        cbSize: size_of::<TASKDIALOGCONFIG>() as u32,
        hInstance: module,
        pszWindowTitle: w!("Crust"),
        Anonymous1: TASKDIALOGCONFIG_0 {
            pszMainIcon: 101usize as *const u16,
        },
        dwFlags: TDF_ALLOW_DIALOG_CANCELLATION | TDF_CAN_BE_MINIMIZED,
        dwCommonButtons: TDCBF_CANCEL_BUTTON,
        ..Default::default()
    }
}

pub fn shift_down() -> bool {
    // SAFETY: Query only the current state of the Shift modifier on launch.
    unsafe { GetAsyncKeyState(VK_SHIFT as i32) < 0 }
}

fn pick(title: &str, subtitle: &str, labels: &[String]) -> Result<Option<usize>> {
    let title = wide(title);
    let subtitle = wide(subtitle);
    let labels: Vec<_> = labels.iter().map(|label| wide(label)).collect();
    let buttons: Vec<_> = labels
        .iter()
        .enumerate()
        .map(|(i, label)| TASKDIALOG_BUTTON {
            nButtonID: 101 + i as i32,
            pszButtonText: label.as_ptr(),
        })
        .collect();
    let mut cfg = config();
    cfg.pszMainInstruction = title.as_ptr();
    cfg.pszContent = subtitle.as_ptr();
    cfg.dwFlags |= TDF_USE_COMMAND_LINKS;
    cfg.pButtons = buttons.as_ptr();
    cfg.cButtons = buttons.len() as u32;
    let mut reply = 0;
    // SAFETY: The wide strings and buttons live through the modal call.
    let status = unsafe { TaskDialogIndirect(&cfg, &mut reply, null_mut(), null_mut()) };
    ensure!(status >= 0, "Cannot display Crust choices ({status})");
    let index = (reply - 101) as usize;
    Ok((index < labels.len()).then_some(index))
}

pub fn welcome() -> Result<Option<Bundle>> {
    let choices = [
        Bundle::Both,
        Bundle::Ublock,
        Bundle::Bitwarden,
        Bundle::None,
    ];
    let selected = pick(
        "Welcome to Crust",
        "Choose extensions for this installation. You can change them later in Add-ons. First launch downloads Firefox ESR from Mozilla.",
        &[
            "uBlock Origin and Bitwarden\nRecommended".into(),
            "uBlock Origin only".into(),
            "Bitwarden only".into(),
            "No extensions".into(),
        ],
    )?;
    Ok(selected.map(|i| choices[i]))
}

pub fn choose(names: &[String]) -> Result<Option<Vec<String>>> {
    let mut labels = names.to_vec();
    labels.push("Private window".into());
    labels.push("Check extensions".into());
    let selected = pick(
        "Open Crust",
        "Choose a profile. Private windows and extension checks use Personal.",
        &labels,
    )?;
    Ok(selected.map(|i| {
        if i < names.len() {
            vec!["--profile".into(), names[i].clone()]
        } else if i == names.len() {
            vec!["--private".into()]
        } else {
            vec!["--check".into()]
        }
    }))
}

#[derive(Default)]
pub struct Progress {
    pending: Mutex<Option<(u32, Vec<u16>)>>,
    done: AtomicBool,
    cancelled: AtomicBool,
}

impl Progress {
    pub fn update(&self, pct: u32, message: String) -> Result<()> {
        ensure!(!self.cancelled.load(Ordering::Acquire), "Setup cancelled");
        *self.pending.lock().unwrap() = Some((pct, wide(&message)));
        Ok(())
    }
}

unsafe extern "system" fn on_timer(hwnd: HWND, msg: u32, _: usize, _: isize, data: isize) -> i32 {
    if msg != TDN_TIMER as u32 {
        return 0;
    }
    // SAFETY: setup holds progress for the full duration of TaskDialogIndirect.
    let progress = unsafe { &*(data as *const Progress) };
    let item = progress.pending.lock().ok().and_then(|mut p| p.take());
    if let Some((pct, label)) = item {
        // SAFETY: These messages run synchronously while label is alive.
        unsafe {
            SendMessageW(
                hwnd,
                TDM_SET_ELEMENT_TEXT as u32,
                TDE_CONTENT as usize,
                label.as_ptr() as isize,
            );
            SendMessageW(hwnd, TDM_SET_PROGRESS_BAR_POS as u32, pct as usize, 0);
        }
    }
    if progress.done.load(Ordering::Acquire) {
        // SAFETY: Close via the dialog's own Cancel button after the worker completes.
        unsafe {
            SendMessageW(hwnd, TDM_CLICK_BUTTON as u32, IDCANCEL as usize, 0);
        }
    }
    0
}

pub fn setup(root: &Path, selection: Bundle) -> Result<bool> {
    let progress = Progress::default();
    thread::scope(|scope| {
        let worker = scope.spawn(|| {
            let result =
                std::panic::catch_unwind(|| crate::install::install(root, &progress, selection));
            progress.done.store(true, Ordering::Release);
            result.unwrap_or_else(|_| Err(anyhow::anyhow!("Setup stopped unexpectedly")))
        });
        let mut cfg = config();
        cfg.pszMainInstruction = w!("Setting up Crust");
        cfg.pszContent = w!("Connecting to Mozilla …");
        cfg.pszFooter = w!("Downloads are verified before installation.");
        cfg.dwFlags |= TDF_CALLBACK_TIMER | TDF_SHOW_PROGRESS_BAR;
        cfg.pfCallback = Some(on_timer);
        cfg.lpCallbackData = &progress as *const Progress as isize;
        cfg.cxWidth = 250;
        // SAFETY: Modal dialog with a scoped worker. The callback has no access after return.
        let hr = unsafe { TaskDialogIndirect(&cfg, null_mut(), null_mut(), null_mut()) };
        let cancelled = !progress.done.load(Ordering::Acquire);
        progress.cancelled.store(cancelled, Ordering::Release);
        let result = worker.join().map_err(|_| anyhow::anyhow!("Setup failed"))?;
        ensure!(hr >= 0, "Cannot open the setup window ({hr})");
        if cancelled {
            return Ok(false);
        }
        result.map(|_| true)
    })
}
