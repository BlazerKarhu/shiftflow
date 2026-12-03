import { expect, it } from 'vitest'
import { createApp } from '../src/app.ts'

it('reports a healthy API', async ({ onTestFinished }) => {
  const app = createApp()
  onTestFinished(() => app.close())
  const response = await app.inject({ method: 'GET', url: '/api/health' })

  expect(response.statusCode).toBe(200)
  expect(response.json()).toEqual({ status: 'ok' })
})
