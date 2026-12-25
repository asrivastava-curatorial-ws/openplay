//! OpenPlay native shell: window + the WiFi (LAN) hub used for multiplayer games.
mod addr;
mod lan;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // WebKitGTK + proprietary NVIDIA drivers can render a blank window with the DMA-BUF renderer.
    #[cfg(target_os = "linux")]
    {
        if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
            std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        }
    }
    tauri::Builder::default()
        .manage(lan::Lan::default())
        .invoke_handler(tauri::generate_handler![
            lan::lan_host_start,
            lan::lan_host_stop,
            lan::lan_host_info,
            lan::lan_send,
            lan::lan_cast,
            lan::lan_kick,
            lan::lan_client_connect,
            lan::lan_client_send,
            lan::lan_client_close,
            lan::lan_discover,
            lan::lan_addrs
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenPlay");
}
