// Runtime MySQL connection pool; administrative credentials are never accepted.
import mysql from 'mysql2/promise'

export function createArchivePool(databaseUrl) {
  const url = new URL(databaseUrl)
  const user = decodeURIComponent(url.username)
  if (url.protocol !== 'mysql:' || user !== 'archive_app' || !url.password || url.pathname !== '/aiu_archive' || url.search || url.hash) {
    throw new Error('DATABASE_URL must use archive_app and the aiu_archive MySQL database')
  }
  return mysql.createPool({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user,
    password: decodeURIComponent(url.password),
    database: 'aiu_archive',
    ...(url.hostname.endsWith('.railway.internal') ? { ssl: { rejectUnauthorized: false } } : {}),
    timezone: 'Z',
    supportBigNumbers: true,
    bigNumberStrings: true,
    connectionLimit: 6,
    queueLimit: 12,
    connectTimeout: 1500,
    multipleStatements: false,
  })
}
