/**
 * fetch for addresses a student typed in (their own AI provider).
 *
 * Intent: the server must not be a way into the network it runs in, such as a cloud metadata
 * service or an internal admin page. Only HTTPS to public addresses is allowed, and redirects are
 * refused because they could lead back inside. Used in production; development may use a local model.
 * shortcut: the name is looked up again by fetch, so a hostile DNS server could still answer
 * differently the second time. Block private ranges at the network too if the host has any.
 */
import { lookup } from "node:dns/promises";
import { BlockList } from "node:net";

const internal = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const)
  internal.addSubnet(net, bits, "ipv4");

const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
// Transition ranges inside 2000::/3 that can carry a private IPv4 address.
const tunnelV6 = new BlockList();
tunnelV6.addSubnet("2002::", 16, "ipv6");
tunnelV6.addSubnet("2001::", 32, "ipv6");

export function isPublicAddress(address: string, family: number): boolean {
  if (family === 4) return !internal.check(address, "ipv4");
  return globalV6.check(address, "ipv6") && !tunnelV6.check(address, "ipv6");
}

export const publicFetch: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.protocol !== "https:") throw new Error("Only HTTPS addresses are allowed.");
  const found = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
  if (!found.every((a) => isPublicAddress(a.address, a.family)))
    throw new Error("That address is not public.");
  return fetch(input, { ...init, redirect: "error" });
};
