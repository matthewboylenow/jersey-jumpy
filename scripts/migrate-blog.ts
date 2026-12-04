/**
 * Blog Migration Script
 *
 * Creates the blog_posts table. Safe to run more than once. Creating the
 * table doesn't publish anything: the blog stays hidden until "Show the blog
 * on the website" is switched on in Admin > Settings.
 *
 *   npm run db:migrate-blog
 */

import { config } from "dotenv";
import { resolve } from "path";

// Load environment variables from .env.local
config({ path: resolve(process.cwd(), ".env.local") });

import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL environment variable is not set");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

async function migrate() {
  console.log("Creating blog_posts table...\n");

  await sql`
    CREATE TABLE IF NOT EXISTS blog_posts (
      id serial PRIMARY KEY,
      slug varchar(255) NOT NULL UNIQUE,
      title varchar(255) NOT NULL,
      post_type varchar(50) NOT NULL DEFAULT 'jumpy-of-the-month',
      summary text,
      content text NOT NULL DEFAULT '',
      seasonal_tip text,
      cover_image_url text,
      cover_image_alt varchar(255),
      gallery jsonb DEFAULT '[]'::jsonb,
      faqs jsonb DEFAULT '[]'::jsonb,
      featured_inflatable_id integer REFERENCES inflatables(id) ON DELETE SET NULL,
      author_name varchar(255),
      meta_title varchar(255),
      meta_description text,
      status varchar(20) NOT NULL DEFAULT 'draft',
      publish_at timestamp with time zone,
      preview_token varchar(64) NOT NULL UNIQUE,
      created_at timestamp DEFAULT now(),
      updated_at timestamp DEFAULT now()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS blog_posts_status_publish_at_idx
    ON blog_posts (status, publish_at)
  `;

  console.log("Done.");
}

migrate()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
