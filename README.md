# Jersey Jumpy - Website Rebuild

A modern Next.js 15 website for Jersey Jumpy, New Jersey's premier bounce house and inflatable rental company.

## Tech Stack

- **Framework**: Next.js 15 (App Router) with React 19
- **Styling**: Tailwind CSS v4
- **UI Components**: shadcn/ui (customized)
- **Animations**: Framer Motion
- **Database**: Neon PostgreSQL via Drizzle ORM
- **Image Storage**: Vercel Blob
- **Email**: Elastic Email
- **Authentication**: NextAuth.js v5
- **Hosting**: Vercel

## Getting Started

### Prerequisites

- Node.js 18+
- npm

### Environment Setup

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```

2. Fill in the environment variables (from Vercel dashboard after connecting):
   - `DATABASE_URL` - From Vercel's Neon integration
   - `BLOB_READ_WRITE_TOKEN` - From Vercel's Blob integration
   - `NEXTAUTH_SECRET` - Generate a secure random string
   - `ELASTIC_EMAIL_API_KEY` - Your Elastic Email API key

### Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Database Commands

```bash
# Generate migrations
npm run db:generate

# Push schema changes (development)
npm run db:push

# Open Drizzle Studio
npm run db:studio

# Run seed script
npm run db:seed
```

### Build

```bash
npm run build
```

## Blog ("Jumpy of the Month")

Posts are managed at `/admin/blog` and live at `/blog/<slug>`.

- **Hidden until launch.** Nothing is public until "Show the blog on the website" is
  switched on in Admin > Settings. While it's off, `/blog` returns 404 for visitors
  (logged-in admins can still see it), and the blog is left out of the menu, footer,
  sitemap, RSS feed and `/api/content/blog`.
- **Scheduling.** A post is live when its status is Published and its publish time
  (entered in New Jersey time) has passed. Set a future time and it goes live on its
  own; no cron job is needed because the pages query `publish_at <= now()`.
- **Preview links.** Every post has a secret `/blog/preview/<token>` link that works
  for drafts, scheduled posts and while the blog is hidden. It's marked noindex and can
  be regenerated from the editor, which kills the old link.
- **SEO/AEO.** Each post outputs BlogPosting, BreadcrumbList and FAQPage JSON-LD, Open
  Graph and Twitter tags, and a canonical URL. The "short version" summary and the
  featured jumpy's "at a glance" facts sit at the top, where answer engines look.
- **API.** `GET/POST /api/admin/blog` and `GET/PUT/DELETE /api/admin/blog/:id`
  (PUT takes any subset of fields), plus `POST /api/admin/blog/:id/preview-token`. The
  input schema lives in `src/lib/blog-server.ts`.
- **Setup.** Run `npm run db:migrate-blog` once per database to create `blog_posts`.

Before launch: switch the blog on in Settings, and add the blog to `public/llms.txt`
and `public/llms-full.txt` (e.g. a link to `https://jerseyjumpy.com/api/content/blog`).

### Layout blocks

Post bodies are Markdown plus layout blocks: `::image` (size/align/caption),
`:::gallery`, `:::split` (photo beside text), `:::callout`, `::inflatable`, `::video`
and `::button`. Syntax lives in `src/lib/blog-directives.ts`, the full reference is in
`src/lib/mcp/guide.ts`, and the admin editor has a cheat sheet under the Body field.

### Claude connector (MCP)

`https://www.jerseyjumpy.com/api/mcp` is a remote MCP server so Claude can write, lay out,
validate and schedule posts, and handle photos.

- **Connect:** in Claude, Settings > Connectors > Add custom connector, URL
  `https://www.jerseyjumpy.com/api/mcp`. Claude opens a sign-in page; log in with an admin
  account and click Allow. Disconnect any time under Admin > Settings > Claude connections.
- **Auth:** OAuth 2.1 with dynamic client registration and PKCE (`src/lib/oauth.ts`,
  `/.well-known/*`, `/api/oauth/*`, `/oauth/authorize`). Tokens are stored hashed; access
  tokens last an hour and refresh tokens rotate.
- **Photos:** `create_upload_link` makes a `/upload/<token>` page (works on phones,
  uploads straight to Vercel Blob, up to 200 MB per file). Claude can then see the photos
  via `list_media`/`view_media`, or pull public links in with `import_media_from_url`.
- **Tools:** guide, inflatables, list/get/create/update posts, word-exact `edit_post_text`,
  `validate_post` (SEO/AEO + layout + broken-image checks), `schedule_post` (refuses
  while there are errors), preview links, delete drafts, and the media tools above. Posts
  are always created as drafts.
- **Setup:** run `npm run db:migrate-mcp` once per database. Uploads need
  `BLOB_READ_WRITE_TOKEN`, which Vercel already provides.

### Uploads

Every upload (admin forms, blog editor, upload links) is a Vercel Blob **client
upload**: the browser sends the file straight to storage and our server only issues a
short-lived token (`/api/admin/upload/token` for signed-in admins,
`/api/uploads/<token>` for upload links). That avoids Vercel's 4.5 MB request limit.
Limits are in `src/lib/upload-rules.ts` (photos 25 MB, videos 200 MB); files over 8 MB
upload in parallel chunks.

## Project Structure

```
src/
├── app/                 # Next.js App Router pages
│   ├── (public)/       # Public-facing pages
│   ├── admin/          # Admin panel pages
│   └── api/            # API routes
├── components/         # React components
│   ├── ui/            # Base UI components (shadcn)
│   ├── layout/        # Header, Footer, etc.
│   ├── home/          # Homepage sections
│   ├── inflatables/   # Inflatable-related components
│   └── admin/         # Admin panel components
├── lib/               # Utilities and configurations
│   ├── db/           # Database schema and client
│   ├── auth.ts       # NextAuth configuration
│   ├── email.ts      # Email helpers
│   └── utils.ts      # Utility functions
└── scripts/          # Migration and seed scripts
```

## Contact

JerseyJumpy.com LLC
- Toll Free: 866-597-6625
- Local: 732-750-8810
- Email: info@jerseyjumpy.com
