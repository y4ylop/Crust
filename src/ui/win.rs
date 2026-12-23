//! Native Windows dialogs. No webview, HTTP server or background service.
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

pub fn choose() -> Result<Option<Vec<String>>> {
    let mut cfg = config();
    let buttons = [
        TASKDIALOG_BUTTON {
            nButtonID: 101,
            pszButtonText: w!("Personal\nOpen your usual profile"),
        },
        TASKDIALOG_BUTTON {
            nButtonID: 102,
            pszButtonText: w!("Work\nSeparate logins, history and bookmarks"),
        },
        TASKDIALOG_BUTTON {
            nButtonID: 103,
            pszButtonText: w!("Private window\nExtensions need separate private access"),
        },
        TASKDIALOG_BUTTON {
            nButtonID: 104,
            pszButtonText: w!("Check extensions\nRead the last saved status for Personal"),
        },
    ];
    cfg.pszMainInstruction = w!("Open Crust");
    cfg.dwFlags |= TDF_USE_COMMAND_LINKS;
    cfg.pButtons = buttons.as_ptr();
    cfg.cButtons = buttons.len() as u32;
    let mut reply = 0;
    // SAFETY: The buttons and config outlive this modal dialog.
    let status = unsafe { TaskDialogIndirect(&cfg, &mut reply, null_mut(), null_mut()) };
    ensure!(status >= 0, "Could not open the profile chooser ({status})");
    Ok(match reply {
        101 => Some(vec![]),
        102 => Some(vec!["--profile".into(), "work".into()]),
        103 => Some(vec!["--private".into()]),
        104 => Some(vec!["--check".into()]),
        _ => None,
    })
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

pub fn setup(root: &Path) -> Result<bool> {
    let progress = Progress::default();
    thread::scope(|scope| {
        let worker = scope.spawn(|| {
            let result = std::panic::catch_unwind(|| crate::install::install(root, &progress));
            progress.done.store(true, Ordering::Release);
            result.unwrap_or_else(|_| Err(anyhow::anyhow!("Setup stopped unexpectedly")))
        });
        let mut cfg = config();
        cfg.pszMainInstruction = w!("Setting up Crust");
        cfg.pszContent = w!("Connecting to Mozilla …");
        cfg.pszFooter = w!("Firefox ESR  ·  uBlock Origin  ·  Bitwarden");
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
