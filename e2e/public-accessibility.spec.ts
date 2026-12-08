import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { registerRequestSchema } from "../shared/auth.js";

async function mockRegistration(page: Page) {
  let registeredUser: {
    name: string;
    email: string;
    accountType: "CUSTOMER" | "RENTAL_BUSINESS";
  } | null = null;

  await page.route("**/api/v1/auth/providers", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ google: false }),
  }));
  await page.route("**/api/v1/auth/refresh", (route) => route.fulfill({ status: 401 }));
  await page.route("**/api/v1/auth/me", (route) => {
    if (!registeredUser) return route.fulfill({ status: 401 });
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: {
          id: "00000000-0000-4000-8000-000000000001",
          ...registeredUser,
          emailVerifiedAt: null,
        },
        memberships: [],
      }),
    });
  });
  await page.route("**/api/v1/auth/register", async (route) => {
    const input = registerRequestSchema.parse(route.request().postDataJSON());
    registeredUser = {
      name: input.name,
      email: input.email,
      accountType: input.accountType,
    };
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        user: {
          id: "00000000-0000-4000-8000-000000000001",
          ...registeredUser,
          emailVerifiedAt: null,
        },
        memberships: [],
      }),
    });
  });

  return () => registeredUser?.accountType ?? null;
}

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

  await expect(page.getByRole("heading", { level: 1, name: /take the scenic/i })).toBeVisible();
  await expect(page.getByRole("link", { name: "Join" })).toHaveAttribute("href", "/register");
  await expect(page.getByText("Sandbox and demo payments only · no real transactions")).toBeVisible();

  await page.keyboard.press("Tab");
  await expect(page.getByRole("banner").getByRole("link", { name: "DriveSuite home" })).toBeFocused();
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Sign in" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "All cars" }),
  ).toHaveAttribute("href", "/cars");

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

test("homepage search filters rental fleets by location when submitted", async ({ page }) => {
  await page.route("**/api/v1/public/organizations", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        organizations: [
          {
            id: "00000000-0000-4000-8000-000000000031",
            name: "Airport Wheels",
            slug: "airport-wheels",
            description: "Airport-area pickups",
            logoUrl: null,
            address: "Uttara, Dhaka",
            phone: null,
            currency: "BDT",
            vehicleCount: 4,
            coverImageUrl: null,
          },
          {
            id: "00000000-0000-4000-8000-000000000032",
            name: "CityDrive Rentals",
            slug: "citydrive-rentals",
            description: "City travel",
            logoUrl: null,
            address: "Gulshan, Dhaka",
            phone: null,
            currency: "BDT",
            vehicleCount: 3,
            coverImageUrl: null,
          },
        ],
      }),
    }),
  );
  await page.goto("/");

  const search = page.getByRole("textbox", {
    name: "Search rental fleets by pickup location",
  });
  await search.fill("Gulshan");
  await expect(search).toHaveCSS("outline-style", "none");
  await page.getByRole("button", { name: "Find a car" }).click();

  await expect(page.locator("#rental-companies")).toBeInViewport();
  await expect(page.getByRole("heading", { name: "CityDrive Rentals" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Airport Wheels" })).toHaveCount(0);
});

test("All cars lists vehicles from multiple rental companies", async ({ page }) => {
  const organizations = [
    {
      id: "00000000-0000-4000-8000-000000000011",
      name: "Airport Wheels",
      slug: "airport-wheels",
      description: null,
      logoUrl: null,
      address: "Uttara, Dhaka",
      phone: null,
      currency: "BDT",
    },
    {
      id: "00000000-0000-4000-8000-000000000012",
      name: "CityDrive",
      slug: "citydrive",
      description: null,
      logoUrl: null,
      address: "Gulshan, Dhaka",
      phone: null,
      currency: "BDT",
    },
  ];
  const makeVehicle = (id: string, organizationId: string, make: string, model: string) => ({
    id,
    organizationId,
    make,
    model,
    year: 2024,
    description: null,
    category: "SEDAN",
    seats: 5,
    transmission: "AUTOMATIC",
    fuelType: "PETROL",
    dailyRateMinor: 500000,
    currency: "BDT",
    pickupLocation: "Dhaka",
    status: "AVAILABLE",
    features: [],
    images: [],
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
  });
  await page.route("**/api/v1/public/vehicles?*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        vehicles: [
          {
            organization: organizations[0],
            vehicle: makeVehicle(
              "00000000-0000-4000-8000-000000000021",
              organizations[0].id,
              "Toyota",
              "Corolla",
            ),
          },
          {
            organization: organizations[1],
            vehicle: makeVehicle(
              "00000000-0000-4000-8000-000000000022",
              organizations[1].id,
              "Honda",
              "Civic",
            ),
          },
        ],
        page: 1,
        pageSize: 12,
        total: 2,
        totalPages: 1,
      }),
    }),
  );
  await page.route(
    "**/api/v1/public/vehicles/00000000-0000-4000-8000-000000000022",
    (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        organization: organizations[1],
        vehicle: makeVehicle(
          "00000000-0000-4000-8000-000000000022",
          organizations[1].id,
          "Honda",
          "Civic",
        ),
      }),
    }),
  );

  await page.goto("/");
  await page.getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "All cars" }).click();

  await expect(page).toHaveURL("/cars");
  await expect(page.getByRole("heading", { level: 1, name: "All cars" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Airport Wheels", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "CityDrive", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "View 2024 Toyota Corolla" })).toHaveAttribute(
    "href",
    "/rent/airport-wheels/cars/00000000-0000-4000-8000-000000000021",
  );
  await expect(page.getByRole("link", { name: "View 2024 Honda Civic" })).toHaveAttribute(
    "href",
    "/rent/citydrive/cars/00000000-0000-4000-8000-000000000022",
  );
  await page.locator("article").filter({ hasText: "Honda Civic" }).click();
  await expect(page).toHaveURL(
    "/rent/citydrive/cars/00000000-0000-4000-8000-000000000022",
  );
  await page.route("**/api/v1/bookings/quote", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        quote: {
          vehicleId: "00000000-0000-4000-8000-000000000022",
          startAt: "2027-01-01T10:00:00.000Z",
          endAt: "2027-01-02T10:00:00.000Z",
          billableDays: 1,
          dailyRateMinor: 500000,
          subtotalMinor: 500000,
          discountMinor: 0,
          taxMinor: 0,
          totalMinor: 500000,
          currency: "BDT",
          available: true,
        },
      }),
    }),
  );
  const dateInputs = page.locator('input[type="datetime-local"]');
  await dateInputs.nth(0).fill("2027-01-01T10:00");
  await dateInputs.nth(1).fill("2027-01-02T10:00");
  await page.getByRole("button", { name: "Check availability & quote" }).click();

  const reserveButton = page.getByRole("button", { name: "Reserve with 10-minute hold" });
  await expect(reserveButton).toBeVisible();
  await expect(reserveButton).toHaveCSS("color", "rgb(230, 237, 245)");

  const pickupInput = dateInputs.nth(0);
  await pickupInput.focus();
  const closePicker = page.getByRole("button", {
    name: "Close pickup date and time picker",
  });
  await expect(closePicker).toBeVisible();
  await closePicker.click();
  await expect(pickupInput).not.toBeFocused();
  await expect(closePicker).toBeHidden();
});

test("DriveSuite brand returns to the homepage from a rental company storefront", async ({ page }) => {
  const organization = {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Airport Wheels",
    slug: "airport-wheels",
    description: "Airport-area pickups with comfortable options for every trip.",
    logoUrl: null,
    address: "Uttara, Dhaka",
    phone: null,
    currency: "BDT",
  };
  await page.route("**/api/v1/public/organizations/airport-wheels", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ organization }),
    }),
  );
  await page.route("**/api/v1/public/organizations/airport-wheels/vehicles**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        organization,
        vehicles: [],
        page: 1,
        pageSize: 3,
        total: 0,
        totalPages: 0,
      }),
    }),
  );

  await page.goto("/rent/airport-wheels");
  await expect(page).toHaveTitle("DriveSuite — Car rentals, made simple");
  await expect(page.getByRole("heading", { name: "Meet Airport Wheels." })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "DriveSuite home" }))
    .toHaveAttribute("href", "/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Airport Wheels" }))
    .toHaveAttribute("href", "/rent/airport-wheels");

  await page.getByRole("banner").getByRole("link", { name: "DriveSuite home" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1, name: /take the scenic/i })).toBeVisible();
});

test("For rental teams sends signed-out visitors to account creation", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "For rental teams" }),
  ).toHaveAttribute("href", "/register");
});

test("customer signup opens the car-rental experience", async ({ page }) => {
  const registeredAccountType = await mockRegistration(page);
  await page.goto("/register");

  await expect(page.getByRole("radio", { name: /I want to rent a car/ })).toBeChecked();
  await page.getByLabel("Your name").fill("Customer Example");
  await page.getByLabel("Email").fill("customer@example.test");
  await page.getByLabel("Password").fill("correct-horse-battery-staple");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/127\.0\.0\.1:5173\/$/);
  await expect(page.getByRole("heading", { name: /Take the scenic/ })).toBeVisible();
  expect(registeredAccountType()).toBe("CUSTOMER");
});

test("rental business signup saves its type and opens workspace setup", async ({ page }) => {
  const registeredAccountType = await mockRegistration(page);
  await page.goto("/register");

  await page.getByRole("radio", { name: /I run a rental business/ }).check();
  await page.getByLabel("Your name").fill("Rental Owner");
  await page.getByLabel("Email").fill("owner@example.test");
  await page.getByLabel("Password").fill("correct-horse-battery-staple");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Welcome, Rental Owner" })).toBeVisible();
  await expect(page.getByLabel("Business name")).toBeVisible();
  expect(registeredAccountType()).toBe("RENTAL_BUSINESS");
});

test("Google sign-in and signup use the branded provider button when enabled", async ({ page }) => {
  await page.route("**/api/v1/auth/providers", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ google: true }),
  }));
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 401 }));
  await page.route("**/api/v1/auth/refresh", (route) => route.fulfill({ status: 401 }));

  await page.goto("/login");

  const googleLink = page.getByRole("link", { name: "Continue with Google" });
  await expect(googleLink).toHaveAttribute("href", "/api/v1/auth/oauth/google");
  await expect(googleLink).toHaveClass(/rounded-md/);
  await expect(googleLink.locator("span")).toHaveCSS("color", "rgb(230, 237, 245)");
  await expect(googleLink.locator("span")).toHaveCSS("font-weight", "600");
  await expect(googleLink).toHaveCSS("background-color", "rgb(21, 33, 44)");
  await expect(googleLink.locator("svg")).toBeVisible();

  await page.goto("/register");
  await page.getByRole("radio", { name: /I run a rental business/ }).check();
  await expect(page.getByRole("link", { name: "Continue with Google" }))
    .toHaveAttribute("href", "/api/v1/auth/oauth/google?accountType=RENTAL_BUSINESS");
});

test("Google sign-in remains visible but disabled until OAuth credentials are configured", async ({ page }) => {
  await page.route("**/api/v1/auth/providers", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ google: false }),
  }));
  await page.goto("/register");

  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeDisabled();
  await expect(page.getByText("Google sign-in is unavailable until OAuth credentials are configured."))
    .toBeVisible();
});

test("SSLCommerz sandbox checkout collects billing contact and redirects to hosted payment", async ({ page }) => {
  let submittedDetails: Record<string, unknown> | undefined;
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 401 }));
  await page.route("**/api/v1/auth/refresh", (route) => route.fulfill({ status: 401 }));
  await page.route("**/api/v1/payments/provider", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ provider: "sslcommerz" }),
  }));
  await page.route("**/api/v1/bookings/*/checkout", async (route) => {
    submittedDetails = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        checkout: {
          bookingId: "7d17db86-7d50-49ab-a847-c10375256e67",
          paymentId: "a0b27a17-3743-4fdb-9a65-2c2d47f8032d",
          provider: "sslcommerz",
          checkoutUrl: "https://sandbox.sslcommerz.com/gwprocess/v4/gw.php?Q=e2e",
          amountMinor: 125050,
          currency: "BDT",
          status: "PENDING",
        },
      }),
    });
  });
  await page.route("https://sandbox.sslcommerz.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "Sandbox checkout reached" }),
  );

  await page.goto("/checkout/7d17db86-7d50-49ab-a847-c10375256e67");
  await page.getByLabel("Phone number").fill("+8801712345678");
  await page.getByLabel("Billing address").fill("12 Example Road");
  await page.getByLabel("City").fill("Dhaka");
  await page.getByLabel("Postcode").fill("1207");
  await page.getByRole("button", { name: "Continue to SSLCommerz Sandbox" }).click();
  await expect(page.getByText("Booking total")).toBeVisible();
  await page.getByRole("button", { name: "Proceed to SSLCommerz Sandbox" }).click();

  await expect(page).toHaveURL(/https:\/\/sandbox\.sslcommerz\.com\/gwprocess/);
  await expect(page.getByText("Sandbox checkout reached")).toBeVisible();
  expect(submittedDetails).toEqual({
    phone: "+8801712345678",
    address: "12 Example Road",
    city: "Dhaka",
    postcode: "1207",
  });
});

test("login and registration expose labelled fields and clear validation", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in to DriveSuite" })).toBeVisible();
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
      user: { id: "6c65c851-913e-42e3-976c-96d05c1e7274", name: "Riley Driver", email: "riley@example.com", emailVerifiedAt: null, accountType: "RENTAL_BUSINESS" },
      memberships: [],
    }),
  }));
  await page.route("**/api/v1/auth/logout", (route) => route.fulfill({ status: 204 }));
  await page.goto("/");

  await expect(page.getByRole("banner").getByRole("link", { name: "My bookings" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Workspace", exact: true })).toBeVisible();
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
