import { Browser, BrowserContext, Page } from '@playwright/test';
import { chromium } from '@playwright/test';
import { World, IWorldOptions } from '@cucumber/cucumber';

export class PlaywrightWorld extends World {
  browser!: Browser;
  context!: BrowserContext;
  page!: Page;

  constructor(options: IWorldOptions) {
    super(options);
  }
}

export async function setBrowser(world: PlaywrightWorld) {
  world.browser = await chromium.launch({
    headless: false,
    slowMo: 100,
    args: ['--start-maximized']
  });
  world.context = await world.browser.newContext({
    viewport: null,
  });
  world.page = await world.context.newPage();
}

export async function closeBrowser(world: PlaywrightWorld) {
  if (world.page) await world.page.close();
  if (world.context) await world.context.close();
  if (world.browser) await world.browser.close();
}
