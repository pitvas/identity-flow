import { expect, test } from '@playwright/test';

test('serves the web app', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('Identity Flow');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Identity Flow',
  );
});
