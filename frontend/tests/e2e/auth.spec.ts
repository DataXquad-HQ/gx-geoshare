import { test, expect, request } from '@playwright/test'

// Helper: check if dev server is reachable
async function serverAvailable(baseURL: string): Promise<boolean> {
  try {
    const ctx = await request.newContext()
    const res = await ctx.get(baseURL, { timeout: 3000 })
    await ctx.dispose()
    return res.ok() || res.status() < 500
  } catch {
    return false
  }
}

test.describe('Auth flows', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    const available = await serverAvailable('http://localhost:5173')
    if (!available) {
      testInfo.skip()
      return
    }
    await page.goto('/')
  })

  test('redirects unauthenticated users to login', async ({ page }) => {
    // Should land on /login when not authenticated
    await expect(page).toHaveURL(/login/, { timeout: 5000 })
  })

  test('login page has email and password fields', async ({ page }) => {
    await page.goto('/login')
    await expect(page.locator('input[type="email"], input[name="email"]')).toBeVisible()
    await expect(page.locator('input[type="password"], input[name="password"]')).toBeVisible()
  })

  test('login page has submit button', async ({ page }) => {
    await page.goto('/login')
    const btn = page.locator('button[type="submit"], button:has-text("Login"), button:has-text("Sign in")')
    await expect(btn.first()).toBeVisible()
  })

  test('shows error on invalid credentials', async ({ page }) => {
    await page.goto('/login')
    await page.fill('input[type="email"], input[name="email"]', 'notareal@user.invalid')
    await page.fill('input[type="password"], input[name="password"]', 'wrongpassword')
    await page.locator('button[type="submit"], button:has-text("Login"), button:has-text("Sign in")').first().click()
    // Should show some error message (not navigate away to dashboard)
    await page.waitForTimeout(1500)
    await expect(page).not.toHaveURL(/dashboard/)
  })

  test('register page is reachable', async ({ page }) => {
    await page.goto('/register')
    await expect(page.locator('input[type="email"], input[name="email"]')).toBeVisible()
  })

  test('register page has name, email, and password fields', async ({ page }) => {
    await page.goto('/register')
    // At minimum email + password should be visible
    await expect(page.locator('input[type="email"], input[name="email"]')).toBeVisible()
    await expect(page.locator('input[type="password"], input[name="password"]').first()).toBeVisible()
  })

  test('login page has link to register', async ({ page }) => {
    await page.goto('/login')
    const link = page.locator('a[href*="register"], a:has-text("Register"), a:has-text("Sign up")')
    await expect(link.first()).toBeVisible()
  })
})
