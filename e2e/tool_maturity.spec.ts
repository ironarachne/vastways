import { expect, test, type Page } from '@playwright/test';
import { visitRoute } from './helpers';

/**
 * Maturity as the user meets it.
 *
 * The catalog's own tests prove every tool declares a level; what they cannot prove is that the
 * level reaches a screen. That is the whole point of the field — a promise about durability that
 * lives only in a TypeScript type is the paragraph in a document it replaced.
 *
 * Release-ready is the exception, and the other half of what this file pins: it is an internal
 * classifier, so it must reach no screen at all (#43). The absence is asserted rather than assumed,
 * because a badge that quietly comes back is exactly the regression nothing else here would catch.
 *
 * The expected levels are written out rather than imported from `$lib/tools`, in keeping with the
 * rest of `e2e/`: a spec that read the catalog would pass whatever the catalog happened to say.
 *
 */

const maturityBadge = (page: Page) => page.locator('.maturity__level');

const TOOL_PAGES = [
  { path: '/writing-system', title: 'Writing System Generator | Vastways', level: 'Experimental' },
];

/** The release-ready tools, which must say nothing at all. */
const SILENT_TOOL_PAGES = [
  { path: '/character', title: 'Character | Vastways' },
  {
    path: '/fantasy/dcc/character',
    title: 'Dungeon Crawl Classics Character Generator | Vastways',
  },
  { path: '/culture', title: 'Culture Generator | Vastways' },
  {
    path: '/swn/character',
    title: 'Stars Without Number Character Generator | Vastways',
  },
  {
    path: '/unchartedworlds/character',
    title: 'Uncharted Worlds Character Generator | Vastways',
  },
  { path: '/heraldry', title: 'Heraldry Generator | Vastways' },
  { path: '/velgarth-gifts', title: 'Velgarth Gifts Generator | Vastways' },
  { path: '/arms-manufacturer', title: 'Arms Manufacturer Generator | Vastways' },
  { path: '/star-nation', title: 'Star Nation Generator | Vastways' },
  { path: '/chop-shop', title: 'Chop Shop Generator | Vastways' },
  { path: '/fantasy/dungeon', title: 'Dungeon Generator | Vastways' },
  { path: '/environment', title: 'Environment Generator | Vastways' },
  { path: '/planet', title: 'Planet Generator | Vastways', webgl: true },
  { path: '/star-system', title: 'Star System Generator | Vastways', webgl: true },
  { path: '/region', title: 'Region Generator | Vastways' },
  { path: '/drug', title: 'Cyberpunk Drug Generator | Vastways' },
  { path: '/fantasy/equipment-generator', title: 'Equipment Generator | Vastways' },
  { path: '/fantasy/merchant', title: 'Fantasy Merchant Generator | Vastways' },
  { path: '/fantasy/potion-generator', title: 'Potion Generator | Vastways' },
  { path: '/fantasy/weapon', title: 'Magic Weapon Generator | Vastways' },
  { path: '/fantasy/treasure-hoard', title: 'Treasure Hoard Generator | Vastways' },
  { path: '/spooky-ship', title: 'Spooky Ship Generator | Vastways' },
  { path: '/language', title: 'Language Generator | Vastways' },
  {
    path: '/swn/starship',
    title: 'Stars Without Number Starship Generator | Vastways',
  },
  {
    // The first reference tool in this list, and the reason it is worth naming: most of the spec
    // does not apply to a tool that produces no artifacts, so its silence was earned by sections
    // 1, 2.1, 2.5, 6, 7.1 and 8 alone (#65).
    path: '/fantasy/equipment',
    title: 'Fantasy Equipment Price Lists | Vastways',
  },
  {
    // The second, and the only genre-neutral tool here: #75 dropped a `fantasy` tag that scaling a
    // human baseline never earned.
    path: '/species-stats',
    title: 'Species Height and Weight Calculator | Vastways',
  },
  {
    // The third and last reference tool of the pass (#76), and the one that forced the question
    // decision 8 answers: a tool with no library gets one rather than an exemption.
    path: '/word-generator-cheat-sheet',
    title: 'Word Generator Cheat Sheet | Vastways',
  },
  { path: '/fantasy/encounter', title: 'Encounter | Vastways' },
  { path: '/fantasy/family', title: 'Fantasy Family Generator | Vastways' },
  { path: '/fantasy/organization', title: 'Organization Generator | Vastways' },
  { path: '/fantasy/settlement', title: 'Settlement Generator | Vastways' },
  { path: '/fantasy/religion', title: 'Religion Generator | Vastways' },
  { path: '/fantasy/adnd/character', title: 'AD&D 2e Character Generator | Vastways' },
  {
    // Its own header rather than `GeneratorPage`, so it decides for itself whether to show a
    // badge. Worth keeping in the list for exactly that reason: the rule is the same but the code
    // making the call is not.
    path: '/fantasy/adnd/character/build',
    title: 'AD&D 2e Character Builder | Vastways',
  },
] as const;

for (const { path, title, level } of TOOL_PAGES) {
  test(`maturity: ${path} shows ${level}`, async ({ page }) => {
    await visitRoute(page, path, { title });

    await expect(maturityBadge(page).first()).toHaveText(level);
    await expect(page.locator('.maturity__detail')).toBeVisible();
  });
}

for (const entry of SILENT_TOOL_PAGES) {
  const { path, title } = entry;
  test(`maturity: ${path} shows no badge`, async ({ page }) => {
    await visitRoute(page, path, { title, webgl: 'webgl' in entry && entry.webgl === true });

    await expect(maturityBadge(page)).toHaveCount(0);
    // The paragraph that wrapped it goes too, not just its contents: an empty `<p>` keeps its
    // margin and pushes the tool down the page for no reason a reader could see.
    await expect(page.locator('.generator-page__maturity')).toHaveCount(0);
  });
}

test('maturity: the home page does not advertise release-ready either', async ({ page }) => {
  await visitRoute(page, '/');

  // Culture is featured *and* release-ready, which is the one place outside the workshop the level
  // used to reach. Both featured tools are release-ready since #61 took planet there, so the list
  // shows no level at all — which is the rule holding rather than the check going quiet: a badge
  // appearing here would be a regression whichever level it named.
  const featured = page.locator('.home__featured');
  await expect(featured.getByRole('link', { name: 'Culture' })).toBeVisible();
  await expect(featured.getByRole('link', { name: 'Planet' })).toBeVisible();
  await expect(featured).not.toContainText('Release-ready');
  await expect(featured.locator('.maturity__level')).toHaveCount(0);
});

test('maturity: the tool browser marks every tool that has something to warn about', async ({
  page,
}) => {
  await visitRoute(page, '/workshop', { title: 'Workshop | Vastways' });

  const browser = page.locator('section.tool-browser');
  const tools = browser.locator('.tool-browser__tool');
  await expect(tools.first()).toBeVisible();

  await expect(browser.locator('.maturity__level')).toHaveCount(TOOL_PAGES.length);
  await expect(browser.getByRole('button', { name: /^Writing System/ })).toContainText(
    'Experimental',
  );

  await expect(browser.getByRole('button', { name: /^Culture/ })).not.toContainText(
    'Release-ready',
  );
  await expect(browser.getByRole('button', { name: /^Settlement/ })).not.toContainText(
    'Release-ready',
  );
  await expect(
    browser.getByRole('button', { name: /^AD&D 2E Character Builder/ }),
  ).not.toContainText('Release-ready');
  await expect(browser.getByRole('button', { name: /^Fantasy Character/ })).not.toContainText(
    'Release-ready',
  );
  await expect(
    browser.getByRole('button', { name: /^Dungeon Crawl Classics Character/ }),
  ).not.toContainText('Release-ready');
  await expect(
    browser.getByRole('button', { name: /^Stars Without Number Character/ }),
  ).not.toContainText('Release-ready');
  await expect(
    browser.getByRole('button', { name: /^Uncharted Worlds Character/ }),
  ).not.toContainText('Release-ready');
  await expect(browser.getByRole('button', { name: /^Heraldry/ })).not.toContainText('Beta');
  await expect(browser.getByRole('button', { name: /^Velgarth Gifts/ })).not.toContainText(
    'Experimental',
  );
  await expect(browser.getByRole('button', { name: /^Arms Manufacturer/ })).not.toContainText(
    'Experimental',
  );
  await expect(browser.getByRole('button', { name: /^Fantasy Encounter/ })).not.toContainText(
    'Experimental',
  );
  await expect(browser.getByRole('button', { name: /^Fantasy Family/ })).not.toContainText(
    'Experimental',
  );
  await expect(browser.getByRole('button', { name: /^Fantasy Organization/ })).not.toContainText(
    'Experimental',
  );
  // Planet was the still-marked case until #61 took it to Release-ready, then the drug until #64
  // and the spooky starship until #71. The language generator holds that end of the assertion now,
  // and it is in another domain, so this stops being rewritten every time the objects pass finishes
  // a tool.
  await expect(browser.getByRole('button', { name: /^Planet/ })).not.toContainText('Experimental');
  await expect(browser.getByRole('button', { name: /^Cyberpunk Drug/ })).not.toContainText(
    'Experimental',
  );
  await expect(browser.getByRole('button', { name: /^Spooky Ship/ })).not.toContainText(
    'Experimental',
  );
  // Was the still-marked case until #74 took it to Release-ready — as planet, the drug and the
  // spooky starship were before it.
  await expect(browser.getByRole('button', { name: /^Language/ })).not.toContainText(
    'Experimental',
  );
});
