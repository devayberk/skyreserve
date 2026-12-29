import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
import { FlightSearch } from "@/components/flight-search";

const destinations = [
  { code: "IST", city: "Istanbul", country: "Türkiye" },
  { code: "LHR", city: "London", country: "United Kingdom" },
  { code: "CDG", city: "Paris", country: "France" },
];

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ to?: string | string[] }>;
}) {
  const { to } = await searchParams;
  const destination = typeof to === "string" && /^[A-Z]{3}$/.test(to) ? to : undefined;

  return (
    <main id="main-content" tabIndex={-1}>
      <section aria-labelledby="hero-title" className="home-hero">
        <Image
          src="/skyreserve-cloudscape.jpg"
          alt=""
          fill
          preload
          sizes="100vw"
          className="home-hero-image"
        />
        <div className="site-container home-hero-content">
          <h1 id="hero-title">
            Your world,<br />
            <span>a flight away.</span>
          </h1>
          <p>Search one-way and round-trip flights for wherever you’re headed next.</p>
        </div>
      </section>

      <div className="site-container home-search">
        <FlightSearch key={destination ?? "empty"} initialDestination={destination} />
      </div>

      <section id="destinations" aria-labelledby="destination-title" className="site-container destinations-section">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="destination-title">Explore destinations</h2>
            <p>Choose a city to start a flight search.</p>
          </div>
          <a href="#flight-search" className="destination-all hidden items-center gap-2 sm:inline-flex">
            Browse all airports <ArrowRight aria-hidden="true" className="size-4" />
          </a>
        </div>
        <ul className="destination-grid">
          {destinations.map(({ code, city, country }) => (
            <li key={code} className="min-w-0">
              <Link href={`/?to=${code}#flight-search`} className="destination-card">
                <span className="destination-code" aria-label={`Airport code ${code}`}>{code}</span>
                <span className="destination-place">
                  <strong>{city}</strong>
                  <span><MapPin aria-hidden="true" className="size-3.5" />{country}</span>
                </span>
                <ArrowUpRight aria-hidden="true" className="destination-arrow size-4" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
