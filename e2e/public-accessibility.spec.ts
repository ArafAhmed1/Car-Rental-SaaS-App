import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

async function expectAccessible(page: import("@playwright/test").Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    })),
  ).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/public/organizations", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ organizations: [] }),
    });
  });
});

test("home page is keyboard discoverable, accessible, and fits a phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: /run your fleet/i })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();
  await expect(page.getByText("Demo payments only · no real transactions")).toBeVisible();

  await page.keyboard.press("Tab");
  await expect(page.getByRole("banner").getByRole("link", { name: "fleetflow." })).toBeFocused();

  const dimensions = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
  }));
  expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth);

  await expectAccessible(page);
});

test("Explore fleets scrolls to the rental company directory", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");

  const exploreLink = page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Explore fleets" });
  const directory = page.locator("#rental-companies");

  await exploreLink.click();
  await expect(page).toHaveURL(/#rental-companies$/);
  await expect(directory).toBeInViewport();

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await exploreLink.click();
  await expect(directory).toBeInViewport();
});

test("For rental teams sends signed-out visitors to account creation", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "For rental teams" }),
  ).toHaveAttribute("href", "/register");
});

test("login and registration expose labelled fields and clear validation", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in to FleetFlow" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveAttribute("type", "email");
  await expect(page.getByLabel("Password")).toHaveAttribute("type", "password");
  await expectAccessible(page);

  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toHaveAttribute("minlength", "12");
  await expectAccessible(page);
});

test("signed-in navigation replaces guest links and can sign out", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      user: { id: "6c65c851-913e-42e3-976c-96d05c1e7274", name: "Riley Driver", email: "riley@example.com", emailVerifiedAt: null },
      memberships: [],
    }),
  }));
  await page.route("**/api/v1/auth/logout", (route) => route.fulfill({ status: 204 }));
  await page.goto("/");

  await expect(page.getByRole("link", { name: "My bookings" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Workspace", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create account" })).toHaveCount(0);
  const businessWorkspaceLink = page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Business workspace" });
  await expect(businessWorkspaceLink).toHaveAttribute("href", "/dashboard");
  await businessWorkspaceLink.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();
});
