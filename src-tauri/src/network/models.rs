use serde::Serialize;

/// Where an address sits relative to this machine. Lets the UI separate
/// traffic that stays on the machine or LAN from traffic that leaves it.
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AddressScope {
    Unspecified,
    Loopback,
    Private,
    Multicast,
    Public,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionInfo {
    /// Stable across refreshes for the same socket, so the UI can key rows on it.
    pub id: String,
    /// "TCP" or "UDP".
    pub protocol: &'static str,
    pub local_address: String,
    pub local_port: u16,
    /// `None` for listening TCP sockets and for UDP, which have no peer.
    pub remote_address: Option<String>,
    pub remote_port: Option<u16>,
    pub remote_scope: Option<AddressScope>,
    /// TCP state such as ESTABLISHED. `None` for UDP.
    pub state: Option<String>,
    pub pid: Option<u32>,
    pub process_name: Option<String>,
}
