pub mod models;

use std::collections::HashSet;
use std::net::IpAddr;

use netstat2::{get_sockets_info, AddressFamilyFlags, ProtocolFlags, ProtocolSocketInfo, SocketInfo};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};

use crate::error::AppError;
use models::{AddressScope, ConnectionInfo};

pub fn classify(ip: IpAddr) -> AddressScope {
    // An IPv4 address carried inside IPv6 (::ffff:a.b.c.d) is judged as IPv4.
    let ip = match ip {
        IpAddr::V6(v6) => v6.to_ipv4_mapped().map_or(ip, IpAddr::V4),
        v4 => v4,
    };

    if ip.is_unspecified() {
        return AddressScope::Unspecified;
    }
    if ip.is_loopback() {
        return AddressScope::Loopback;
    }
    if ip.is_multicast() {
        return AddressScope::Multicast;
    }

    let private = match ip {
        // 100.64.0.0/10 is carrier-grade NAT space, not routable on the public internet.
        IpAddr::V4(v4) => {
            v4.is_private()
                || v4.is_link_local()
                || (v4.octets()[0] == 100 && (v4.octets()[1] & 0xc0) == 64)
        }
        IpAddr::V6(v6) => {
            let first = v6.segments()[0];
            (first & 0xfe00) == 0xfc00 || (first & 0xffc0) == 0xfe80
        }
    };
    if private {
        AddressScope::Private
    } else {
        AddressScope::Public
    }
}

/// Owns the `System` used to turn PIDs into process names.
pub struct NetworkMonitor {
    sys: System,
}

impl NetworkMonitor {
    pub fn new() -> Self {
        Self { sys: System::new() }
    }

    pub fn collect(&mut self) -> Result<Vec<ConnectionInfo>, AppError> {
        let sockets = get_sockets_info(
            AddressFamilyFlags::IPV4 | AddressFamilyFlags::IPV6,
            ProtocolFlags::TCP | ProtocolFlags::UDP,
        )
        .map_err(|e| {
            AppError::new(
                "network_unavailable",
                format!("Windows did not return the list of network connections: {e}"),
            )
        })?;

        self.sys
            .refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());

        let mut seen = HashSet::new();
        let mut out = Vec::with_capacity(sockets.len());
        for socket in &sockets {
            let info = self.describe(socket);
            if seen.insert(info.id.clone()) {
                out.push(info);
            }
        }
        Ok(out)
    }

    fn describe(&self, socket: &SocketInfo) -> ConnectionInfo {
        let pid = socket.associated_pids.iter().copied().min();
        let process_name = pid.and_then(|p| {
            self.sys
                .process(Pid::from_u32(p))
                .map(|proc| proc.name().to_string_lossy().into_owned())
        });

        let (protocol, local_ip, local_port, remote, state) = match &socket.protocol_socket_info {
            ProtocolSocketInfo::Tcp(t) => {
                let has_peer = t.remote_port != 0 && !t.remote_addr.is_unspecified();
                (
                    "TCP",
                    t.local_addr,
                    t.local_port,
                    has_peer.then_some((t.remote_addr, t.remote_port)),
                    Some(t.state.to_string()),
                )
            }
            ProtocolSocketInfo::Udp(u) => ("UDP", u.local_addr, u.local_port, None, None),
        };

        let id = format!(
            "{protocol}|{local_ip}:{local_port}|{}|{}",
            remote.map_or_else(String::new, |(ip, port)| format!("{ip}:{port}")),
            pid.map_or_else(String::new, |p| p.to_string()),
        );

        ConnectionInfo {
            id,
            protocol,
            local_address: local_ip.to_string(),
            local_port,
            remote_address: remote.map(|(ip, _)| ip.to_string()),
            remote_port: remote.map(|(_, port)| port),
            remote_scope: remote.map(|(ip, _)| classify(ip)),
            state,
            pid,
            process_name,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scope(s: &str) -> AddressScope {
        classify(s.parse().unwrap())
    }

    #[test]
    fn classifies_ipv4() {
        assert_eq!(scope("0.0.0.0"), AddressScope::Unspecified);
        assert_eq!(scope("127.0.0.1"), AddressScope::Loopback);
        assert_eq!(scope("192.168.1.20"), AddressScope::Private);
        assert_eq!(scope("10.0.0.5"), AddressScope::Private);
        assert_eq!(scope("172.16.4.1"), AddressScope::Private);
        assert_eq!(scope("169.254.10.1"), AddressScope::Private);
        assert_eq!(scope("100.64.0.1"), AddressScope::Private);
        assert_eq!(scope("224.0.0.251"), AddressScope::Multicast);
        assert_eq!(scope("8.8.8.8"), AddressScope::Public);
    }

    #[test]
    fn range_boundaries_are_exact() {
        assert_eq!(scope("172.32.0.1"), AddressScope::Public);
        assert_eq!(scope("100.128.0.1"), AddressScope::Public);
        assert_eq!(scope("100.127.255.255"), AddressScope::Private);
    }

    #[test]
    fn classifies_ipv6() {
        assert_eq!(scope("::"), AddressScope::Unspecified);
        assert_eq!(scope("::1"), AddressScope::Loopback);
        assert_eq!(scope("fe80::1"), AddressScope::Private);
        assert_eq!(scope("fd12:3456::1"), AddressScope::Private);
        assert_eq!(scope("ff02::fb"), AddressScope::Multicast);
        assert_eq!(scope("2606:4700::1111"), AddressScope::Public);
    }

    #[test]
    fn ipv4_mapped_ipv6_is_judged_as_ipv4() {
        assert_eq!(scope("::ffff:192.168.0.9"), AddressScope::Private);
        assert_eq!(scope("::ffff:8.8.8.8"), AddressScope::Public);
    }

    #[test]
    fn live_listing_works_and_ids_are_unique() {
        let mut monitor = NetworkMonitor::new();
        let list = monitor.collect().expect("connections should be listable");
        let ids: HashSet<_> = list.iter().map(|c| &c.id).collect();
        assert_eq!(ids.len(), list.len());
        for c in &list {
            assert!(c.protocol == "TCP" || c.protocol == "UDP");
            if c.protocol == "UDP" {
                assert!(c.remote_address.is_none() && c.state.is_none());
            }
            assert_eq!(c.remote_address.is_some(), c.remote_scope.is_some());
        }
    }
}
