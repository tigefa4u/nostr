/**
 * Relay publik yang diumumkan NIP-05 (sama dengan tigefa.dev).
 * Dipakai juga oleh klien untuk membaca event kind 0 metadata profil/penulis.
 */
export const PUBLIC_RELAYS = [
  'wss://relay.primal.net',
  'wss://gitnostr.com',
  'wss://relay.ngit.dev',
  'wss://index.ngit.dev',
  'wss://relay.ditto.pub',
] as const;
