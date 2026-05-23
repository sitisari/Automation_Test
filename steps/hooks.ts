import { Before, After, setWorldConstructor, setDefaultTimeout  } from '@cucumber/cucumber';
import { PlaywrightWorld, setBrowser, closeBrowser } from './world';

setDefaultTimeout(60 * 1000);
setWorldConstructor(PlaywrightWorld);

Before(async function (this: PlaywrightWorld) {
  await setBrowser(this);
});

After(async function (this: PlaywrightWorld) {
  await closeBrowser(this);
});
