<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

Run this from the repository root:

```bash
bun install
```

## Database

The API uses Prisma ORM with the PostgreSQL database configured by
`DATABASE_URL`. The dev container already provides this variable.

Define models in `prisma/schema.prisma`, then create and apply a development
migration with:

```bash
bun run --cwd apps/api db:migrate
```

The API build generates Prisma Client automatically. To apply committed
migrations in another environment, run `bun run --cwd apps/api db:deploy`.

Run `bun run db:seed` after applying migrations to populate a local development
database with all 98 municipality choices and a demo application. Municipality
IDs are fixed across development databases. Contact details and addresses are
test data.

## Compile and run the project

```bash
# development
$ bun run --cwd apps/api start

# watch mode
$ bun run --cwd apps/api start:dev

# production mode
$ bun run --cwd apps/api start:prod
```

## Run tests

```bash
# unit and API endpoint tests
$ bun run --cwd apps/api test

# unit tests
$ bun run --cwd apps/api test:unit

# API endpoint tests
$ bun run --cwd apps/api test:api

# test coverage
$ bun run --cwd apps/api test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ bun install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project:

```bash
$ bun install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/overview) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).


## Atomic application drafts and private document uploads

The road-permit form keeps actors, contacts, areas, permit fields and document references
in frontend state. Saving a draft stores the complete snapshot in
Application.roadPermitDraft. Incomplete field values are allowed; submission
applies module-owned validation.

Areas follow the same draft lifecycle. Map selections, manual roads, edits and
deletions remain in frontend state. Saving the application stores `areas` and
`areaDraft` (including unfinished editor text) in the snapshot; it creates no
Area, AreaDetail or AreaSize records. Reopening restores that editor state.

Submission requires at least one complete area and uses the areas module's DTO
and application-type rules. The areas service maps every area, normalizes house
numbers and calculates square meters. Its repository creates the area, detail
and size records with the submission transaction client. The old area derived
from usage fields and the requirement for pre-created database areas are removed.

POST /api/documents/uploads reuses the existing R2 transport, file-type checks,
document UI and sign-plan DTOs. It uploads to the private bucket configured by
R2_BUCKET_NAME, shared by draft uploads and submitted documents, with public
access disabled. There is no separate private bucket setting. It records server-owned
upload receipts in Application.documentUploads; there is no additional Upload
model. Completion is recorded only after the storage write succeeds. The existing
standalone document and sign-plan endpoints remain available for their original
flows.

Configure the existing bucket name in the deployment environment using the
[API environment template](.env.example). Disable public access in Cloudflare R2,
including any public development URL or custom domain serving that bucket. This is
an infrastructure setting; the API does not change it. PUBLIC_URL and
R2_PRIVATE_BUCKET_NAME are no longer used for documents. Existing objects do not
need to move when making the current bucket private.

Document records do not store a bucket or media type. File access uses the
configured R2_BUCKET_NAME and the Content-Type returned by R2 on download.

New documents store /api/documents/:uuid/file URLs. Document and sign-plan reads
return those stored URLs without rewriting them. Draft previews
use /api/documents/uploads/:uuid/file?applicationId=.... Both routes return file
contents through the API with private, no-store response caching.

Authorization placeholders are located directly in each endpoint in the
[documents controller](src/modules/documents/documents.controller.ts) (including
upload endpoints) and
[sign-plans controller](src/modules/sign-plans/sign-plans.controller.ts).
These TODO(auth) comments currently allow requests. The login branch must
implement authenticated user and application permission checks at those points. A private bucket prevents direct public storage access; the API does not
yet restrict access by user. Upload completion and application-scope validation
remain active independently of that placeholder.

Submission sends the current snapshot in one request. The road-permit service
coordinates actor/contact creation and document/sign-plan attachment, and the
repository owns a single transaction shared by every participating write.
The permit, materials, areas, applicant/caseworker links, InProgress status and
snapshot clearing commit together. Failure rolls back submission records and
preserves the saved snapshot and private uploads. Submission performs no file
moves or external storage writes. Repeated or concurrent submissions cannot
create another permit after a successful submission.

### Retention and independent cleanup

Unreferenced uploads have a seven-day grace period. A saved draft reference
protects its object for as long as that reference exists. Removing a reference
from a saved draft starts a fresh seven-day period; editing the frontend alone
does not delete an object. Attached documents are protected regardless of age.
The deadline controls orphan cleanup, not whether an old saved document can be
submitted.

Schedule this command once per day from the repository root:

```bash
bun run --cwd apps/api documents:cleanup
```

Cleanup checks database references again under the same application lock as
save/submit, then marks an orphan for deletion before calling R2. Failed object
deletions remain retryable. It also scans old objects under pending-documents/
to find files whose application was deleted. Cleanup does not run during
submission and must not be replaced by a blanket bucket expiration policy.

### Verification

Run the API unit and PostgreSQL integration suites:

```bash
bun run --cwd apps/api test
```

The atomic submission integration suite mocks R2 while using real PostgreSQL.
It covers rollback after actor/document creation, restored snapshots, retry,
concurrent submissions, upload ownership/completion, private previews and cleanup.
Apply committed migrations to the development/test database before running it.
