import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  authMeResponseSchema,
  apiErrorResponseSchema,
  type AuthMeResponse,
} from "../../shared/auth.js";
import {
  createVehicleRequestSchema,
  publicOrganizationListResponseSchema,
  publicOrganizationResponseSchema,
  publicVehicleCatalogResponseSchema,
  publicVehicleDetailResponseSchema,
  publicVehicleListResponseSchema,
  updateVehicleRequestSchema,
  vehicleCategorySchema,
  vehicleFuelTypeSchema,
  vehicleListResponseSchema,
  vehicleResponseSchema,
  vehicleStatusSchema,
  vehicleTransmissionSchema,
  type VehicleResponse,
} from "../../shared/vehicles.js";
import { roleCan } from "../../shared/organization-permissions.js";
import { quoteResponseSchema } from "../../shared/bookings.js";
import { customerBookingResponseSchema } from "../../shared/phase5.js";
import { fetchWithSession } from "../lib/api.js";
import { SiteFooter, SiteHeader, SiteLayout } from "../components/SiteChrome.js";

type PublicOrganization = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  address: string | null;
  phone: string | null;
  currency: string;
};

async function responseError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const parsed = apiErrorResponseSchema.safeParse(body);
    if (parsed.success) {
      return parsed.data.error.message;
    }
  } catch {
    return `Request failed with status ${response.status}.`;
  }
  return `Request failed with status ${response.status}.`;
}

function priceLabel(dailyRateMinor: number, currency: string): string {
  const amount = new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(dailyRateMinor / 100);
  return `${currency} ${amount}`;
}

function readable(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function VehiclePhoto({
  src,
  alt,
  className,
}: {
  src?: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        aria-label={alt}
        className={`${className} grid place-items-center bg-[#cffafe] text-sm font-medium text-[#536b7b]`}
        role="img"
      >
        DriveSuite vehicle
      </div>
    );
  }

  return (
    <img
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setFailed(true)}
      src={src}
    />
  );
}

function VehicleCard({
  vehicle,
  slug,
  organizationName,
}: {
  vehicle: VehicleResponse;
  slug: string;
  organizationName?: string;
}) {
  const title = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
  return (
    <article className="group relative overflow-hidden border-b-2 border-[#0891b2] bg-white transition duration-300 hover:-translate-y-1">
      <div className="relative overflow-hidden bg-[#cffafe]">
        <VehiclePhoto
          alt={vehicle.images[0]?.altText ?? title}
          className="h-56 w-full object-cover transition duration-700 group-hover:scale-[1.04]"
          src={vehicle.images[0]?.imageUrl}
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#123b5d]/25 to-transparent" />
        <span className="pointer-events-none absolute left-4 top-4 rounded-full border border-white/20 bg-[#0b0f10]/90 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-white backdrop-blur">
          {readable(vehicle.category)}
        </span>
        <span aria-hidden="true" className="pointer-events-none absolute bottom-4 right-4 grid size-10 place-items-center rounded-full bg-white text-lg text-[#183b56] shadow-md transition group-hover:bg-[#06b6d4]">
          <span aria-hidden="true">↗</span>
        </span>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            {organizationName && (
              <Link
                className="relative z-10 text-[11px] font-semibold text-[#0e7490] hover:underline"
                to={`/rent/${encodeURIComponent(slug)}`}
              >
                {organizationName}
              </Link>
            )}
            <p className="text-[11px] font-medium text-[#536b7b]">{vehicle.year} model</p>
            <h3 className="mt-1 text-xl font-semibold tracking-[-.03em] text-[#183b56]">
              <Link
                aria-label={`View ${title}`}
                to={`/rent/${encodeURIComponent(slug)}/cars/${encodeURIComponent(vehicle.id)}`}
              >
                {vehicle.make} {vehicle.model}
                <span aria-hidden="true" className="absolute inset-0" />
              </Link>
            </h3>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[#d2e5ea] pb-4 text-xs font-medium text-[#536b7b]">
          <span className="inline-flex items-center gap-1.5"><span aria-hidden="true">♙</span>{vehicle.seats} seats</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden="true">⚙</span>{readable(vehicle.transmission)}</span>
          <span className="inline-flex min-w-0 items-center gap-1.5 truncate"><span aria-hidden="true">⌖</span>{vehicle.pickupLocation}</span>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <p className="text-xs text-[#536b7b]">
            <span className="text-xl font-bold tracking-[-.03em] text-[#183b56]">
              {priceLabel(vehicle.dailyRateMinor, vehicle.currency)}
            </span>{" "}
            <span className="whitespace-nowrap">/ day</span>
          </p>
          <span className="rounded-none border border-[#d2e5ea] px-3.5 py-2.5 text-xs font-bold text-[#0e7490] transition group-hover:border-[#123b5d] group-hover:bg-[#183b56] group-hover:text-white">
            View details
          </span>
        </div>
      </div>
    </article>
  );
}

export function StorefrontDirectory({
  destination,
  onClearSearch,
}: {
  destination: string;
  onClearSearch: () => void;
}) {
  const [organizations, setOrganizations] = useState<
    ReturnType<typeof publicOrganizationListResponseSchema.parse>["organizations"]
  >([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/public/organizations", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(await responseError(response));
        }
        return publicOrganizationListResponseSchema.parse(await response.json());
      })
      .then((result) => setOrganizations(result.organizations))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setMessage(
            error instanceof Error
              ? error.message
              : "Rental companies could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBusy(false);
        }
      });

    return () => controller.abort();
  }, []);

  const normalizedDestination = destination.trim().toLocaleLowerCase();
  const visibleOrganizations = normalizedDestination
    ? organizations.filter((organization) =>
        [organization.name, organization.address, organization.description]
          .some((value) => value?.toLocaleLowerCase().includes(normalizedDestination)),
      )
    : organizations;

  return (
    <section
      className="w-full scroll-mt-24 bg-white"
      id="rental-companies"
    >
      <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 sm:py-16 lg:px-12 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#536b7b]">
            Hand-picked local partners
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-.04em] text-[#183b56] sm:text-4xl">
            Your next car is out there.
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#536b7b]">
            Compare local fleets and find the ride that fits your plans.
          </p>
        </div>
        {destination && !busy && (
          <button
            className="rounded-full border border-[#d2e5ea] bg-white px-4 py-2 text-xs font-semibold text-[#536b7b] transition hover:border-[#06b6d4] hover:text-[#0e7490]"
            onClick={onClearSearch}
            type="button"
          >
            Clear “{destination}” search
          </button>
        )}
      </div>
      {busy ? (
        <div aria-label="Loading rental companies" className="mt-8 grid gap-5 md:grid-cols-2">
          {[1, 2].map((item) => (
            <div
              className="h-[340px] animate-pulse rounded-none bg-[#cffafe]"
              key={item}
            />
          ))}
        </div>
      ) : message ? (
        <p aria-live="polite" className="mt-6 text-sm text-rose-700" role="alert">
          {message}
        </p>
      ) : organizations.length === 0 ? (
        <p className="mt-8 rounded-none border border-dashed border-[#06b6d4] bg-white p-8 text-sm text-[#536b7b]">
          No public rental fleets are listed yet.
        </p>
      ) : visibleOrganizations.length === 0 ? (
        <div className="mt-8 rounded-none border border-dashed border-[#06b6d4] bg-white p-8">
          <h3 className="font-semibold text-[#183b56]">No fleets found near “{destination}”</h3>
          <p className="mt-2 text-sm text-[#536b7b]">Try another city or browse all available rental partners.</p>
          <button
            className="mt-4 text-sm font-semibold text-[#0e7490] hover:underline"
            onClick={onClearSearch}
            type="button"
          >
            Show all fleets
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {visibleOrganizations.map((organization) => (
            <Link
              className="group overflow-hidden border-b-2 border-[#0891b2] bg-white transition duration-300 hover:-translate-y-1"
              key={organization.id}
              to={`/rent/${encodeURIComponent(organization.slug)}`}
            >
              <div className="relative h-52 overflow-hidden bg-[#cffafe] sm:h-60">
                <VehiclePhoto
                  alt={`${organization.name} rental fleet`}
                  className="size-full object-cover transition duration-700 group-hover:scale-[1.04]"
                  src={organization.coverImageUrl ?? undefined}
                />
                <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#123b5d]/75 via-transparent to-[#123b5d]/10" />
                <span className="absolute left-4 top-4 rounded-full border border-white/30 bg-[#123b5d]/55 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-white backdrop-blur">
                  {organization.vehicleCount} cars available
                </span>
                <span aria-hidden="true" className="absolute bottom-4 right-4 grid size-10 place-items-center rounded-full bg-white text-lg text-[#183b56] shadow-md transition group-hover:bg-[#06b6d4]">↗</span>
                <div className="absolute bottom-4 left-5 text-white">
                  <p className="text-[11px] font-medium text-white/75">{organization.address ?? "Local rental fleet"}</p>
                  <h3 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{organization.name}</h3>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <p className="line-clamp-2 text-sm leading-6 text-[#536b7b]">
                  {organization.description ?? "Explore this rental fleet and find a car for your plans."}
                </p>
                <span className="shrink-0 text-xs font-bold text-[#0e7490] group-hover:underline">View fleet</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      </div>
    </section>
  );
}

type FeaturedVehicle = {
  slug: string;
  vehicle: VehicleResponse;
};

export function FeaturedVehicleDiscovery() {
  const [vehicles, setVehicles] = useState<FeaturedVehicle[]>([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [activeCategory, setActiveCategory] = useState("ALL");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/public/organizations", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(await responseError(response));
        }
        return publicOrganizationListResponseSchema.parse(await response.json());
      })
      .then(async ({ organizations }) => {
        const featuredOrganizations = organizations.slice(0, 4);
        const results = await Promise.all(
          featuredOrganizations.map(async (organization) => {
            const response = await fetch(
              `/api/v1/public/organizations/${encodeURIComponent(organization.slug)}/vehicles?pageSize=12&sort=price_asc`,
              { signal: controller.signal },
            );
            if (!response.ok) {
              throw new Error(await responseError(response));
            }
            const result = publicVehicleListResponseSchema.parse(
              await response.json(),
            );
            return result.vehicles.map((vehicle) => ({
              slug: organization.slug,
              vehicle,
            }));
          }),
        );
        return results.flat().slice(0, 6);
      })
      .then(setVehicles)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setMessage(
            error instanceof Error
              ? error.message
              : "Featured vehicles could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBusy(false);
        }
      });

    return () => controller.abort();
  }, []);

  const categories = Array.from(
    new Set(vehicles.map(({ vehicle }) => vehicle.category)),
  );
  const visibleVehicles =
    activeCategory === "ALL"
      ? vehicles
      : vehicles.filter(({ vehicle }) => vehicle.category === activeCategory);

  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-[1480px] px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.19em] text-[#0e7490]">
              A good place to start
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-.055em] text-[#183b56] sm:text-4xl">
              Find a ride that fits.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#536b7b]">
              Explore available cars from local rental teams and compare the
              details before you book.
            </p>
          </div>
          {!busy && vehicles.length > 0 && (
            <div
              aria-label="Filter vehicles by category"
              className="flex max-w-full gap-2 overflow-x-auto pb-1"
              role="group"
            >
              <button
                aria-pressed={activeCategory === "ALL"}
                className={`shrink-0 rounded-full px-4 py-2.5 text-xs font-bold transition ${
                  activeCategory === "ALL"
                    ? "bg-[#123b5d] text-white"
                    : "border border-[#d2e5ea] bg-[#eaf6f8] text-[#536b7b] hover:bg-[#cffafe]"
                }`}
                onClick={() => setActiveCategory("ALL")}
                type="button"
              >
                All cars
              </button>
              {categories.map((category) => (
                <button
                  aria-pressed={activeCategory === category}
                  className={`shrink-0 rounded-full px-4 py-2.5 text-xs font-bold transition ${
                    activeCategory === category
                      ? "bg-[#123b5d] text-white"
                      : "border border-[#d2e5ea] bg-[#eaf6f8] text-[#536b7b] hover:bg-[#cffafe]"
                  }`}
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  type="button"
                >
                  {readable(category)}
                </button>
              ))}
            </div>
          )}
        </div>

        {busy ? (
          <div
            aria-label="Loading featured vehicles"
            className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {[1, 2, 3].map((item) => (
              <div
                className="h-[370px] animate-pulse rounded-none bg-[#eaf6f8]"
                key={item}
              />
            ))}
          </div>
        ) : message ? (
          <p aria-live="polite" className="mt-6 text-sm text-rose-700" role="alert">
            {message}
          </p>
        ) : vehicles.length === 0 ? (
          <p className="mt-8 rounded-none border border-dashed border-[#06b6d4] bg-[#eaf6f8] p-8 text-sm text-[#536b7b]">
            No vehicles are available to feature yet. Browse the rental
            partners below to see their fleets.
          </p>
        ) : (
          <>
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {visibleVehicles.map(({ slug, vehicle }) => (
                <VehicleCard key={vehicle.id} slug={slug} vehicle={vehicle} />
              ))}
            </div>
            <p className="mt-5 text-xs text-[#536b7b]">
              Rates and availability are confirmed for your selected dates
              before you reserve.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

function PublicShell({
  organization,
  children,
}: {
  organization: PublicOrganization;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader organization={organization} />
      <main className="min-h-[70vh] bg-[#f2f9fb] text-[#183b56]">{children}</main>
      <SiteFooter />
    </>
  );
}

function LoadError({ message }: { message: string }) {
  return (
    <><SiteHeader /><main className="grid min-h-[70vh] place-items-center bg-[#f2f9fb] px-5 text-center text-[#183b56]"><div className="max-w-xl"><span className="text-xs font-semibold uppercase tracking-[.15em] text-[#0e7490]">Page not found</span><h1 className="mt-3 text-3xl font-semibold">This page is unavailable</h1><p className="mt-3 text-sm text-[#536b7b]">{message}</p><Link className="mt-6 inline-flex rounded-none bg-[#123b5d] px-5 py-3 font-semibold text-white" to="/">Return home</Link></div></main><SiteFooter /></>
  );
}

export function OrganizationStorefrontPage() {
  const { orgSlug = "" } = useParams();
  const [organization, setOrganization] = useState<PublicOrganization | null>(null);
  const [vehicles, setVehicles] = useState<VehicleResponse[]>([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      fetch(`/api/v1/public/organizations/${encodeURIComponent(orgSlug)}`, {
        signal: controller.signal,
      }),
      fetch(
        `/api/v1/public/organizations/${encodeURIComponent(orgSlug)}/vehicles?pageSize=3&sort=newest`,
        { signal: controller.signal },
      ),
    ])
      .then(async ([organizationResponse, vehiclesResponse]) => {
        if (!organizationResponse.ok) {
          throw new Error(await responseError(organizationResponse));
        }
        if (!vehiclesResponse.ok) {
          throw new Error(await responseError(vehiclesResponse));
        }
        const orgResult = publicOrganizationResponseSchema.parse(
          await organizationResponse.json(),
        );
        const vehicleResult = publicVehicleListResponseSchema.parse(
          await vehiclesResponse.json(),
        );
        return { organization: orgResult.organization, vehicles: vehicleResult.vehicles };
      })
      .then((result) => {
        setOrganization(result.organization);
        setVehicles(result.vehicles);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setMessage(
            error instanceof Error ? error.message : "Rental fleet could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBusy(false);
        }
      });

    return () => controller.abort();
  }, [orgSlug]);

  if (busy) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f2f9fb] text-sm text-[#536b7b]">
        Loading rental fleet…
      </main>
    );
  }
  if (!organization) {
    return <LoadError message={message || "Rental company not found."} />;
  }

  return (
    <PublicShell organization={organization}>
      <section className="w-full">
        <div className="relative isolate flex min-h-[350px] w-full items-end overflow-hidden rounded-none bg-[#123b5d] sm:min-h-[410px]">
          <VehiclePhoto
            alt=""
            className="absolute inset-0 -z-20 size-full object-cover"
            src={vehicles[0]?.images[0]?.imageUrl}
          />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-[#123b5d]/90 via-[#123b5d]/50 to-transparent" />
          <div className="max-w-3xl px-6 py-9 text-white sm:px-10 sm:py-12 lg:px-14">
            <p className="text-[11px] font-bold uppercase tracking-[.17em] text-cyan-300">
              {organization.address ?? "Local rental partner"}
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-[-.045em] sm:text-5xl">
              Meet {organization.name}.
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-white/80 sm:text-base sm:leading-7">
              {organization.description ?? "Find a comfortable, reliable ride for wherever you’re headed."}
            </p>
            <Link
              className="mt-6 inline-flex min-h-12 items-center gap-3 rounded-none bg-[#06b6d4] px-5 text-sm font-bold text-[#123b5d] transition hover:bg-[#0891b2]"
              to={`/rent/${encodeURIComponent(orgSlug)}/cars`}
            >
              Explore available cars
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          {vehicles.length > 0 && (
            <span className="absolute right-6 top-6 rounded-full border border-white/25 bg-[#123b5d]/45 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur sm:right-8 sm:top-8">
              {vehicles.length} featured vehicles
            </span>
          )}
        </div>
      </section>
      <section className="mx-auto max-w-[1440px] px-5 pb-16 pt-12 sm:px-8 lg:px-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#536b7b]">
              Made for your next trip
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-.04em] text-[#183b56]">Find your ride.</h2>
          </div>
          <Link
            className="rounded-full border border-[#d2e5ea] bg-white px-4 py-2.5 text-xs font-bold text-[#0e7490] transition hover:border-[#06b6d4]"
            to={`/rent/${encodeURIComponent(orgSlug)}/cars`}
          >
            Browse all cars <span aria-hidden="true">→</span>
          </Link>
        </div>
        {vehicles.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {vehicles.map((vehicle) => (
              <VehicleCard key={vehicle.id} slug={orgSlug} vehicle={vehicle} />
            ))}
          </div>
        ) : (
          <p className="rounded-none border border-dashed border-[#d2e5ea] bg-white p-8 text-sm text-[#536b7b]">
            This company has not listed available vehicles yet.
          </p>
        )}
      </section>
      <p className="mx-auto max-w-7xl px-6 pb-8 text-xs text-[#536b7b] lg:px-10">
        {organization.phone ? `Contact ${organization.phone} for questions.` : "Choose a vehicle to check its availability and reserve your dates."}
      </p>
    </PublicShell>
  );
}

interface ListingFilters {
  search: string;
  category: string;
  location: string;
  transmission: string;
  seats: string;
  minPrice: string;
  maxPrice: string;
  sort: "newest" | "price_asc" | "price_desc";
}

const emptyFilters: ListingFilters = {
  search: "",
  category: "",
  location: "",
  transmission: "",
  seats: "",
  minPrice: "",
  maxPrice: "",
  sort: "newest",
};

export function VehicleListingPage() {
  const { orgSlug = "" } = useParams();
  const [organization, setOrganization] = useState<PublicOrganization | null>(null);
  const [filters, setFilters] = useState<ListingFilters>(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState<ListingFilters>(emptyFilters);
  const [vehicles, setVehicles] = useState<VehicleResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/v1/public/organizations/${encodeURIComponent(orgSlug)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(await responseError(response));
        }
        return publicOrganizationResponseSchema.parse(await response.json());
      })
      .then((result) => setOrganization(result.organization))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setMessage(error instanceof Error ? error.message : "Rental company not found.");
        }
      });
    return () => controller.abort();
  }, [orgSlug]);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      page: String(page),
      pageSize: "9",
      sort: appliedFilters.sort,
    });
    if (appliedFilters.search) query.set("search", appliedFilters.search);
    if (appliedFilters.category) query.set("category", appliedFilters.category);
    if (appliedFilters.location) query.set("location", appliedFilters.location);
    if (appliedFilters.transmission) {
      query.set("transmission", appliedFilters.transmission);
    }
    if (appliedFilters.seats) query.set("seats", appliedFilters.seats);
    const minPrice = Number(appliedFilters.minPrice);
    if (appliedFilters.minPrice && Number.isFinite(minPrice)) {
      query.set("minDailyRateMinor", String(Math.round(minPrice * 100)));
    }
    const maxPrice = Number(appliedFilters.maxPrice);
    if (appliedFilters.maxPrice && Number.isFinite(maxPrice)) {
      query.set("maxDailyRateMinor", String(Math.round(maxPrice * 100)));
    }

    setBusy(true);
    void fetch(
      `/api/v1/public/organizations/${encodeURIComponent(orgSlug)}/vehicles?${query}`,
      { signal: controller.signal },
    )
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(await responseError(response));
        }
        return publicVehicleListResponseSchema.parse(await response.json());
      })
      .then((result) => {
        setOrganization(result.organization);
        setVehicles(result.vehicles);
        setTotal(result.total);
        setTotalPages(result.totalPages);
        setMessage("");
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setMessage(
            error instanceof Error ? error.message : "Vehicles could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBusy(false);
        }
      });

    return () => controller.abort();
  }, [orgSlug, appliedFilters, page]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppliedFilters(filters);
    setPage(1);
  }

  if (message && !organization && !busy) {
    return <LoadError message={message} />;
  }

  return (
    <PublicShell
      organization={
        organization ?? {
          id: "",
          name: "Rental fleet",
          slug: orgSlug,
          description: null,
          logoUrl: null,
          address: null,
          phone: null,
          currency: "BDT",
        }
      }
    >
      <section className="mx-auto max-w-[1480px] px-4 py-10 sm:px-7 lg:px-10 lg:py-14">
        <Link className="inline-flex rounded-full border border-[#d2e5ea] bg-white px-4 py-2 text-xs font-bold text-[#536b7b] transition hover:border-[#06b6d4]" to={`/rent/${encodeURIComponent(orgSlug)}`}>
          ← {organization?.name ?? "Rental company"}
        </Link>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#0e7490]">
              Fleet inventory
            </p>
            <h1 className="mt-2 text-4xl font-semibold tracking-[-.055em] text-[#183b56]">
              Available cars
            </h1>
          </div>
          <p className="max-w-md text-sm leading-6 text-[#536b7b]">
            Select your dates to check availability and get an instant quote.
          </p>
        </div>

        <form
          className="mt-7 grid gap-3 rounded-none border border-[#d2e5ea] bg-white p-4 shadow-[0_20px_55px_-44px_rgba(15,23,42,.28)] sm:grid-cols-2 sm:p-5 lg:grid-cols-4"
          onSubmit={applyFilters}
        >
          <label className="text-xs font-medium text-[#536b7b]">
            Search make, model, or location
            <input
              className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
              onChange={(event) => setFilters({ ...filters, search: event.target.value })}
              value={filters.search}
            />
          </label>
          <label className="text-xs font-medium text-[#536b7b]">
            Category
            <select
              className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
              onChange={(event) => setFilters({ ...filters, category: event.target.value })}
              value={filters.category}
            >
              <option value="">All categories</option>
              {vehicleCategorySchema.options.map((category) => (
                <option key={category} value={category}>{readable(category)}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-[#536b7b]">
            Pickup location
            <input
              className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
              onChange={(event) => setFilters({ ...filters, location: event.target.value })}
              value={filters.location}
            />
          </label>
          <label className="text-xs font-medium text-[#536b7b]">
            Transmission
            <select
              className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
              onChange={(event) => setFilters({ ...filters, transmission: event.target.value })}
              value={filters.transmission}
            >
              <option value="">Any transmission</option>
              {vehicleTransmissionSchema.options.map((transmission) => (
                <option key={transmission} value={transmission}>{readable(transmission)}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-[#536b7b]">
            Seats
            <select
              className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
              onChange={(event) => setFilters({ ...filters, seats: event.target.value })}
              value={filters.seats}
            >
              <option value="">Any seats</option>
              {Array.from({ length: 15 }, (_value, index) => index + 1).map((seats) => (
                <option key={seats} value={seats}>{seats} seats</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-[#536b7b]">
            Minimum price / day ({organization?.currency ?? "BDT"})
            <input
              className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
              min="0"
              onChange={(event) => setFilters({ ...filters, minPrice: event.target.value })}
              type="number"
              value={filters.minPrice}
            />
          </label>
          <label className="text-xs font-medium text-[#536b7b]">
            Maximum price / day ({organization?.currency ?? "BDT"})
            <input
              className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
              min="0"
              onChange={(event) => setFilters({ ...filters, maxPrice: event.target.value })}
              type="number"
              value={filters.maxPrice}
            />
          </label>
          <label className="text-xs font-medium text-[#536b7b]">
            Sort by
            <select
              className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
              onChange={(event) => setFilters({
                ...filters,
                sort: event.target.value as ListingFilters["sort"],
              })}
              value={filters.sort}
            >
              <option value="newest">Recently added</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </select>
          </label>
          <button
            className="rounded-none bg-[#123b5d] px-4 py-3.5 text-sm font-bold text-white transition hover:bg-[#183b56] sm:col-span-2 lg:col-span-4"
            type="submit"
          >
            Apply filters
          </button>
        </form>

        {message && (
          <p aria-live="polite" className="mt-5 text-sm text-rose-700" role="alert">
            {message}
          </p>
        )}
        {busy ? (
          <div aria-label="Loading cars" className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div className="h-80 animate-pulse rounded-none bg-[#cffafe]" key={item} />
            ))}
          </div>
        ) : vehicles.length === 0 ? (
          <div className="mt-7 rounded-none border border-dashed border-[#d2e5ea] bg-white p-10 text-center">
            <h2 className="font-semibold">No cars match those filters</h2>
            <p className="mt-2 text-sm text-[#536b7b]">
              Try removing a filter or broadening your search.
            </p>
          </div>
        ) : (
          <>
            <p className="mt-7 text-sm text-[#536b7b]">
              {total} available vehicle{total === 1 ? "" : "s"}
            </p>
            <div className="mt-4 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {vehicles.map((vehicle) => (
                <VehicleCard key={vehicle.id} slug={orgSlug} vehicle={vehicle} />
              ))}
            </div>
            <nav aria-label="Vehicle pages" className="mt-8 flex justify-center gap-3">
              <button
                className="rounded-none border border-[#d2e5ea] bg-white px-4 py-2 text-sm disabled:opacity-50"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                type="button"
              >
                Previous
              </button>
              <span className="self-center text-sm text-[#536b7b]">
                Page {page}{totalPages > 0 ? ` of ${totalPages}` : ""}
              </span>
              <button
                className="rounded-none border border-[#d2e5ea] bg-white px-4 py-2 text-sm disabled:opacity-50"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
                type="button"
              >
                Next
              </button>
            </nav>
          </>
        )}
      </section>
    </PublicShell>
  );
}

type CatalogVehicle = ReturnType<typeof publicVehicleCatalogResponseSchema.parse>["vehicles"][number];

type CatalogFilters = {
  search: string;
  category: string;
  location: string;
  sort: "newest" | "price_asc" | "price_desc";
};

const emptyCatalogFilters: CatalogFilters = {
  search: "",
  category: "",
  location: "",
  sort: "newest",
};

export function AllCarsPage() {
  const [filters, setFilters] = useState<CatalogFilters>(emptyCatalogFilters);
  const [appliedFilters, setAppliedFilters] = useState<CatalogFilters>(emptyCatalogFilters);
  const [vehicles, setVehicles] = useState<CatalogVehicle[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      page: String(page),
      pageSize: "12",
      sort: appliedFilters.sort,
    });
    if (appliedFilters.search.trim()) {
      query.set("search", appliedFilters.search.trim());
    }
    if (appliedFilters.category) query.set("category", appliedFilters.category);
    if (appliedFilters.location.trim()) {
      query.set("location", appliedFilters.location.trim());
    }

    setBusy(true);
    setMessage("");
    void fetch(`/api/v1/public/vehicles?${query}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        return publicVehicleCatalogResponseSchema.parse(await response.json());
      })
      .then((result) => {
        setVehicles(result.vehicles);
        setTotal(result.total);
        setTotalPages(result.totalPages);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setVehicles([]);
          setTotal(0);
          setTotalPages(0);
          setMessage(error instanceof Error ? error.message : "Cars could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });

    return () => controller.abort();
  }, [appliedFilters, page]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppliedFilters(filters);
    setPage(1);
  }

  return (
    <SiteLayout>
      <main className="min-h-[70vh] bg-[#f2f9fb] text-[#183b56]">
        <section className="mx-auto max-w-[1480px] px-4 py-10 sm:px-7 lg:px-10 lg:py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#0e7490]">
                DriveSuite marketplace
              </p>
              <h1 className="mt-2 text-4xl font-semibold tracking-[-.055em]">
                All cars
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#536b7b]">
                Browse available cars from rental companies across DriveSuite.
              </p>
            </div>
            <p className="text-sm text-[#536b7b]">
              {total} available vehicle{total === 1 ? "" : "s"}
            </p>
          </div>

          <form
            className="mt-7 grid gap-3 border border-[#d2e5ea] bg-white p-4 shadow-[0_20px_55px_-44px_rgba(15,23,42,.28)] sm:grid-cols-2 sm:p-5 lg:grid-cols-4"
            onSubmit={applyFilters}
          >
            <label className="text-xs font-medium text-[#536b7b]">
              Search make, model, or location
              <input
                className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
                onChange={(event) => setFilters({ ...filters, search: event.target.value })}
                value={filters.search}
              />
            </label>
            <label className="text-xs font-medium text-[#536b7b]">
              Category
              <select
                className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
                onChange={(event) => setFilters({ ...filters, category: event.target.value })}
                value={filters.category}
              >
                <option value="">All categories</option>
                {vehicleCategorySchema.options.map((category) => (
                  <option key={category} value={category}>{readable(category)}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-[#536b7b]">
              Pickup location
              <input
                className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
                onChange={(event) => setFilters({ ...filters, location: event.target.value })}
                value={filters.location}
              />
            </label>
            <label className="text-xs font-medium text-[#536b7b]">
              Sort by
              <select
                className="mt-1.5 w-full rounded-none border border-[#d2e5ea] bg-[#eaf6f8] px-3.5 py-3 text-sm text-[#183b56] outline-none focus:border-[#06b6d4] focus:ring-4 focus:ring-[#06b6d4]/15"
                onChange={(event) => setFilters({
                  ...filters,
                  sort: event.target.value as CatalogFilters["sort"],
                })}
                value={filters.sort}
              >
                <option value="newest">Recently added</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
              </select>
            </label>
            <button
              className="rounded-none bg-[#123b5d] px-4 py-3.5 text-sm font-bold text-white transition hover:bg-[#183b56] sm:col-span-2 lg:col-span-4"
              type="submit"
            >
              Find cars
            </button>
          </form>

          {message && (
            <p aria-live="polite" className="mt-5 text-sm text-rose-700" role="alert">
              {message}
            </p>
          )}
          {busy ? (
            <div aria-label="Loading cars" className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div className="h-80 animate-pulse rounded-none bg-[#cffafe]" key={item} />
              ))}
            </div>
          ) : message ? null : vehicles.length === 0 ? (
            <div className="mt-7 border border-dashed border-[#d2e5ea] bg-white p-10 text-center">
              <h2 className="font-semibold">No cars match those filters</h2>
              <p className="mt-2 text-sm text-[#536b7b]">
                Try removing a filter or broadening your search.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {vehicles.map(({ organization, vehicle }) => (
                  <VehicleCard
                    key={vehicle.id}
                    organizationName={organization.name}
                    slug={organization.slug}
                    vehicle={vehicle}
                  />
                ))}
              </div>
              <nav aria-label="Vehicle pages" className="mt-8 flex justify-center gap-3">
                <button
                  className="rounded-none border border-[#d2e5ea] bg-white px-4 py-2 text-sm disabled:opacity-50"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                  type="button"
                >
                  Previous
                </button>
                <span className="self-center text-sm text-[#536b7b]">
                  Page {page} of {totalPages}
                </span>
                <button
                  className="rounded-none border border-[#d2e5ea] bg-white px-4 py-2 text-sm disabled:opacity-50"
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
                  type="button"
                >
                  Next
                </button>
              </nav>
            </>
          )}
        </section>
      </main>
    </SiteLayout>
  );
}

export function VehicleDetailPage() {
  const { orgSlug = "", vehicleId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [result, setResult] = useState<
    ReturnType<typeof publicVehicleDetailResponseSchema.parse> | null
  >(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [imageIndex, setImageIndex] = useState(0);
  const [startAt, setStartAt] = useState(() => localDateTimeInput(new URLSearchParams(location.search).get("pickup")));
  const [endAt, setEndAt] = useState(() => localDateTimeInput(new URLSearchParams(location.search).get("return")));
  const [activeDateField, setActiveDateField] = useState<"pickup" | "return" | null>(null);
  const pickupDateInput = useRef<HTMLInputElement>(null);
  const returnDateInput = useRef<HTMLInputElement>(null);
  const [quote, setQuote] = useState<ReturnType<typeof quoteResponseSchema.parse> | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/v1/public/vehicles/${encodeURIComponent(vehicleId)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(await responseError(response));
        }
        const parsed = publicVehicleDetailResponseSchema.parse(await response.json());
        if (parsed.organization.slug !== orgSlug) {
          throw new Error("Vehicle not found for this rental company.");
        }
        return parsed;
      })
      .then((data) => setResult(data))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setMessage(error instanceof Error ? error.message : "Vehicle could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBusy(false);
        }
      });
    return () => controller.abort();
  }, [orgSlug, vehicleId]);

  useEffect(() => {
    if (!result || !startAt || !endAt) return;
    const params = new URLSearchParams(location.search);
    if (!params.has("pickup") || !params.has("return")) return;
    let active = true;
    void fetch("/api/v1/bookings/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vehicleId, startAt: new Date(startAt).toISOString(), endAt: new Date(endAt).toISOString() }),
    }).then(async (response) => {
      if (!response.ok) throw new Error(await responseError(response));
      const body: unknown = await response.json();
      if (typeof body !== "object" || body === null || !("quote" in body)) throw new Error("Quote response was invalid.");
      if (active) setQuote(quoteResponseSchema.parse(body.quote));
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : "Could not recalculate this quote.");
    });
    return () => { active = false; };
  }, [endAt, location.search, result, startAt, vehicleId]);

  if (busy) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f2f9fb] text-sm text-[#536b7b]">
        Loading vehicle…
      </main>
    );
  }
  if (!result) {
    return <LoadError message={message || "Vehicle not found."} />;
  }

  const { organization, vehicle } = result;
  const title = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
  const currentImage = vehicle.images[imageIndex];

  async function requestQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setQuote(null);
    try {
      const response = await fetch("/api/v1/bookings/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vehicleId: vehicle.id, startAt: new Date(startAt).toISOString(), endAt: new Date(endAt).toISOString() }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      const body: unknown = await response.json();
      if (typeof body !== "object" || body === null || !("quote" in body)) throw new Error("Quote response was invalid.");
      setQuote(quoteResponseSchema.parse(body.quote));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not calculate this quote.");
    }
  }

  async function reserveVehicle() {
    if (!quote) return;
    setBookingBusy(true);
    setMessage("");
    try {
      const response = await fetchWithSession("/api/v1/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vehicleId: vehicle.id, startAt: quote.startAt, endAt: quote.endAt }),
      });
      if (response.status === 401) {
        const params = new URLSearchParams();
        params.set("pickup", quote.startAt);
        params.set("return", quote.endAt);
        navigate("/login", { state: { returnTo: `${location.pathname}?${params.toString()}` } });
        return;
      }
      if (!response.ok) throw new Error(await responseError(response));
      navigate("/customer/bookings");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not reserve this vehicle.");
    } finally {
      setBookingBusy(false);
    }
  }

  return (
    <PublicShell organization={organization}>
      <section className="mx-auto max-w-7xl px-6 py-8 lg:px-10">
        <Link
          className="text-sm font-medium text-[#0e7490] hover:underline"
          to={`/rent/${encodeURIComponent(orgSlug)}/cars`}
        >
          ← Back to available cars
        </Link>
        <div className="mt-5 grid gap-8 lg:grid-cols-[1.3fr_.7fr]">
          <div>
            <VehiclePhoto
              alt={currentImage?.altText ?? title}
              className="h-[360px] w-full rounded-none object-cover sm:h-[480px]"
              src={currentImage?.imageUrl}
            />
            {vehicle.images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {vehicle.images.map((image, index) => (
                  <button
                    aria-label={`Show vehicle image ${index + 1}`}
                    aria-pressed={index === imageIndex}
                    className={`overflow-hidden rounded-sm border-2 ${
                      index === imageIndex ? "border-[#0e7490]" : "border-transparent"
                    }`}
                    key={image.id}
                    onClick={() => setImageIndex(index)}
                    type="button"
                  >
                    <VehiclePhoto
                      alt={image.altText ?? `${title}, image ${index + 1}`}
                      className="h-16 w-24 object-cover"
                      src={image.imageUrl}
                    />
                  </button>
                ))}
              </div>
            )}
            <div className="mt-8">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0e7490]">
                Vehicle details
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
              <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#536b7b]">
                {vehicle.description || "Contact the rental company for more information about this vehicle."}
              </p>
              <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ["Category", readable(vehicle.category)],
                  ["Seats", String(vehicle.seats)],
                  ["Transmission", readable(vehicle.transmission)],
                  ["Fuel", readable(vehicle.fuelType)],
                  ["Pickup", vehicle.pickupLocation],
                ].map(([label, value]) => (
                  <div className="rounded-none bg-white p-3" key={label}>
                    <dt className="text-xs text-[#536b7b]">{label}</dt>
                    <dd className="mt-1 text-sm font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              {vehicle.features.length > 0 && (
                <div className="mt-6">
                  <h2 className="font-semibold">Included features</h2>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {vehicle.features.map((feature) => (
                      <li
                        className="rounded-full border border-[#d2e5ea] bg-white px-3 py-1.5 text-xs text-[#536b7b]"
                        key={feature}
                      >
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
          <aside className="h-fit rounded-none border border-[#d2e5ea] bg-white p-6 lg:sticky lg:top-6">
            <p className="text-sm text-[#536b7b]">Daily rate</p>
            <p className="mt-1 text-3xl font-semibold">
              {priceLabel(vehicle.dailyRateMinor, vehicle.currency)}
              <span className="ml-1 text-sm font-normal text-[#536b7b]">/ day</span>
            </p>
            <div className="mt-6 rounded-none bg-[#f2f9fb] p-4">
              <h2 className="font-semibold">Booking dates</h2>
              <form className="mt-3 space-y-3" onSubmit={(event) => void requestQuote(event)}>
                <label className="block text-xs font-medium text-[#536b7b]">
                  <span className="flex items-center justify-between">
                    Pickup
                    {activeDateField === "pickup" && (
                      <button
                        aria-label="Close pickup date and time picker"
                        className="rounded px-2 text-base leading-none text-[#9aabba] hover:text-[#e6edf5]"
                        onClick={() => {
                          setActiveDateField(null);
                          pickupDateInput.current?.blur();
                        }}
                        onMouseDown={(event) => event.preventDefault()}
                        type="button"
                      >
                        ×
                      </button>
                    )}
                  </span>
                  <input
                    ref={pickupDateInput}
                    required
                    className="mt-1 w-full rounded-sm border border-[#d2e5ea] bg-white px-3 py-2 text-sm"
                    onBlur={() => setActiveDateField(null)}
                    onChange={(event) => setStartAt(event.target.value)}
                    onFocus={() => setActiveDateField("pickup")}
                    type="datetime-local"
                    value={startAt}
                  />
                </label>
                <label className="block text-xs font-medium text-[#536b7b]">
                  <span className="flex items-center justify-between">
                    Return
                    {activeDateField === "return" && (
                      <button
                        aria-label="Close return date and time picker"
                        className="rounded px-2 text-base leading-none text-[#9aabba] hover:text-[#e6edf5]"
                        onClick={() => {
                          setActiveDateField(null);
                          returnDateInput.current?.blur();
                        }}
                        onMouseDown={(event) => event.preventDefault()}
                        type="button"
                      >
                        ×
                      </button>
                    )}
                  </span>
                  <input
                    ref={returnDateInput}
                    required
                    className="mt-1 w-full rounded-sm border border-[#d2e5ea] bg-white px-3 py-2 text-sm"
                    onBlur={() => setActiveDateField(null)}
                    onChange={(event) => setEndAt(event.target.value)}
                    onFocus={() => setActiveDateField("return")}
                    type="datetime-local"
                    value={endAt}
                  />
                </label>
                <p className="text-xs leading-5 text-[#536b7b]">Billable days are rounded up to full 24-hour periods, with a one-day minimum. No extra fees are added.</p>
                <button className="w-full rounded-none bg-[#123b5d] px-4 py-3 text-sm font-semibold text-white" type="submit">Check availability & quote</button>
              </form>
              {quote && <div className="mt-4 rounded-none border border-[#d2e5ea] bg-white p-4 text-sm">
                <p className="font-semibold">{quote.available === false ? "Unavailable for these dates" : "Available for these dates"}</p>
                <dl className="mt-3 space-y-2 text-[#536b7b]"><div className="flex justify-between"><dt>{quote.billableDays} billable days × {priceLabel(quote.dailyRateMinor, quote.currency)}</dt><dd>{priceLabel(quote.subtotalMinor, quote.currency)}</dd></div><div className="flex justify-between"><dt>Discount</dt><dd>{priceLabel(quote.discountMinor, quote.currency)}</dd></div><div className="flex justify-between"><dt>Tax</dt><dd>{priceLabel(quote.taxMinor, quote.currency)}</dd></div><div className="flex justify-between border-t pt-2 font-semibold text-[#183b56]"><dt>Total</dt><dd>{priceLabel(quote.totalMinor, quote.currency)}</dd></div></dl>
                {quote.available && <button className="mt-4 w-full rounded-none border border-[#405261] px-4 py-3 text-sm font-semibold text-[#e6edf5] transition hover:bg-[#1c2a38] disabled:cursor-wait disabled:text-[#9aabba]" disabled={bookingBusy} onClick={() => void reserveVehicle()} type="button">{bookingBusy ? "Reserving…" : "Reserve with 10-minute hold"}</button>}
              </div>}
              {message && <p aria-live="polite" className="mt-3 text-sm text-rose-700">{message}</p>}
            </div>
            <p className="mt-5 text-xs leading-5 text-[#536b7b]">
              Pickup: {vehicle.pickupLocation}. Contact {organization.name} for
              current vehicle details.
            </p>
          </aside>
        </div>
      </section>
    </PublicShell>
  );
}

function localDateTimeInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

export function CustomerBookingsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState("Loading your bookings…");
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const paymentResult = new URLSearchParams(location.search).get("payment");

  async function loadBookings(signal?: AbortSignal) {
    const response = await fetchWithSession("/api/v1/me/bookings", { signal });
    if (response.status === 401) {
      navigate("/login", { replace: true, state: { returnTo: "/customer/bookings" } });
      return;
    }
    if (!response.ok) throw new Error(await responseError(response));
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null || !("bookings" in body) || !Array.isArray(body.bookings)) throw new Error("Bookings response was invalid.");
    setBookings(body.bookings as Array<Record<string, unknown>>);
    setMessage(body.bookings.length ? "" : "You have no bookings yet.");
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadBookings(controller.signal).catch((error: unknown) => { if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Bookings could not be loaded."); });
    return () => controller.abort();
  }, [navigate]);

  async function performBookingAction(bookingId: string, action: "cancel" | "review") {
    setBusyId(bookingId);
    setMessage("");
    try {
      const response = await fetchWithSession(`/api/v1/bookings/${encodeURIComponent(bookingId)}/${action === "cancel" ? "cancel" : "reviews"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: action === "review" ? JSON.stringify({ rating: ratings[bookingId] ?? 5, comment: comments[bookingId] ?? "" }) : JSON.stringify({}),
      });
      if (!response.ok) throw new Error(await responseError(response));
      await loadBookings();
      if (action === "cancel") setMessage("Your booking was cancelled.");
      else setMessage("Thanks for sharing your review.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "This booking could not be updated.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <SiteLayout>
    <main className="bg-[#f2f9fb] px-5 py-12 text-[#183b56] sm:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="flex items-center justify-between gap-4"><Link className="text-sm text-[#0e7490] hover:underline" to="/">← DriveSuite</Link><Link className="text-sm font-semibold text-[#0e7490] hover:underline" to="/dashboard">Business workspace</Link></header>
        <h1 className="mt-5 text-3xl font-semibold">Your bookings</h1>
        <p className="mt-2 text-sm text-[#536b7b]">View your reservations, cancel eligible bookings, and review completed rentals.</p>
        {paymentResult === "unverified" && <p aria-live="polite" className="mt-5 rounded-none bg-amber-50 p-4 text-sm text-amber-950" role="status">We could not verify the payment status yet. Check the booking status below before trying again.</p>}
        {message && <p aria-live="polite" className="mt-6 rounded-none bg-white p-5 text-sm text-[#536b7b]" role="status">{message}</p>}
        <div className="mt-6 space-y-3">
          {bookings.map((booking) => {
            const vehicle = booking.vehicle as { make: string; model: string; year: number };
            const organization = booking.organization as { name: string };
            const payments = booking.payments as Array<{ status: string }>;
            const review = booking.review as { rating: number; comment: string } | null;
            const checkoutAvailable = booking.status === "PENDING_PAYMENT" && payments.some((payment) => ["INITIATED", "PENDING", "FAILED", "CANCELLED"].includes(payment.status));
            const canCancel = (booking.status === "PENDING_PAYMENT" || booking.status === "CONFIRMED") && new Date(String(booking.startAt)) > new Date();
            return (
              <article className="rounded-none border border-[#d2e5ea] bg-white p-5" key={String(booking.id)}>
                <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">{vehicle.year} {vehicle.make} {vehicle.model}</h2><p className="mt-1 text-sm text-[#536b7b]">{organization.name}</p></div><span className="rounded-full bg-[#cffafe] px-3 py-1 text-xs font-medium">{String(booking.status).replaceAll("_", " ")}</span></div>
                <p className="mt-4 text-sm text-[#536b7b]">{new Date(String(booking.startAt)).toLocaleString()} → {new Date(String(booking.endAt)).toLocaleString()}</p>
                <p className="mt-2 text-sm font-semibold">{priceLabel(Number(booking.totalMinor), String(booking.currency))} · {String(booking.billableDays)} billable days</p>
                <div className="mt-4 flex flex-wrap gap-2"><Link className="inline-flex rounded-sm border border-[#d2e5ea] px-4 py-2.5 text-sm font-semibold text-[#0e7490]" to={`/customer/bookings/${String(booking.id)}`}>Booking details</Link>{checkoutAvailable && <Link className="inline-flex rounded-sm bg-[#123b5d] px-4 py-2.5 text-sm font-semibold text-white" to={`/checkout/${String(booking.id)}`}>Continue to checkout</Link>}{canCancel && <button className="rounded-sm border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-700" disabled={busyId === booking.id} onClick={() => void performBookingAction(String(booking.id), "cancel")} type="button">{busyId === booking.id ? "Updating…" : "Cancel booking"}</button>}</div>
                {review ? <p className="mt-4 rounded-sm bg-[#f2f9fb] p-3 text-sm text-[#536b7b]">Your review: {"★".repeat(review.rating)}{review.comment ? ` · ${review.comment}` : ""}</p> : booking.status === "COMPLETED" ? <form className="mt-5 grid gap-3 border-t border-[#d2e5ea] pt-4 sm:grid-cols-[140px_1fr_auto] sm:items-end" onSubmit={(event) => { event.preventDefault(); void performBookingAction(String(booking.id), "review"); }}><label className="text-sm font-medium">Rating<select className="mt-1 block w-full rounded-sm border border-[#d2e5ea] bg-white px-3 py-2" onChange={(event) => setRatings((current) => ({ ...current, [String(booking.id)]: Number(event.target.value) }))} value={ratings[String(booking.id)] ?? 5}>{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} / 5</option>)}</select></label><label className="text-sm font-medium">Review (optional)<input className="mt-1 block w-full rounded-sm border border-[#d2e5ea] px-3 py-2" maxLength={1000} onChange={(event) => setComments((current) => ({ ...current, [String(booking.id)]: event.target.value }))} value={comments[String(booking.id)] ?? ""} /></label><button className="rounded-sm bg-[#123b5d] px-4 py-2.5 text-sm font-semibold text-white" disabled={busyId === booking.id} type="submit">Submit review</button></form> : null}
              </article>
            );
          })}
        </div>
      </div>
    </main>
    </SiteLayout>
  );
}

export function CustomerBookingDetailsPage() {
  const { bookingId = "" } = useParams();
  const navigate = useNavigate();
  const [booking, setBooking] = useState<ReturnType<typeof customerBookingResponseSchema.parse>["booking"] | null>(null);
  const [message, setMessage] = useState("Loading booking details…");

  useEffect(() => {
    const controller = new AbortController();
    void fetchWithSession(`/api/v1/bookings/${encodeURIComponent(bookingId)}`, { signal: controller.signal }).then(async (response) => {
      if (response.status === 401) {
        navigate("/login", { replace: true, state: { returnTo: `/customer/bookings/${encodeURIComponent(bookingId)}` } });
        return null;
      }
      if (!response.ok) throw new Error(await responseError(response));
      return customerBookingResponseSchema.parse(await response.json());
    }).then((result) => {
      if (controller.signal.aborted || !result) return;
      setBooking(result.booking);
      setMessage("");
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Booking details could not be loaded.");
    });
    return () => controller.abort();
  }, [bookingId, navigate]);

  if (!booking) return <SiteLayout><main className="bg-[#f2f9fb] px-5 py-12 text-[#183b56] sm:px-8"><div className="mx-auto max-w-3xl"><Link className="text-sm font-semibold text-[#0e7490] hover:underline" to="/customer/bookings">← Your bookings</Link><p aria-live="polite" className="mt-5 rounded-none border border-[#d2e5ea] bg-white p-5 text-sm text-[#536b7b]" role="status">{message}</p></div></main></SiteLayout>;

  const money = (amountMinor: number, currency: string) => new Intl.NumberFormat("en-BD", { style: "currency", currency }).format(amountMinor / 100);
  return <SiteLayout><main className="bg-[#f2f9fb] px-5 py-12 text-[#183b56] sm:px-8"><div className="mx-auto max-w-3xl"><Link className="text-sm font-semibold text-[#0e7490] hover:underline" to="/customer/bookings">← Your bookings</Link><section className="mt-5 rounded-none border border-[#d2e5ea] bg-white p-6 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-[#0e7490]">{booking.organization.name}</p><h1 className="mt-2 text-2xl font-semibold">{booking.vehicle.year} {booking.vehicle.make} {booking.vehicle.model}</h1><Link className="mt-2 inline-flex text-sm font-medium text-[#0e7490] hover:underline" to={`/rent/${encodeURIComponent(booking.organization.slug)}/cars/${encodeURIComponent(booking.vehicle.id)}`}>View vehicle</Link></div><span className="rounded-full bg-[#cffafe] px-3 py-1 text-xs font-semibold">{booking.status.replaceAll("_", " ")}</span></div><dl className="mt-7 grid gap-4 border-y border-[#d2e5ea] py-5 sm:grid-cols-2"><div><dt className="text-xs text-[#536b7b]">Pickup</dt><dd className="mt-1 text-sm font-medium">{new Date(booking.startAt).toLocaleString()}</dd></div><div><dt className="text-xs text-[#536b7b]">Return</dt><dd className="mt-1 text-sm font-medium">{new Date(booking.endAt).toLocaleString()}</dd></div><div><dt className="text-xs text-[#536b7b]">Billable days</dt><dd className="mt-1 text-sm font-medium">{booking.billableDays}</dd></div><div><dt className="text-xs text-[#536b7b]">Daily rate</dt><dd className="mt-1 text-sm font-medium">{money(booking.dailyRateMinor, booking.currency)}</dd></div></dl><dl className="mt-5 space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-[#536b7b]">Subtotal</dt><dd>{money(booking.subtotalMinor, booking.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-[#536b7b]">Discount</dt><dd>−{money(booking.discountMinor, booking.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-[#536b7b]">Tax</dt><dd>{money(booking.taxMinor, booking.currency)}</dd></div><div className="flex justify-between gap-3 border-t border-[#d2e5ea] pt-3 text-base font-semibold"><dt>Total</dt><dd>{money(booking.totalMinor, booking.currency)}</dd></div></dl><div className="mt-6"><h2 className="font-semibold">Payment</h2>{booking.payments.length ? <ul className="mt-2 space-y-2 text-sm text-[#536b7b]">{booking.payments.map((payment, index) => <li className="flex justify-between gap-3" key={`${payment.createdAt}-${index}`}><span>{payment.status.replaceAll("_", " ")}</span><span>{money(payment.amountMinor, payment.currency)}</span></li>)}</ul> : <p className="mt-2 text-sm text-[#536b7b]">No payment record is available.</p>}</div>{booking.holdExpiresAt && <p className="mt-5 rounded-sm bg-amber-50 p-3 text-sm text-amber-900">Payment hold expires {new Date(booking.holdExpiresAt).toLocaleString()}.</p>}{booking.review && <p className="mt-5 rounded-sm bg-[#f2f9fb] p-3 text-sm text-[#536b7b]">Your review: {"★".repeat(booking.review.rating)}{booking.review.comment ? ` · ${booking.review.comment}` : ""}</p>}</section></div></main></SiteLayout>;
}

interface VehicleForm {
  make: string;
  model: string;
  year: string;
  description: string;
  category: string;
  seats: string;
  transmission: string;
  fuelType: string;
  dailyPrice: string;
  pickupLocation: string;
  status: string;
  features: string;
  images: string;
}

const blankVehicleForm: VehicleForm = {
  make: "",
  model: "",
  year: String(new Date().getFullYear()),
  description: "",
  category: "SEDAN",
  seats: "5",
  transmission: "AUTOMATIC",
  fuelType: "PETROL",
  dailyPrice: "",
  pickupLocation: "",
  status: "DRAFT",
  features: "",
  images: "",
};

function vehicleFormFromVehicle(vehicle: VehicleResponse): VehicleForm {
  return {
    make: vehicle.make,
    model: vehicle.model,
    year: String(vehicle.year),
    description: vehicle.description ?? "",
    category: vehicle.category,
    seats: String(vehicle.seats),
    transmission: vehicle.transmission,
    fuelType: vehicle.fuelType,
    dailyPrice: String(vehicle.dailyRateMinor / 100),
    pickupLocation: vehicle.pickupLocation,
    status: vehicle.status,
    features: vehicle.features.join(", "),
    images: vehicle.images.map((image) => image.imageUrl).join("\n"),
  };
}

export function FleetManagementPage() {
  const { orgSlug = "" } = useParams();
  const navigate = useNavigate();
  const [membership, setMembership] =
    useState<AuthMeResponse["memberships"][number] | null>(null);
  const [vehicles, setVehicles] = useState<VehicleResponse[]>([]);
  const [fleetTotal, setFleetTotal] = useState(0);
  const [fleetPage, setFleetPage] = useState(1);
  const [fleetTotalPages, setFleetTotalPages] = useState(0);
  const [form, setForm] = useState<VehicleForm>(blankVehicleForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadVehicles(organizationId: string, page = 1) {
    const response = await fetchWithSession(
      `/api/v1/organizations/${encodeURIComponent(organizationId)}/vehicles?pageSize=48&page=${page}`,
    );
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const parsed = vehicleListResponseSchema.parse(await response.json());
    setVehicles(parsed.vehicles);
    setFleetTotal(parsed.total);
    setFleetPage(parsed.page);
    setFleetTotalPages(parsed.totalPages);
  }

  useEffect(() => {
    let active = true;
    void fetchWithSession("/api/v1/auth/me")
      .then(async (response) => {
        if (response.status === 401) {
          navigate("/login", { replace: true });
          return null;
        }
        if (!response.ok) {
          throw new Error(await responseError(response));
        }
        return authMeResponseSchema.parse(await response.json());
      })
      .then(async (account) => {
        if (!active || !account) return;
        const currentMembership =
          account.memberships.find((item) => item.slug === orgSlug) ?? null;
        if (!currentMembership) {
          setMessage("This rental workspace is not available to your account.");
          return;
        }
        setMembership(currentMembership);
        if (!roleCan(currentMembership.role, "manageVehicles")) {
          setMessage("Your organization role does not allow fleet management.");
          return;
        }
        await loadVehicles(currentMembership.organizationId, 1);
      })
      .catch((error: unknown) => {
        if (active) {
          setMessage(
            error instanceof Error ? error.message : "Fleet could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [navigate, orgSlug]);

  function resetForm() {
    setEditingId(null);
    setForm(blankVehicleForm);
  }

  async function saveVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!membership) return;
    setSaving(true);
    setMessage("");

    const payload = {
      make: form.make,
      model: form.model,
      year: Number(form.year),
      description: form.description.trim() || null,
      category: form.category,
      seats: Number(form.seats),
      transmission: form.transmission,
      fuelType: form.fuelType,
      dailyRateMinor: Math.round(Number(form.dailyPrice) * 100),
      currency: "BDT",
      pickupLocation: form.pickupLocation,
      status: form.status,
      features: form.features
        .split(",")
        .map((feature) => feature.trim())
        .filter(Boolean),
      images: form.images
        .split(/\r?\n/)
        .map((imageUrl) => imageUrl.trim())
        .filter(Boolean)
        .map((imageUrl) => ({ imageUrl })),
    };
    const parsed = editingId
      ? updateVehicleRequestSchema.safeParse(payload)
      : createVehicleRequestSchema.safeParse(payload);
    if (!parsed.success) {
      setMessage(
        "Check the vehicle details, daily price, feature list, and HTTP(S) image URLs.",
      );
      setSaving(false);
      return;
    }

    const path = `/api/v1/organizations/${encodeURIComponent(membership.organizationId)}/vehicles${
      editingId ? `/${encodeURIComponent(editingId)}` : ""
    }`;
    try {
      const response = await fetchWithSession(path, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!response.ok) {
        throw new Error(await responseError(response));
      }
      const body: unknown = await response.json();
      const result = vehicleResponseSchema.safeParse(
        typeof body === "object" && body !== null && "vehicle" in body
          ? body.vehicle
          : null,
      );
      if (!result.success) {
        throw new Error("The server returned an invalid vehicle response.");
      }
      await loadVehicles(membership.organizationId, 1);
      resetForm();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Vehicle could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeFleetPage(page: number) {
    if (!membership) return;
    setBusy(true);
    try {
      await loadVehicles(membership.organizationId, page);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Fleet page could not be loaded.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function changeArchiveState(vehicle: VehicleResponse) {
    if (!membership) return;
    setMessage("");
    const action = vehicle.status === "ARCHIVED" ? "unarchive" : "archive";
    try {
      const response = await fetchWithSession(
        `/api/v1/organizations/${encodeURIComponent(membership.organizationId)}/vehicles/${encodeURIComponent(vehicle.id)}/${action}`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(await responseError(response));
      }
      await loadVehicles(membership.organizationId, fleetPage);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Vehicle status could not be updated.",
      );
    }
  }

  const businessNav: Array<[string, string]> = [
    ["Overview", `/dashboard/${encodeURIComponent(orgSlug)}`],
  ];
  if (membership && roleCan(membership.role, "manageBookings")) {
    businessNav.push(["Bookings", `/dashboard/${encodeURIComponent(orgSlug)}/bookings`], ["Customers", `/dashboard/${encodeURIComponent(orgSlug)}/customers`]);
  }
  if (membership && roleCan(membership.role, "manageVehicles")) businessNav.push(["Fleet", `/dashboard/${encodeURIComponent(orgSlug)}/vehicles`]);
  if (membership && roleCan(membership.role, "manageStaff")) businessNav.push(["Staff", `/dashboard/${encodeURIComponent(orgSlug)}/staff`]);

  if (busy) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f2f9fb] text-sm text-[#536b7b]">
        Loading fleet…
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f2f9fb] px-5 py-8 text-[#183b56] sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link className="text-sm font-medium text-[#0e7490] hover:underline" to="/dashboard">
              ← Workspaces
            </Link>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              {membership?.name ?? "Fleet management"}
            </h1>
            <p className="mt-1 text-sm text-[#536b7b]">
              Manage vehicle details and the cars shown in your public storefront.
            </p>
          </div>
          <Link
            className="rounded-none border border-[#d2e5ea] bg-white px-4 py-2.5 text-sm font-semibold text-[#0e7490]"
            to={"/rent/" + encodeURIComponent(orgSlug)}
          >
            View storefront
          </Link>
        </header>

        {membership && (
          <nav aria-label="Business dashboard" className="mt-6 flex flex-wrap gap-2 border-b border-[#d2e5ea] pb-3">
            {businessNav.map(([label, path]) => (
              <Link
                aria-current={label === "Fleet" ? "page" : undefined}
                className={label === "Fleet" ? "rounded-sm bg-[#123b5d] px-3 py-2 text-sm font-medium text-white" : "rounded-sm px-3 py-2 text-sm font-medium text-[#536b7b] hover:bg-white"}
                key={label}
                to={path ?? "/dashboard"}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}

        {message && (
          <p aria-live="polite" className="mt-5 rounded-none border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
            {message}
          </p>
        )}

        {!membership || !roleCan(membership.role, "manageVehicles") ? (
          <section className="mt-8 rounded-none border border-[#d2e5ea] bg-white p-6">
            <p className="text-sm text-[#536b7b]">
              Sign in with an organization account that has fleet-management access.
            </p>
          </section>
        ) : (
          <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_390px]">
            <section className="rounded-none border border-[#d2e5ea] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Vehicles</h2>
                  <p className="mt-1 text-sm text-[#536b7b]">
                    {fleetTotal} vehicle{fleetTotal === 1 ? "" : "s"} in this fleet
                  </p>
                </div>
                <button
                  className="rounded-none bg-[#123b5d] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#183b56]"
                  onClick={resetForm}
                  type="button"
                >
                  Add vehicle
                </button>
              </div>
              {vehicles.length === 0 ? (
                <div className="mt-6 rounded-none border border-dashed border-[#d2e5ea] p-8 text-center">
                  <h3 className="font-semibold">Your fleet is ready for its first car</h3>
                  <p className="mt-2 text-sm text-[#536b7b]">
                    Add a vehicle and publish it when you are ready for customers to see it.
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  {vehicles.map((vehicle) => (
                    <article
                      className="flex flex-col gap-4 rounded-none border border-[#d2e5ea] p-4 sm:flex-row sm:items-center"
                      key={vehicle.id}
                    >
                      <VehiclePhoto
                        alt={vehicle.images[0]?.altText ?? `${vehicle.make} ${vehicle.model}`}
                        className="h-24 w-full rounded-sm object-cover sm:w-32"
                        src={vehicle.images[0]?.imageUrl}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">
                            {vehicle.year} {vehicle.make} {vehicle.model}
                          </h3>
                          <span className="rounded-full bg-[#cffafe] px-2.5 py-1 text-xs text-[#0e7490]">
                            {readable(vehicle.status)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-[#536b7b]">
                          {readable(vehicle.category)} · {vehicle.pickupLocation} ·{" "}
                          {priceLabel(vehicle.dailyRateMinor, vehicle.currency)} / day
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          className="rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm font-medium"
                          onClick={() => {
                            setEditingId(vehicle.id);
                            setForm(vehicleFormFromVehicle(vehicle));
                          }}
                          type="button"
                        >
                          Edit
                        </button>
                        <button
                          className="rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm font-medium"
                          onClick={() => void changeArchiveState(vehicle)}
                          type="button"
                        >
                          {vehicle.status === "ARCHIVED" ? "Restore" : "Archive"}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {fleetTotalPages > 1 && (
                <nav
                  aria-label="Fleet pages"
                  className="mt-5 flex items-center justify-center gap-3"
                >
                  <button
                    className="rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm disabled:opacity-50"
                    disabled={fleetPage <= 1}
                    onClick={() => void changeFleetPage(fleetPage - 1)}
                    type="button"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-[#536b7b]">
                    Page {fleetPage} of {fleetTotalPages}
                  </span>
                  <button
                    className="rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm disabled:opacity-50"
                    disabled={fleetPage >= fleetTotalPages}
                    onClick={() => void changeFleetPage(fleetPage + 1)}
                    type="button"
                  >
                    Next
                  </button>
                </nav>
              )}
            </section>

            <section className="rounded-none border border-[#d2e5ea] bg-white p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    {editingId ? "Edit vehicle" : "Add a vehicle"}
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-[#536b7b]">
                    Draft vehicles stay private. Set status to Available to publish.
                  </p>
                </div>
                {editingId && (
                  <button
                    className="text-sm font-medium text-[#0e7490] hover:underline"
                    onClick={resetForm}
                    type="button"
                  >
                    Cancel
                  </button>
                )}
              </div>
              <form className="mt-5 space-y-3" onSubmit={saveVehicle}>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-[#536b7b]">
                    Make
                    <input className="mt-1 w-full rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, make: event.target.value })} required value={form.make} />
                  </label>
                  <label className="text-xs font-medium text-[#536b7b]">
                    Model
                    <input className="mt-1 w-full rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, model: event.target.value })} required value={form.model} />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-[#536b7b]">
                    Year
                    <input className="mt-1 w-full rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm" max={new Date().getFullYear() + 2} min="1950" onChange={(event) => setForm({ ...form, year: event.target.value })} required type="number" value={form.year} />
                  </label>
                  <label className="text-xs font-medium text-[#536b7b]">
                    Seats
                    <input className="mt-1 w-full rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm" max="15" min="1" onChange={(event) => setForm({ ...form, seats: event.target.value })} required type="number" value={form.seats} />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-[#536b7b]">
                    Category
                    <select className="mt-1 w-full rounded-sm border border-[#d2e5ea] bg-white px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, category: event.target.value })} value={form.category}>
                      {vehicleCategorySchema.options.map((value) => <option key={value} value={value}>{readable(value)}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-[#536b7b]">
                    Status
                    <select className="mt-1 w-full rounded-sm border border-[#d2e5ea] bg-white px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, status: event.target.value })} value={form.status}>
                      {vehicleStatusSchema.options.map((value) => <option key={value} value={value}>{readable(value)}</option>)}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-[#536b7b]">
                    Transmission
                    <select className="mt-1 w-full rounded-sm border border-[#d2e5ea] bg-white px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, transmission: event.target.value })} value={form.transmission}>
                      {vehicleTransmissionSchema.options.map((value) => <option key={value} value={value}>{readable(value)}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-[#536b7b]">
                    Fuel
                    <select className="mt-1 w-full rounded-sm border border-[#d2e5ea] bg-white px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, fuelType: event.target.value })} value={form.fuelType}>
                      {vehicleFuelTypeSchema.options.map((value) => <option key={value} value={value}>{readable(value)}</option>)}
                    </select>
                  </label>
                </div>
                <label className="block text-xs font-medium text-[#536b7b]">
                  Daily price (BDT)
                  <input className="mt-1 w-full rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm" min="0.01" onChange={(event) => setForm({ ...form, dailyPrice: event.target.value })} required step="0.01" type="number" value={form.dailyPrice} />
                </label>
                <label className="block text-xs font-medium text-[#536b7b]">
                  Pickup location
                  <input className="mt-1 w-full rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, pickupLocation: event.target.value })} required value={form.pickupLocation} />
                </label>
                <label className="block text-xs font-medium text-[#536b7b]">
                  Description
                  <textarea className="mt-1 w-full rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} value={form.description} />
                </label>
                <label className="block text-xs font-medium text-[#536b7b]">
                  Features (comma separated)
                  <input className="mt-1 w-full rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, features: event.target.value })} value={form.features} />
                </label>
                <label className="block text-xs font-medium text-[#536b7b]">
                  Image URLs (one HTTP(S) URL per line)
                  <textarea className="mt-1 w-full rounded-sm border border-[#d2e5ea] px-3 py-2 text-sm" onChange={(event) => setForm({ ...form, images: event.target.value })} rows={3} value={form.images} />
                </label>
                <button
                  className="w-full rounded-none bg-[#123b5d] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
                  disabled={saving}
                  type="submit"
                >
                  {saving ? "Saving…" : editingId ? "Save changes" : "Create vehicle"}
                </button>
              </form>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
