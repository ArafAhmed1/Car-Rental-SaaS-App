import { existsSync } from "node:fs";
import process from "node:process";
import { getPrismaClient } from "../server/db/client.js";

for (const envFile of [".env.local", ".env"]) {
  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
}

if (process.env.ALLOW_DEMO_SEED !== "true") {
  throw new Error("Set ALLOW_DEMO_SEED=true to create demo fleet records.");
}
if (
  process.env.NODE_ENV === "production" ||
  process.env.VERCEL === "1" ||
  process.env.NEON_BRANCH?.toLowerCase() === "production"
) {
  throw new Error("Demo fleet data cannot be seeded into a production environment.");
}

const vehicleModels = {
  corolla: {
    make: "Toyota",
    model: "Corolla",
    category: "SEDAN" as const,
    seats: 5,
    transmission: "AUTOMATIC" as const,
    fuelType: "PETROL" as const,
    features: ["Air conditioning", "Bluetooth", "Backup camera"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/2019-2022_Toyota_Corolla.jpg/1280px-2019-2022_Toyota_Corolla.jpg",
  },
  civic: {
    make: "Honda",
    model: "Civic",
    category: "SEDAN" as const,
    seats: 5,
    transmission: "AUTOMATIC" as const,
    fuelType: "PETROL" as const,
    features: ["Air conditioning", "Bluetooth", "Cruise control"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5a/Honda_Civic_si.jpg/1280px-Honda_Civic_si.jpg",
  },
  rav4: {
    make: "Toyota",
    model: "RAV4",
    category: "SUV" as const,
    seats: 5,
    transmission: "AUTOMATIC" as const,
    fuelType: "HYBRID" as const,
    features: ["Hybrid", "Air conditioning", "All-wheel drive"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5b/2021_Toyota_RAV4_PHV.jpg/1280px-2021_Toyota_RAV4_PHV.jpg",
  },
  vezel: {
    make: "Honda",
    model: "Vezel",
    category: "SUV" as const,
    seats: 5,
    transmission: "AUTOMATIC" as const,
    fuelType: "HYBRID" as const,
    features: ["Hybrid", "Leather seats", "Backup camera"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/2021-2024_Honda_Vezel_e-HEV_PLaY_rear.jpg/1280px-2021-2024_Honda_Vezel_e-HEV_PLaY_rear.jpg",
  },
  axio: {
    make: "Toyota",
    model: "Axio",
    category: "COMPACT" as const,
    seats: 5,
    transmission: "AUTOMATIC" as const,
    fuelType: "HYBRID" as const,
    features: ["Hybrid", "Air conditioning", "Bluetooth"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/2013-2015_Toyota_Corolla_Axio_Hybrid_G.jpg/1280px-2013-2015_Toyota_Corolla_Axio_Hybrid_G.jpg",
  },
  outlander: {
    make: "Mitsubishi",
    model: "Outlander",
    category: "SUV" as const,
    seats: 7,
    transmission: "AUTOMATIC" as const,
    fuelType: "PETROL" as const,
    features: ["Seven seats", "Air conditioning", "All-wheel drive"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bd/2021-2024_Mitsubishi_Outlander_PHEV_P_rear.jpg/1280px-2021-2024_Mitsubishi_Outlander_PHEV_P_rear.jpg",
  },
  cx5: {
    make: "Mazda",
    model: "CX-5",
    category: "SUV" as const,
    seats: 5,
    transmission: "AUTOMATIC" as const,
    fuelType: "PETROL" as const,
    features: ["Air conditioning", "Bluetooth", "Backup camera"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/2026_Mazda_CX-5_e-SKYACTIV_G_2.5_L.jpg/1280px-2026_Mazda_CX-5_e-SKYACTIV_G_2.5_L.jpg",
  },
  hiace: {
    make: "Toyota",
    model: "HiAce",
    category: "VAN" as const,
    seats: 10,
    transmission: "AUTOMATIC" as const,
    fuelType: "DIESEL" as const,
    features: ["Ten seats", "Air conditioning", "Luggage space"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Toyota_HiAce_Van_DX_%2720_%281%29.jpg/1280px-Toyota_HiAce_Van_DX_%2720_%281%29.jpg",
  },
  priusAlpha: {
    make: "Toyota",
    model: "Prius Alpha",
    category: "HATCHBACK" as const,
    seats: 5,
    transmission: "AUTOMATIC" as const,
    fuelType: "HYBRID" as const,
    features: ["Hybrid", "Air conditioning", "Bluetooth"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/2014-2021_Toyota_Prius_%CE%B1_Touring_Selection.jpg/1280px-2014-2021_Toyota_Prius_%CE%B1_Touring_Selection.jpg",
  },
  swift: {
    make: "Suzuki",
    model: "Swift",
    category: "HATCHBACK" as const,
    seats: 5,
    transmission: "AUTOMATIC" as const,
    fuelType: "PETROL" as const,
    features: ["Air conditioning", "Bluetooth", "Compact parking"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Suzuki_Swift_%2724_%281%29.jpg/1280px-Suzuki_Swift_%2724_%281%29.jpg",
  },
  fit: {
    make: "Honda",
    model: "Fit",
    category: "HATCHBACK" as const,
    seats: 5,
    transmission: "AUTOMATIC" as const,
    fuelType: "HYBRID" as const,
    features: ["Hybrid", "Air conditioning", "Flexible cargo space"],
    imageUrl:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/2015-2017_Honda_Fit_Hybrid.jpg/1280px-2015-2017_Honda_Fit_Hybrid.jpg",
  },
} as const;

type VehicleModelKey = keyof typeof vehicleModels;

function demoVehicle(
  number: number,
  modelKey: VehicleModelKey,
  year: number,
  dailyRateMinor: number,
  pickupLocation: string,
) {
  const suffix = String(number).padStart(12, "0");

  return {
    id: `20000000-0000-4000-8000-${suffix}`,
    imageId: `21000000-0000-4000-8000-${suffix}`,
    ...vehicleModels[modelKey],
    year,
    dailyRateMinor,
    pickupLocation,
  };
}

const demoOrganizations = [
  {
    slug: "citydrive",
    name: "CityDrive Rentals",
    description:
      "Practical, well-kept cars for exploring Dhaka and the surrounding region.",
    address: "Dhanmondi, Dhaka",
    vehicles: [
      demoVehicle(1, "corolla", 2023, 380_000, "Dhanmondi, Dhaka"),
      demoVehicle(2, "civic", 2022, 420_000, "Gulshan, Dhaka"),
      demoVehicle(3, "rav4", 2024, 700_000, "Banani, Dhaka"),
    ],
  },
  {
    slug: "premium-wheels",
    name: "Premium Wheels",
    description:
      "Comfortable premium vehicles with convenient pickup in central Dhaka.",
    address: "Gulshan, Dhaka",
    vehicles: [
      demoVehicle(4, "vezel", 2023, 650_000, "Gulshan, Dhaka"),
      demoVehicle(5, "axio", 2021, 300_000, "Uttara, Dhaka"),
      demoVehicle(6, "outlander", 2024, 850_000, "Gulshan, Dhaka"),
    ],
  },
  {
    slug: "dhaka-auto-collective",
    name: "Dhaka Auto Collective",
    description:
      "A friendly neighborhood fleet with city cars, family SUVs, and group travel vans.",
    address: "Dhanmondi, Dhaka",
    vehicles: [
      demoVehicle(7, "corolla", 2024, 390_000, "Dhanmondi, Dhaka"),
      demoVehicle(8, "fit", 2022, 330_000, "Dhanmondi, Dhaka"),
      demoVehicle(9, "cx5", 2023, 720_000, "Mohammadpur, Dhaka"),
      demoVehicle(10, "hiace", 2021, 1_050_000, "Dhanmondi, Dhaka"),
    ],
  },
  {
    slug: "bengal-road-rentals",
    name: "Bengal Road Rentals",
    description:
      "Dependable daily rentals for commutes, family visits, and longer road trips.",
    address: "Uttara, Dhaka",
    vehicles: [
      demoVehicle(11, "civic", 2023, 450_000, "Uttara, Dhaka"),
      demoVehicle(12, "priusAlpha", 2020, 480_000, "Uttara, Dhaka"),
      demoVehicle(13, "swift", 2024, 320_000, "Uttara, Dhaka"),
      demoVehicle(14, "outlander", 2022, 820_000, "Uttara, Dhaka"),
    ],
  },
  {
    slug: "metrodrive-bangladesh",
    name: "MetroDrive Bangladesh",
    description:
      "Well-maintained hybrid and family vehicles with easy pickup near central Dhaka.",
    address: "Motijheel, Dhaka",
    vehicles: [
      demoVehicle(15, "vezel", 2024, 680_000, "Motijheel, Dhaka"),
      demoVehicle(16, "axio", 2022, 315_000, "Motijheel, Dhaka"),
      demoVehicle(17, "rav4", 2023, 740_000, "Motijheel, Dhaka"),
      demoVehicle(18, "hiace", 2020, 1_000_000, "Motijheel, Dhaka"),
    ],
  },
  {
    slug: "skyline-car-hire",
    name: "Skyline Car Hire",
    description:
      "A flexible Gulshan-based fleet for business trips and weekend getaways.",
    address: "Gulshan, Dhaka",
    vehicles: [
      demoVehicle(19, "corolla", 2022, 370_000, "Gulshan, Dhaka"),
      demoVehicle(20, "civic", 2024, 470_000, "Gulshan, Dhaka"),
      demoVehicle(21, "cx5", 2022, 700_000, "Gulshan, Dhaka"),
      demoVehicle(22, "priusAlpha", 2021, 500_000, "Banani, Dhaka"),
    ],
  },
  {
    slug: "greenroute-mobility",
    name: "GreenRoute Mobility",
    description:
      "Efficient hybrids, easy-to-drive hatchbacks, and spacious SUVs for every itinerary.",
    address: "Bashundhara, Dhaka",
    vehicles: [
      demoVehicle(23, "rav4", 2022, 710_000, "Bashundhara, Dhaka"),
      demoVehicle(24, "swift", 2023, 310_000, "Bashundhara, Dhaka"),
      demoVehicle(25, "fit", 2021, 320_000, "Bashundhara, Dhaka"),
      demoVehicle(26, "outlander", 2023, 840_000, "Bashundhara, Dhaka"),
    ],
  },
  {
    slug: "airport-wheels",
    name: "Airport Wheels",
    description:
      "Convenient airport-area pickups with comfortable options for solo travelers and groups.",
    address: "Uttara, Dhaka",
    vehicles: [
      demoVehicle(27, "vezel", 2022, 660_000, "Uttara, Dhaka"),
      demoVehicle(28, "axio", 2020, 295_000, "Uttara, Dhaka"),
      demoVehicle(29, "corolla", 2023, 385_000, "Uttara, Dhaka"),
      demoVehicle(30, "hiace", 2022, 1_080_000, "Hazrat Shahjalal International Airport"),
    ],
  },
];

const db = getPrismaClient();

try {
  for (const demoOrganization of demoOrganizations) {
    const organization = await db.organization.upsert({
      where: { slug: demoOrganization.slug },
      create: {
        slug: demoOrganization.slug,
        name: demoOrganization.name,
        description: demoOrganization.description,
        address: demoOrganization.address,
        currency: "BDT",
      },
      update: {},
    });

    await db.vehicle.createMany({
      data: demoOrganization.vehicles.map((vehicle) => ({
        id: vehicle.id,
        organizationId: organization.id,
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.year,
        category: vehicle.category,
        seats: vehicle.seats,
        transmission: vehicle.transmission,
        fuelType: vehicle.fuelType,
        dailyRateMinor: vehicle.dailyRateMinor,
        currency: "BDT",
        pickupLocation: vehicle.pickupLocation,
        status: "AVAILABLE",
        features: vehicle.features,
      })),
      skipDuplicates: true,
    });

    await Promise.all(
      demoOrganization.vehicles.map((vehicle, index) =>
        db.vehicleImage.upsert({
          where: { id: vehicle.imageId },
          create: {
            id: vehicle.imageId,
            vehicleId: vehicle.id,
            organizationId: organization.id,
            imageUrl: vehicle.imageUrl,
            altText: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
            sortOrder: index,
          },
          update: {
            vehicleId: vehicle.id,
            organizationId: organization.id,
            imageUrl: vehicle.imageUrl,
            altText: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
            sortOrder: index,
          },
        }),
      ),
    );
  }

  const vehicleCount = demoOrganizations.reduce(
    (count, demoOrganization) => count + demoOrganization.vehicles.length,
    0,
  );
  console.info(
    `Demo catalog ready: ${demoOrganizations.length} rental companies and ${vehicleCount} vehicles.`,
  );
} finally {
  await db.$disconnect();
}
