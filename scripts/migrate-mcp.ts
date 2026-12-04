/**
 * Claude Connector Migration Script
 *
 * Creates the tables behind the blog's Claude connector (MCP): photo upload
 * links, the blog media library, and OAuth clients/codes/tokens. Safe to run
 * more than once.
 *
 *   npm run db:migrate-mcp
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
  console.log("Creating Claude connector tables...\n");

  await sql`
    CREATE TABLE IF NOT EXISTS upload_sessions (
      id serial PRIMARY KEY,
      token varchar(64) NOT NULL UNIQUE,
      label varchar(255),
      expires_at timestamp with time zone NOT NULL,
      created_at timestamp with time zone DEFAULT now()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS blog_media (
      id serial PRIMARY KEY,
      url text NOT NULL UNIQUE,
      pathname text NOT NULL,
      content_type varchar(100),
      size integer,
      width integer,
      height integer,
      original_name varchar(255),
      note text,
      source varchar(20) NOT NULL DEFAULT 'upload-link',
      upload_session_id integer REFERENCES upload_sessions(id) ON DELETE SET NULL,
      created_at timestamp with time zone DEFAULT now()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS oauth_clients (
      id varchar(64) PRIMARY KEY,
      name varchar(255),
      redirect_uris text[] NOT NULL,
      created_at timestamp with time zone DEFAULT now()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS oauth_codes (
      code_hash varchar(64) PRIMARY KEY,
      client_id varchar(64) NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
      user_id integer NOT NULL,
      redirect_uri text NOT NULL,
      code_challenge varchar(128) NOT NULL,
      scope varchar(255),
      resource text,
      expires_at timestamp with time zone NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS oauth_tokens (
      id serial PRIMARY KEY,
      access_token_hash varchar(64) NOT NULL UNIQUE,
      refresh_token_hash varchar(64) UNIQUE,
      client_id varchar(64) NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
      user_id integer NOT NULL,
      scope varchar(255),
      access_expires_at timestamp with time zone NOT NULL,
      refresh_expires_at timestamp with time zone,
      last_used_at timestamp with time zone,
      revoked_at timestamp with time zone,
      created_at timestamp with time zone DEFAULT now()
    )
  `;

  console.log("Done.");
}

migrate()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
