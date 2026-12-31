module.exports = async function enableRest(page) {
  await page.locator('[data-action="timerSettings"]').first().click();
  await page.locator('[data-action="setRest"][data-seconds="90"]').click();
  await page.locator('[data-action="saveRest"]').click();
};
