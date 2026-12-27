import type { IpVersion } from '../types';

export function isIPv4(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 4 && parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255);
}

export function isIPv6(value: string): boolean {
  if (!value.includes(':') || !/^[0-9a-f:.]+$/i.test(value)) return false;
  try {
    new URL(`http://[${value}]`); // the browser's own IPv6 parser
    return true;
  } catch {
    return false;
  }
}

export function isHostname(value: string): boolean {
  if (value.length > 253) return false;
  const labels = value.replace(/\.$/, '').split('.');
  if (labels.length < 2 && value !== 'localhost') return false;
  if (/^\d+$/.test(labels[labels.length - 1])) return false; // e.g. 999.1.1.1
  return labels.every((l) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(l));
}

/** Returns an error message, or null when the destination is usable. */
export function validateDestination(value: string, version: IpVersion): string | null {
  if (!value) return 'Enter a hostname or IP address.';
  if (isIPv4(value)) return version === 'ipv4' ? null : 'That is an IPv4 address. Select IPv4.';
  if (isIPv6(value)) return version === 'ipv6' ? null : 'That is an IPv6 address. Select IPv6.';
  if (isHostname(value)) return null;
  return 'Not a valid hostname or IP address. Leave out "http://", paths and spaces.';
}
