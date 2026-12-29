# Asset and dependency attribution

SkyReserve has no project-wide license file. The project owner should choose the terms for distributing the application source and original assets before publishing it. The upstream licenses below apply to their respective components.

## Images and fonts

| Asset | Provenance and terms |
| --- | --- |
| [Flight hero photograph-style artwork](../frontend/public/skyreserve-cloudscape.jpg) | Generated for SkyReserve with OpenAI ImageGen and converted to JPEG for the application. See the [OpenAI terms governing output](https://openai.com/policies/row-terms-of-use/). |
| [SkyReserve mark](../frontend/public/skyreserve-mark.svg) | Project-specific vector artwork. |
| [Portfolio screenshots](screenshots/) | Captures of the SkyReserve application with synthetic demo records. The interface includes the font and icons credited below. |
| Manrope Variable | Manrope Project Authors. SIL Open Font License 1.1 (`OFL-1.1`), self-hosted through `@fontsource-variable/manrope`. [Font license](https://github.com/google/fonts/blob/main/ofl/manrope/OFL.txt) |
| Lucide React icons | ISC, with Feather-derived icons under MIT. [Icon notices](https://github.com/lucide-icons/lucide/blob/main/LICENSE) |
| shadcn/ui component templates | MIT. [Component license](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md) |

## Direct npm packages

The licenses below come from the versioned [frontend lockfile](../frontend/package-lock.json) and [backend lockfile](../backend/package-lock.json). The lockfiles list exact versions and available SPDX metadata for direct and transitive packages. Keep license and notice files from installed packages with applicable redistributions.

| License | Dependencies |
| --- | --- |
| MIT | Next.js, React, React DOM, React Is, Tailwind CSS and its PostCSS integration, Recharts, Radix Slot, React Hook Form and its resolvers, Zod, clsx, tailwind-merge, server-only, ESLint, Next.js ESLint config, Express, express-rate-limit, Helmet, jsonwebtoken, pg, swagger-ui-express, swagger-parser, tsx, esbuild, and the installed DefinitelyTyped packages |
| Apache-2.0 | Prisma CLI, Prisma Client, Prisma PostgreSQL adapter, TypeScript, class-variance-authority |
| BSD-2-Clause | dotenv |
| BSD-3-Clause | bcryptjs |
| MIT-0 | Nodemailer |
| ISC | lucide-react |
| OFL-1.1 | `@fontsource-variable/manrope` |

Swagger UI itself is Apache-2.0 and is bundled by the MIT-licensed Express adapter. [Swagger UI license](https://github.com/swagger-api/swagger-ui/blob/master/LICENSE)

The frontend dependency graph also includes platform-specific sharp/libvips binaries under LGPL-3.0-or-later and additional components with their own terms, including MPL-2.0 and CC-BY-4.0 notices. Review the lockfiles and bundle-specific notices for any image or binary redistribution. [sharp/libvips packaging](https://github.com/lovell/sharp-libvips)

## Infrastructure

| Component | Upstream license |
| --- | --- |
| Node.js | MIT with bundled third-party notices. [Node.js license](https://github.com/nodejs/node/blob/main/LICENSE) |
| PostgreSQL | PostgreSQL License. [PostgreSQL license](https://www.postgresql.org/about/licence/) |
| Nginx | BSD-2-Clause. [Nginx license](https://github.com/nginx/nginx/blob/master/LICENSE) |
| Mailpit | MIT. [Mailpit license](https://github.com/axllent/mailpit/blob/develop/LICENSE) |
| Docker Engine and Compose | Apache-2.0. Docker Desktop distribution has separate terms. [Moby license](https://github.com/moby/moby/blob/master/LICENSE), [Compose license](https://github.com/docker/compose/blob/main/LICENSE), [Docker Desktop terms](https://docs.docker.com/subscription-billing/desktop-license/) |

Each container base image carries its own package licenses and notices.
