import { expect, test, type Page } from "@playwright/test";

const email = process.env.E2E_SUPER_ADMIN_EMAIL;
const password = process.env.E2E_SUPER_ADMIN_PASSWORD;

async function signIn(page: Page) {
  await page.goto("/");
  const introContinue = page.getByRole("button", { name: "Continue to login" });
  if (await introContinue.isVisible().catch(() => false)) await introContinue.click();

  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/portal/);
}

test.describe("Marklists learner roster", () => {
  test.skip(!email || !password, "Set E2E_SUPER_ADMIN_EMAIL and E2E_SUPER_ADMIN_PASSWORD to run this test.");

  test("Best grades list renders every learner, including learners beyond position 20", async ({ page }) => {
    await signIn(page);
    await page.goto("/portal?view=marklists");

    const list = page.getByTestId("best-grades-list");
    await expect(list).toBeVisible();
    await expect(page.getByRole("heading", { name: "Best grades list" })).toBeVisible();

    const gradeSelect = page.getByLabel("Grade");
    const gradeValues = await gradeSelect.locator("option").evaluateAll((options) =>
      options.map((option) => (option as HTMLOptionElement).value),
    );

    let largestRoster = 0;
    for (const gradeValue of gradeValues) {
      await gradeSelect.selectOption(gradeValue);
      const expectedCount = Number(await list.getAttribute("data-learner-count"));
      const renderedCount = await list.getByTestId("best-grade-learner").count();
      expect(renderedCount).toBe(expectedCount);
      largestRoster = Math.max(largestRoster, expectedCount);
    }

    // The seeded school data includes a grade with more than one page of learners.
    // This assertion makes a regression to an artificial first-20 limit fail loudly.
    expect(largestRoster).toBeGreaterThan(20);
  });

  test("Analysis merit list renders every learner, including learners beyond position 20", async ({ page }) => {
    await signIn(page);
    await page.goto("/portal?view=analysis");

    const list = page.getByTestId("analysis-merit-list");
    await expect(list).toBeVisible();
    await expect(page.getByRole("heading", { name: "Analysis" })).toBeVisible();

    const gradeSelect = page.getByLabel("Analysis grade");
    const gradeValues = await gradeSelect.locator("option").evaluateAll((options) =>
      options.map((option) => (option as HTMLOptionElement).value),
    );

    let largestRoster = 0;
    for (const gradeValue of gradeValues) {
      await gradeSelect.selectOption(gradeValue);
      const expectedCount = Number(await list.getAttribute("data-learner-count"));
      const totalCount = Number(await list.getAttribute("data-total-learner-count"));
      const renderedCount = await list.getByTestId("analysis-learner").count();
      expect(renderedCount).toBe(expectedCount);
      expect(expectedCount).toBe(totalCount);
      largestRoster = Math.max(largestRoster, expectedCount);
    }

    // The seeded school data includes a grade with more than one page of learners.
    // This assertion makes a regression to an artificial first-20 limit fail loudly.
    expect(largestRoster).toBeGreaterThan(20);
  });
});
