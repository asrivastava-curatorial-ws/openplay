//! Which of this device's addresses to show to other players.
use std::net::Ipv4Addr;

/// Smaller is better; `None` is never shown. Home and office networks come first. Public, shared and
/// self-assigned addresses are used only when there is nothing else: some offices use them inside, too.
pub fn rank(interface: &str, ip: Ipv4Addr) -> Option<u8> {
    let n = interface.to_lowercase();
    let any = |list: &[&str]| list.iter().any(|q| n.contains(q));
    if ip.is_loopback() || ip.is_unspecified() || ip.is_multicast() || ip.is_broadcast() {
        return None;
    }
    let o = ip.octets();
    if ip.is_private() {
        // real WiFi and Ethernet before virtual bridges
        if any(&["docker", "br-", "veth", "vbox", "vmnet", "virbr", "wsl", "vethernet"]) {
            return Some(3);
        }
        return Some(if o[0] == 192 { 0 } else if o[0] == 10 { 1 } else { 2 });
    }
    // mobile data and tunnels do not lead to the people in the same room
    if any(&["rmnet", "ccmni", "pdp", "wwan", "ppp", "tun", "tap", "wg", "tailscale"]) {
        return None;
    }
    Some(if ip.is_link_local() { 5 } else { 4 })
}

/// The addresses in the order in which they should be offered.
pub fn sorted(all: Vec<(String, Ipv4Addr)>) -> Vec<Ipv4Addr> {
    let mut v: Vec<(u8, Ipv4Addr)> = all.into_iter().filter_map(|(n, ip)| rank(&n, ip).map(|r| (r, ip))).collect();
    v.sort_by_key(|x| x.0);
    if v.first().is_some_and(|x| x.0 < 4) {
        v.retain(|x| x.0 < 4);
    } else if v.first().is_some_and(|x| x.0 == 4) {
        v.retain(|x| x.0 == 4);
    }
    v.into_iter().map(|x| x.1).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn order(list: &[(&str, &str)]) -> Vec<String> {
        sorted(list.iter().map(|(n, a)| (n.to_string(), a.parse().unwrap())).collect()).iter().map(|i| i.to_string()).collect()
    }
    #[test]
    fn home_network_first() {
        assert_eq!(order(&[("lo", "127.0.0.1"), ("docker0", "172.17.0.1"), ("eth0", "10.1.2.3"), ("wlan0", "192.168.1.7")]), ["192.168.1.7", "10.1.2.3", "172.17.0.1"]);
    }
    #[test]
    fn phone_shows_wifi_and_not_mobile_data() {
        assert_eq!(order(&[("rmnet_data0", "100.72.3.4"), ("wlan0", "192.168.43.1")]), ["192.168.43.1"]);
        assert!(order(&[("rmnet_data0", "100.72.3.4")]).is_empty());
    }
    #[test]
    fn office_with_public_addresses_still_works() {
        assert_eq!(order(&[("lo", "127.0.0.1"), ("eth0", "14.139.5.20"), ("eth1", "169.254.7.7")]), ["14.139.5.20"]);
        assert_eq!(order(&[("eth0", "169.254.7.7")]), ["169.254.7.7"]);
        assert!(order(&[("tun0", "14.139.5.20")]).is_empty());
    }
}
