import { access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.ts'

const frontendUrl = new URL('../../frontend/', import.meta.url)
const frontendDirectory = process.argv.includes('--serve-frontend')
  ? fileURLToPath(frontendUrl)
  : undefined

const app = createApp({ frontendDirectory, logger: true })

try {
  const port = Number(process.env.PORT ?? '3000')
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535')
  }
  if (frontendDirectory) {
    await access(new URL('index.html', frontendUrl))
  }
  await app.listen({ port, host: process.env.HOST ?? '127.0.0.1' })
} catch (error) {
  app.log.error(error)
  await app.close()
  process.exitCode = 1
}
