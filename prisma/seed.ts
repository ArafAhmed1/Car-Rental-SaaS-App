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

const demoOrganizations = [
  {
    slug: "citydrive",
    name: "CityDrive Rentals",
    description:
      "Practical, well-kept cars for exploring Dhaka and the surrounding region.",
    address: "Dhanmondi, Dhaka",
    vehicles: [
      {
        id: "20000000-0000-4000-8000-000000000001",
        make: "Toyota",
        model: "Corolla",
        year: 2023,
        category: "SEDAN" as const,
        seats: 5,
        transmission: "AUTOMATIC" as const,
        fuelType: "PETROL" as const,
        dailyRateMinor: 380_000,
        pickupLocation: "Dhanmondi, Dhaka",
        features: ["Air conditioning", "Bluetooth", "Backup camera"],
        imageId: "21000000-0000-4000-8000-000000000001",
        imageUrl:
          "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1200&q=80",
      },
      {
        id: "20000000-0000-4000-8000-000000000002",
        make: "Honda",
        model: "Civic",
        year: 2022,
        category: "SEDAN" as const,
        seats: 5,
        transmission: "AUTOMATIC" as const,
        fuelType: "PETROL" as const,
        dailyRateMinor: 420_000,
        pickupLocation: "Gulshan, Dhaka",
        features: ["Air conditioning", "Bluetooth", "Cruise control"],
        imageId: "21000000-0000-4000-8000-000000000002",
        imageUrl:
          "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80",
      },
      {
        id: "20000000-0000-4000-8000-000000000003",
        make: "Toyota",
        model: "RAV4",
        year: 2024,
        category: "SUV" as const,
        seats: 5,
        transmission: "AUTOMATIC" as const,
        fuelType: "HYBRID" as const,
        dailyRateMinor: 700_000,
        pickupLocation: "Banani, Dhaka",
        features: ["Hybrid", "Air conditioning", "All-wheel drive"],
        imageId: "21000000-0000-4000-8000-000000000003",
        imageUrl:
          "https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=1200&q=80",
      },
    ],
  },
  {
    slug: "premium-wheels",
    name: "Premium Wheels",
    description:
      "Comfortable premium vehicles with convenient pickup in central Dhaka.",
    address: "Gulshan, Dhaka",
    vehicles: [
      {
        id: "20000000-0000-4000-8000-000000000004",
        make: "Honda",
        model: "Vezel",
        year: 2023,
        category: "SUV" as const,
        seats: 5,
        transmission: "AUTOMATIC" as const,
        fuelType: "HYBRID" as const,
        dailyRateMinor: 650_000,
        pickupLocation: "Gulshan, Dhaka",
        features: ["Hybrid", "Leather seats", "Backup camera"],
        imageId: "21000000-0000-4000-8000-000000000004",
        imageUrl:
          "https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&w=1200&q=80",
      },
      {
        id: "20000000-0000-4000-8000-000000000005",
        make: "Toyota",
        model: "Axio",
        year: 2021,
        category: "COMPACT" as const,
        seats: 5,
        transmission: "AUTOMATIC" as const,
        fuelType: "HYBRID" as const,
        dailyRateMinor: 300_000,
        pickupLocation: "Uttara, Dhaka",
        features: ["Hybrid", "Air conditioning", "Bluetooth"],
        imageId: "21000000-0000-4000-8000-000000000005",
        imageUrl:
          "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1200&q=80",
      },
      {
        id: "20000000-0000-4000-8000-000000000006",
        make: "Mitsubishi",
        model: "Outlander",
        year: 2024,
        category: "SUV" as const,
        seats: 7,
        transmission: "AUTOMATIC" as const,
        fuelType: "PETROL" as const,
        dailyRateMinor: 850_000,
        pickupLocation: "Gulshan, Dhaka",
        features: ["Seven seats", "Air conditioning", "All-wheel drive"],
        imageId: "21000000-0000-4000-8000-000000000006",
        imageUrl:
          "https://images.unsplash.com/photo-1489824904134-891ab64532f1?auto=format&fit=crop&w=1200&q=80",
      },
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

    await db.vehicleImage.createMany({
      data: demoOrganization.vehicles.map((vehicle, index) => ({
        id: vehicle.imageId,
        vehicleId: vehicle.id,
        organizationId: organization.id,
        imageUrl: vehicle.imageUrl,
        altText: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
        sortOrder: index,
      })),
      skipDuplicates: true,
    });
  }

  console.info("Demo rental companies and vehicles are ready.");
} finally {
  await db.$disconnect();
}
