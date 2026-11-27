// The three case studies of the Crypto Migration chapter.
export interface MigrationServer {
  slug: string
  name: string
  domain: string
  level: string
}

export const migrationServers: MigrationServer[] = [
  {
    slug: 'bonjourscotland',
    name: 'Bonjour Scotland',
    domain: 'bonjourscotland.ddns.net',
    level: 'Old crypto',
  },
  {
    slug: 'cryptomaths',
    name: 'CryptoMaths',
    domain: 'cryptomaths.org',
    level: 'Good crypto, not enabled',
  },
  {
    slug: 'wikiclass',
    name: 'Wikiclass',
    domain: 'wikiclass.org',
    level: 'Migrated',
  },
]
