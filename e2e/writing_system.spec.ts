import { expect, test } from '@playwright/test';
import { visitRoute } from './helpers';

test('a locked abugida reproduces its sample, vowel matrix, history and SVG export', async ({
  page,
}) => {
  await visitRoute(page, '/writing-system', { title: 'Writing System Generator | Vastways' });
  const sample = page.getByRole('img', {
    name: 'Six words in the generated writing system',
  });
  await expect(sample).toBeVisible();
  await page.getByLabel('Lock Seed').check();
  await page.getByLabel('Seed', { exact: true }).fill('estuary');
  await page.getByRole('combobox', { name: 'Writing system', exact: true }).selectOption('abugida');
  await page.getByRole('combobox', { name: 'Generations' }).selectOption('2');
  await page.getByLabel('Pictographic ancestors').check();
  const generate = page.getByRole('button', { name: 'Generate', exact: true });
  await generate.click();
  await expect(page.getByRole('heading', { name: 'Glyph ancestry' })).toBeVisible();
  const first = await sample.getAttribute('src');
  await generate.click();
  await expect(sample).toHaveAttribute('src', first!);
  await page.getByText('Consonant × vowel matrix', { exact: true }).click();
  await expect(page.locator('.matrix figure')).toHaveCount(90);
  await page.getByRole('combobox', { name: 'Grapheme', exact: true }).selectOption('1');
  await expect(page.locator('.lineage figure')).toHaveCount(3);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download SVG' }).click();
  expect((await download).suggestedFilename()).toBe('writing-system.svg');
});
