import crypto from 'crypto'

export function hashTokenSha256(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex')
}

export function buatTokenPerangkatBaru(prefix = 'ksb_dev'): {
  tokenAsli: string
  tokenHash: string
} {
  const acak = crypto.randomBytes(18).toString('base64url')
  const tokenAsli = `${prefix}_${acak}`
  return {
    tokenAsli,
    tokenHash: hashTokenSha256(tokenAsli),
  }
}

export function buatKodeTautanTelegram(): string {
  return `KSB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
}

